import { useState, useRef, useEffect } from 'react'
import { Printer, Usb, Bluetooth, Globe, FileUp, Link2 } from 'lucide-react'
import { Modal, Notice, Spinner } from '../components/ui'

const TRANSPORT_CARDS = [
  {
    id: 'rawbt',
    icon: Bluetooth,
    title: 'Bluetooth (lewat RawBT)',
    desc: 'Untuk HP/tablet Android. Butuh aplikasi RawBT terpasang sekali di perangkat ini.',
  },
  {
    id: 'usb',
    icon: Usb,
    title: 'Kabel USB',
    desc: 'Printer dicolok ke laptop, atau ke HP lewat kabel OTG. Tanpa aplikasi tambahan.',
  },
  {
    id: 'browser',
    icon: Globe,
    title: 'Dialog cetak peramban',
    desc: 'Cadangan. Lewat daftar printer sistem, atau simpan sebagai PDF.',
  },
]

export default function PrinterSettings({ open, onClose, printer, settings }) {
  const { config, setConfig, busy, error, clearError } = printer
  const [ok, setOk] = useState('')
  const fileRef = useRef(null)

  useEffect(() => { if (open) { clearError(); setOk('') } }, [open]) // eslint-disable-line

  const flash = (msg) => { setOk(msg); setTimeout(() => setOk(''), 2500) }

  const test = async () => {
    clearError()
    if (await printer.test(settings)) flash('Perintah cetak terkirim.')
  }

  const printFile = async (file) => {
    if (!file) return
    clearError()
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    const done = isPdf ? await printer.pdf(file) : await printer.image(file)
    if (done) flash(isPdf ? 'PDF dikirim ke printer.' : 'Gambar dikirim ke printer.')
  }

  return (
    <Modal open={open} onClose={onClose} title="Pengaturan printer" width="max-w-lg">
      <div className="p-5 space-y-5">
        <p className="muted text-[13.5px]">
          Setelan ini milik perangkat yang sedang Anda pakai, bukan akun. Tablet kasir dan laptop
          pemilik bisa punya printer yang berbeda.
        </p>

        <div>
          <span className="label">Cara menyambung</span>
          <div className="space-y-2">
            {TRANSPORT_CARDS.map((t) => (
              <button key={t.id} onClick={() => setConfig({ transport: t.id })}
                className="w-full text-left p-3 rounded-xl border transition flex gap-3"
                style={config.transport === t.id
                  ? { borderColor: 'var(--enamel)', background: '#F2F6F5' }
                  : { borderColor: 'var(--line)', background: 'var(--card)' }}>
                <t.icon size={17} className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[14px]">{t.title}</p>
                  <p className="muted text-[13px]">{t.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {config.transport === 'rawbt' && (
          <div className="card p-4" style={{ background: 'var(--kunyit-dim)', borderColor: '#EFDCA8' }}>
            <p className="font-semibold text-[13.5px]">Sekali saja di perangkat ini</p>
            <ol className="text-[13.5px] mt-1.5 space-y-1" style={{ paddingLeft: 18, listStyle: 'decimal' }}>
              <li>Pasangkan printer di Setelan Bluetooth Android (PIN umumnya 0000 atau 1234).</li>
              <li>Pasang aplikasi RawBT dari Play Store.</li>
              <li>Buka RawBT, pilih printer yang tadi dipasangkan sebagai printer aktif.</li>
            </ol>
            <a className="btn btn-sm btn-quiet mt-3" target="_blank" rel="noreferrer"
              href="https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter">
              <Link2 size={14} />Buka RawBT di Play Store
            </a>
          </div>
        )}

        {config.transport === 'usb' && (
          <div className="card p-4">
            <p className="font-semibold text-[13.5px]">Pilih perangkat</p>
            <p className="muted text-[13px] mt-1">
              Peramban akan meminta izin sekali untuk printer ini, lalu diingat untuk seterusnya.
            </p>
            <button className="btn btn-sm btn-quiet mt-3" onClick={() => printer.pairUsb()}
              disabled={!printer.usbSupported}>
              <Usb size={14} />Pilih printer USB
            </button>
            {!printer.usbSupported && (
              <p className="text-[13px] mt-2" style={{ color: 'var(--danger)' }}>
                Peramban ini tidak mendukung WebUSB. Pakai Chrome atau Edge.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="label">Rangkap struk</span>
            <input className="field num" inputMode="numeric" value={config.copies}
              onChange={(e) => setConfig({ copies: Math.max(1, Math.min(3, Number(e.target.value) || 1)) })} />
          </div>
          <div>
            <span className="label">Maju kertas (baris)</span>
            <input className="field num" inputMode="numeric" value={config.feedLines}
              onChange={(e) => setConfig({ feedLines: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} />
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-start gap-2.5 text-[14px] cursor-pointer">
            <input type="checkbox" className="mt-1" checked={config.openDrawer}
              onChange={(e) => setConfig({ openDrawer: e.target.checked })} />
            <span>
              <span className="font-semibold">Buka laci kasir saat bayar tunai</span>
              <span className="muted block text-[13px]">Lewat port RJ11 di belakang printer.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-[14px] cursor-pointer">
            <input type="checkbox" className="mt-1" checked={config.cutter}
              onChange={(e) => setConfig({ cutter: e.target.checked })} />
            <span>
              <span className="font-semibold">Printer punya pisau otomatis</span>
              <span className="muted block text-[13px]">C-58BT standar disobek manual, biarkan mati.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-[14px] cursor-pointer">
            <input type="checkbox" className="mt-1" checked={!!config.reportsToThermal}
              onChange={(e) => setConfig({ reportsToThermal: e.target.checked })} />
            <span>
              <span className="font-semibold">Cetak laporan di kertas struk</span>
              <span className="muted block text-[13px]">Matikan bila laporan mau dicetak A4.</span>
            </span>
          </label>
        </div>

        <div className="card p-4">
          <p className="font-semibold text-[13.5px]">Cetak PDF atau gambar</p>
          <p className="muted text-[13px] mt-1">
            Berkas diubah jadi gambar selebar 384 dot lebih dulu, karena printer termal tidak
            mengerti PDF. Halaman A4 akan terbaca kecil di kertas 58 mm.
          </p>
          <button className="btn btn-sm btn-quiet mt-3" onClick={() => fileRef.current?.click()} disabled={busy}>
            <FileUp size={14} />Pilih berkas
          </button>
          <input ref={fileRef} type="file" accept="application/pdf,image/*" hidden
            onChange={(e) => { printFile(e.target.files?.[0]); e.target.value = '' }} />
        </div>

        {error && <Notice>{error}</Notice>}
        {ok && <Notice tone="ok">{ok}</Notice>}
      </div>

      <div className="p-5 pt-0 flex gap-2.5">
        <button className="btn btn-quiet flex-1" onClick={onClose}>Tutup</button>
        <button className="btn btn-primary flex-1" onClick={test} disabled={busy}>
          {busy ? <Spinner /> : <><Printer size={16} />Tes cetak</>}
        </button>
      </div>
    </Modal>
  )
}

export function PrinterButton({ onClick }) {
  return (
    <button className="btn btn-quiet btn-sm" onClick={onClick} title="Pengaturan printer" aria-label="Pengaturan printer">
      <Printer size={15} />
    </button>
  )
}
