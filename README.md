# Kasir Warung

Aplikasi kasir restoran: catat pesanan toko dan online (GrabFood/GoFood) dengan harga
berbeda, cetak struk, dan lihat laporan penjualan per hari. React + Vite + Supabase.

Data disimpan di Supabase, jadi bisa dibuka dari perangkat mana pun dengan akun yang sama.

---

## 1. Siapkan database (5 menit)

1. Buat proyek baru di [supabase.com](https://supabase.com) — pilih region **Southeast Asia (Singapore)**.
2. Buka **SQL Editor → New query**, tempel seluruh isi `supabase/schema.sql`, klik **Run**.
   Skrip ini membuat tabel, aturan akses (RLS), fungsi transaksi & laporan, serta 12 menu contoh.
3. Buka **Authentication → Sign In / Providers → Email** dan **matikan "Confirm email"**.
   Tanpa ini, akun baru tidak bisa langsung dipakai.
4. Buka **Project Settings → API**, salin **Project URL** dan **anon public key**.

> Biarkan "Allow new users to sign up" tetap aktif — dibutuhkan agar pemilik bisa membuat
> akun karyawan dari dalam aplikasi. Akun yang mendaftar sendiri masuk dalam keadaan
> **nonaktif** dan tidak bisa melihat data apa pun sampai pemilik menyetujuinya.

## 2. Jalankan di komputer

```bash
npm install
cp .env.example .env      # lalu isi kedua nilainya
npm run dev
```

`.env`:

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Buka http://localhost:5173 → klik **Warung baru? Buat akun pemilik**.
Akun pertama otomatis menjadi **Pemilik** dan langsung aktif.

## 3. Deploy

**Vercel** (paling cepat)

```bash
npm i -g vercel
vercel
```

Atau push ke GitHub lalu **Import Project** di Vercel. Framework terdeteksi otomatis
sebagai Vite. Tambahkan dua environment variable yang sama seperti di `.env`
(**Settings → Environment Variables**), lalu **Redeploy**.

**Netlify / Cloudflare Pages**: build command `npm run build`, output directory `dist`,
tambahkan dua environment variable yang sama.

---

## Peran pengguna

| | Kasir | Transaksi | Menu | Laporan | Pengaturan |
|---|---|---|---|---|---|
| **Pemilik** | ✓ | semua + batalkan | ✓ | ✓ | ✓ |
| **Admin** | ✓ | semua | ✓ | ✓ | — |
| **Karyawan** | ✓ | miliknya, hari ini | — | — | — |

Batasan ini bukan sekadar menyembunyikan tombol — aturannya ditegakkan di database lewat
Row Level Security, jadi karyawan tetap tidak bisa membaca omzet meski memanggil API langsung.

Pemilik menambah karyawan di **Pengaturan → Tambah pengguna** (nama, email, kata sandi awal,
peran). Karyawan lalu masuk dengan email dan kata sandi itu.

---

## Cara kerjanya

**Harga toko vs harga aplikasi.** Setiap menu punya dua harga. Saat kasir memilih GrabFood
atau GoFood, seluruh pesanan yang sedang terbuka langsung dihitung ulang memakai harga
aplikasi, dan harga itulah yang tersimpan di transaksi. Laporan memakai angka yang benar-benar
ditagihkan, bukan mengalikan ulang di belakang.

**Nomor struk.** Dibuat di database (`create_transaction`) dengan advisory lock, jadi dua
kasir yang menekan Bayar bersamaan tetap mendapat nomor berurutan tanpa tabrakan.
Format `YYMMDD-001`, ulang dari 001 setiap hari.

**Tanggal usaha.** Semua pengelompokan harian memakai zona **Asia/Jakarta**, bukan UTC,
supaya penjualan lewat tengah malam tidak lompat ke tanggal berikutnya.

**Pembatalan.** Transaksi tidak pernah dihapus. Pemilik menandainya batal; struknya tetap
ada sebagai jejak dan otomatis keluar dari laporan.

**Pajak.** Bawaan `PPN 11%`. Banyak rumah makan di Indonesia justru memungut **PB1 10%** —
label dan tarifnya bisa diganti di Pengaturan, dan tarif yang berlaku ikut disimpan di setiap
transaksi sehingga struk lama tidak berubah saat tarif diubah.

**Cetak.** Struk dicetak pada lebar 80 mm (cocok untuk printer termal), laporan pada A4.
Keduanya memakai dialog cetak bawaan browser, jadi bisa langsung ke printer termal USB,
Bluetooth, atau disimpan sebagai PDF.

---

## Struktur berkas

```
supabase/schema.sql     tabel, RLS, fungsi create_transaction & sales_report
src/lib/db.js           klien Supabase + semua akses data
src/lib/constants.js    layanan, jenis bayar, peran, menu navigasi
src/lib/format.js       rupiah, tanggal Asia/Jakarta
src/components/ui.jsx   Modal, Stat, Empty, Notice, Slip (struk)
src/pages/              Login, Kasir, MenuPage, Transaksi, Laporan, Pengaturan
src/App.jsx             sesi, pembatasan peran, kerangka layar, permukaan cetak
```

## Kalau ada yang tidak jalan

| Gejala | Penyebab |
|---|---|
| "Aplikasi belum tersambung" | `.env` belum diisi, atau Vercel belum di-redeploy setelah menambah variable |
| "Data gagal dimuat" | `schema.sql` belum dijalankan di SQL Editor |
| Akun baru tersangkut di "Menunggu persetujuan" | Wajar untuk pendaftaran mandiri — aktifkan lewat Pengaturan |
| Tambah pengguna gagal minta konfirmasi email | "Confirm email" masih aktif di Supabase |
| Menu tidak bisa disimpan | Peran Anda Karyawan; hanya Admin dan Pemilik yang boleh |
