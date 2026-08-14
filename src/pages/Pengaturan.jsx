import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, ShieldCheck } from 'lucide-react'
import { ROLES } from '../lib/constants'
import { db } from '../lib/db'
import { Modal, Notice, Spinner } from '../components/ui'

export default function Pengaturan({ settings, setSettings, profile }) {
  const [form, setForm] = useState(settings)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')

  const [staff, setStaff] = useState([])
  const [edit, setEdit] = useState(null)      // { id?, name, role, email?, password? }
  const [del, setDel] = useState(null)
  const [staffErr, setStaffErr] = useState('')
  const [staffBusy, setStaffBusy] = useState(false)

  useEffect(() => setForm(settings), [settings])
  useEffect(() => { db.listProfiles().then(setStaff).catch((e) => setStaffErr(e.message)) }, [])

  const commit = async () => {
    setBusy(true); setErr('')
    try {
      const next = await db.updateSettings({
        ...form,
        taxRate: Math.max(0, Math.min(100, Number(form.taxRate) || 0)),
        onlineMarkup: Math.max(0, Number(form.onlineMarkup) || 0),
      })
      setSettings(next)
      setSaved(true); setTimeout(() => setSaved(false), 2000)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const saveStaff = async () => {
    setStaffBusy(true); setStaffErr('')
    try {
      if (edit.id) {
        const p = await db.updateProfile(edit.id, { name: edit.name.trim(), role: edit.role, active: edit.active })
        setStaff((s) => s.map((x) => (x.id === p.id ? p : x)))
      } else {
        const p = await db.createStaff({
          email: edit.email.trim(), password: edit.password, name: edit.name.trim(), role: edit.role,
        })
        setStaff((s) => [...s, p])
      }
      setEdit(null)
    } catch (e) { setStaffErr(e.message) } finally { setStaffBusy(false) }
  }

  const removeStaff = async () => {
    setStaffBusy(true)
    try {
      await db.deleteProfile(del.id)
      setStaff((s) => s.filter((x) => x.id !== del.id))
      setDel(null)
    } catch (e) { setStaffErr(e.message) } finally { setStaffBusy(false) }
  }

  const valid = edit && edit.name.trim() && (edit.id || (edit.email?.includes('@') && edit.password?.length >= 6))

  return (
    <div className="p-4 lg:p-5 space-y-4 max-w-4xl">
      <div>
        <h1 className="font-extrabold text-[21px] tracking-tight">Pengaturan</h1>
        <p className="muted text-[13.5px]">Identitas struk, pajak, dan siapa saja yang boleh masuk.</p>
      </div>

      <div className="card p-5 space-y-4">
        <h3 className="font-bold text-[15px]">Identitas di struk</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><span className="label">Nama restoran</span>
            <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><span className="label">Telepon</span>
            <input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        </div>
        <div><span className="label">Alamat</span>
          <input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        <div><span className="label">Kalimat penutup struk</span>
          <input className="field" value={form.footer} onChange={(e) => setForm({ ...form, footer: e.target.value })} /></div>
      </div>

      <div className="card p-5 space-y-4">
        <h3 className="font-bold text-[15px]">Pajak dan harga aplikasi</h3>
        <div className="grid sm:grid-cols-3 gap-4">
          <div><span className="label">Label pajak</span>
            <input className="field" value={form.taxLabel} onChange={(e) => setForm({ ...form, taxLabel: e.target.value })} /></div>
          <div><span className="label">Tarif pajak (%)</span>
            <input className="field num" inputMode="decimal" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} /></div>
          <div><span className="label">Markup online (%)</span>
            <input className="field num" inputMode="decimal" value={form.onlineMarkup} onChange={(e) => setForm({ ...form, onlineMarkup: e.target.value })} /></div>
        </div>
        <p className="muted text-[13px]">
          Markup hanya dipakai sebagai usulan saat mengisi harga aplikasi di halaman Menu. Harga tiap item tetap bisa diatur sendiri.
        </p>
        {err && <Notice>{err}</Notice>}
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" onClick={commit} disabled={busy}>
            {busy ? <Spinner /> : 'Simpan pengaturan'}
          </button>
          {saved && <span className="text-[13.5px] font-semibold" style={{ color: 'var(--settle)' }}>Pengaturan tersimpan.</span>}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between border-b hair">
          <div>
            <h3 className="font-bold text-[15px]">Pengguna</h3>
            <p className="muted text-[13px]">Setiap orang masuk dengan email dan kata sandi sendiri.</p>
          </div>
          <button className="btn btn-primary btn-sm"
            onClick={() => { setStaffErr(''); setEdit({ id: null, name: '', role: 'employee', email: '', password: '', active: true }) }}>
            <Plus size={15} />Tambah pengguna
          </button>
        </div>
        {staffErr && !edit && !del && <div className="p-5 pb-0"><Notice>{staffErr}</Notice></div>}
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {staff.map((u) => (
            <div key={u.id} className="px-5 py-3.5 flex items-center gap-3 row-hover">
              <div className="w-9 h-9 rounded-full grid place-items-center font-bold text-[13px] shrink-0" style={{ background: 'var(--line-soft)' }}>
                {u.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[14.5px] flex items-center gap-2">
                  {u.name}
                  {!u.active && <span className="badge badge-void">Nonaktif</span>}
                  {u.id === profile.id && <span className="badge badge-toko">Anda</span>}
                </p>
                <p className="muted text-[13px] truncate">{ROLES[u.role].label} — {ROLES[u.role].desc}</p>
              </div>
              <button className="btn btn-sm btn-quiet"
                onClick={() => { setStaffErr(''); setEdit({ id: u.id, name: u.name, role: u.role, active: u.active }) }}>
                <Pencil size={13} />Ubah
              </button>
              {u.id !== profile.id && (
                <button className="btn btn-sm btn-danger" onClick={() => setDel(u)} aria-label={`Hapus ${u.name}`}><Trash2 size={13} /></button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5 flex gap-3">
        <ShieldCheck size={18} className="muted shrink-0 mt-0.5" />
        <p className="muted text-[13.5px]">
          Menghapus pengguna di sini mencabut seluruh aksesnya ke data warung. Akun loginnya sendiri baru hilang
          sepenuhnya bila dihapus dari Supabase, di menu Authentication.
        </p>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Ubah pengguna' : 'Tambah pengguna'} width="max-w-md">
        {edit && (
          <>
            <div className="p-5 space-y-4">
              <div><span className="label">Nama</span>
                <input className="field" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Nama karyawan" /></div>

              {!edit.id && (
                <>
                  <div><span className="label">Email untuk masuk</span>
                    <input type="email" className="field" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} placeholder="rian@warung.com" /></div>
                  <div><span className="label">Kata sandi awal</span>
                    <input className="field" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} placeholder="Minimal 6 karakter" /></div>
                </>
              )}

              <div>
                <span className="label">Peran</span>
                <div className="space-y-2">
                  {Object.entries(ROLES).map(([k, r]) => (
                    <button key={k} onClick={() => setEdit({ ...edit, role: k })} className="w-full text-left p-3 rounded-xl border transition"
                      style={edit.role === k
                        ? { borderColor: 'var(--enamel)', background: '#F2F6F5' }
                        : { borderColor: 'var(--line)', background: 'var(--card)' }}>
                      <p className="font-semibold text-[14px]">{r.label}</p>
                      <p className="muted text-[13px]">{r.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {edit.id && (
                <label className="flex items-center gap-2.5 text-[14px] font-semibold cursor-pointer">
                  <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
                  Akun aktif dan boleh masuk
                </label>
              )}

              {staffErr && <Notice>{staffErr}</Notice>}
            </div>
            <div className="p-5 pt-0 flex gap-2.5">
              <button className="btn btn-quiet flex-1" onClick={() => setEdit(null)}>Batal</button>
              <button className="btn btn-primary flex-1" onClick={saveStaff} disabled={!valid || staffBusy}>
                {staffBusy ? <Spinner /> : 'Simpan pengguna'}
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!del} onClose={() => setDel(null)} title="Hapus pengguna" width="max-w-sm">
        {del && (
          <>
            <div className="p-5 space-y-3">
              <p className="text-[14.5px]"><strong>{del.name}</strong> tidak akan bisa membuka aplikasi lagi. Transaksi yang pernah dicatat tetap tersimpan.</p>
              {staffErr && <Notice>{staffErr}</Notice>}
            </div>
            <div className="p-5 pt-0 flex gap-2.5">
              <button className="btn btn-quiet flex-1" onClick={() => setDel(null)}>Batal</button>
              <button className="btn btn-danger flex-1" onClick={removeStaff} disabled={staffBusy}>
                {staffBusy ? <Spinner /> : 'Hapus pengguna'}
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
