// Reads PNG and JPEG, writes PNG, and draws on pictures. Only Node's own zlib plus a small
// vendored JPEG reader, so there is nothing to install.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
const require = createRequire(import.meta.url);

/** RGB picture: {w, h, data: Uint8Array(w*h*3)} */
export class Picture {
  constructor(w, h, data) { this.w = w; this.h = h; this.data = data || new Uint8Array(w * h * 3).fill(255); }
  crop(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(this.w, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) throw new Error('that crop lies outside the picture');
    const o = new Picture(x1 - x0, y1 - y0);
    for (let y = y0; y < y1; y++) o.data.set(this.data.subarray((y * this.w + x0) * 3, (y * this.w + x1) * 3), (y - y0) * o.w * 3);
    return o;
  }
  resize(w, h) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const o = new Picture(w, h), fx = this.w / w, fy = this.h / h, D = this.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      if (fx <= 1 && fy <= 1) { // enlarging: bilinear
        const sx = Math.max(0, Math.min(this.w - 1.001, (x + 0.5) * fx - 0.5)), sy = Math.max(0, Math.min(this.h - 1.001, (y + 0.5) * fy - 0.5));
        const i = Math.floor(sx), j = Math.floor(sy), u = sx - i, v = sy - j;
        for (const [a, c, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
          const p = (Math.min(this.h - 1, j + c) * this.w + Math.min(this.w - 1, i + a)) * 3; r += D[p] * k; g += D[p + 1] * k; b += D[p + 2] * k;
        }
        n = 1;
      } else {
        const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx)), y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
        for (let j = y0; j < y1 && j < this.h; j++) for (let i = x0; i < x1 && i < this.w; i++) { const p = (j * this.w + i) * 3; r += D[p]; g += D[p + 1]; b += D[p + 2]; n++; }
      }
      const q = (y * w + x) * 3; o.data[q] = r / n; o.data[q + 1] = g / n; o.data[q + 2] = b / n;
    }
    return o;
  }
  fade(k, to = 255) { for (let i = 0; i < this.data.length; i++) this.data[i] = this.data[i] * (1 - k) + to * k; return this; }
  px(x, y, c, a = 1) {
    x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const q = (y * this.w + x) * 3; for (let i = 0; i < 3; i++) this.data[q + i] = this.data[q + i] * (1 - a) + c[i] * a;
  }
  line(a, b, c, width = 1, alpha = 1, dash = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = width / 2 + 0.5, dx = (b[0] - a[0]) / (L || 1), dy = (b[1] - a[1]) / (L || 1);
    const x0 = Math.floor(Math.min(a[0], b[0]) - r), x1 = Math.ceil(Math.max(a[0], b[0]) + r), y0 = Math.floor(Math.min(a[1], b[1]) - r), y1 = Math.ceil(Math.max(a[1], b[1]) + r);
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) {
      const t = (x - a[0]) * dx + (y - a[1]) * dy, s = Math.max(0, Math.min(L, t));
      if (dash && Math.floor(s / dash) % 2) continue;
      const d = Math.hypot(x - a[0] - dx * s, y - a[1] - dy * s), k = Math.min(1, r - d); if (k > 0) this.px(x, y, c, k * alpha);
    }
  }
  poly(P, c, width = 1, alpha = 1, dash = 0) { for (let i = 0; i < P.length; i++) this.line(P[i], P[(i + 1) % P.length], c, width, alpha, dash); }
  fill(P, c, alpha = 1) {
    const ys = P.map((p) => p[1]);
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(this.h - 1, Math.max(...ys)); y++) {
      const X = [];
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] > y) !== (b[1] > y)) X.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); }
      X.sort((p, q) => p - q);
      for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.ceil(X[i]); x <= X[i + 1]; x++) this.px(x, y, c, alpha);
    }
  }
  arc(c, r, a0, a1, col, width = 1) {
    const n = Math.max(4, Math.ceil((Math.abs(a1 - a0) * r) / 4)); let p = null;
    for (let i = 0; i <= n; i++) { const t = a0 + ((a1 - a0) * i) / n, q = [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r]; if (p) this.line(p, q, col, width); p = q; }
  }
  text(x, y, s, c = [0, 0, 0], size = 2, back = [255, 255, 255], centre = false) {
    s = plain(String(s)); const w = s.length * 6 * size, h = 7 * size; if (centre) { x -= w / 2; y -= h / 2; }
    x = Math.round(Math.max(1, Math.min(this.w - w - 1, x))); y = Math.round(Math.max(1, Math.min(this.h - h - 1, y)));
    if (back) for (let j = -size; j < h + size; j++) for (let i = -size; i < w; i++) this.px(x + i, y + j, back, 0.82);
    for (let k = 0; k < s.length; k++) {
      const g = GLYPH[s[k]] || GLYPH['?'];
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q] === '#') for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) this.px(x + (k * 6 + q) * size + i, y + r * size + j, c);
    }
  }
}
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

