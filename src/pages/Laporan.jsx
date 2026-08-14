import { useState, useEffect, useCallback } from 'react'
import { Printer, CalendarDays } from 'lucide-react'
import { CHANNELS, PAYMENTS } from '../lib/constants'
import { rp, dayKey, fmtDate, addDays, monthStart, pad } from '../lib/format'
import { db } from '../lib/db'
import { Stat, Empty, Spinner, Notice } from '../components/ui'

const EMPTY = { totals: { sub: 0, tax: 0, total: 0, count: 0, qty: 0 }, by_payment: {}, by_channel: {}, by_day: [], top: [] }

export default function Laporan({ settings, onPrint, refreshKey }) {
  const today = dayKey()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setErr('')
    try {
      const r = await db.report(from, to)
      setData({ ...EMPTY, ...(r || {}) })
    } catch (e) { setErr(e.message) } finally { setLoading(false) }
  }, [from, to])

  useEffect(() => { load() }, [load, refreshKey])

  const preset = (days) => { setFrom(addDays(today, -(days - 1))); setTo(today) }

  const Bars = ({ map, dict, title }) => {
    const keys = Object.keys(dict).filter((k) => map[k])
    const max = Math.max(1, ...keys.map((k) => map[k].total))
    return (
      <div className="card p-4">
        <h3 className="font-bold text-[15px]">{title}</h3>
        {keys.length === 0 ? (
          <p className="muted text-[13.5px] mt-2">Belum ada data pada rentang ini.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {keys.map((k) => (
              <div key={k}>
                <div className="flex justify-between text-[13.5px] mb-1.5">
                  <span className="font-semibold">{dict[k].label} <span className="muted num">· {map[k].n} trx</span></span>
                  <span className="num font-semibold">{rp(map[k].total)}</span>
                </div>
                <div style={{ height: 6, background: 'var(--line-soft)', borderRadius: 99 }}>
                  <div style={{ width: `${(map[k].total / max) * 100}%`, height: '100%', background: 'var(--enamel)', borderRadius: 99 }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  const t = data.totals

  return (
    <div className="p-4 lg:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
        <div>
          <h1 className="font-extrabold text-[21px] tracking-tight">Laporan penjualan</h1>
          <p className="muted text-[13.5px]">Transaksi yang dibatalkan tidak dihitung.</p>
        </div>
        <div className="lg:ml-auto flex flex-wrap gap-2.5 items-end">
          <div>
            <span className="label">Dari</span>
            <input type="date" className="field num" style={{ width: 158 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <span className="label">Sampai</span>
            <input type="date" className="field num" style={{ width: 158 }} value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <button className="btn btn-quiet" onClick={() => onPrint({ type: 'laporan', data, from, to })}>
            <Printer size={16} />Cetak laporan
          </button>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button className="btn btn-sm btn-quiet" onClick={() => preset(1)}>Hari ini</button>
        <button className="btn btn-sm btn-quiet" onClick={() => preset(7)}>7 hari terakhir</button>
        <button className="btn btn-sm btn-quiet" onClick={() => preset(30)}>30 hari terakhir</button>
        <button className="btn btn-sm btn-quiet" onClick={() => { setFrom(monthStart(today)); setTo(today) }}>Bulan ini</button>
        {loading && <span className="ml-1 self-center"><Spinner size={16} /></span>}
      </div>

      {err && <Notice>{err}</Notice>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat label="Total penjualan" value={rp(t.total)} sub={`Termasuk ${settings.taxLabel} ${rp(t.tax)}`} accent />
        <Stat label="Total produk" value={Number(t.qty).toLocaleString('id-ID')} sub="Item terjual" />
        <Stat label="Total transaksi" value={Number(t.count).toLocaleString('id-ID')} sub={`${data.by_day.length} hari ada penjualan`} />
        <Stat label="Rata-rata per struk" value={rp(t.count ? t.total / t.count : 0)} sub="Nilai belanja pelanggan" />
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <Bars map={data.by_payment} dict={PAYMENTS} title="Penjualan per jenis bayar" />
        <Bars map={data.by_channel} dict={CHANNELS} title="Penjualan per layanan" />
      </div>

      <div className="grid xl:grid-cols-5 gap-3">
        <div className="card overflow-hidden xl:col-span-3">
          <div className="px-4 py-3 border-b hair"><h3 className="font-bold text-[15px]">Rekap per hari</h3></div>
          {data.by_day.length === 0 ? (
            <Empty icon={CalendarDays} title="Belum ada penjualan" hint="Pilih rentang tanggal lain untuk melihat rekapnya." />
          ) : (
            <div className="overflow-x-auto scroll">
              <table className="w-full text-[14px]" style={{ minWidth: 520 }}>
                <thead>
                  <tr className="text-[11.5px] uppercase tracking-wider muted" style={{ background: 'var(--line-soft)' }}>
                    <th className="text-left font-bold px-4 py-2.5">Tanggal</th>
                    <th className="text-right font-bold px-4 py-2.5">Trx</th>
                    <th className="text-right font-bold px-4 py-2.5">Produk</th>
                    <th className="text-right font-bold px-4 py-2.5">{settings.taxLabel}</th>
                    <th className="text-right font-bold px-4 py-2.5">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_day.map((d) => (
                    <tr key={d.date} className="row-hover border-t hair">
                      <td className="px-4 py-2.5 font-semibold">{fmtDate(d.date)}</td>
                      <td className="px-4 py-2.5 text-right num">{d.n}</td>
                      <td className="px-4 py-2.5 text-right num">{d.qty}</td>
                      <td className="px-4 py-2.5 text-right num muted">{rp(d.tax)}</td>
                      <td className="px-4 py-2.5 text-right num font-semibold">{rp(d.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-4 xl:col-span-2">
          <h3 className="font-bold text-[15px]">Menu terlaris</h3>
          {data.top.length === 0 ? (
            <p className="muted text-[13.5px] mt-2">Belum ada data pada rentang ini.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {data.top.map((p, i) => (
                <div key={p.name} className="flex items-center gap-3 text-[14px]">
                  <span className="num text-[12px] font-bold muted w-4">{pad(i + 1)}</span>
                  <span className="flex-1 truncate font-medium">{p.name}</span>
                  <span className="num muted">{p.qty}×</span>
                  <span className="num font-semibold w-[90px] text-right">{rp(p.total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
