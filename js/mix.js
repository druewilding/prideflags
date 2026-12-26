// What a mix is, how it's written in a link, and how to make one up.
import { flags } from "./flags.js";

// The angle that cuts a 5:3 flag exactly from corner to corner
const DIAGONAL = 59;

/** The ways to split. The straight ones are one cut at different angles. */
export const cutLooks = [
  { name: "side by side", set: { cut: "straight", angle: 0 } },
  { name: "stacked", set: { cut: "straight", angle: 90 } },
  { name: "diagonal ╱", set: { cut: "straight", angle: DIAGONAL } },
  { name: "diagonal ╲", set: { cut: "straight", angle: 360 - DIAGONAL } },
  { name: "wave", set: { cut: "wave" } },
  { name: "zigzag", set: { cut: "zigzag" } },
  { name: "rings", set: { cut: "rings" } },
  { name: "pie", set: { cut: "pie" } },
];

export const blendLooks = [
  "screen",
  "hard-light",
  "soft-light",
  "overlay",
  "lighten",
  "darken",
  "color",
  "hue",
  "saturation",
  "luminosity",
  "difference",
  "color-dodge",
  "color-burn",
  "multiply",
  "exclusion",
].map((blend) => ({ name: blend, set: { blend } }));

const cutNames = [...new Set(cutLooks.map((look) => look.set.cut))];
const blendNames = blendLooks.map((look) => look.name);

export const startingMix = {
  flags: [],
  mode: "split",
  cut: "straight",
  angle: DIAGONAL,
  soft: 0,
  fit: false,
  x: 0.5,
  y: 0.5,
  blend: "screen",
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** A new look, for whichever flags. Always a split: few flags blend well. */
export function randomLook() {
  const anyAngle = Math.floor(Math.random() * 360);
  const { cut, angle = pick([0, 90, DIAGONAL, 360 - DIAGONAL]) } = pick(cutLooks).set;
  return {
    mode: "split",
    cut,
    angle: Math.random() < 0.5 ? angle : anyAngle,
    soft: Math.random() < 0.5 ? 20 + Math.floor(Math.random() * 80) : 0,
    fit: Math.random() < 0.5,
    x: 0.5,
    y: 0.5,
  };
}

/** Two or three different flags */
export function randomFlags() {
  const chosen = new Set();
  const count = pick([2, 2, 3]);
  while (chosen.size < count) chosen.add(pick(flags).id);
  return [...chosen];
}

/** The part of a link after the #. Only says what matters to this mix. */
export function toHash(mix) {
  if (!mix.flags.length) return "";
  const parts = [`flags=${mix.flags.join(",")}`];
  if (mix.mode === "blend") {
    parts.push(`blend=${mix.blend}`);
  } else {
    parts.push(`split=${mix.cut}`);
    if (mix.cut !== "rings") parts.push(`angle=${mix.angle}`);
    if (mix.soft) parts.push(`soft=${mix.soft}`);
    if (mix.fit) parts.push("fit=1");
    if (["rings", "pie"].includes(mix.cut) && (mix.x !== 0.5 || mix.y !== 0.5)) {
      parts.push(`at=${Math.round(mix.x * 100)},${Math.round(mix.y * 100)}`);
    }
  }
  return `#${parts.join("&")}`;
}

/** Reads a link, leaving out anything in it that makes no sense */
export function fromHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const number = (text, max, fallback) => {
    const value = Number.parseInt(text, 10);
    return Number.isNaN(value) ? fallback : Math.min(Math.max(value, 0), max);
  };

  const known = new Set(flags.map((flag) => flag.id));
  const wanted = new Set((params.get("flags") || "").split(",").filter((id) => known.has(id)));
  if (!wanted.size) return null;

  const mix = { ...startingMix, flags: [...wanted] };
  if (blendNames.includes(params.get("blend"))) {
    mix.mode = "blend";
    mix.blend = params.get("blend");
  }
  if (cutNames.includes(params.get("split"))) mix.cut = params.get("split");
  mix.angle = number(params.get("angle"), 359, mix.angle);
  mix.soft = number(params.get("soft"), 100, 0);
  mix.fit = params.get("fit") === "1";
  const [x, y] = (params.get("at") || "").split(",");
  mix.x = number(x, 100, 50) / 100;
  mix.y = number(y, 100, 50) / 100;
  return mix;
}
