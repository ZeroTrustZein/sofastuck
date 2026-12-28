// Writes an MP4 file around finished H.264 frames, and reads one back to check it. Runs in the page and in Node.
const TICKS = 90000;
const text = new TextEncoder();
const join = (parts) => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const u8 = (...v) => Uint8Array.from(v), u16 = (...v) => u8(...v.flatMap((x) => [(x >> 8) & 255, x & 255])), u32 = (...v) => u8(...v.flatMap((x) => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]));
const box = (type, ...parts) => { const body = join(parts); return join([u32(body.length + 8), text.encode(type), body]); };
const full = (type, version, flags, ...parts) => box(type, u8(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** Numbers from ISO/IEC 23091-2, by the names WebCodecs uses. */
const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 }, TRANSFER = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, SPACE = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };

/**
 * samples: [{ data, key, at }] in the order they came from the encoder; `at` is the number of the picture it shows.
 * setup: the encoder's own description (the avcC record). The index goes in front, so the file starts to play while it loads.
 */
export function writeMp4({ width, height, fps, setup, samples, colour = null }) {
  if (!samples.length) throw new Error('there is no picture to save'); if (!samples[0].key) throw new Error('the clip does not start with a full picture');
  const step = TICKS / fps, n = samples.length, total = n * step, seconds = Math.round((n / fps) * 1000);
  // pictures that are stored before the one they are shown after need a shift
  const shift = Math.max(0, ...samples.map((s, i) => i - s.at)), moved = samples.some((s, i) => s.at !== i);
  const groups = []; for (let i = 0; i < n; i += Math.round(fps)) groups.push(samples.slice(i, i + Math.round(fps)));
  const nclx = colour && box('colr', text.encode('nclx'), u16(PRIMARIES[colour.primaries] ?? 1, TRANSFER[colour.transfer] ?? 1, SPACE[colour.matrix] ?? 1), u8(colour.fullRange ? 128 : 0));
  const avc1 = box('avc1', u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', setup), ...(nclx ? [nclx] : []), box('pasp', u32(1, 1)));
  const last = groups[groups.length - 1].length, whole = groups[0].length;
  const stsc = groups.length > 1 && last !== whole ? [[1, whole], [groups.length, last]] : [[1, whole]];
  const table = (offset) => { let at = offset; const starts = groups.map((g) => { const p = at; at += g.reduce((s, q) => s + q.data.length, 0); return p; });
    return box('stbl', full('stsd', 0, 0, u32(1), avc1), full('stts', 0, 0, u32(1, n, step)), ...(moved ? [full('ctts', 0, 0, u32(n, ...samples.flatMap((s, i) => [1, (s.at - i + shift) * step])))] : []),
      full('stss', 0, 0, u32(samples.filter((s) => s.key).length, ...samples.flatMap((s, i) => (s.key ? [i + 1] : [])))), full('stsc', 0, 0, u32(stsc.length, ...stsc.flatMap(([a, b]) => [a, b, 1]))),
      full('stsz', 0, 0, u32(0, n, ...samples.map((s) => s.data.length))), full('stco', 0, 0, u32(groups.length, ...starts))); };
  const moov = (offset) => box('moov', full('mvhd', 0, 0, u32(0, 0, 1000, seconds, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
    box('trak', full('tkhd', 0, 3, u32(0, 0, 1, 0, seconds, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(width * 65536, height * 65536)), ...(shift ? [box('edts', full('elst', 0, 0, u32(1, seconds, shift * step), u16(1, 0)))] : []),
      box('mdia', full('mdhd', 0, 0, u32(0, 0, TICKS, total), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), text.encode('vide'), new Uint8Array(12), text.encode('Video\0')),
        box('minf', full('vmhd', 0, 1, new Uint8Array(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table(offset)))));
  const ftyp = box('ftyp', text.encode('isom'), u32(512), text.encode('isomiso2avc1mp41')), head = ftyp.length + moov(0).length;
  return join([ftyp, moov(head + 8), box('mdat', ...samples.map((s) => s.data))]);
}

/** What a file really holds: codec, size, frame rate, length, and whether every picture lies inside the file. */
export function readMp4(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), name = (at) => String.fromCharCode(...bytes.subarray(at, at + 4)), out = { order: [] };
  const walk = (from, to, path) => { for (let at = from; at + 8 <= to;) { const size = v.getUint32(at), type = name(at + 4); if (size < 8 || at + size > to) throw new Error(`the file is cut off or damaged at "${type}"`); const p = at + 8;
    if (!path) out.order.push(type); if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf'].includes(type)) walk(p, at + size, `${path}/${type}`);
    if (type === 'mdhd') { out.ticks = v.getUint32(p + 12); out.length = v.getUint32(p + 16); } if (type === 'tkhd') { out.width = v.getUint32(p + 76) / 65536; out.height = v.getUint32(p + 80) / 65536; }
    if (type === 'stsd') { out.codec = name(p + 12); const c = at + size, s = p + 8 + 86; for (let q = s; q + 8 < c; q += v.getUint32(q)) if (name(q + 4) === 'avcC') { out.profile = bytes[q + 9]; out.level = bytes[q + 11] / 10; } }
    if (type === 'stts') { const e = []; for (let i = 0; i < v.getUint32(p + 4); i++) e.push([v.getUint32(p + 8 + i * 8), v.getUint32(p + 12 + i * 8)]); out.steps = e; }
    if (type === 'stsz') out.sizes = Array.from({ length: v.getUint32(p + 8) }, (_, i) => v.getUint32(p + 12 + i * 4)); if (type === 'stss') out.keys = v.getUint32(p + 4);
    if (type === 'stco') out.starts = Array.from({ length: v.getUint32(p + 4) }, (_, i) => v.getUint32(p + 8 + i * 4)); if (type === 'mdat') out.media = [p, at + size]; at += size; } };
  walk(0, bytes.length, ''); if (!out.media || !out.sizes) throw new Error('this is not a finished MP4 file');
  const sum = out.sizes.reduce((s, x) => s + x, 0); if (sum !== out.media[1] - out.media[0] || out.starts[0] !== out.media[0]) throw new Error('the index does not match the pictures in the file');
  return { codec: out.codec, profile: out.profile, level: out.level, width: out.width, height: out.height, frames: out.sizes.length, keys: out.keys, seconds: out.length / out.ticks, fps: out.ticks / out.steps[0][1], steady: out.steps.length === 1, indexFirst: out.order.indexOf('moov') < out.order.indexOf('mdat'), bytes: bytes.length };
}
