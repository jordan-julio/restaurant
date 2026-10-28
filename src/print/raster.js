/**
 * Gambar -> perintah raster ESC/POS (GS v 0).
 *
 * Printer termal hanya bisa hitam atau putih, satu bit per dot, dan tidak
 * mengerti PDF sama sekali. Jadi PDF dirender dulu jadi kanvas selebar
 * 384 dot, baru diubah jadi bitmap 1 bit.
 */

const GS = 0x1d
export const DOTS = 384          // lebar cetak C-58BT
const BYTES_PER_ROW = DOTS / 8   // 48

/** Skala sumber apa pun ke lebar kertas, tinggi mengikuti rasio. */
export function fitToPaper(source, { width = DOTS, background = '#fff' } = {}) {
  const sw = source.width || source.videoWidth
  const sh = source.height || source.videoHeight
  const height = Math.max(1, Math.round((sh * width) / sw))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, height)
  return canvas
}

/**
 * Kanvas -> bitmap 1 bit.
 * dither 'none'  : ambang tegas, paling tajam untuk teks dan garis (PDF, struk).
 * dither 'floyd' : sebaran galat, untuk foto — tanpa ini foto jadi gumpalan hitam.
 */
export function canvasToBitmap(canvas, { threshold = 160, dither = 'none' } = {}) {
  const { width, height } = canvas
  const data = canvas.getContext('2d').getImageData(0, 0, width, height).data

  const gray = new Float32Array(width * height)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const a = data[i + 3] / 255
    // piksel transparan dianggap kertas putih
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    gray[p] = lum * a + 255 * (1 - a)
  }

  const widthBytes = Math.ceil(width / 8)
  const bytes = new Uint8Array(widthBytes * height)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const old = gray[p]
      const black = old < threshold
      if (black) bytes[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7)

      if (dither === 'floyd') {
        const err = old - (black ? 0 : 255)
        const spread = (dx, dy, f) => {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || nx >= width || ny >= height) return
          gray[ny * width + nx] += (err * f) / 16
        }
        spread(1, 0, 7); spread(-1, 1, 3); spread(0, 1, 5); spread(1, 1, 1)
      }
    }
  }
  return { widthBytes, height, bytes }
}

/**
 * Bitmap -> GS v 0, dipotong per pita.
 * Printer kelas ini punya buffer kecil; satu GS v 0 setinggi ribuan baris
 * bikin cetakan putus di tengah. 48 baris per pita aman dan masih cepat.
 */
export function bitmapToRaster({ widthBytes, height, bytes }, { bandRows = 48 } = {}) {
  const out = []
  for (let top = 0; top < height; top += bandRows) {
    const rows = Math.min(bandRows, height - top)
    const header = Uint8Array.from([
      GS, 0x76, 0x30, 0x00,
      widthBytes & 0xff, (widthBytes >> 8) & 0xff,
      rows & 0xff, (rows >> 8) & 0xff,
    ])
    const band = new Uint8Array(header.length + widthBytes * rows)
    band.set(header, 0)
    band.set(bytes.subarray(top * widthBytes, (top + rows) * widthBytes), header.length)
    out.push(band)
  }
  const total = out.reduce((n, b) => n + b.length, 0)
  const merged = new Uint8Array(total)
  let at = 0
  for (const b of out) { merged.set(b, at); at += b.length }
  return merged
}

export const imageToRaster = (source, opts = {}) =>
  bitmapToRaster(canvasToBitmap(fitToPaper(source, opts), opts), opts)

export async function blobToImage(blob) {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    // revoke setelah decode: bitmap sudah ada di memori
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

/* ------------------------------------------------------------------ PDF */

let pdfjsPromise = null
let workerSrc = null

/**
 * Sumber worker pdf.js. Bawaannya CDN yang versinya mengikuti paket terpasang.
 * Untuk warung yang sering offline, salin pdf.worker.min.mjs ke folder publik
 * lalu panggil setPdfWorkerSrc('/pdf.worker.min.mjs') sekali saat aplikasi mulai.
 */
export const setPdfWorkerSrc = (src) => { workerSrc = src; pdfjsPromise = null }

/** pdf.js berat dan butuh DOM, jadi dimuat hanya saat benar-benar mencetak PDF. */
async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc =
        workerSrc || `https://cdn.jsdelivr.net/npm/pdfjs-dist@${lib.version}/build/pdf.worker.min.mjs`
      return lib
    })
  }
  return pdfjsPromise
}

/** Setiap halaman PDF jadi satu kanvas selebar 384 dot. */
export async function pdfToCanvases(source, { width = DOTS, pages } = {}) {
  const pdfjs = await getPdfjs()
  const data = source instanceof Blob ? await source.arrayBuffer() : source
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise

  const wanted = pages?.length ? pages : Array.from({ length: doc.numPages }, (_, i) => i + 1)
  const canvases = []
  for (const n of wanted) {
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: width / base.width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: ctx, viewport, background: '#fff' }).promise
    canvases.push(canvas)
  }
  await doc.destroy()
  return canvases
}

/**
 * PDF -> satu paket byte per halaman.
 * Dipisah per halaman karena jalur intent Android punya batas ukuran;
 * tiap halaman dikirim sebagai job tersendiri.
 */
export async function pdfToRasterJobs(source, opts = {}) {
  const canvases = await pdfToCanvases(source, opts)
  return canvases.map((c) => bitmapToRaster(canvasToBitmap(c, { threshold: 170, ...opts }), opts))
}
