import { useState, useEffect, useMemo, useRef } from 'react'
import { UtensilsCrossed, ImageOff, MapPin, Phone } from 'lucide-react'
import { db } from '../lib/db'
import { rp } from '../lib/format'
import { Spinner, Notice } from '../components/ui'

/**
 * Halaman untuk pelanggan yang memindai QR di meja. Tanpa login, hanya baca,
 * dan hanya menampilkan harga toko — harga aplikasi tidak pernah keluar dari sini.
 */
export default function PublicMenu() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [active, setActive] = useState('')
  const refs = useRef({})

  useEffect(() => {
    db.publicMenu()
      .then((d) => {
        setData(d)
        setActive(d.items[0]?.category || '')
      })
      .catch((e) => setErr(e.message))
  }, [])

  const groups = useMemo(() => {
    if (!data) return []
    const map = new Map()
    data.items.forEach((i) => {
      if (!map.has(i.category)) map.set(i.category, [])
      map.get(i.category).push(i)
    })
    return Array.from(map, ([category, items]) => ({ category, items }))
  }, [data])

  /* Tab kategori mengikuti bagian yang sedang terlihat. */
  useEffect(() => {
    if (!groups.length) return
    const obs = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (seen[0]) setActive(seen[0].target.dataset.cat)
      },
      { rootMargin: '-72px 0px -70% 0px' },
    )
    Object.values(refs.current).forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [groups])

  if (err) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 max-w-sm space-y-3 text-center">
          <h1 className="font-extrabold text-[18px]">Menu belum bisa dibuka</h1>
          <Notice>{err}</Notice>
        </div>
      </div>
    )
  }
  if (!data) return <div className="min-h-screen grid place-items-center"><Spinner size={26} /></div>

  const r = data.restaurant

  return (
    <div className="min-h-screen">
      <header className="chrome px-5 pt-9 pb-8">
        <div className="mx-auto" style={{ maxWidth: 760 }}>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg grid place-items-center" style={{ background: 'var(--kunyit)' }}>
              <UtensilsCrossed size={15} color="#2A1E00" />
            </div>
            <span className="num text-[11.5px] font-semibold tracking-wider" style={{ color: 'var(--kunyit)' }}>DAFTAR MENU</span>
          </div>
          <h1 className="text-white font-extrabold" style={{ fontSize: 32, lineHeight: 1.1, letterSpacing: '-.025em' }}>{r.name}</h1>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-[13.5px]" style={{ color: '#9FBAB4' }}>
            {r.address && <span className="flex items-center gap-1.5"><MapPin size={13} />{r.address}</span>}
            {r.phone && <span className="flex items-center gap-1.5"><Phone size={13} />{r.phone}</span>}
          </div>
        </div>
      </header>

      <nav className="sticky top-0 z-10 px-5 py-2.5 overflow-x-auto scroll"
        style={{ background: 'rgba(244,242,235,.92)', backdropFilter: 'blur(8px)', borderBottom: '1px solid var(--line)' }}>
        <div className="mx-auto flex gap-2" style={{ maxWidth: 760 }}>
          {groups.map((g) => (
            <button key={g.category} className="btn btn-sm"
              onClick={() => refs.current[g.category]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              style={active === g.category
                ? { background: 'var(--enamel)', color: '#fff' }
                : { background: 'var(--card)', border: '1px solid var(--line)' }}>
              {g.category}
            </button>
          ))}
        </div>
      </nav>

      <main className="px-5 py-6 mx-auto" style={{ maxWidth: 760 }}>
        {groups.length === 0 && (
          <p className="muted text-[14px] text-center py-16">Menu belum diisi. Silakan tanyakan ke petugas.</p>
        )}

        {groups.map((g) => (
          <section key={g.category} data-cat={g.category} ref={(el) => (refs.current[g.category] = el)}
            style={{ scrollMarginTop: 64 }} className="mb-8">
            <h2 className="font-extrabold text-[19px] tracking-tight mb-3">{g.category}</h2>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(232px,1fr))' }}>
              {g.items.map((it) => (
                <article key={it.id} className="card overflow-hidden flex flex-col">
                  <div style={{ aspectRatio: '4 / 3', background: 'var(--line-soft)' }} className="grid place-items-center">
                    {it.image_url ? (
                      <img src={it.image_url} alt={it.name} loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    ) : (
                      <ImageOff size={20} className="muted" />
                    )}
                  </div>
                  <div className="p-3.5 flex items-start justify-between gap-3">
                    <p className="font-semibold text-[15px] leading-snug">{it.name}</p>
                    <span className="num font-semibold text-[15px] shrink-0">{rp(it.price)}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}

        <p className="muted text-[12.5px] text-center pt-4 pb-10">
          Harga dapat berubah sewaktu-waktu. Harga di atas belum termasuk {r.tax_label} {Number(r.tax_rate)}%.
          Pemesanan lewat aplikasi antar dikenakan harga berbeda.
        </p>
      </main>
    </div>
  )
}