const FONT = `A.###.#...##...#######...##...##...#|B####.#...##...#####.#...##...#####.|C.###.#...##....#....#....#...#.###.|D####.#...##...##...##...##...#####.|E######....#....####.#....#....#####|F######....#....####.#....#....#....|G.###.#...##....#.####...##...#.####|H#...##...##...#######...##...##...#|I.###...#....#....#....#....#...###.|J..###...#....#....#....#.#..#..##..|K#...##..#.#.#..##...#.#..#..#.#...#|L#....#....#....#....#....#....#####|M#...###.###.#.##.#.##...##...##...#|N#...###..##.#.##..###...##...##...#|O.###.#...##...##...##...##...#.###.|P####.#...##...#####.#....#....#....|Q.###.#...##...##...##.#.##..#..##.#|R####.#...##...#####.#.#..#..#.#...#|S.#####....#.....###.....#....#####.|T#####..#....#....#....#....#....#..|U#...##...##...##...##...##...#.###.|V#...##...##...##...##...#.#.#...#..|W#...##...##...##.#.##.#.##.#.#.#.#.|X#...##...#.#.#...#...#.#.#...##...#|Y#...##...#.#.#...#....#....#....#..|Z#####....#...#...#...#...#....#####|0.###.#...##..###.#.###..##...#.###.|1..#...##....#....#....#....#...###.|2.###.#...#....#...#...#...#...#####|3#####...#...#.....#.....##...#.###.|4...#...##..#.#.#..#.#####...#....#.|5######....####.....#....##...#.###.|6..##..#...#....####.#...##...#.###.|7#####....#...#...#...#....#....#...|8.###.#...##...#.###.#...##...#.###.|9.###.#...##...#.####....#...#..##..|..........................##...##..|,.....................##....#...#...|:......##...##........##...##........|-...............#####...............|+.......#....#..#####..#....#.......|/.........#...#...#...#...#.........|'.##....#...#.......................|"#.#..#.#..#.#......................|(...#...#...#....#....#.....#.....#.|).#.....#.....#....#....#...#...#...|%##...##..#...#...#...#...#..##...##|=..........#####.....#####..........|#.#.#..#.#.#####.#.#.#####.#.#..#.#.|?.###.#...#....#...#...#.........#..|!..#....#....#....#....#.........#..|_..............................#####|>#.....#.....#.....#...#...#...#....|<...#...#...#...#.....#.....#.....#.|*.......#..#.#.#.###.#.#.#..#.......|~............#..#.#.##...#..........`;
const GLYPH = { ' ': Array(7).fill('.....') };
for (const g of FONT.split('|')) { const b = g.slice(1).padEnd(35, '.'); GLYPH[g[0]] = Array.from({ length: 7 }, (_, i) => b.slice(i * 5, i * 5 + 5)); }

export function readPicture(file) {
  if (!fs.existsSync(file)) throw new Error(`picture not found: ${file}`);
  const b = fs.readFileSync(file);
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return decodePNG(b);
  if (b[0] === 0xff && b[1] === 0xd8) {
    const decode = require('../../assets/vendor/jpeg-decoder.cjs');
    const j = decode(b, { useTArray: true, formatAsRGBA: false, maxMemoryUsageInMB: 2048, maxResolutionInMP: 200 });
    return new Picture(j.width, j.height, j.data);
  }
  throw new Error(`${path.basename(file)} is not a PNG or JPEG. Run "import" on it first, or save a screenshot of the plan as PNG.`);
}

