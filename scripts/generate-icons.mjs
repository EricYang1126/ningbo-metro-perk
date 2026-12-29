import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function blend(rgba, idx, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  const inv = 1 - alpha;
  rgba[idx] = Math.round(rgba[idx] * inv + r * alpha);
  rgba[idx + 1] = Math.round(rgba[idx + 1] * inv + g * alpha);
  rgba[idx + 2] = Math.round(rgba[idx + 2] * inv + b * alpha);
  rgba[idx + 3] = Math.round(Math.min(255, rgba[idx + 3] + alpha * (255 - rgba[idx + 3])));
}

function roundedRectDist(x, y, rx, ry, rw, rh, rad) {
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;
  const dx = Math.abs(x - cx) - (rw / 2 - rad);
  const dy = Math.abs(y - cy) - (rh / 2 - rad);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - rad;
}

function drawIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size / 512;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / s;
      const ny = y / s;

      // Background rounded rect (or full bleed for apple-touch / maskable)
      const bgDist = maskable ? -1 : roundedRectDist(nx, ny, 0, 0, 512, 512, 108);
      if (bgDist <= 1) {
        const t = (nx + ny) / 1024;
        const br = Math.round(10 + (7 - 10) * t);
        const bg = Math.round(102 + (75 - 102) * t);
        const bb = Math.round(194 + (143 - 194) * t);
        const alpha = bgDist <= 0 ? 1 : Math.max(0, 1 - bgDist);
        rgba[idx] = br;
        rgba[idx + 1] = bg;
        rgba[idx + 2] = bb;
        rgba[idx + 3] = Math.round(alpha * 255);
      }

      // Metro body
      const bodyDist = roundedRectDist(nx, ny, 136, 98, 240, 254, 54);
      if (bodyDist <= 1) {
        blend(rgba, idx, 255, 255, 255, bodyDist <= 0 ? 1 : 1 - bodyDist);
      }

      // Top bar
      const topDist = roundedRectDist(nx, ny, 196, 112, 120, 12, 6);
      if (topDist <= 1) {
        blend(rgba, idx, 203, 213, 225, topDist <= 0 ? 1 : 1 - topDist);
      }

      // Windshield
      const winDist = roundedRectDist(nx, ny, 166, 136, 180, 100, 20);
      if (winDist <= 1) {
        blend(rgba, idx, 10, 102, 194, winDist <= 0 ? 1 : 1 - winDist);
      }

      // Green stripe
      const stripeDist = roundedRectDist(nx, ny, 176, 254, 160, 12, 6);
      if (stripeDist <= 1) {
        blend(rgba, idx, 5, 150, 105, stripeDist <= 0 ? 1 : 1 - stripeDist);
      }

      // Headlights
      for (const hx of [192, 320]) {
        const d = Math.hypot(nx - hx, ny - 298) - 20;
        if (d <= 1) {
          blend(rgba, idx, 5, 150, 105, d <= 0 ? 1 : 1 - d);
        }
      }

      // Rails
      if (ny >= 358 && ny <= 424) {
        const p = (ny - 358) / (424 - 358);
        const l1 = 180 - 52 * p;
        const l2 = 216 - 44 * p;
        const r1 = 296 + 44 * p;
        const r2 = 332 + 52 * p;
        if ((nx >= l1 && nx <= l2) || (nx >= r1 && nx <= r2)) {
          blend(rgba, idx, 226, 232, 240, 1);
        }
      }

      // Amber perk coin badge
      const coinDist = Math.hypot(nx - 376, ny - 130) - 64;
      if (coinDist <= 1) {
        if (coinDist > -12) {
          blend(rgba, idx, 255, 255, 255, coinDist <= 0 ? 1 : 1 - coinDist);
        } else {
          blend(rgba, idx, 245, 158, 11, 1);
        }
      }

      // Simple crisp Yen mark inside coin
      const inHoriz1 = ny >= 122 && ny <= 132 && nx >= 352 && nx <= 400;
      const inHoriz2 = ny >= 140 && ny <= 150 && nx >= 352 && nx <= 400;
      const inStem = nx >= 371 && nx <= 381 && ny >= 122 && ny <= 166;
      const dLeft =
        ny >= 96 && ny <= 128 && Math.abs((nx - 356) - (ny - 96) * 0.62) <= 5.5;
      const dRight =
        ny >= 96 && ny <= 128 && Math.abs((396 - nx) - (ny - 96) * 0.62) <= 5.5;
      if (inHoriz1 || inHoriz2 || inStem || dLeft || dRight) {
        blend(rgba, idx, 255, 255, 255, 1);
      }
    }
  }

  return encodePng(size, size, rgba);
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512, false));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180, true));
console.log('Icons generated in public/icons/');
