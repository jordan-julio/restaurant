import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configured = Boolean(url && key)

export const supabase = configured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

const ok = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

/** Baris transaksi dari database -> bentuk yang dipakai komponen. */
export const normalizeTx = (row) => ({
  id: row.id,
  code: row.code,
  at: row.created_at,
  bizDate: row.biz_date,
  channel: row.channel,
  payment: row.payment,
  customer: row.customer || '',
  cashier: row.cashier_name,
  cashierId: row.cashier_id,
  subtotal: row.subtotal,
  tax: row.tax,
  total: row.total,
  taxRate: Number(row.tax_rate),
  paid: row.paid,
  void: row.voided,
  items: (row.items || []).map((i) => ({ name: i.name, qty: i.qty, price: i.price })),
})

export const normalizeSettings = (s) => ({
  name: s.name,
  address: s.address,
  phone: s.phone,
  footer: s.footer,
  taxLabel: s.tax_label,
  taxRate: Number(s.tax_rate),
  onlineMarkup: Number(s.online_markup),
})

export const normalizeMenu = (m) => ({
  id: m.id,
  name: m.name,
  cat: m.category,
  price: m.price,
  priceOnline: m.price_online,
  active: m.active,
})

export const db = {
  /* ---------------------------------------------------------- profil */
  async myProfile(userId) {
    const { data, error } = await supabase
      .from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) throw new Error(error.message)
    return data
  },
  listProfiles: () =>
    supabase.from('profiles').select('*').order('created_at').then(ok),
  updateProfile: (id, patch) =>
    supabase.from('profiles').update(patch).eq('id', id).select().single().then(ok),
  deleteProfile: (id) =>
    supabase.from('profiles').delete().eq('id', id).then(ok),

  /** Buat akun staf tanpa mengeluarkan sesi pemilik yang sedang aktif. */
  async createStaff({ email, password, name, role }) {
    const temp = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await temp.auth.signUp({
      email, password, options: { data: { name } },
    })
    if (error) throw new Error(error.message)
    const id = data?.user?.id
    if (!id) throw new Error('Akun dibuat, tetapi butuh konfirmasi email. Matikan "Confirm email" di Supabase.')
    // Pemilik langsung mengaktifkan dan menetapkan peran.
    return db.updateProfile(id, { name, role, active: true })
  },

  /* -------------------------------------------------------- pengaturan */
  getSettings: () =>
    supabase.from('settings').select('*').eq('id', true).single().then(ok).then(normalizeSettings),
  updateSettings: (s) =>
    supabase.from('settings').update({
      name: s.name, address: s.address, phone: s.phone, footer: s.footer,
      tax_label: s.taxLabel, tax_rate: s.taxRate, online_markup: s.onlineMarkup,
      updated_at: new Date().toISOString(),
    }).eq('id', true).select().single().then(ok).then(normalizeSettings),

  /* -------------------------------------------------------------- menu */
  listMenu: () =>
    supabase.from('menu_items').select('*').order('category').order('name')
      .then(ok).then((r) => r.map(normalizeMenu)),
  createMenu: (m) =>
    supabase.from('menu_items').insert({
      name: m.name, category: m.cat, price: m.price, price_online: m.priceOnline, active: m.active,
    }).select().single().then(ok).then(normalizeMenu),
  updateMenu: (id, m) =>
    supabase.from('menu_items').update({
      name: m.name, category: m.cat, price: m.price, price_online: m.priceOnline, active: m.active,
    }).eq('id', id).select().single().then(ok).then(normalizeMenu),
  deleteMenu: (id) =>
    supabase.from('menu_items').delete().eq('id', id).then(ok),

  /* --------------------------------------------------------- transaksi */
  async createTransaction({ channel, payment, customer, items, taxRate, paid }) {
    const { data, error } = await supabase.rpc('create_transaction', {
      p_channel: channel,
      p_payment: payment,
      p_customer: customer || '',
      p_items: items.map((i) => ({
        menu_item_id: i.id || null, name: i.name, qty: i.qty, price: i.price,
      })),
      p_tax_rate: taxRate,
      p_paid: paid,
    })
    if (error) throw new Error(error.message)
    return normalizeTx(data)
  },

  listTransactions: ({ from, to }) =>
    supabase.from('transactions')
      .select('*, items:transaction_items(name,qty,price)')
      .gte('biz_date', from).lte('biz_date', to)
      .order('created_at', { ascending: false })
      .limit(500)
      .then(ok).then((r) => r.map(normalizeTx)),

  voidTransaction: (id) =>
    supabase.from('transactions')
      .update({ voided: true, voided_at: new Date().toISOString() })
      .eq('id', id).select().single().then(ok),

  /* ----------------------------------------------------------- laporan */
  report: (from, to) =>
    supabase.rpc('sales_report', { p_from: from, p_to: to }).then(ok),
}
