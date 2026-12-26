import { flags } from "./flags.js";
import { blendLooks, cutLooks, fromHash, randomFlags, randomLook, startingMix, toHash } from "./mix.js";
import { drawFlying, drawMix, FLYING_SIZE } from "./render.js";

const $ = (id) => document.getElementById(id);
const names = new Map(flags.map((flag) => [flag.id, flag.name]));

const stage = $("stage");
// The finished flag, lying flat. The stage shows it as it is, or flying.
const flat = document.createElement("canvas");
flat.width = stage.width;
flat.height = stage.height;

let mix = { ...startingMix };

// ── Pictures ────────────────────────────────────────────────────────────────

const PICTURE_WIDTH = 2000;
const pictures = new Map();

/** Loads a flag, once. Some are huge, so it keeps a more sensible size. */
function loadPicture(id) {
  if (!pictures.has(id)) {
    const loading = (async () => {
      const image = new Image();
      image.src = `img/${id}.png`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(image.naturalWidth, PICTURE_WIDTH);
      canvas.height = Math.round((image.naturalHeight * canvas.width) / image.naturalWidth);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    })();
    // Try again next time, rather than remembering that it failed
    loading.catch(() => pictures.delete(id));
    pictures.set(id, loading);
  }
  return pictures.get(id);
}

// ── Drawing ─────────────────────────────────────────────────────────────────

let ready = [];
let drawFrame = 0;
let flyFrame = 0;
let previewTimer = 0;
let linkTimer = 0;

/** Changes the mix, and everything that shows it */
async function update(changes, { link = true } = {}) {
  mix = { ...mix, ...changes };
  showControls();
  if (link) {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(saveLink, 250);
  }

  if (changes.flags) {
    const wanted = mix.flags;
    try {
      const loaded = await Promise.all(wanted.map(loadPicture));
      // You may have picked another one in the meantime
      if (wanted !== mix.flags) return;
      ready = loaded;
    } catch {
      toast("couldn't load that flag, sorry: try it again", "danger");
      // Someone's link stays as it is, so that reloading can try again
      if (wanted === mix.flags) update({ flags: wanted.filter((id) => pictures.has(id)) }, { link });
      return;
    }
  }
  redraw();
}

function redraw() {
  cancelAnimationFrame(drawFrame);
  drawFrame = requestAnimationFrame(() => {
    drawMix(flat, ready, mix);
    showStage();
  });
  clearTimeout(previewTimer);
  previewTimer = setTimeout(drawPreviews, 80);
}

function showStage() {
  cancelAnimationFrame(flyFrame);
  if ($("wave").checked && ready.length) {
    const fly = (now) => {
      drawFlying(stage, flat, now / 1000);
      flyFrame = requestAnimationFrame(fly);
    };
    // Straight away, or it would never be drawn while you're dragging
    fly(performance.now());
  } else {
    const context = stage.getContext("2d");
    context.clearRect(0, 0, stage.width, stage.height);
    context.drawImage(flat, 0, 0);
  }
}

function drawPreviews() {
  for (const { look, button } of lookButtons) {
    if (look.mode === mix.mode) drawMix(button.querySelector("canvas"), ready, { ...mix, ...look.set });
  }
}

// ── Controls ────────────────────────────────────────────────────────────────

/** A button for each way to split or blend, with a preview of your flags */
function makeLooks(container, looks, mode) {
  return looks.map((look) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "look";
    button.innerHTML = '<canvas width="150" height="90" aria-hidden="true"></canvas><span></span>';
    button.querySelector("span").textContent = look.name;
    button.addEventListener("click", () => update(look.set));
    container.append(button);
    return { look: { ...look, mode }, button };
  });
}

const lookButtons = [...makeLooks($("cuts"), cutLooks, "split"), ...makeLooks($("blends"), blendLooks, "blend")];

const flagButtons = new Map(
  flags.map(({ id, name }) => {
    const item = document.createElement("li");
    item.innerHTML =
      '<button class="flag" type="button"><img class="flag__picture" alt="" loading="lazy" decoding="async" width="150" height="90" /><span></span></button>';
    const button = item.firstChild;
    button.querySelector("img").src = `img/${id}.png`;
    button.querySelector("span").textContent = name;
    button.addEventListener("click", () => toggleFlag(id));
    $("flags").append(item);
    return [id, button];
  })
);

