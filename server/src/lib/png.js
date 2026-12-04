// Sinh ảnh PNG đơn giản, không cần thư viện ngoài.
// Chỉ dùng để tạo hình minh hoạ cho dữ liệu mẫu (npm run seed).
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

const hexToRgb = (hex) => {
  const h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

/**
 * Ảnh nền chuyển sắc chéo giữa hai màu, có vài vệt sáng mờ cho đỡ phẳng.
 * @param {number} w chiều ngang
 * @param {number} h chiều dọc
 * @param {string} hex1 màu góc trên trái
 * @param {string} hex2 màu góc dưới phải
 * @param {string} hexAccent màu các vệt sáng
 * @param {number} seed số để các ảnh khác nhau một chút
 */
export function gradientPng(w, h, hex1, hex2, hexAccent, seed = 1) {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  const [ra, ga, ba] = hexToRgb(hexAccent);

  let s = (seed * 2654435761) >>> 0;
  const rnd = () => {
    s = (s * 1103515245 + 12345) >>> 0;
    return s / 4294967296;
  };
  const blobs = Array.from({ length: 3 }, () => ({
    cx: rnd() * w,
    cy: rnd() * h,
    r: (0.18 + rnd() * 0.3) * w,
    a: 0.06 + rnd() * 0.1,
  }));

  const raw = Buffer.alloc(h * (1 + w * 3));
  let p = 0;
  for (let y = 0; y < h; y++) {
    raw[p++] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const t = (x / w + y / h) / 2;
      let r = r1 + (r2 - r1) * t;
      let g = g1 + (g2 - g1) * t;
      let b = b1 + (b2 - b1) * t;
      for (const o of blobs) {
        const d = Math.hypot(x - o.cx, y - o.cy) / o.r;
        if (d < 1) {
          const k = (1 - d) * (1 - d) * o.a;
          r += (ra - r) * k;
          g += (ga - g) * k;
          b += (ba - b) * k;
        }
      }
      raw[p++] = Math.max(0, Math.min(255, Math.round(r)));
      raw[p++] = Math.max(0, Math.min(255, Math.round(g)));
      raw[p++] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
