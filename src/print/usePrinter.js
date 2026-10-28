import { useState, useCallback, useMemo } from 'react'
import { sendJobs, getPairedUsbPrinter, requestUsbPrinter, usbSupported } from './transport'
import { buildReceipt, buildDailyReport, buildTestPage } from './receipt'
import { pdfToRasterJobs, imageToRaster, blobToImage } from './raster'

/**
 * Setelan printer sengaja disimpan di perangkat, bukan di Supabase:
 * satu warung bisa punya tablet kasir dengan printer Bluetooth dan laptop
 * pemilik tanpa printer sama sekali. Ini milik perangkat, bukan milik akun.
 */
const KEY = 'warung.printer.v1'

export const DEFAULT_PRINTER = {
  transport: 'rawbt',   // 'rawbt' | 'usb' | 'browser'
  columns: 32,          // 32 = Font A di kertas 58 mm
  copies: 1,
  cutter: false,        // C-58BT tidak punya pisau
  feedLines: 4,         // maju kertas sampai lewat garis sobek
  openDrawer: false,    // RJ11 ke laci kasir
}

const read = () => {
  try {
    return { ...DEFAULT_PRINTER, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { ...DEFAULT_PRINTER }
  }
}

/**
 * Mencetak itu sulit didiagnosis: sebagian besar kegagalannya tidak melempar
 * galat apa pun, dan tabletnya jarang tersambung ke devtools. Jadi tiap
 * percobaan cetak dicatat ke console — otomatis saat pengembangan, dan di
 * perangkat lapangan bisa dinyalakan lewat:
 *   localStorage.setItem('warung.printer.debug', '1')
 */
const debugOn = () => {
  try {
    if (localStorage.getItem('warung.printer.debug') === '1') return true
  } catch { /* mode penyamaran */ }
  try {
    return Boolean(import.meta?.env?.DEV)
  } catch {
    return typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production'
  }
}

const log = (msg, ...rest) => {
  if (debugOn()) console.info(`%c[printer]%c ${msg}`, 'color:#0E2E29;font-weight:700', '', ...rest)
}
const logFail = (msg, err) => {
  if (debugOn()) console.warn(`%c[printer]%c ${msg}`, 'color:#B3261E;font-weight:700', '', err)
}

export function usePrinter() {
  const [config, setConfigState] = useState(read)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const setConfig = useCallback((patch) => {
    setConfigState((prev) => {
      const next = { ...prev, ...patch }
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* mode penyamaran */ }
      return next
    })
  }, [])

  const run = useCallback(async (makeJobs, what = 'cetak') => {
    setBusy(true); setError('')
    const started = Date.now()
    log(`${what}: mulai, jalur "${config.transport}"`)
    try {
      const jobs = await makeJobs()
      log(`${what}: ${jobs.length} pekerjaan, ${jobs.reduce((n, j) => n + j.length, 0)} byte`)
      await sendJobs(jobs, { transport: config.transport })
      log(`${what}: terkirim (${Date.now() - started} ms)`)
      return true
    } catch (e) {
      const msg = e.message || String(e)
      setError(msg)
      logFail(`${what}: GAGAL — ${msg}`, e)
      return false
    } finally {
      setBusy(false)
    }
  }, [config.transport])

  const api = useMemo(() => ({
    /** Struk pelanggan. onBrowser dipakai bila transport-nya dialog peramban. */
    receipt: (tx, settings, onBrowser) =>
      config.transport === 'browser'
        ? (log(`struk ${tx.code}: diserahkan ke dialog peramban`), onBrowser?.(), Promise.resolve(true))
        : run(async () => [buildReceipt(tx, settings, config)], `struk ${tx.code}`),

    report: (report, settings, range, onBrowser) =>
      config.transport === 'browser'
        ? (log('laporan: diserahkan ke dialog peramban'), onBrowser?.(), Promise.resolve(true))
        : run(async () => [buildDailyReport(report, settings, range, config)], 'laporan'),

    /** PDF dirender jadi bitmap 384 dot, satu pekerjaan cetak per halaman. */
    pdf: (source, opts) => run(() => pdfToRasterJobs(source, opts), 'pdf'),

    image: (fileOrImage) =>
      run(async () => {
        const img = fileOrImage instanceof Blob ? await blobToImage(fileOrImage) : fileOrImage
        return [imageToRaster(img, { dither: 'floyd' })]
      }, 'gambar'),

    test: (settings) => run(async () => [buildTestPage(settings, config)], 'tes cetak'),

    pairUsb: async () => {
      setError('')
      try { await requestUsbPrinter(); setConfig({ transport: 'usb' }); return true }
      catch (e) { setError(e.message); return false }
    },
  }), [config, run, setConfig])

  return { config, setConfig, busy, error, clearError: () => setError(''), usbSupported: usbSupported(), getPairedUsbPrinter, ...api }
}