function toggleFlag(id) {
  const mine = mix.flags;
  update({ flags: mine.includes(id) ? mine.filter((other) => other !== id) : [...mine, id] });
}

const hasCentre = () => ["rings", "pie"].includes(mix.cut);

function showControls() {
  const title = mix.flags.map((id) => names.get(id)).join(" + ");
  $("name").textContent = title || "your flag";
  stage.setAttribute("aria-label", title ? `${title}, mixed into one flag` : "no flags picked yet");
  $("empty").hidden = mix.flags.length > 0;

  for (const input of document.querySelectorAll("[name=mode]")) input.checked = input.value === mix.mode;
  $("split-controls").hidden = mix.mode !== "split";
  $("blend-controls").hidden = mix.mode !== "blend";

  for (const { look, button } of lookButtons) {
    const chosen = Object.entries(look.set).every(([key, value]) => mix[key] === value);
    button.setAttribute("aria-pressed", chosen);
  }

  $("angle").value = mix.angle;
  $("angle-value").textContent = `${mix.angle}°`;
  $("angle-field").hidden = mix.cut === "rings";
  $("soft").value = mix.soft;
  $("fit").checked = mix.fit;

  const canDrag = mix.mode === "split" && mix.flags.length > 1;
  stage.toggleAttribute("data-draggable", canDrag);
  $("drag-hint").textContent =
    mix.flags.length < 2
      ? "pick two or more flags to split them"
      : hasCentre()
        ? "drag the big flag to move the middle"
        : "drag the big flag to spin the split";

  for (const [id, button] of flagButtons) {
    button.setAttribute("aria-pressed", mix.flags.includes(id));
  }
  for (const id of ["download", "link", "remix", "clear"]) $(id).disabled = !mix.flags.length;
  showPicked();
}

/** The flags in the mix, to put in another order or take out */
function showPicked() {
  const list = $("picked");
  const key = mix.flags.join();
  if (list.dataset.key === key) return;
  list.dataset.key = key;
  list.replaceChildren(
    ...mix.flags.map((id, i) => {
      const item = document.createElement("li");
      item.className = "picked__flag";
      item.innerHTML =
        '<img alt="" width="30" height="18" /><span></span><button type="button" data-do="earlier">←</button><button type="button" data-do="remove">×</button>';
      item.querySelector("img").src = `img/${id}.png`;
      item.querySelector("span").textContent = names.get(id);
      const [earlier, remove] = item.querySelectorAll("button");
      earlier.hidden = i === 0;
      earlier.setAttribute("aria-label", `move ${names.get(id)} earlier`);
      earlier.addEventListener("click", () => {
        const order = [...mix.flags];
        [order[i - 1], order[i]] = [order[i], order[i - 1]];
        update({ flags: order });
        // The list is new, so go back to the same flag's button
        const buttons = list.children[i - 1].querySelectorAll("button");
        buttons[i - 1 === 0 ? 1 : 0].focus();
      });
      remove.setAttribute("aria-label", `take out ${names.get(id)}`);
      remove.addEventListener("click", () => {
        update({ flags: mix.flags.filter((other) => other !== id) });
        const next = list.children[Math.min(i, list.children.length - 1)];
        (next?.querySelector("[data-do=remove]") ?? $("search")).focus();
      });
      return item;
    })
  );
}

for (const input of document.querySelectorAll("[name=mode]")) {
  input.addEventListener("change", () => update({ mode: input.value }));
}
$("angle").addEventListener("input", (event) => update({ angle: Number(event.target.value) }));
$("soft").addEventListener("input", (event) => update({ soft: Number(event.target.value) }));
$("fit").addEventListener("change", (event) => update({ fit: event.target.checked }));
$("wave").addEventListener("change", (event) => {
  stage.toggleAttribute("data-flying", event.target.checked);
  redraw();
});

