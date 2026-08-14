export const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID')
export const pad = (n) => String(n).padStart(2, '0')

/** Tanggal usaha memakai zona Asia/Jakarta, sama seperti di database. */
export const dayKey = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)

export const fmtDate = (key) =>
  new Date(key + 'T00:00:00').toLocaleDateString('id-ID', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })

export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })

export const fmtStamp = (iso) =>
  new Date(iso).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Jakarta' })

export const roundTo = (n, step) => Math.ceil(Number(n) / step) * step

export const addDays = (key, n) => {
  const d = new Date(key + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

export const monthStart = (key) => key.slice(0, 8) + '01'
