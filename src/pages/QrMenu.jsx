import { useState, useEffect } from 'react'
import QRCode from 'qrcode'
import { Printer, Download, Copy, ExternalLink, Check } from 'lucide-react'
import { Spinner, Notice } from '../components/ui'

export default function QrMenu({ settings, onPrint }) {
  const url = `${window.location.origin}/menu`
  const [png, setPng] = useState('')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    QRCode.toDataURL(url, {
      width: 1024,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0E2E29', light: '#FFFFFF' },
    })
      .then(setPng)
      .catch((e) => setErr(e.message))
  }, [url])

  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const download = () => {
    const a = document.createElement('a')
    a.href = png
    a.download = 'qr-menu.png'
    a.click()
  }

  return (
    <div className="p-4 lg:p-5 space-y-4 max-w-4xl">
      <div>
        <h1 className="font-extrabold text-[21px] tracking-tight">Menu QR</h1>
        <p className="muted text-[13.5px]">Tempel di meja. Pelanggan memindai, menu berikut fotonya langsung terbuka.</p>
      </div>

      {err && <Notice>{err}</Notice>}

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-6 flex flex-col items-center justify-center gap-4">
          {png ? (
            <img src={png} alt="Kode QR menu" style={{ width: 232, height: 232, imageRendering: 'pixelated' }} />
          ) : (
            <div style={{ width: 232, height: 232 }} className="grid place-items-center"><Spinner size={24} /></div>
          )}
          <p className="num text-[12.5px] muted break-all text-center">{url}</p>
        </div>

        <div className="space-y-3">
          <div className="card p-5 space-y-3">
            <h3 className="font-bold text-[15px]">Pasang di meja</h3>
            <p className="muted text-[13.5px]">
              Cetak kartu meja untuk dilipat dan diletakkan di setiap meja, atau unduh gambar QR
              bila mau dipasang di stiker, spanduk, atau daftar harga cetak.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button className="btn btn-primary" disabled={!png} onClick={() => onPrint({ type: 'qr', png, url, name: settings.name })}>
                <Printer size={16} />Cetak kartu meja
              </button>
              <button className="btn btn-quiet" disabled={!png} onClick={download}><Download size={16} />Unduh PNG</button>
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="font-bold text-[15px]">Bagikan tautannya</h3>
            <p className="muted text-[13.5px]">Tautan yang sama bisa ditempel di bio Instagram atau dikirim lewat WhatsApp.</p>
            <div className="flex flex-wrap gap-2.5">
              <button className="btn btn-quiet" onClick={copy}>
                {copied ? <><Check size={16} />Tersalin</> : <><Copy size={16} />Salin tautan</>}
              </button>
              <a className="btn btn-quiet" href={url} target="_blank" rel="noreferrer">
                <ExternalLink size={16} />Lihat halaman menu
              </a>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="font-bold text-[15px]">Yang dilihat pelanggan</h3>
            <p className="muted text-[13.5px] mt-1">
              Hanya menu berstatus <strong>Dijual</strong>, beserta foto dan harga toko. Harga aplikasi,
              transaksi, dan laporan tidak ikut terbuka. Menu yang disembunyikan di halaman Menu
              langsung hilang dari sini tanpa perlu mencetak QR baru.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