$("remix").addEventListener("click", () => update(randomLook()));
$("surprise").addEventListener("click", () => {
  update({ ...randomLook(), flags: randomFlags() });
});
$("clear").addEventListener("click", () => {
  update({ flags: [] });
});

$("search").addEventListener("input", (event) => {
  const simple = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = simple(event.target.value);
  let found = 0;
  for (const [id, button] of flagButtons) {
    const match = simple(names.get(id)).includes(wanted);
    button.parentElement.hidden = !match;
    if (match) found++;
  }
  $("none").hidden = found > 0;
  // Six fit without swiping, even on the smallest phone
  $("more").hidden = found <= 6;
});

// ── Dragging the big flag ───────────────────────────────────────────────────

let drag = null;

/** Where the pointer is on the flag, from 0 to 1 each way */
function pointerAt(event) {
  const box = stage.getBoundingClientRect();
  // A flying flag is a little smaller than the box it's in
  const size = $("wave").checked ? FLYING_SIZE : 1;
  const within = (value) => Math.round(Math.min(Math.max((value - 0.5) / size + 0.5, 0), 1) * 100) / 100;
  return {
    x: within((event.clientX - box.left) / box.width),
    y: within((event.clientY - box.top) / box.height),
    turn:
      (Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2) * 180) / Math.PI,
  };
}

stage.addEventListener("pointerdown", (event) => {
  if (!stage.hasAttribute("data-draggable") || event.button !== 0) return;
  stage.setPointerCapture(event.pointerId);
  const { x, y, turn } = pointerAt(event);
  // Turns by as much as you do, so it doesn't jump when you take hold of it
  drag = { offset: mix.angle - turn };
  if (hasCentre()) update({ x, y });
});

stage.addEventListener("pointermove", (event) => {
  if (!drag) return;
  const { x, y, turn } = pointerAt(event);
  if (hasCentre()) update({ x, y });
  else update({ angle: (Math.round(turn + drag.offset) + 720) % 360 });
});

for (const type of ["pointerup", "pointercancel"]) stage.addEventListener(type, () => (drag = null));

// ── Keeping it ──────────────────────────────────────────────────────────────

function saveLink() {
  clearTimeout(linkTimer);
  history.replaceState(null, "", toHash(mix) || location.pathname + location.search);
}

$("link").addEventListener("click", async () => {
  saveLink();
  try {
    await navigator.clipboard.writeText(location.href);
    toast("link copied!");
  } catch {
    toast("couldn't copy, sorry: the link is in the address bar", "danger");
  }
});

$("download").addEventListener("click", async () => {
  // As it was when you pressed the button, once its flags have loaded
  const wanted = mix;
  let loaded;
  try {
    loaded = await Promise.all(wanted.flags.map(loadPicture));
  } catch {
    toast("couldn't load all the flags, sorry: try it again", "danger");
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 3000;
  canvas.height = 1800;
  drawMix(canvas, loaded, wanted);
  const name = wanted.flags.length > 4 ? "personal" : wanted.flags.join("-");
  canvas.toBlob((blob) => {
    if (!blob) {
      toast("couldn't make the picture, sorry", "danger");
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${name}-pride-flag.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    toast("here's your flag, wear it proudly!");
  }, "image/png");
});

/** Shows a short message in the corner for a few seconds */
function toast(message, type = "success") {
  const item = document.createElement("div");
  item.className = `klods-toast klods-toast--${type}`;
  item.innerHTML = '<div class="klods-toast__body"></div>';
  item.firstChild.textContent = message;
  toasts.append(item);
  setTimeout(() => item.remove(), 3000);
}

// Here from the start, so that screen readers notice what's added
const toasts = document.createElement("div");
toasts.className = "klods-toast-region";
toasts.setAttribute("role", "status");
document.body.append(toasts);

// ── Go! ─────────────────────────────────────────────────────────────────────

function openLink() {
  const linked = fromHash(location.hash);
  if (!linked) return false;
  update(linked, { link: false });
  return true;
}

window.addEventListener("hashchange", openLink);
// Something to play with when you arrive
if (!openLink()) {
  update({ ...randomLook(), flags: randomFlags() }, { link: false });
}
