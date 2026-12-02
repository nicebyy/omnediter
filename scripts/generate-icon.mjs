import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 256;
const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
  const rowStart = y * (SIZE * 4 + 1);
  const idx = rowStart + 1 + x * 4;
  raw[idx] = r;
  raw[idx + 1] = g;
  raw[idx + 2] = b;
  raw[idx + 3] = a;
}

// Draw clean minimalist cyberpunk document icon
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0; // PNG filter type 0
  for (let x = 0; x < SIZE; x++) {
    // Rounded outer square check
    const margin = 14;
    const radius = 40;
    const inBox =
      x >= margin &&
      x < SIZE - margin &&
      y >= margin &&
      y < SIZE - margin;
    if (!inBox) {
      setPixel(x, y, 0, 0, 0, 0);
      continue;
    }

    const dx = Math.max(margin + radius - x, 0, x - (SIZE - margin - 1 - radius));
    const dy = Math.max(margin + radius - y, 0, y - (SIZE - margin - 1 - radius));
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      setPixel(x, y, 0, 0, 0, 0);
      continue;
    }

    // Neon cyan border
    if (
      dist > radius - 6 ||
      x < margin + 6 ||
      x >= SIZE - margin - 6 ||
      y < margin + 6 ||
      y >= SIZE - margin - 6
    ) {
      if (dx > 0 || dy > 0 || x < margin + 6 || x >= SIZE - margin - 6 || y < margin + 6 || y >= SIZE - margin - 6) {
        setPixel(x, y, 0, 243, 255, 255);
        continue;
      }
    }

    // Dark netrunner background
    setPixel(x, y, 8, 12, 24, 255);
  }
}

// Draw document outline & neon lines
const drawRect = (x0, y0, x1, y1, r, g, b) => {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPixel(x, y, r, g, b, 255);
    }
  }
};

// Document frame (neon pink top/left/right/bottom)
drawRect(64, 52, 160, 60, 255, 0, 127);
drawRect(64, 196, 192, 204, 0, 243, 255);
drawRect(64, 52, 72, 204, 0, 243, 255);
drawRect(184, 84, 192, 204, 255, 0, 127);
// Fold corner
drawRect(156, 52, 164, 92, 255, 0, 127);
drawRect(156, 84, 192, 92, 255, 0, 127);

// Three clean text bars
drawRect(90, 114, 166, 124, 0, 243, 255);
drawRect(90, 142, 154, 152, 0, 200, 220);
drawRect(90, 170, 134, 180, 255, 0, 127);

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const idat = zlib.deflateSync(raw);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  makeChunk('IHDR', ihdr),
  makeChunk('IDAT', idat),
  makeChunk('IEND', Buffer.alloc(0)),
]);

const assetsDir = path.resolve('assets');
fs.mkdirSync(assetsDir, { recursive: true });
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png);

// Wrap PNG inside a valid single-image Windows ICO container
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);

const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0; // 256px
icoEntry[1] = 0; // 256px
icoEntry[2] = 0;
icoEntry[3] = 0;
icoEntry.writeUInt16LE(1, 4);
icoEntry.writeUInt16LE(32, 6);
icoEntry.writeUInt32LE(png.length, 8);
icoEntry.writeUInt32LE(22, 12);

fs.writeFileSync(path.join(assetsDir, 'icon.ico'), Buffer.concat([icoHeader, icoEntry, png]));
console.log('Generated assets/icon.png and assets/icon.ico');
