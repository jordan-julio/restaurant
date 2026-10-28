/**
 * Pembangun perintah ESC/POS untuk printer 58 mm (384 dot/baris).
 *
 * IWARE C-58BT = kelas RPP02N: 203 dpi, lebar cetak 48 mm = 384 dot,
 * Font A 12 dot -> 32 kolom, Font B 9 dot -> 42 kolom.
 * Tidak punya auto-cutter (sobek manual), punya port RJ11 untuk laci kasir.
 */

const ESC = 0x1b
const GS = 0x1d

/** Printer hanya kenal satu byte per karakter; buang aksen, ganti sisanya. */
const toBytes = (text) => {
  const flat = String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e\n]/g, '?')
  const out = new Uint8Array(flat.length)
  for (let i = 0; i < flat.length; i++) out[i] = flat.charCodeAt(i)
  return out
}

export const wrap = (text, width) => {
  const words = String(text).split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const w of words) {
    if (!line.length) line = w
    else if (line.length + 1 + w.length <= width) line += ' ' + w
    else { lines.push(line); line = w }
    while (line.length > width) { lines.push(line.slice(0, width)); line = line.slice(width) }
  }
  if (line.length) lines.push(line)
  return lines.length ? lines : ['']
}

export class EscPos {
  constructor({ columns = 32 } = {}) {
    this.columns = columns
    this.chunks = []
  }

  raw(bytes) {
    this.chunks.push(bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes))
    return this
  }

  /** ESC @ — reset; ESC t 0 — code page PC437. */
  init() {
    return this.raw([ESC, 0x40]).raw([ESC, 0x74, 0x00])
  }

  align(mode) {
    return this.raw([ESC, 0x61, { left: 0, center: 1, right: 2 }[mode] ?? 0])
  }

  bold(on) { return this.raw([ESC, 0x45, on ? 1 : 0]) }
  underline(on) { return this.raw([ESC, 0x2d, on ? 1 : 0]) }

  /** GS ! — perbesar huruf. w/h 1..4 kali. */
  size(w = 1, h = 1) {
    const n = ((Math.min(4, w) - 1) << 4) | (Math.min(4, h) - 1)
    return this.raw([GS, 0x21, n])
  }

  /** Font B memberi 42 kolom di kertas yang sama — berguna untuk laporan. */
  font(which) {
    this.columns = which === 'B' ? 42 : 32
    return this.raw([ESC, 0x4d, which === 'B' ? 1 : 0])
  }

  text(s) { return this.raw(toBytes(s)) }
  line(s = '') { return this.text(s + '\n') }

  /** Teks panjang dipotong mengikuti lebar kertas, bukan dibiarkan terpotong printer. */
  wrapped(s) {
    wrap(s, this.columns).forEach((l) => this.line(l))
    return this
  }

  /** Kiri–kanan dalam satu baris, dipakai untuk harga. */
  cols(left, right) {
    const r = String(right)
    const space = this.columns - r.length
    // Spasi awal adalah indentasi yang disengaja (baris qty x harga), bukan sampah.
    const indent = String(left).match(/^ */)[0]
    const parts = wrap(String(left), Math.max(1, space - 1 - indent.length))
      .map((part) => indent + part)
    parts.forEach((p, i) => {
      if (i < parts.length - 1) this.line(p)
      else this.line(p + ' '.repeat(Math.max(1, space - p.length)) + r)
    })
    return this
  }

  rule(ch = '-') { return this.line(ch.repeat(this.columns)) }
  feed(n = 1) { return this.raw([ESC, 0x64, n]) }

  /** ESC p — pulsa ke laci kasir lewat RJ11. */
  drawer() { return this.raw([ESC, 0x70, 0x00, 0x19, 0xfa]) }

  /**
   * C-58BT tidak punya pisau, jadi bawaannya hanya maju kertas sampai
   * lewat garis sobek. Varian ber-cutter tinggal mengaktifkan opsinya.
   */
  finish({ cutter = false, feedLines = 4 } = {}) {
    this.feed(feedLines)
    if (cutter) this.raw([GS, 0x56, 0x42, 0x00])
    return this
  }

  encode() {
    const total = this.chunks.reduce((n, c) => n + c.length, 0)
    const out = new Uint8Array(total)
    let at = 0
    for (const c of this.chunks) { out.set(c, at); at += c.length }
    return out
  }
}

export const concatBytes = (...arrays) => {
  const total = arrays.reduce((n, a) => n + a.length, 0)
  const out = new Uint8Array(total)
  let at = 0
  for (const a of arrays) { out.set(a, at); at += a.length }
  return out
}
