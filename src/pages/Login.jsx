import { useState } from 'react'
import { UtensilsCrossed, ArrowRight } from 'lucide-react'
import { supabase } from '../lib/db'
import { Notice, Spinner } from '../components/ui'

export default function Login() {
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr(''); setMsg('')
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signUp({
          email: email.trim(), password, options: { data: { name: name.trim() } },
        })
        if (error) throw error
        const { error: e2 } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (e2) setMsg('Akun dibuat. Silakan masuk.')
      }
    } catch (e2) {
      setErr(
        /invalid login/i.test(e2.message) ? 'Email atau kata sandi salah.'
        : /already registered/i.test(e2.message) ? 'Email ini sudah terdaftar. Masuk saja.'
        : e2.message
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="chrome hidden lg:flex flex-col justify-between p-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg grid place-items-center" style={{ background: 'var(--kunyit)' }}>
            <UtensilsCrossed size={17} color="#2A1E00" />
          </div>
          <span className="font-extrabold text-[17px] text-white tracking-tight">Kasir Warung</span>
        </div>
        <div>
          <p className="num text-[13px]" style={{ color: 'var(--kunyit)' }}>01 — CATAT · 02 — CETAK · 03 — REKAP</p>
          <h1 className="text-white font-extrabold mt-3" style={{ fontSize: 40, lineHeight: 1.08, letterSpacing: '-.025em' }}>
            Satu layar untuk<br />pesanan meja<br />dan pesanan online.
          </h1>
          <p className="mt-4 text-[15px]" style={{ color: '#9FBAB4', maxWidth: 380 }}>
            Harga toko dan harga aplikasi dipisah otomatis, jadi laporan harian selalu memakai angka yang benar.
          </p>
        </div>
        <p className="text-[12.5px]" style={{ color: '#7A9791' }}>
          Data tersimpan di server, bisa dibuka dari perangkat mana pun.
        </p>
      </div>

      <div className="flex flex-col items-center justify-center p-6">
        <form onSubmit={submit} className="w-full" style={{ maxWidth: 350 }}>
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-8">
            <div className="w-8 h-8 rounded-lg grid place-items-center" style={{ background: 'var(--kunyit)' }}>
              <UtensilsCrossed size={17} color="#2A1E00" />
            </div>
            <span className="font-extrabold text-[17px] tracking-tight">Kasir Warung</span>
          </div>

          <h2 className="font-bold text-[22px] tracking-tight">
            {mode === 'signin' ? 'Masuk' : 'Buat akun pemilik'}
          </h2>
          <p className="muted text-[14px] mt-1 mb-6">
            {mode === 'signin'
              ? 'Gunakan email dan kata sandi dari pemilik warung.'
              : 'Akun pertama yang dibuat otomatis menjadi Pemilik.'}
          </p>

          <div className="space-y-4">
            {mode === 'signup' && (
              <div>
                <span className="label">Nama</span>
                <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Anda" required />
              </div>
            )}
            <div>
              <span className="label">Email</span>
              <input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@warung.com" required autoComplete="username" />
            </div>
            <div>
              <span className="label">Kata sandi</span>
              <input type="password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimal 6 karakter" required minLength={6} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
            </div>
          </div>

          {err && <div className="mt-4"><Notice>{err}</Notice></div>}
          {msg && <div className="mt-4"><Notice tone="ok">{msg}</Notice></div>}

          <button type="submit" className="btn btn-primary w-full mt-5" style={{ height: 48 }} disabled={busy}>
            {busy ? <Spinner /> : <>{mode === 'signin' ? 'Masuk' : 'Buat akun'}<ArrowRight size={17} /></>}
          </button>

          <button
            type="button"
            className="btn btn-quiet w-full mt-2.5"
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setErr(''); setMsg('') }}
          >
            {mode === 'signin' ? 'Warung baru? Buat akun pemilik' : 'Sudah punya akun? Masuk'}
          </button>

          <p className="muted text-[12.5px] mt-6 text-center">
            Akun karyawan dibuat oleh pemilik lewat halaman Pengaturan.
          </p>
        </form>
      </div>
    </div>
  )
}
