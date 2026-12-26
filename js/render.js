// Draws a mix of flags on a canvas: the big flag, the little previews and the
// download all come from here, so they always match.
//
// A mix is { mode, cut, angle, soft, fit, x, y, blend }; see mix.js.

const TAU = Math.PI * 2;

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Kept between drawings, as dragging draws many times a second
const layer = makeCanvas(1, 1);
const layerContext = layer.getContext("2d");

/** Draws the pictures, mixed, over the whole canvas */
export function drawMix(canvas, pictures, mix) {
  const context = canvas.getContext("2d");
  context.globalCompositeOperation = "source-over";
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!pictures.length) return;

  if (mix.mode === "blend") drawBlend(context, pictures, mix.blend);
  else if (pictures.length === 1) context.drawImage(pictures[0], 0, 0, canvas.width, canvas.height);
  else drawSplit(context, pictures, mix);

  context.globalCompositeOperation = "source-over";
}

/** Lays the flags over each other, the first at the bottom */
function drawBlend(context, pictures, blend) {
  const { width, height } = context.canvas;
  pictures.forEach((picture, i) => {
    context.globalCompositeOperation = i ? blend : "source-over";
    context.drawImage(picture, 0, 0, width, height);
  });
}

/** Gives each flag its own piece */
function drawSplit(context, pictures, mix) {
  const { width, height } = context.canvas;
  const { owner, other, share, boxes } = splitUp(width, height, pictures.length, mix);

  layer.width = width;
  layer.height = height;
  const mask = layerContext.createImageData(width, height);

  // How much of each flag there is at any pixel adds up to one, so adding the
  // layers together leaves no seams, however soft the edges are
  context.globalCompositeOperation = "lighter";
  pictures.forEach((picture, i) => {
    const box = boxes[i];
    if (box.right < box.left) return;
    for (let p = 0; p < owner.length; p++) {
      mask.data[p * 4 + 3] = owner[p] === i ? share[p] : other[p] === i ? 255 - share[p] : 0;
    }
    layerContext.globalCompositeOperation = "source-over";
    layerContext.putImageData(mask, 0, 0);
    layerContext.globalCompositeOperation = "source-in";
    if (mix.fit) {
      layerContext.drawImage(picture, box.left, box.top, box.right - box.left + 1, box.bottom - box.top + 1);
    } else {
      layerContext.drawImage(picture, 0, 0, width, height);
    }
    context.drawImage(layer, 0, 0);
  });
}

/**
 * Works out whose piece every pixel is in. On an edge between two pieces, it's
 * shared: `share` (0 to 255) is the owner's, and `other` has the rest.
 * `boxes` are the smallest rectangles around each piece.
 */
function splitUp(width, height, count, mix) {
  const owner = new Uint8Array(width * height);
  const other = new Uint8Array(width * height);
  const share = new Uint8Array(width * height);
  const boxes = Array.from({ length: count }, () => ({ left: width, top: height, right: -1, bottom: -1 }));
  const place = cuts[mix.cut](width, height, count, mix);
  const around = mix.cut === "pie";
  const softness = mix.soft / 100;

  const grow = (box, x, y) => {
    if (x < box.left) box.left = x;
    if (x > box.right) box.right = x;
    if (y < box.top) box.top = y;
    if (y > box.bottom) box.bottom = y;
  };

  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      // Where the pixel is, from 0 (start of the first piece) to count (end
      // of the last), and how far that moves in one pixel, to smooth the edge
      place(x + 0.5, y + 0.5);
      const at = Math.min(Math.max(place.at, 0), count - 1e-6);
      const edge = Math.min(Math.max(softness, place.step * 1.2), 1);
      const i = Math.floor(at);
      const into = at - i;

      let mine = 1;
      let neighbour = i;
      if (into < edge / 2 && (i > 0 || around)) {
        mine = 0.5 + into / edge;
        neighbour = (i - 1 + count) % count;
      } else if (into > 1 - edge / 2 && (i < count - 1 || around)) {
        mine = 0.5 + (1 - into) / edge;
        neighbour = (i + 1) % count;
      }

      owner[p] = i;
      other[p] = neighbour;
      share[p] = Math.round(mine * 255);
      grow(boxes[i], x, y);
      if (neighbour !== i) grow(boxes[neighbour], x, y);
    }
  }
  return { owner, other, share, boxes };
}

/** Straight cuts at any angle, which `bend` can make wavy */
function lines(bend, steepness) {
  return (width, height, count, { angle }) => {
    const turn = (angle / 360) * TAU;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const length = width * Math.abs(cos) + height * Math.abs(sin);
    const wavelength = height / 3;
    const size = Math.min(0.2, (height * 0.09 * count) / length);
    const step = Math.hypot(count / length, (size * steepness) / wavelength);

    const place = (x, y) => {
      const across = (x - width / 2) * cos + (y - height / 2) * sin;
      const along = (y - height / 2) * cos - (x - width / 2) * sin;
      place.at = (across / length + 0.5) * count + size * bend(along / wavelength);
      place.step = step;
    };
    return place;
  };
}

const cuts = {
  straight: lines(() => 0, 0),
  wave: lines((t) => Math.sin(t * TAU), TAU),
  zigzag: lines((t) => 4 * Math.abs(t - Math.floor(t + 0.5)) - 1, 4),

  rings(width, height, count, mix) {
    const cx = mix.x * width;
    const cy = mix.y * height;
    // Not quite to the furthest corner, or the last piece would be slivers
    const reach = 0.85 * Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
    const place = (x, y) => {
      place.at = (Math.hypot(x - cx, y - cy) / reach) * count;
      place.step = count / reach;
    };
    return place;
  },

  pie(width, height, count, mix) {
    const cx = mix.x * width;
    const cy = mix.y * height;
    const start = mix.angle / 360;
    const place = (x, y) => {
      const turn = Math.atan2(y - cy, x - cx) / TAU - start;
      place.at = (turn - Math.floor(turn)) * count;
      place.step = count / (TAU * Math.max(Math.hypot(x - cx, y - cy), 0.5));
    };
    return place;
  },
};

/** How big a flying flag is, next to a flat one: the rest is room to wave in */
export const FLYING_SIZE = 0.86;

/** Draws a finished flag as if it's flying from a pole on its left */
export function drawFlying(canvas, flag, seconds) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const flagWidth = Math.round(width * FLYING_SIZE);
  const flagHeight = height * FLYING_SIZE;
  const left = Math.round((width - flagWidth) / 2);
  const room = (height - flagHeight) / 2;
  const strip = 4;
  context.clearRect(0, 0, width, height);
  for (let x = 0; x < flagWidth; x += strip) {
    const across = Math.min(strip, flagWidth - x);
    const along = x / flagWidth;
    const phase = along * TAU * 1.4 - seconds * 3.5;
    // It's held still at the pole, and moves most at the other end
    const loose = Math.min(1, along * 1.6);
    const y = room + Math.sin(phase) * room * loose;
    const from = along * flag.width;
    context.drawImage(flag, from, 0, (across / flagWidth) * flag.width, flag.height, left + x, y, across, flagHeight);
    const light = Math.cos(phase) * loose;
    context.fillStyle = light > 0 ? `rgb(255 255 255 / ${light * 0.18})` : `rgb(0 0 0 / ${-light * 0.22})`;
    context.fillRect(left + x, y, across, flagHeight);
  }
}
