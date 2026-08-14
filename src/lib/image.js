/**
 * Foto dari kamera ponsel bisa 4–8 MB. Untuk kartu menu, sisi terpanjang
 * 1200 px sudah lebih dari cukup, dan hasilnya turun ke ratusan KB —
 * halaman menu tetap cepat dibuka di jaringan warung.
 */
export async function compressImage(file, { max = 1200, quality = 0.82 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('Berkas ini bukan gambar.')
  if (file.size > 20 * 1024 * 1024) throw new Error('Ukuran foto melebihi 20 MB.')

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close?.()

  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality))
  if (!blob) throw new Error('Foto gagal diproses.')
  return blob
}
