/**
 * Jalur pengiriman byte ESC/POS dari peramban ke printer.
 *
 * Yang perlu diketahui lebih dulu: C-58BT memakai Bluetooth Classic (SPP).
 * Web Bluetooth di Chrome HANYA bisa Bluetooth Low Energy (GATT), jadi
 * peramban tidak akan pernah bisa menyambung langsung ke printer ini —
 * perangkatnya tidak akan muncul di daftar requestDevice(). Karena itu
 * jalur Bluetooth ditempuh lewat aplikasi jembatan di Android (RawBT),
 * yang memegang koneksi SPP dan menerima pekerjaan cetak lewat intent.
 */

export const TRANSPORTS = {
  rawbt: { label: 'Bluetooth (lewat RawBT)', hint: 'Android + aplikasi RawBT' },
  usb: { label: 'Kabel USB (WebUSB)', hint: 'Chrome, kabel OTG atau laptop' },
  browser: { label: 'Dialog cetak peramban', hint: 'Cadangan, lewat driver sistem' },
}

const RAWBT_PACKAGE_URL = 'https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter'

export const toBase64 = (bytes) => {
  let s = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
  }
  return btoa(s)
}

/* ------------------------------------------------------------- RawBT */

/**
 * Bentuk URL yang diterima RawBT berbeda-beda antar versi dan antar fork:
 * ada yang mendaftarkan skema huruf kecil, ada yang campuran, ada yang
 * menerima skema rawbt: langsung. Daripada menebak satu bentuk lalu gagal
 * diam-diam, semuanya dicoba berurutan sampai ada yang menyambut.
 *
 * Hanya bentuk terakhir yang membawa browser_fallback_url: kalau dipasang
 * di percobaan pertama, Android akan langsung melompat ke Play Store dan
 * memutus rantai percobaan.
 */
const RAWBT_VARIANTS = [
  { id: 'lower', build: (b64) => `intent:base64,${b64}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;` },
  { id: 'mixed', build: (b64) => `intent:base64,${b64}#Intent;scheme=RawBT;package=ru.a402d.RawBTprinter;end;` },
  { id: 'scheme', build: (b64) => `rawbt:base64,${b64}` },
  {
    id: 'fallback',
    build: (b64) =>
      `intent:base64,${b64}#Intent;scheme=rawbt;S.browser_fallback_url=${encodeURIComponent(RAWBT_PACKAGE_URL)};end;`,
  },
]

const VARIANT_KEY = 'warung.printer.rawbtVariant'

/** Bentuk yang terbukti jalan diingat, supaya cetak berikutnya langsung tepat. */
const rememberVariant = (id) => {
  try {
    if (localStorage.getItem(VARIANT_KEY) === id) return
    localStorage.setItem(VARIANT_KEY, id)
    console.info(`%c[printer]%c RawBT menerima bentuk URL "${id}" — diingat untuk perangkat ini`,
      'color:#0E2E29;font-weight:700', '')
  } catch { /* abaikan */ }
}
const knownVariant = () => { try { return localStorage.getItem(VARIANT_KEY) } catch { return null } }

export function buildRawbtUrl(bytes, variantId) {
  const b64 = toBase64(bytes)
  const v = RAWBT_VARIANTS.find((x) => x.id === variantId) || RAWBT_VARIANTS[0]
  return v.build(b64)
}

/** Batas transaksi Binder Android ~1 MB; jauh di bawah itu baru aman. */
const RAWBT_MAX_BYTES = 400 * 1024

export const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)

/**
 * Menyerahkan pekerjaan ke aplikasi lain tidak pernah melempar galat: kalau
 * skema intent: tidak ada yang menangani, peramban hanya diam (di desktop
 * cuma muncul peringatan di console). Jadi keberhasilannya ditebak dari
 * halaman ini kehilangan fokus — kalau tetap terlihat setelah sekian detik,
 * berarti tidak ada aplikasi yang mengambilnya.
 */
function handoffHappened(ms = 1600) {
  return new Promise((resolve) => {
    if (document.visibilityState === 'hidden') return resolve(true)
    const done = (ok) => { cleanup(); resolve(ok) }
    const onHide = () => done(true)
    const timer = setTimeout(() => done(false), ms)
    const cleanup = () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('blur', onHide)
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') done(true) }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onHide)   // fallback_url ke Play Store
    window.addEventListener('blur', onHide)
  })
}

/**
 * Mencoba tiap bentuk URL sampai halaman ini kehilangan fokus. Bentuk yang
 * berhasil disimpan, jadi ongkos coba-coba ini hanya dibayar sekali per
 * perangkat — cetak berikutnya langsung memakai bentuk yang benar.
 */
