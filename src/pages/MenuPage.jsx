import { useState } from 'react'
import { Search, Plus, Pencil, Trash2, UtensilsCrossed } from 'lucide-react'
import { rp, roundTo } from '../lib/format'
import { db } from '../lib/db'
import { Modal, Empty, Notice, Spinner } from '../components/ui'

export default function MenuPage({ menu, setMenu, settings }) {
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const suggest = (v) => (v ? String(roundTo(Number(v) * (1 + settings.onlineMarkup / 100), 500)) : '')

  const save = async () => {
    setBusy(true); setErr('')
    const item = {
      name: edit.name.trim(),
      cat: edit.cat,
      price: Number(edit.price) || 0,
      priceOnline: Number(edit.priceOnline) || Number(edit.price) || 0,
      active: edit.active,
    }
    try {
      if (edit.id) {
        const saved = await db.updateMenu(edit.id, item)
        setMenu((m) => m.map((x) => (x.id === saved.id ? saved : x)))
      } else {
        const saved = await db.createMenu(item)
        setMenu((m) => [...m, saved])
      }
      setEdit(null)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const toggle = async (m) => {
    const saved = await db.updateMenu(m.id, { ...m, active: !m.active })
    setMenu((s) => s.map((x) => (x.id === saved.id ? saved : x)))
  }

  const remove = async () => {
    setBusy(true)
    try {
      await db.deleteMenu(del.id)
      setMenu((m) => m.filter((x) => x.id !== del.id))
      setDel(null)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const rows = menu.filter((m) => m.name.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="p-4 lg:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div>
          <h1 className="font-extrabold text-[21px] tracking-tight">Menu</h1>
          <p className="muted text-[13.5px]">Harga aplikasi dipakai otomatis untuk pesanan GrabFood dan GoFood.</p>
        </div>
        <div className="sm:ml-auto flex gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 muted" />
            <input className="field" style={{ paddingLeft: 38 }} placeholder="Cari menu…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={() => setEdit({ id: null, name: '', cat: 'Makanan', price: '', priceOnline: '', active: true })}>
            <Plus size={16} />Tambah menu
          </button>
        </div>
      </div>

      {err && !edit && !del && <Notice>{err}</Notice>}

      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <Empty icon={UtensilsCrossed} title="Belum ada menu di daftar" hint="Tambahkan makanan atau minuman agar bisa dipilih di halaman Kasir." />
        ) : (
          <div className="overflow-x-auto scroll">
            <table className="w-full text-[14px]" style={{ minWidth: 640 }}>
              <thead>
                <tr className="text-[11.5px] uppercase tracking-wider muted" style={{ background: 'var(--line-soft)' }}>
                  <th className="text-left font-bold px-4 py-2.5">Nama</th>
                  <th className="text-left font-bold px-4 py-2.5">Kategori</th>
                  <th className="text-right font-bold px-4 py-2.5">Harga toko</th>
                  <th className="text-right font-bold px-4 py-2.5">Harga aplikasi</th>
                  <th className="text-left font-bold px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="row-hover border-t hair">
                    <td className="px-4 py-2.5 font-semibold">{m.name}</td>
                    <td className="px-4 py-2.5 muted">{m.cat}</td>
                    <td className="px-4 py-2.5 text-right num">{rp(m.price)}</td>
                    <td className="px-4 py-2.5 text-right num">{rp(m.priceOnline)}</td>
                    <td className="px-4 py-2.5">
                      <button className="badge" onClick={() => toggle(m)}
                        style={m.active
                          ? { background: '#E7EFED', color: 'var(--enamel)' }
                          : { background: 'var(--line-soft)', color: 'var(--muted)' }}>
                        {m.active ? 'Dijual' : 'Disembunyikan'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1.5 justify-end">
                        <button className="btn btn-sm btn-quiet"
                          onClick={() => setEdit({ ...m, price: String(m.price), priceOnline: String(m.priceOnline) })}>
                          <Pencil size={13} />Ubah
                        </button>
                        <button className="btn btn-sm btn-danger" onClick={() => setDel(m)} aria-label={`Hapus ${m.name}`}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Ubah menu' : 'Tambah menu'}>
        {edit && (
          <>
            <div className="p-5 space-y-4">
              <div>
                <span className="label">Nama menu</span>
                <input className="field" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Nasi Goreng Spesial" />
              </div>
              <div>
                <span className="label">Kategori</span>
                <div className="seg">
                  {['Makanan', 'Minuman'].map((c) => (
                    <button key={c} data-on={edit.cat === c} onClick={() => setEdit({ ...edit, cat: c })}>{c}</button>
                  ))}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <span className="label">Harga toko</span>
                  <input className="field num" inputMode="numeric" value={edit.price} placeholder="0"
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '')
                      setEdit((s) => ({ ...s, price: v, priceOnline: s.id ? s.priceOnline : suggest(v) }))
                    }} />
                </div>
                <div>
                  <span className="label">Harga aplikasi</span>
                  <input className="field num" inputMode="numeric" value={edit.priceOnline} placeholder="0"
                    onChange={(e) => setEdit({ ...edit, priceOnline: e.target.value.replace(/\D/g, '') })} />
                  <button className="btn btn-sm btn-quiet mt-2" onClick={() => setEdit((s) => ({ ...s, priceOnline: suggest(s.price) }))}>
                    Pakai markup {settings.onlineMarkup}%
                  </button>
                </div>
              </div>
              {err && <Notice>{err}</Notice>}
            </div>
            <div className="p-5 pt-0 flex gap-2.5">
              <button className="btn btn-quiet flex-1" onClick={() => setEdit(null)}>Batal</button>
              <button className="btn btn-primary flex-1" onClick={save} disabled={!edit.name.trim() || !edit.price || busy}>
                {busy ? <Spinner /> : 'Simpan menu'}
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!del} onClose={() => setDel(null)} title="Hapus menu" width="max-w-sm">
        {del && (
          <>
            <div className="p-5 space-y-3">
              <p className="text-[14.5px]">
                <strong>{del.name}</strong> akan dihapus dari daftar. Transaksi yang sudah tersimpan tidak berubah.
              </p>
              {err && <Notice>{err}</Notice>}
            </div>
            <div className="p-5 pt-0 flex gap-2.5">
              <button className="btn btn-quiet flex-1" onClick={() => setDel(null)}>Batal</button>
              <button className="btn btn-danger flex-1" onClick={remove} disabled={busy}>
                {busy ? <Spinner /> : <><Trash2 size={15} />Hapus menu</>}
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
