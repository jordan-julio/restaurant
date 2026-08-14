import {
  LayoutGrid, ReceiptText, UtensilsCrossed, BarChart3, Settings2, QrCode as QrIcon,
  Store, Bike, Wallet, QrCode, CreditCard, ArrowLeftRight, Smartphone,
} from 'lucide-react'

export const CHANNELS = {
  toko:  { label: 'Toko',     icon: Store, online: false },
  grab:  { label: 'GrabFood', icon: Bike,  online: true },
  gojek: { label: 'GoFood',   icon: Bike,  online: true },
}

export const PAYMENTS = {
  tunai:    { label: 'Tunai',    icon: Wallet },
  qris:     { label: 'QRIS',     icon: QrCode },
  debit:    { label: 'Debit',    icon: CreditCard },
  transfer: { label: 'Transfer', icon: ArrowLeftRight },
  aplikasi: { label: 'Aplikasi', icon: Smartphone },
}

export const ROLES = {
  owner:    { label: 'Pemilik',  desc: 'Semua akses, termasuk pengaturan dan pengguna' },
  admin:    { label: 'Admin',    desc: 'Kasir, menu, dan laporan' },
  employee: { label: 'Karyawan', desc: 'Kasir dan cetak ulang struk hari ini' },
}

export const NAV = [
  { id: 'kasir',      label: 'Kasir',      icon: LayoutGrid,      roles: ['owner', 'admin', 'employee'] },
  { id: 'transaksi',  label: 'Transaksi',  icon: ReceiptText,     roles: ['owner', 'admin', 'employee'] },
  { id: 'menu',       label: 'Menu',       icon: UtensilsCrossed, roles: ['owner', 'admin'] },
  { id: 'qrmenu',     label: 'Menu QR',    icon: QrIcon,          roles: ['owner', 'admin'] },
  { id: 'laporan',    label: 'Laporan',    icon: BarChart3,       roles: ['owner', 'admin'] },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings2,       roles: ['owner'] },
]
