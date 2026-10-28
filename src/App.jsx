import { useState, useEffect, useCallback } from 'react'
import { UtensilsCrossed, LogOut, Clock } from 'lucide-react'
import { NAV, ROLES, PAYMENTS } from './lib/constants'
import { rp, dayKey, fmtDate } from './lib/format'
import { supabase, configured, db } from './lib/db'
import { Spinner, Slip, Notice } from './components/ui'
import Login from './pages/Login'
import Kasir from './pages/Kasir'
import MenuPage from './pages/MenuPage'
import Transaksi from './pages/Transaksi'
import Laporan from './pages/Laporan'
import Pengaturan from './pages/Pengaturan'
import QrMenu from './pages/QrMenu'
import PublicMenu from './pages/PublicMenu'
import { usePrinter } from './print/usePrinter'
import PrinterSettings, { PrinterButton } from './print/PrinterSettings'

/** Satu-satunya halaman tanpa login: dibuka pelanggan lewat QR di meja. */
const isPublicMenuRoute = () => window.location.pathname.replace(/\/+$/, '') === '/menu'

export default function App() {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [profile, setProfile] = useState(null)
  const [settings, setSettings] = useState(null)
  const [menu, setMenu] = useState([])
  const [loadErr, setLoadErr] = useState('')
  const [page, setPage] = useState('kasir')
  const [printJob, setPrintJob] = useState(null)
  const [printerOpen, setPrinterOpen] = useState(false)
  const printer = usePrinter()
  const [refreshKey, setRefreshKey] = useState(0)
  const [todaySum, setTodaySum] = useState({ n: 0, total: 0 })

  /* ------------------------------------------------------------ sesi */
  useEffect(() => {
    if (!configured) { setAuthReady(true); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      if (!s) { setProfile(null); setSettings(null); setMenu([]) }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  /* ------------------------------------------------------------ data */
  const loadAll = useCallback(async () => {
    setLoadErr('')
    try {
      const p = await db.myProfile(session.user.id)
      setProfile(p)
      if (!p || !p.active) return
      const [s, m] = await Promise.all([db.getSettings(), db.listMenu()])
      setSettings(s); setMenu(m)
    } catch (e) {
      setLoadErr(e.message)
    }
  }, [session])

  useEffect(() => { if (session) loadAll() }, [session, loadAll])

  const refreshToday = useCallback(async () => {
    try {
      const t = dayKey()
      const rows = await db.listTransactions({ from: t, to: t })
      const live = rows.filter((r) => !r.void)
      setTodaySum({ n: live.length, total: live.reduce((s, r) => s + r.total, 0) })
    } catch { /* karyawan hanya melihat miliknya sendiri; abaikan */ }
  }, [])

  useEffect(() => { if (settings) refreshToday() }, [settings, refreshToday])

  const onSaved = () => { refreshToday(); setRefreshKey((k) => k + 1) }

  const doPrint = (job) => {
    const viaBrowser = () => {
      setPrintJob(job)
      setTimeout(() => window.print(), 150)
    }
    if (job.type === 'struk') return printer.receipt(job.tx, settings, viaBrowser)
    if (job.type === 'laporan' && printer.config.reportsToThermal) {
      return printer.report(job.data, settings, { from: job.from, to: job.to }, viaBrowser)
    }
    viaBrowser()
  }

  /* ------------------------------------------------------------ layar khusus */
  if (!configured) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 max-w-md space-y-3">
          <h1 className="font-extrabold text-[19px]">Aplikasi belum tersambung</h1>
          <p className="muted text-[14px]">
            Isi <span className="num">VITE_SUPABASE_URL</span> dan <span className="num">VITE_SUPABASE_ANON_KEY</span> pada
            berkas <span className="num">.env</span> (atau di Environment Variables Vercel), lalu jalankan ulang aplikasi.
          </p>
          <p className="muted text-[13px]">Langkah lengkapnya ada di README.md.</p>
        </div>
      </div>
    )
  }

  if (isPublicMenuRoute()) return <PublicMenu />

  if (!authReady) return <div className="min-h-screen grid place-items-center"><Spinner size={26} /></div>
  if (!session) return <Login />

  if (profile && !profile.active) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 max-w-sm text-center space-y-4">
          <Clock size={22} className="muted mx-auto" />
          <div>
            <h1 className="font-extrabold text-[18px]">Menunggu persetujuan</h1>
            <p className="muted text-[14px] mt-1">Akun Anda sudah dibuat. Pemilik warung perlu mengaktifkannya lebih dulu.</p>
          </div>
          <button className="btn btn-quiet w-full" onClick={() => supabase.auth.signOut()}>Keluar</button>
        </div>
      </div>
    )
  }

  if (loadErr) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 max-w-md space-y-4">
          <h1 className="font-extrabold text-[18px]">Data gagal dimuat</h1>
          <Notice>{loadErr}</Notice>
          <p className="muted text-[13.5px]">Pastikan berkas schema.sql sudah dijalankan di Supabase SQL Editor.</p>
          <div className="flex gap-2.5">
            <button className="btn btn-quiet flex-1" onClick={() => supabase.auth.signOut()}>Keluar</button>
            <button className="btn btn-primary flex-1" onClick={loadAll}>Coba lagi</button>
          </div>
        </div>
      </div>
    )
  }

  if (!profile || !settings) return <div className="min-h-screen grid place-items-center"><Spinner size={26} /></div>

  /* ------------------------------------------------------------ kerangka */
  const nav = NAV.filter((n) => n.roles.includes(profile.role))
  const active = nav.some((n) => n.id === page) ? page : 'kasir'

  return (
    <>
      <div className="h-screen flex overflow-hidden">
        <nav className="chrome w-[76px] lg:w-[212px] shrink-0 flex flex-col no-print">
          <div className="px-4 lg:px-5 py-5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg grid place-items-center shrink-0" style={{ background: 'var(--kunyit)' }}>
              <UtensilsCrossed size={17} color="#2A1E00" />
            </div>
            <span className="font-extrabold text-[15px] text-white tracking-tight hidden lg:block truncate">{settings.name}</span>
          </div>

          <div className="px-2.5 lg:px-3 space-y-1 flex-1">
            {nav.map((n) => (
              <button key={n.id} onClick={() => setPage(n.id)} title={n.label}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition text-[14px] font-semibold justify-center lg:justify-start"
                style={active === n.id
                  ? { background: 'var(--kunyit)', color: '#2A1E00' }
                  : { color: '#A9C2BD', background: 'transparent' }}>
                <n.icon size={18} className="shrink-0" />
                <span className="hidden lg:block">{n.label}</span>
              </button>
            ))}
          </div>

          <div className="p-2.5 lg:p-3">
            {profile.role !== 'employee' && (
              <div className="hidden lg:block px-3 py-3 rounded-xl mb-2" style={{ background: 'var(--enamel-soft)' }}>
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: '#7FA49D' }}>Penjualan hari ini</p>
                <p className="num font-semibold text-white text-[17px] mt-0.5">{rp(todaySum.total)}</p>
                <p className="text-[12px] num" style={{ color: '#7FA49D' }}>{todaySum.n} transaksi</p>
              </div>
            )}
            <button onClick={() => supabase.auth.signOut()} title="Keluar"
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] font-semibold justify-center lg:justify-start"
              style={{ color: '#A9C2BD' }}>
              <LogOut size={18} /><span className="hidden lg:block">Keluar</span>
            </button>
          </div>
        </nav>

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="shrink-0 px-4 lg:px-5 h-[60px] flex items-center gap-3 no-print"
            style={{ background: 'var(--card)', borderBottom: '1px solid var(--line)' }}>
            <div className="min-w-0">
              <p className="font-bold text-[15px] truncate">{nav.find((n) => n.id === active)?.label}</p>
              <p className="muted text-[12.5px] num truncate">{fmtDate(dayKey())}</p>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="font-semibold text-[13.5px] leading-tight">{profile.name}</p>
                <p className="muted text-[12px]">{ROLES[profile.role].label}</p>
              </div>
              <div className="w-9 h-9 rounded-full grid place-items-center font-bold text-[13px] shrink-0"
                style={{ background: 'var(--enamel)', color: '#fff' }}>
                {profile.name.slice(0, 2).toUpperCase()}
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-auto scroll no-print">
            {active === 'kasir' && (
              <Kasir menu={menu} settings={settings} onSaved={onSaved} onPrint={doPrint} />
            )}
            {active === 'transaksi' && (
              <Transaksi settings={settings} profile={profile} onPrint={doPrint} refreshKey={refreshKey} />
            )}
            {active === 'menu' && (
              <MenuPage menu={menu} setMenu={setMenu} settings={settings} />
            )}
            {active === 'laporan' && (
              <Laporan settings={settings} onPrint={doPrint} refreshKey={refreshKey} />
            )}
            {active === 'qrmenu' && (
              <QrMenu settings={settings} onPrint={doPrint} />
            )}
            {active === 'pengaturan' && (
              <Pengaturan settings={settings} setSettings={setSettings} profile={profile} />
            )}
          </main>
        </div>
      </div>

      {/* permukaan cetak */}
      <div id="print-root">
        <style>{`@page{size:${printJob?.type === 'struk' ? '80mm auto' : 'A4'};margin:${printJob?.type === 'struk' ? '3mm' : printJob?.type === 'qr' ? '0' : '10mm'}}`}</style>
        {printJob?.type === 'struk' && <Slip tx={printJob.tx} settings={settings} />}
        {printJob?.type === 'qr' && (
          <div className="qrsheet">
            {[0, 1, 2, 3].map((i) => (
              <div className="qrcard" key={i}>
                <p className="qrcard-eyebrow">PINDAI UNTUK LIHAT MENU</p>
                <p className="qrcard-name">{printJob.name}</p>
                <img src={printJob.png} alt="" className="qrcard-img" />
                <p className="qrcard-url">{printJob.url}</p>
              </div>
            ))}
          </div>
        )}
        {printJob?.type === 'laporan' && (
          <div className="sheet">
            <h1 style={{ fontSize: 18, margin: 0 }}>{settings.name}</h1>
            <p style={{ margin: '2px 0 12px', fontSize: 12 }}>
              Laporan penjualan · {fmtDate(printJob.from)} — {fmtDate(printJob.to)}
            </p>
            <table style={{ marginBottom: 14 }}>
              <tbody>
                <tr><td>Total penjualan (termasuk {settings.taxLabel})</td><td className="n">{rp(printJob.data.totals.total)}</td></tr>
                <tr><td>{settings.taxLabel}</td><td className="n">{rp(printJob.data.totals.tax)}</td></tr>
                <tr><td>Total produk terjual</td><td className="n">{printJob.data.totals.qty}</td></tr>
                <tr><td>Total transaksi</td><td className="n">{printJob.data.totals.count}</td></tr>
              </tbody>
            </table>
            <h2 style={{ fontSize: 13, margin: '0 0 6px' }}>Rekap per hari</h2>
            <table style={{ marginBottom: 14 }}>
              <thead><tr><th>Tanggal</th><th className="n">Trx</th><th className="n">Produk</th><th className="n">{settings.taxLabel}</th><th className="n">Total</th></tr></thead>
              <tbody>
                {printJob.data.by_day.map((d) => (
                  <tr key={d.date}>
                    <td>{fmtDate(d.date)}</td><td className="n">{d.n}</td><td className="n">{d.qty}</td>
                    <td className="n">{rp(d.tax)}</td><td className="n">{rp(d.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h2 style={{ fontSize: 13, margin: '0 0 6px' }}>Per jenis bayar</h2>
            <table>
              <thead><tr><th>Jenis</th><th className="n">Trx</th><th className="n">Total</th></tr></thead>
              <tbody>
                {Object.entries(printJob.data.by_payment).map(([k, v]) => (
                  <tr key={k}><td>{PAYMENTS[k].label}</td><td className="n">{v.n}</td><td className="n">{rp(v.total)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