/** Turns a PDF, WebP, HEIC, TIFF or SVG into PNG with whatever this computer already has. */
export function importPicture(src, out, page = 1) {
  const pdf = /\.pdf$/i.test(src), tries = [];
  const stem = out.replace(/\.png$/i, '');
  if (pdf) {
    tries.push(['pdftoppm', ['-png', '-r', '200', '-f', page, '-l', page, '-singlefile', src, stem]]);
    tries.push(['mutool', ['draw', '-r', '200', '-o', out, src, page]]);
    const py = "import sys\ntry:\n import pymupdf as f\nexcept ImportError:\n import fitz as f\nf.open(sys.argv[1])[int(sys.argv[3])-1].get_pixmap(dpi=200).save(sys.argv[2])";
    tries.push(['python3', ['-c', py, src, out, page]], ['python', ['-c', py, src, out, page]]);
  }
  if (os.platform() === 'darwin' && (!pdf || +page === 1)) tries.push(['sips', ['-s', 'format', 'png', ...(pdf ? ['-Z', '2400'] : []), src, '--out', out]]);
  tries.push(['magick', [...(pdf ? ['-density', '200'] : []), pdf ? `${src}[${page - 1}]` : src, '-background', 'white', '-flatten', out]]);
  if (!pdf) tries.push(['ffmpeg', ['-loglevel', 'error', '-y', '-i', src, '-frames:v', '1', out]]);
  for (const [cmd, args] of tries) {
    const r = spawnSync(cmd, args.map(String), { stdio: 'ignore', timeout: 90000 });
    if (r.status === 0 && fs.existsSync(out)) return cmd;
  }
  return null;
}

export function decodePNG(b) {
  let p = 8, w, h, depth, type, inter, pal, trns; const idat = [];
  while (p < b.length) {
    const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); p += 12 + n;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12]; }
    else if (t === 'PLTE') pal = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break;
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = zlib.inflateSync(Buffer.concat(idat)), out = new Picture(w, h), bpp = Math.max(1, (ch * depth) >> 3);
  let o = 0;
  const pass = (x0, y0, sx, sy) => {
    const pw = Math.ceil((w - x0) / sx), ph = Math.ceil((h - y0) / sy); if (pw <= 0 || ph <= 0) return;
    const stride = Math.ceil((pw * ch * depth) / 8); let prev = new Uint8Array(stride);
    for (let y = 0; y < ph; y++) {
      const f = raw[o++], row = new Uint8Array(raw.subarray(o, o + stride)); o += stride;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? row[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
        if (f === 1) row[i] += a; else if (f === 2) row[i] += u; else if (f === 3) row[i] += (a + u) >> 1;
        else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); row[i] += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      }
      prev = row;
      const get = (k) => depth === 8 ? row[k] : depth === 16 ? row[k * 2] : (row[(k * depth) >> 3] >> (8 - depth - ((k * depth) & 7))) & ((1 << depth) - 1);
      const mx = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
      for (let x = 0; x < pw; x++) {
        let r, g, bl, al = 255;
        if (type === 3) { const k = get(x); r = pal[k * 3]; g = pal[k * 3 + 1]; bl = pal[k * 3 + 2]; if (trns && k < trns.length) al = trns[k]; }
        else if (ch < 3) { r = g = bl = get(x * ch) * mx; if (ch === 2) al = get(x * 2 + 1); }
        else { r = get(x * ch); g = get(x * ch + 1); bl = get(x * ch + 2); if (ch === 4) al = get(x * ch + 3); }
        const q = ((y0 + y * sy) * w + x0 + x * sx) * 3, k = al / 255;
        out.data[q] = r * k + 255 * (1 - k); out.data[q + 1] = g * k + 255 * (1 - k); out.data[q + 2] = bl * k + 255 * (1 - k);
      }
    }
  };
  if (inter) for (const a of [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]) pass(...a); else pass(0, 0, 1, 1);
  return out;
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
export function encodePNG(pic) {
  const { w, h, data } = pic, raw = Buffer.alloc(h * (w * 3 + 1)), stride = w * 3, cand = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const row = data.subarray(y * stride, (y + 1) * stride), up = y ? data.subarray((y - 1) * stride, y * stride) : null, at = y * (stride + 1);
    let best = Infinity;
    for (const f of [0, 1, 2, 4]) {
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const a = i > 2 ? row[i - 3] : 0, u = up ? up[i] : 0, c = up && i > 2 ? up[i - 3] : 0; let v = row[i];
        if (f === 1) v -= a; else if (f === 2) v -= u; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v -= pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
        v &= 255; cand[i] = v; sum += v < 128 ? v : 256 - v;
      }
      if (sum < best) { best = sum; raw[at] = f; raw.set(cand, at + 1); }
    }
  }
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export const writePicture = (file, pic) => fs.writeFileSync(file, encodePNG(pic));
