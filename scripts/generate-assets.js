const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const ICONS_DIR = path.join(ROOT, "public", "icons");
const SOUNDS_DIR = path.join(ROOT, "public", "sounds");
const IMAGES_DIR = path.join(ROOT, "public", "images");

for (const dir of [ICONS_DIR, SOUNDS_DIR, IMAGES_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------- Pure Node PNG Generator (CRC32 + Zlib) ----------
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const pad = maskable ? size * 0.18 : size * 0.08;
  const boardSize = size - pad * 2;
  const half = boardSize / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Deep royal indigo radial gradient background
      const dx = (x - cx) / (size * 0.7);
      const dy = (y - cy) / (size * 0.7);
      const dist = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      let r = Math.round(28 * (1 - dist) + 7 * dist);
      let g = Math.round(42 * (1 - dist) + 11 * dist);
      let b = Math.round(98 * (1 - dist) + 26 * dist);
      let a = 255;

      // Rounded icon mask for non-maskable
      if (!maskable) {
        const rad = size * 0.22;
        const rx = Math.max(0, Math.abs(x - cx) - (size / 2 - rad));
        const ry = Math.max(0, Math.abs(y - cy) - (size / 2 - rad));
        if (rx * rx + ry * ry > rad * rad) {
          a = 0;
        }
      }

      // Gold border ring
      const bx = x - cx;
      const by = y - cy;
      if (Math.abs(bx) < half + size * 0.03 && Math.abs(by) < half + size * 0.03) {
        if (Math.abs(bx) >= half || Math.abs(by) >= half) {
          r = 240; g = 174; b = 44;
        } else {
          // 4 colorful Ludo quadrant tiles with center diamond
          const nx = bx / half; // -1..1
          const ny = by / half; // -1..1
          const manhattan = Math.abs(nx) + Math.abs(ny);
          if (manhattan < 0.42) {
            // Royal gold center crown emblem
            r = 248; g = 200; b = 86;
            if (manhattan < 0.18) {
              r = 255; g = 242; b = 185;
            }
          } else if (Math.abs(nx) < 0.14 || Math.abs(ny) < 0.14) {
            // Crisp ivory cross track
            r = 246; g = 244; b = 236;
          } else if (nx < 0 && ny < 0) {
            // Ruby Red
            r = 230; g = 57; b = 70;
          } else if (nx > 0 && ny < 0) {
            // Emerald Green
            r = 22; g = 163; b = 74;
          } else if (nx > 0 && ny > 0) {
            // Imperial Yellow
            r = 245; g = 158; b = 11;
          } else {
            // Sapphire Blue
            r = 37; g = 99; b = 235;
          }

          // White token circle inside each quadrant
          const qx = (Math.abs(nx) - 0.56);
          const qy = (Math.abs(ny) - 0.56);
          const qDist = Math.sqrt(qx * qx + qy * qy);
          if (qDist < 0.21) {
            r = 255; g = 255; b = 255;
            if (qDist < 0.11) {
              if (nx < 0 && ny < 0) { r = 210; g = 35; b = 50; }
              else if (nx > 0 && ny < 0) { r = 16; g = 135; b = 58; }
              else if (nx > 0 && ny > 0) { r = 218; g = 130; b = 8; }
              else { r = 29; g = 78; b = 216; }
            }
          }
        }
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(ICONS_DIR, "icon-192.png"), createIconPng(192, false));
fs.writeFileSync(path.join(ICONS_DIR, "icon-512.png"), createIconPng(512, false));
fs.writeFileSync(path.join(ICONS_DIR, "icon-maskable.png"), createIconPng(512, true));

const crownSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E2C63"/>
      <stop offset="100%" stop-color="#070B1A"/>
    </linearGradient>
    <linearGradient id="gold" x1="20" y1="24" x2="108" y2="104" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FDE08D"/>
      <stop offset="50%" stop-color="#F0AE2C"/>
      <stop offset="100%" stop-color="#C98614"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#bg)"/>
  <rect x="6" y="6" width="116" height="116" rx="24" stroke="url(#gold)" stroke-width="4" opacity="0.85"/>
  <path d="M24 88L18 42L44 60L64 28L84 60L110 42L104 88H24Z" fill="url(#gold)" stroke="#FFF4D2" stroke-width="3" stroke-linejoin="round"/>
  <rect x="24" y="92" width="80" height="10" rx="5" fill="url(#gold)"/>
  <circle cx="64" cy="24" r="6" fill="#E63946"/>
  <circle cx="18" cy="38" r="5" fill="#16A34A"/>
  <circle cx="110" cy="38" r="5" fill="#2563EB"/>
</svg>`;
fs.writeFileSync(path.join(ICONS_DIR, "crown.svg"), crownSvg);

// ---------- Pure Node PCM WAV Sound Synthesizer ----------
function writeWav(filePath, durationSec, sampleFn) {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const val = Math.max(-1, Math.min(1, sampleFn(t, durationSec, i)));
    buf.writeInt16LE(Math.round(val * 28000), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

// 1. Dice rattle sound (woody multi-tap percussive clicks)
writeWav(path.join(SOUNDS_DIR, "dice.wav"), 0.42, (t) => {
  const hits = [0.0, 0.06, 0.13, 0.21, 0.29, 0.36];
  let out = 0;
  for (let k = 0; k < hits.length; k++) {
    const dt = t - hits[k];
    if (dt >= 0 && dt < 0.055) {
      const env = Math.exp(-dt * 75);
      const freq = 340 + k * 55;
      const noise = Math.sin(dt * 12451 + k * 7) * 0.35;
      out += (Math.sin(2 * Math.PI * freq * dt) * 0.65 + noise) * env;
    }
  }
  return out * 0.7;
});

// 2. Token step hop sound (soft wooden pop)
writeWav(path.join(SOUNDS_DIR, "move.wav"), 0.11, (t) => {
  const env = Math.exp(-t * 36);
  const freq = 420 + t * 900;
  return Math.sin(2 * Math.PI * freq * t) * env * 0.75;
});

// 3. Token capture sound (dramatic descending punch + shimmer)
writeWav(path.join(SOUNDS_DIR, "capture.wav"), 0.36, (t) => {
  const env = Math.exp(-t * 8.5);
  const f1 = 560 - t * 880;
  const f2 = 280 - t * 320;
  return (Math.sin(2 * Math.PI * f1 * t) * 0.6 + Math.sin(2 * Math.PI * f2 * t) * 0.4) * env * 0.85;
});

// 4. Safe / Home chime (bright royal triad)
writeWav(path.join(SOUNDS_DIR, "safe.wav"), 0.32, (t) => {
  const env = Math.exp(-t * 9);
  return (
    (Math.sin(2 * Math.PI * 523.25 * t) * 0.4 +
      Math.sin(2 * Math.PI * 659.25 * t) * 0.35 +
      Math.sin(2 * Math.PI * 783.99 * t) * 0.35) *
    env *
    0.7
  );
});

// 5. Victory fanfare (royal ascending major arpeggio)
writeWav(path.join(SOUNDS_DIR, "win.wav"), 0.95, (t) => {
  const notes = [
    { start: 0.0, freq: 523.25 },
    { start: 0.14, freq: 659.25 },
    { start: 0.28, freq: 783.99 },
    { start: 0.44, freq: 1046.5 },
  ];
  let out = 0;
  for (const n of notes) {
    const dt = t - n.start;
    if (dt >= 0) {
      const env = Math.exp(-dt * 4.5);
      out += (Math.sin(2 * Math.PI * n.freq * dt) * 0.65 + Math.sin(2 * Math.PI * n.freq * 2 * dt) * 0.2) * env;
    }
  }
  return out * 0.55;
});

// 6. UI click sound
writeWav(path.join(SOUNDS_DIR, "click.wav"), 0.06, (t) => {
  const env = Math.exp(-t * 80);
  return Math.sin(2 * Math.PI * 680 * t) * env * 0.55;
});

console.log("Generated Ludo Royal icons and sound effects in public/icons and public/sounds.");
