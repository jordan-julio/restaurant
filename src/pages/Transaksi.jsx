import { useState, useEffect, useMemo, useCallback } from 'react'
import { Search, Printer, ChevronRight, ReceiptText, AlertTriangle } from 'lucide-react'
import { CHANNELS, PAYMENTS } from '../lib/constants'
import { rp, dayKey, fmtTime } from '../lib/format'
import { db } from '../lib/db'
import { Modal, Empty, Slip, Spinner, Notice } from '../components/ui'

export default function Transaksi({ settings, profile, onPrint, refreshKey }) {
  const limited = profile.role === 'employee'
  const today = dayKey()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [q, setQ] = useState('')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(null)
  const [confirmVoid, setConfirmVoid] = useState(null)

  const load = useCallback(async () => {
    setLoading(true); setErr('')
    try {
      setRows(await db.listTransactions({ from: limited ? today : from, to: limited ? today : to }))
    } catch (e) { setErr(e.message) } finally { setLoading(false) }
  }, [from, to, limited, today])

  useEffect(() => { load() }, [load, refreshKey])

  const list = useMemo(() => {
    const s = q.toLowerCase()
    return rows.filter((t) => (t.code + t.customer + t.cashier).toLowerCase().includes(s))
  }, [rows, q])

  const voidTx = async () => {
    await db.voidTransaction(confirmVoid.id)
    setRows((r) => r.map((t) => (t.id === confirmVoid.id ? { ...t, void: true } : t)))
    setConfirmVoid(null); setOpen(null)
  }

  return (
    <div className="p-4 lg:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
        <div>
          <h1 className="font-extrabold text-[21px] tracking-tight">Transaksi</h1>
          <p className="muted text-[13.5px]">
            {limited
              ? 'Menampilkan transaksi Anda hari ini untuk cetak ulang struk.'
              : 'Cari transaksi lalu cetak ulang struk pelanggan.'}
          </p>
        </div>
        <div className="lg:ml-auto flex flex-wrap gap-2.5 items-end">
          {!limited && (
            <>
              <div>
                <span className="label">Dari</span>
                <input type="date" className="field num" style={{ width: 158 }} value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <span className="label">Sampai</span>
                <input type="date" className="field num" style={{ width: 158 }} value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 muted" />
            <input className="field" style={{ paddingLeft: 38, width: 210 }} placeholder="No. struk / pelanggan"
              value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {err && <Notice>{err}</Notice>}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="py-16 grid place-items-center"><Spinner size={24} /></div>
        ) : list.length === 0 ? (
          <Empty icon={ReceiptText} title="Tidak ada transaksi pada rentang ini" hint="Ubah tanggal, atau catat pesanan baru di halaman Kasir." />
        ) : (
          <div className="overflow-x-auto scroll">
            <table className="w-full text-[14px]" style={{ minWidth: 720 }}>
              <thead>
                <tr className="text-[11.5px] uppercase tracking-wider muted" style={{ background: 'var(--line-soft)' }}>
                  <th className="text-left font-bold px-4 py-2.5">No. struk</th>
                  <th className="text-left font-bold px-4 py-2.5">Waktu</th>
                  <th className="text-left font-bold px-4 py-2.5">Layanan</th>
                  <th className="text-left font-bold px-4 py-2.5">Bayar</th>
                  <th className="text-right font-bold px-4 py-2.5">Item</th>
                  <th className="text-right font-bold px-4 py-2.5">Total</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id} className="row-hover border-t hair cursor-pointer" onClick={() => setOpen(t)}>
                    <td className="px-4 py-2.5 num font-semibold">{t.code}</td>
                    <td className="px-4 py-2.5 muted num">{fmtTime(t.at)} · {t.bizDate.slice(5)}</td>
                    <td className="px-4 py-2.5">
                      <span className={'badge ' + (CHANNELS[t.channel].online ? 'badge-online' : 'badge-toko')}>
                        {CHANNELS[t.channel].label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 muted">{PAYMENTS[t.payment].label}</td>
                    <td className="px-4 py-2.5 text-right num">{t.items.reduce((s, i) => s + i.qty, 0)}</td>
                    <td className="px-4 py-2.5 text-right num font-semibold"
                      style={t.void ? { textDecoration: 'line-through', color: 'var(--muted)' } : {}}>
                      {rp(t.total)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {t.void ? <span className="badge badge-void">Dibatalkan</span> : <ChevronRight size={16} className="muted inline" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Struk ${open.code}` : ''} width="max-w-sm">
        {open && (
          <>
            <div className="px-5 pt-4 flex justify-center">
              <div className="card p-2" style={{ background: 'var(--paper)' }}><Slip tx={open} settings={settings} /></div>
            </div>
            <div className="p-5 flex flex-col gap-2.5">
              <div className="flex gap-2.5">
                <button className="btn btn-quiet flex-1" onClick={() => setOpen(null)}>Tutup</button>
                <button className="btn btn-primary flex-1" onClick={() => onPrint({ type: 'struk', tx: open })}>
                  <Printer size={16} />Cetak ulang
                </button>
              </div>
              {profile.role === 'owner' && !open.void && (
                <button className="btn btn-danger" onClick={() => setConfirmVoid(open)}>
                  <AlertTriangle size={15} />Batalkan transaksi
                </button>
              )}
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!confirmVoid} onClose={() => setConfirmVoid(null)} title="Batalkan transaksi" width="max-w-sm">
        {confirmVoid && (
          <>
            <div className="p-5 text-[14.5px]">
              Struk <strong className="num">{confirmVoid.code}</strong> senilai <strong className="num">{rp(confirmVoid.total)}</strong> akan
              ditandai batal dan dikeluarkan dari laporan. Catatannya tetap tersimpan sebagai jejak.
            </div>
            <div className="p-5 pt-0 flex gap-2.5">
              <button className="btn btn-quiet flex-1" onClick={() => setConfirmVoid(null)}>Kembali</button>
              <button className="btn btn-danger flex-1" onClick={voidTx}>Batalkan transaksi</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
