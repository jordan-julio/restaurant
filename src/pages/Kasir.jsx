import { useState, useEffect, useMemo } from 'react'
import {
  Search, Plus, Minus, Trash2, Printer, ReceiptText, UtensilsCrossed,
  ChevronRight, Check, X, Bike,
} from 'lucide-react'
import { CHANNELS, PAYMENTS } from '../lib/constants'
import { rp } from '../lib/format'
import { db } from '../lib/db'
import { Modal, Empty, Slip, Spinner, Notice } from '../components/ui'

export default function Kasir({ menu, settings, onSaved, onPrint }) {
  const [channel, setChannel] = useState('toko')
  const [cat, setCat] = useState('Semua')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState([])
  const [customer, setCustomer] = useState('')
  const [payOpen, setPayOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [payment, setPayment] = useState('tunai')
  const [cash, setCash] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)

  const online = CHANNELS[channel].online
  const priceOf = (m) => (online ? m.priceOnline : m.price)
  const cats = useMemo(() => ['Semua', ...Array.from(new Set(menu.map((m) => m.cat)))], [menu])

  const list = useMemo(
    () => menu.filter((m) => m.active && (cat === 'Semua' || m.cat === cat) && m.name.toLowerCase().includes(q.toLowerCase())),
    [menu, cat, q],
  )

  const add = (m) => setCart((c) => {
    const i = c.findIndex((x) => x.id === m.id)
    if (i > -1) { const n = [...c]; n[i] = { ...n[i], qty: n[i].qty + 1 }; return n }
    return [...c, { id: m.id, name: m.name, price: priceOf(m), qty: 1 }]
  })
  const bump = (id, d) =>
    setCart((c) => c.flatMap((x) => (x.id === id ? (x.qty + d <= 0 ? [] : [{ ...x, qty: x.qty + d }]) : [x])))

  /* Ganti layanan -> pesanan yang terbuka ikut berganti harga. */
  useEffect(() => {
    setCart((c) => c.map((x) => {
      const m = menu.find((y) => y.id === x.id)
      return m ? { ...x, price: online ? m.priceOnline : m.price } : x
    }))
    setPayment(online ? 'aplikasi' : 'tunai')
  }, [channel]) // eslint-disable-line react-hooks/exhaustive-deps

  const subtotal = cart.reduce((s, x) => s + x.price * x.qty, 0)
  const tax = Math.round((subtotal * settings.taxRate) / 100)
  const total = subtotal + tax
  const qty = cart.reduce((s, x) => s + x.qty, 0)
  const change = payment === 'tunai' ? Number(cash || 0) - total : 0
  const canPay = cart.length > 0 && (payment !== 'tunai' || Number(cash || 0) >= total)

  const settle = async () => {
    setBusy(true); setErr('')
    try {
      const saved = await db.createTransaction({
        channel, payment, customer: customer.trim(), items: cart,
        taxRate: settings.taxRate, paid: payment === 'tunai' ? Number(cash || 0) : total,
      })
      onSaved(saved)
      setDone(saved); setPayOpen(false); setCartOpen(false)
      setCart([]); setCustomer(''); setCash('')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const Cart = (
    <div className="receipt flex flex-col h-full" style={{ border: '1px solid var(--line)', borderRadius: '14px 14px 0 0' }}>
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-bold uppercase tracking-wider muted">Pesanan berjalan</span>
          {cart.length > 0 && (
            <button className="btn btn-sm btn-quiet" onClick={() => setCart([])}><Trash2 size={13} />Kosongkan</button>
          )}
        </div>
        <input className="field mt-3" placeholder="Nama pelanggan atau nomor meja"
          value={customer} onChange={(e) => setCustomer(e.target.value)} />
      </div>
      <div className="tear mx-4" />

      <div className="flex-1 overflow-auto scroll px-4 py-3">
        {cart.length === 0 ? (
          <Empty icon={ReceiptText} title="Belum ada item" hint="Pilih menu di sebelah kiri untuk mulai mencatat pesanan." />
        ) : (
          <div className="space-y-2.5">
            {cart.map((x) => (
              <div key={x.id} className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[14px] leading-tight">{x.name}</p>
                  <p className="num muted text-[12.5px] mt-0.5">{rp(x.price)} × {x.qty}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button className="btn btn-quiet" style={{ padding: 6 }} onClick={() => bump(x.id, -1)} aria-label="Kurangi"><Minus size={14} /></button>
                  <span className="num w-6 text-center font-semibold text-[14px]">{x.qty}</span>
                  <button className="btn btn-quiet" style={{ padding: 6 }} onClick={() => bump(x.id, 1)} aria-label="Tambah"><Plus size={14} /></button>
                </div>
                <span className="num w-[86px] text-right font-semibold text-[14px] shrink-0">{rp(x.price * x.qty)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="tear mx-4" />
      <div className="p-4 space-y-1.5">
        <div className="flex justify-between text-[13.5px]"><span className="muted">Subtotal</span><span className="num">{rp(subtotal)}</span></div>
        <div className="flex justify-between text-[13.5px]"><span className="muted">{settings.taxLabel} {settings.taxRate}%</span><span className="num">{rp(tax)}</span></div>
        <div className="flex justify-between items-baseline pt-1.5">
          <span className="font-bold text-[15px]">Total</span>
          <span className="num font-semibold" style={{ fontSize: 22 }}>{rp(total)}</span>
        </div>
        <button className="btn btn-settle w-full mt-2" style={{ height: 48, fontSize: 15 }}
          disabled={!cart.length} onClick={() => { setErr(''); setPayOpen(true) }}>
          Bayar · {qty} item
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="p-4 lg:p-5 pb-3 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="seg sm:w-[330px] shrink-0">
              {Object.entries(CHANNELS).map(([k, c]) => (
                <button key={k} data-on={channel === k} onClick={() => setChannel(k)}>
                  <c.icon size={15} />{c.label}
                </button>
              ))}
            </div>
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 muted" />
              <input className="field" style={{ paddingLeft: 38 }} placeholder="Cari menu…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)} className="btn btn-sm"
                style={c === cat
                  ? { background: 'var(--enamel)', color: '#fff' }
                  : { background: 'var(--card)', border: '1px solid var(--line)' }}>
                {c}
              </button>
            ))}
            {online && (
              <span className="badge badge-online ml-auto"><Bike size={12} />Memakai harga aplikasi</span>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-auto scroll px-4 lg:px-5 pb-24 lg:pb-5">
          {list.length === 0 ? (
            <Empty icon={UtensilsCrossed} title="Menu tidak ditemukan" hint="Ubah kata pencarian, atau tambahkan menu baru di halaman Menu." />
          ) : (
            <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(158px,1fr))' }}>
              {list.map((m) => {
                const inCart = cart.find((x) => x.id === m.id)
                return (
                  <button key={m.id} className="tile" data-in={!!inCart} onClick={() => add(m)}>
                    <div className="flex gap-2.5">
                      {m.imageUrl && (
                        <img src={m.imageUrl} alt="" loading="lazy" className="rounded-lg shrink-0"
                          style={{ width: 40, height: 40, objectFit: 'cover' }} />
                      )}
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider muted">{m.cat}</span>
                        <p className="font-semibold text-[14.5px] leading-snug mt-0.5">{m.name}</p>
                      </div>
                    </div>
                    <div className="flex items-end justify-between mt-2">
                      <span className="num font-semibold text-[15px]">{rp(priceOf(m))}</span>
                      {inCart && (
                        <span className="num text-[12px] font-bold px-1.5 rounded" style={{ background: 'var(--enamel)', color: '#fff' }}>
                          {inCart.qty}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* layar lebar: struk selalu tampak */}
      <aside className="hidden lg:block w-[372px] shrink-0 p-5 pl-0">{Cart}</aside>

      {/* tablet tegak: struk sebagai panel geser */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 p-3 no-print"
          style={{ background: 'var(--card)', borderTop: '1px solid var(--line)' }}>
          <button className="btn btn-settle w-full" style={{ height: 50 }} onClick={() => setCartOpen(true)}>
            <span>{qty} item</span><span className="num">{rp(total)}</span><ChevronRight size={18} />
          </button>
        </div>
      )}
      {cartOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex justify-end no-print" style={{ background: 'rgba(14,34,31,.42)' }}
          onMouseDown={(e) => e.target === e.currentTarget && setCartOpen(false)}>
          <div className="w-full max-w-md h-full bg-white rise flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b hair">
              <h3 className="font-bold">Pesanan</h3>
              <button className="btn btn-quiet btn-sm" onClick={() => setCartOpen(false)}><X size={16} /></button>
            </div>
            <div className="flex-1 overflow-hidden">{Cart}</div>
          </div>
        </div>
      )}

      {/* pembayaran */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Selesaikan pembayaran">
        <div className="p-5 space-y-4">
          <div className="card p-4 flex items-baseline justify-between" style={{ background: 'var(--kunyit-dim)', borderColor: '#EFDCA8' }}>
            <span className="font-bold text-[14px]">Total tagihan</span>
            <span className="num font-semibold" style={{ fontSize: 26 }}>{rp(total)}</span>
          </div>

          <div>
            <span className="label">Jenis bayar</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(PAYMENTS)
                .filter(([k]) => (online ? true : k !== 'aplikasi'))
                .map(([k, p]) => (
                  <button key={k} onClick={() => setPayment(k)} className="btn"
                    style={payment === k
                      ? { background: 'var(--enamel)', color: '#fff' }
                      : { background: 'var(--card)', border: '1px solid var(--line)' }}>
                    <p.icon size={15} />{p.label}
                  </button>
                ))}
            </div>
          </div>

          {payment === 'tunai' && (
            <div>
              <span className="label">Uang diterima</span>
              <input className="field num" style={{ fontSize: 18 }} inputMode="numeric" placeholder="0"
                value={cash} onChange={(e) => setCash(e.target.value.replace(/\D/g, ''))} />
              <div className="flex gap-2 mt-2 flex-wrap">
                <button className="btn btn-sm btn-quiet" onClick={() => setCash(String(total))}>Uang pas</button>
                {[20000, 50000, 100000].filter((v) => v >= total).slice(0, 3).map((v) => (
                  <button key={v} className="btn btn-sm btn-quiet num" onClick={() => setCash(String(v))}>{rp(v)}</button>
                ))}
              </div>
              <div className="flex justify-between mt-3 pt-3 border-t hair">
                <span className="font-semibold text-[14px]">Kembalian</span>
                <span className="num font-semibold text-[17px]" style={{ color: change < 0 ? 'var(--danger)' : 'var(--settle)' }}>
                  {change < 0 ? 'Kurang ' + rp(-change) : rp(change)}
                </span>
              </div>
            </div>
          )}

          {err && <Notice>{err}</Notice>}
        </div>
        <div className="p-5 pt-0 flex gap-2.5">
          <button className="btn btn-quiet flex-1" onClick={() => setPayOpen(false)} disabled={busy}>Kembali</button>
          <button className="btn btn-settle flex-1" disabled={!canPay || busy} onClick={settle}>
            {busy ? <Spinner /> : <><Check size={16} />Simpan &amp; cetak</>}
          </button>
        </div>
      </Modal>

      {/* struk */}
      <Modal open={!!done} onClose={() => setDone(null)} title="Transaksi tersimpan" width="max-w-sm">
        {done && (
          <>
            <div className="px-5 pt-4 flex justify-center">
              <div className="card p-2" style={{ background: 'var(--paper)' }}><Slip tx={done} settings={settings} /></div>
            </div>
            <div className="p-5 flex gap-2.5">
              <button className="btn btn-quiet flex-1" onClick={() => setDone(null)}>Tutup</button>
              <button className="btn btn-primary flex-1" onClick={() => onPrint({ type: 'struk', tx: done })}>
                <Printer size={16} />Cetak struk
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
