/**
 * Tata letak struk dan laporan untuk kertas 58 mm.
 * Teks dikirim sebagai karakter ESC/POS, bukan gambar: hasilnya jauh lebih
 * tajam, ukurannya ~1 KB alih-alih puluhan KB, dan cetaknya hampir seketika.
 */

import { EscPos } from './escpos'
import { CHANNELS, PAYMENTS } from '../lib/constants'
import { rp, fmtStamp, fmtDate } from '../lib/format'

/** Angka rupiah di struk tanpa prefix "Rp" supaya kolom kanan rapi. */
const money = (n) => Math.round(Number(n) || 0).toLocaleString('id-ID')

export function buildReceipt(tx, settings, opts = {}) {
  const { copies = 1, cutter = false, feedLines = 4, openDrawer = false, columns = 32 } = opts
  const p = new EscPos({ columns })
  p.init()

  for (let copy = 0; copy < copies; copy++) {
    p.align('center').bold(true).size(1, 2)
    p.wrapped(settings.name)
    p.size(1, 1).bold(false)
    if (settings.address) p.wrapped(settings.address)
    if (settings.phone) p.line(settings.phone)

    p.align('left').rule()
    p.cols('No.', tx.code)
    p.cols('Tanggal', fmtStamp(tx.at))
    p.cols('Kasir', tx.cashier)
    p.cols('Layanan', CHANNELS[tx.channel]?.label || tx.channel)
    if (tx.customer) p.cols('Pelanggan', tx.customer)
    p.rule()

    for (const it of tx.items) {
      p.wrapped(it.name)
      p.cols(`  ${it.qty} x ${money(it.price)}`, money(it.qty * it.price))
    }

    p.rule()
    p.cols('Subtotal', money(tx.subtotal))
    p.cols(`${settings.taxLabel} ${tx.taxRate}%`, money(tx.tax))
    // Total dicetak dobel lebar, jadi satu baris hanya muat separuh kolom.
    const half = Math.floor(columns / 2)
    const totalText = money(tx.total)
    p.bold(true).size(2, 1)
    p.line('TOTAL' + ' '.repeat(Math.max(1, half - 5 - totalText.length)) + totalText)
    p.size(1, 1).bold(false)
    p.rule()

    p.cols(PAYMENTS[tx.payment]?.label || tx.payment, money(tx.paid ?? tx.total))
    if (tx.payment === 'tunai' && tx.paid > tx.total) p.cols('Kembali', money(tx.paid - tx.total))

    p.rule()
    p.align('center')
    if (settings.footer) p.wrapped(settings.footer)
    if (tx.void) p.bold(true).line('** TRANSAKSI DIBATALKAN **').bold(false)
    p.align('left')

    if (copy < copies - 1) p.feed(feedLines).rule('=')
  }

  if (openDrawer && tx.payment === 'tunai' && !tx.void) p.drawer()
  p.finish({ cutter, feedLines })
  return p.encode()
}

/** Rekap harian versi strip 58 mm — Font B supaya muat 42 kolom. */
export function buildDailyReport(report, settings, { from, to }, opts = {}) {
  const { cutter = false, feedLines = 4 } = opts
  const p = new EscPos({ columns: 32 })
  p.init()

  p.align('center').bold(true).size(1, 2).wrapped(settings.name)
  p.size(1, 1).line('LAPORAN PENJUALAN').bold(false)
  p.line(from === to ? fmtDate(from) : `${fmtDate(from)} s/d`)
  if (from !== to) p.line(fmtDate(to))
  p.align('left').rule()

  const t = report.totals
  p.cols('Total transaksi', String(t.count))
  p.cols('Total produk', String(t.qty))
  p.cols('Subtotal', money(t.sub))
  p.cols(settings.taxLabel, money(t.tax))
  p.bold(true).cols('TOTAL PENJUALAN', money(t.total)).bold(false)

  p.rule()
  p.bold(true).line('PER JENIS BAYAR').bold(false)
  for (const [k, v] of Object.entries(report.by_payment || {})) {
    p.cols(`${PAYMENTS[k]?.label || k} (${v.n})`, money(v.total))
  }

  p.rule()
  p.bold(true).line('PER LAYANAN').bold(false)
  for (const [k, v] of Object.entries(report.by_channel || {})) {
    p.cols(`${CHANNELS[k]?.label || k} (${v.n})`, money(v.total))
  }

  if (report.top?.length) {
    p.rule()
    p.bold(true).line('MENU TERLARIS').bold(false)
    p.font('B')
    for (const item of report.top) p.cols(`${item.qty}x ${item.name}`, money(item.total))
    p.font('A')
  }

  if ((report.by_day?.length || 0) > 1) {
    p.rule()
    p.bold(true).line('REKAP PER HARI').bold(false)
    p.font('B')
    for (const d of report.by_day) p.cols(`${d.date}  ${d.n} trx`, money(d.total))
    p.font('A')
  }

  p.rule()
  p.align('center').line(`Dicetak ${fmtStamp(new Date().toISOString())}`).align('left')
  p.finish({ cutter, feedLines })
  return p.encode()
}

/** Cetak percobaan: memastikan sambungan, lebar kertas, dan laci berfungsi. */
export function buildTestPage(settings, opts = {}) {
  const p = new EscPos({ columns: opts.columns || 32 })
  p.init()
  p.align('center').bold(true).size(1, 2).wrapped(settings.name)
  p.size(1, 1).line('TES CETAK').bold(false).align('left')
  p.rule()
  p.line('1234567890'.repeat(4).slice(0, p.columns))
  p.line('Garis di atas harus pas selebar kertas.')
  p.cols('Kiri', 'Kanan')
  p.bold(true).line('Tebal').bold(false)
  p.size(2, 2).line('Besar').size(1, 1)
  p.rule()
  p.line(`Lebar: ${p.columns} kolom / 384 dot`)
  p.line(fmtStamp(new Date().toISOString()))
  if (opts.openDrawer) p.drawer()
  p.finish({ cutter: opts.cutter, feedLines: opts.feedLines ?? 4 })
  return p.encode()
}
