import { useEffect } from 'react'
import { X, Loader2 } from 'lucide-react'
import { CHANNELS, PAYMENTS } from '../lib/constants'
import { rp, fmtStamp } from '../lib/format'

export function Spinner({ size = 20 }) {
  return <Loader2 size={size} className="spin muted" />
}

export function Modal({ open, onClose, title, children, width = 'max-w-lg' }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 no-print"
      style={{ background: 'rgba(14,34,31,.42)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={`w-full ${width} card rise max-h-[92vh] flex flex-col overflow-hidden`} style={{ borderRadius: 18 }}>
        <div className="flex items-center justify-between px-5 py-4 border-b hair shrink-0">
          <h3 className="font-bold text-[16px]">{title}</h3>
          <button className="btn btn-quiet btn-sm" onClick={onClose} aria-label="Tutup"><X size={16} /></button>
        </div>
        <div className="overflow-auto scroll">{children}</div>
      </div>
    </div>
  )
}

export function Stat({ label, value, sub, accent }) {
  return (
    <div className="card p-4">
      <div className="text-[11.5px] font-bold uppercase tracking-wider muted">{label}</div>
      <div className="num mt-1.5 font-semibold" style={{ fontSize: 24, color: accent ? 'var(--settle)' : 'var(--text)' }}>{value}</div>
      {sub && <div className="text-[12.5px] muted mt-0.5">{sub}</div>}
    </div>
  )
}

export function Empty({ icon: Icon, title, hint }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="w-12 h-12 rounded-full grid place-items-center mb-3" style={{ background: 'var(--line-soft)' }}>
        <Icon size={20} className="muted" />
      </div>
      <p className="font-semibold text-[15px]">{title}</p>
      {hint && <p className="muted text-[13.5px] mt-1 max-w-xs">{hint}</p>}
    </div>
  )
}

export function Notice({ children, tone = 'danger' }) {
  const map = {
    danger: { background: 'var(--danger-dim)', color: 'var(--danger)', border: '1px solid #F0D4D2' },
    ok: { background: '#E7F2ED', color: 'var(--settle)', border: '1px solid #CBE3D9' },
  }
  return (
    <div className="rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold" style={map[tone]}>{children}</div>
  )
}

/** Struk. Dipakai di layar dan saat mencetak. */
export function Slip({ tx, settings }) {
  const ch = CHANNELS[tx.channel]
  return (
    <div className="slip">
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontWeight: 600, fontSize: 13, letterSpacing: '.04em' }}>{settings.name.toUpperCase()}</div>
        <div>{settings.address}</div>
        <div>{settings.phone}</div>
      </div>
      <hr />
      <div className="r"><span>No.</span><span>{tx.code}</span></div>
      <div className="r"><span>Tanggal</span><span>{fmtStamp(tx.at)}</span></div>
      <div className="r"><span>Kasir</span><span>{tx.cashier}</span></div>
      <div className="r"><span>Layanan</span><span>{ch.label}</span></div>
      {tx.customer ? <div className="r"><span>Pelanggan</span><span>{tx.customer}</span></div> : null}
      <hr />
      {tx.items.map((it, i) => (
        <div key={i} style={{ marginBottom: 3 }}>
          <div>{it.name}</div>
          <div className="r">
            <span>{it.qty} x {rp(it.price)}</span>
            <span>{rp(it.qty * it.price)}</span>
          </div>
        </div>
      ))}
      <hr />
      <div className="r"><span>Subtotal</span><span>{rp(tx.subtotal)}</span></div>
      <div className="r"><span>{settings.taxLabel} {tx.taxRate}%</span><span>{rp(tx.tax)}</span></div>
      <div className="r" style={{ fontWeight: 600, fontSize: 13, marginTop: 3 }}><span>TOTAL</span><span>{rp(tx.total)}</span></div>
      <hr />
      <div className="r"><span>{PAYMENTS[tx.payment].label}</span><span>{rp(tx.paid ?? tx.total)}</span></div>
      {tx.payment === 'tunai' && tx.paid > tx.total ? (
        <div className="r"><span>Kembali</span><span>{rp(tx.paid - tx.total)}</span></div>
      ) : null}
      <hr />
      <div style={{ textAlign: 'center' }}>{settings.footer}</div>
      {tx.void ? <div style={{ textAlign: 'center', marginTop: 6, fontWeight: 600 }}>** TRANSAKSI DIBATALKAN **</div> : null}
    </div>
  )
}