async function handOff(bytes) {
  const known = knownVariant()
  const order = known
    ? [RAWBT_VARIANTS.find((v) => v.id === known), ...RAWBT_VARIANTS.filter((v) => v.id !== known)].filter(Boolean)
    : RAWBT_VARIANTS

  for (const v of order) {
    window.location.href = buildRawbtUrl(bytes, v.id)
    if (await handoffHappened(known ? 2500 : 1400)) {
      rememberVariant(v.id)
      return true
    }
  }
  return false
}

export async function sendViaRawbt(jobs) {
  if (!isAndroid()) {
    throw new Error(
      'Jalur RawBT hanya berjalan di Android. Di laptop, pilih "Kabel USB" atau ' +
      '"Dialog cetak peramban" pada pengaturan printer.',
    )
  }
  for (const [i, bytes] of jobs.entries()) {
    if (bytes.length > RAWBT_MAX_BYTES) {
      throw new Error(
        `Satu pekerjaan cetak ${Math.round(bytes.length / 1024)} KB, terlalu besar untuk dikirim sekaligus. ` +
        'Kecilkan gambar atau cetak per halaman.',
      )
    }
    const ok = await handOff(bytes)
    if (!ok) {
      throw new Error(
        'Tidak ada aplikasi yang menerima pekerjaan cetak. Pastikan RawBT sudah terpasang, ' +
        'sudah dibuka sekali, dan printer sudah dipilih di dalamnya.',
      )
    }
    // Beri jeda supaya Android sempat memindah fokus antar-pekerjaan.
    if (i < jobs.length - 1) await new Promise((r) => setTimeout(r, 1200))
  }
}

/* ------------------------------------------------------------- WebUSB */

const PRINTER_CLASS = 7

export const usbSupported = () => typeof navigator !== 'undefined' && 'usb' in navigator

/** Izin WebUSB menempel pada perangkat, jadi sesi berikutnya tidak bertanya lagi. */
export async function getPairedUsbPrinter() {
  if (!usbSupported()) return null
  const devices = await navigator.usb.getDevices()
  return devices[0] || null
}

export async function requestUsbPrinter() {
  if (!usbSupported()) throw new Error('Peramban ini tidak mendukung WebUSB.')
  return navigator.usb.requestDevice({ filters: [{ classCode: PRINTER_CLASS }] })
}

function findBulkOut(device) {
  for (const cfg of device.configurations) {
    for (const iface of cfg.interfaces) {
      for (const alt of iface.alternates) {
        if (alt.interfaceClass !== PRINTER_CLASS) continue
        const ep = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk')
        if (ep) return { configuration: cfg.configurationValue, interface: iface.interfaceNumber, endpoint: ep.endpointNumber }
      }
    }
  }
  return null
}

/** DOMException WebUSB berbahasa Inggris dan singkat; terjemahkan agar berguna. */
function usbError(e) {
  const map = {
    NotFoundError: 'Tidak ada printer USB yang dipilih. Colok printer, nyalakan, lalu pilih dari daftar.',
    SecurityError: 'Peramban menolak akses USB. Halaman harus dibuka lewat HTTPS.',
    NetworkError: 'Printer terputus saat mencetak. Periksa kabel lalu coba lagi.',
    NotAllowedError: 'Izin USB ditolak.',
    InvalidStateError: 'Printer sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.',
  }
  return new Error(map[e?.name] || e?.message || String(e))
}

export async function sendViaUsb(jobs, device) {
  let dev
  try {
    dev = device || (await getPairedUsbPrinter()) || (await requestUsbPrinter())
  } catch (e) {
    throw usbError(e)
  }
  if (!dev) throw new Error('Printer USB belum dipilih.')

  try {
    await dev.open()
  } catch (e) {
    throw usbError(e)
  }
  const route = findBulkOut(dev)
  if (!route) throw new Error('Perangkat ini tidak punya antarmuka printer USB.')

  if (dev.configuration?.configurationValue !== route.configuration) {
    await dev.selectConfiguration(route.configuration)
  }
  await dev.claimInterface(route.interface)
  try {
    for (const bytes of jobs) {
      // Potong per 4 KB: endpoint bulk printer murah gampang kelebihan muatan.
      for (let i = 0; i < bytes.length; i += 4096) {
        await dev.transferOut(route.endpoint, bytes.subarray(i, i + 4096))
      }
    }
  } catch (e) {
    throw usbError(e)
  } finally {
    await dev.releaseInterface(route.interface).catch(() => {})
    await dev.close().catch(() => {})
  }
  return dev
}

/* ------------------------------------------------------------- pemilih */

export async function sendJobs(jobs, { transport = 'rawbt', device } = {}) {
  const list = (Array.isArray(jobs) ? jobs : [jobs]).filter((j) => j && j.length)
  if (!list.length) throw new Error('Tidak ada yang dicetak.')
  if (transport === 'usb') return sendViaUsb(list, device)
  return sendViaRawbt(list)
}