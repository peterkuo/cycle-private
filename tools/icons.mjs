// Original minimalist crescent & droplet icon for Cycle Private.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpColor(a, b, t) {
  t = clamp(t);
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

function mixOver(dst, src, alpha) {
  alpha = clamp(alpha);
  return [
    dst[0] * (1 - alpha) + src[0] * alpha,
    dst[1] * (1 - alpha) + src[1] * alpha,
    dst[2] * (1 - alpha) + src[2] * alpha
  ];
}

mkdirSync('icons', { recursive: true });

const bgTop = [250, 241, 239];    // #faf1ef
const bgBot = [240, 221, 220];    // #f0dddc
const ringCol = [184, 93, 107];   // #b85d6b dusty rose
const sageCol = [125, 163, 139];  // #7da38b soft sage dot (ovulation/fertile hint)
const creamCol = [255, 250, 248]; // #fffaf8
const goldCol = [194, 140, 62];   // #c28c3e warm amber dot

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1.6 / n;

  for (let y = 0; y < n; y++) {
    const row = y * (n * 3 + 1);
    data[row] = 0;
    const ny = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      // Soft diagonal warm blush gradient background
      const grad = clamp(ny * 0.72 + nx * 0.28);
      let col = lerpColor(bgTop, bgBot, grad);

      // Gentle radial glow behind the emblem
      const dGlow = Math.hypot(nx - 0.5, ny - 0.5);
      col = mixOver(col, creamCol, clamp(1 - dGlow / 0.44) * 0.55);

      // Main dusty-rose cycle ring (centered open ring)
      const cx = nx - 0.5;
      const cy = ny - 0.5;
      const dist = Math.hypot(cx, cy);
      const outerRingR = 0.295;
      const ringHalf = 0.046;
      const ringAlpha = clamp((ringHalf - Math.abs(dist - outerRingR)) / aa + 0.5);

      // Soft gap at upper-right to evoke a living cycle
      const angle = Math.atan2(cy, cx); // -pi..pi
      const inGap = angle > -0.88 && angle < -0.26;
      if (!inGap) {
        col = mixOver(col, ringCol, ringAlpha);
      } else {
        // Rounded ring cap hints
        const a1 = -0.88, a2 = -0.26;
        const dCap = Math.min(
          Math.hypot(cx - Math.cos(a1) * outerRingR, cy - Math.sin(a1) * outerRingR),
          Math.hypot(cx - Math.cos(a2) * outerRingR, cy - Math.sin(a2) * outerRingR)
        );
        col = mixOver(col, ringCol, clamp((ringHalf - dCap) / aa + 0.5));
      }

      // Soft sage bead nestled in the gap (fertile window harmony)
      const gapMid = -0.57;
      const gx = Math.cos(gapMid) * outerRingR;
      const gy = Math.sin(gapMid) * outerRingR;
      const dBead = Math.hypot(cx - gx, cy - gy);
      col = mixOver(col, sageCol, clamp((0.040 - dBead) / aa + 0.5));

      // Delicate inner smooth crescent (calm private moon) + subtle tiny droplet dot
      const moonOuter = Math.hypot(cx - 0.012, cy) - 0.118;
      const moonCut = Math.hypot(cx - 0.058, cy + 0.018) - 0.098;
      const moonVal = Math.max(moonOuter, -moonCut);
      const moonAlpha = clamp(-moonVal / aa + 0.5);
      const moonTint = lerpColor(ringCol, [208, 122, 134], clamp(0.45 - cy * 2.2));
      col = mixOver(col, moonTint, moonAlpha * 0.94);

      // Tiny companion pearl dot tucked inside the crescent
      const dPearl = Math.hypot(cx - 0.036, cy + 0.012);
      col = mixOver(col, goldCol, clamp((0.026 - dPearl) / aa + 0.5) * 0.95);

      const off = row + 1 + x * 3;
      data[off] = Math.round(clamp(col[0], 0, 255));
      data[off + 1] = Math.round(clamp(col[1], 0, 255));
      data[off + 2] = Math.round(clamp(col[2], 0, 255));
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons: app-180.png, app-192.png, app-512.png');
