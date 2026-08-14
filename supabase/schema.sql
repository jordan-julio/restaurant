-- =====================================================================
--  Kasir Warung — skema lengkap. Jalankan sekali di Supabase SQL Editor.
--  Aman dijalankan ulang (idempotent).
-- =====================================================================

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('owner','admin','employee');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  name       text not null,
  role       public.app_role not null default 'employee',
  active     boolean not null default false,
  created_at timestamptz not null default now()
);

-- Peran pemanggil. NULL bila akun nonaktif -> semua policy gagal.
create or replace function public.auth_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_staff() returns boolean
language sql stable set search_path = public as $$ select public.auth_role() is not null $$;

create or replace function public.is_manager() returns boolean
language sql stable set search_path = public as $$ select public.auth_role() in ('owner','admin') $$;

create or replace function public.is_owner() returns boolean
language sql stable set search_path = public as $$ select public.auth_role() = 'owner' $$;

-- Akun pertama yang mendaftar otomatis jadi Pemilik dan langsung aktif.
-- Akun berikutnya masuk sebagai Karyawan nonaktif sampai Pemilik menyetujui.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_first boolean;
begin
  select count(*) = 0 into v_first from public.profiles;
  insert into public.profiles (id, name, role, active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(new.email,'@',1)),
    case when v_first then 'owner'::public.app_role else 'employee'::public.app_role end,
    v_first
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- settings
create table if not exists public.settings (
  id            boolean primary key default true check (id),
  name          text not null default 'Warung Sari Rasa',
  address       text not null default 'Jl. Raya Ngelom 88, Sidoarjo',
  phone         text not null default '0812-3456-7890',
  footer        text not null default 'Terima kasih, selamat menikmati!',
  tax_label     text not null default 'PPN',
  tax_rate      numeric(5,2) not null default 11,
  online_markup numeric(5,2) not null default 30,
  updated_at    timestamptz not null default now()
);
insert into public.settings (id) values (true) on conflict (id) do nothing;

-- ---------------------------------------------------------------- menu
create table if not exists public.menu_items (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  category     text not null default 'Makanan',
  price        integer not null check (price >= 0),
  price_online integer not null check (price_online >= 0),
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------- transaksi
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  code         text not null,
  biz_date     date not null,
  created_at   timestamptz not null default now(),
  channel      text not null check (channel in ('toko','grab','gojek')),
  payment      text not null check (payment in ('tunai','qris','debit','transfer','aplikasi')),
  customer     text,
  cashier_id   uuid references public.profiles(id) on delete set null,
  cashier_name text not null,
  subtotal     integer not null,
  tax          integer not null,
  total        integer not null,
  tax_rate     numeric(5,2) not null,
  paid         integer not null,
  voided       boolean not null default false,
  voided_at    timestamptz,
  voided_by    uuid references public.profiles(id) on delete set null,
  unique (biz_date, code)
);
create index if not exists transactions_date_idx on public.transactions (biz_date desc, created_at desc);

create table if not exists public.transaction_items (
  id             bigserial primary key,
  transaction_id uuid not null references public.transactions on delete cascade,
  menu_item_id   uuid references public.menu_items(id) on delete set null,
  name           text not null,
  qty            integer not null check (qty > 0),
  price          integer not null check (price >= 0)
);
create index if not exists transaction_items_tx_idx on public.transaction_items (transaction_id);

-- ---------------------------------------------------------------- RLS
alter table public.profiles          enable row level security;
alter table public.settings          enable row level security;
alter table public.menu_items        enable row level security;
alter table public.transactions      enable row level security;
alter table public.transaction_items enable row level security;

drop policy if exists profiles_read    on public.profiles;
drop policy if exists profiles_update  on public.profiles;
drop policy if exists profiles_delete  on public.profiles;
create policy profiles_read   on public.profiles for select to authenticated
  using (public.is_staff() or id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy profiles_delete on public.profiles for delete to authenticated
  using (public.is_owner() and id <> auth.uid());

drop policy if exists settings_read   on public.settings;
drop policy if exists settings_update on public.settings;
create policy settings_read   on public.settings for select to authenticated using (public.is_staff());
create policy settings_update on public.settings for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

drop policy if exists menu_read  on public.menu_items;
drop policy if exists menu_write on public.menu_items;
create policy menu_read  on public.menu_items for select to authenticated using (public.is_staff());
create policy menu_write on public.menu_items for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- Karyawan hanya melihat transaksi miliknya sendiri hari ini (untuk cetak ulang).
drop policy if exists tx_read  on public.transactions;
drop policy if exists tx_void  on public.transactions;
create policy tx_read on public.transactions for select to authenticated
  using (
    public.is_manager()
    or (public.auth_role() = 'employee'
        and cashier_id = auth.uid()
        and biz_date = (now() at time zone 'Asia/Jakarta')::date)
  );
create policy tx_void on public.transactions for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

drop policy if exists tx_items_read on public.transaction_items;
create policy tx_items_read on public.transaction_items for select to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id));

-- Penulisan transaksi hanya lewat RPC di bawah, tidak ada policy insert langsung.

-- ---------------------------------------------------------------- RPC: simpan transaksi
create or replace function public.create_transaction(
  p_channel  text,
  p_payment  text,
  p_customer text,
  p_items    jsonb,
  p_tax_rate numeric,
  p_paid     integer
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_date  date := (now() at time zone 'Asia/Jakarta')::date;
  v_sub   integer;
  v_tax   integer;
  v_total integer;
  v_seq   integer;
  v_code  text;
  v_name  text;
  v_id    uuid;
begin
  if public.auth_role() is null then
    raise exception 'Akun belum aktif. Hubungi pemilik.';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Pesanan masih kosong.';
  end if;

  select coalesce(sum((i->>'qty')::int * (i->>'price')::int), 0)
    into v_sub from jsonb_array_elements(p_items) i;

  v_tax   := round(v_sub * coalesce(p_tax_rate, 0) / 100.0);
  v_total := v_sub + v_tax;

  select name into v_name from public.profiles where id = auth.uid();

  -- nomor struk berurutan per hari, aman dari tabrakan antar kasir
  perform pg_advisory_xact_lock(hashtext('trx-' || v_date::text));
  select coalesce(max(split_part(code, '-', 2)::int), 0) + 1
    into v_seq from public.transactions where biz_date = v_date;
  v_code := to_char(v_date, 'YYMMDD') || '-' || lpad(v_seq::text, 3, '0');

  insert into public.transactions (
    code, biz_date, channel, payment, customer, cashier_id, cashier_name,
    subtotal, tax, total, tax_rate, paid)
  values (
    v_code, v_date, p_channel, p_payment, nullif(btrim(coalesce(p_customer,'')), ''),
    auth.uid(), v_name, v_sub, v_tax, v_total, coalesce(p_tax_rate,0),
    greatest(coalesce(p_paid, v_total), v_total))
  returning id into v_id;

  insert into public.transaction_items (transaction_id, menu_item_id, name, qty, price)
  select v_id,
         nullif(i->>'menu_item_id','')::uuid,
         i->>'name',
         (i->>'qty')::int,
         (i->>'price')::int
  from jsonb_array_elements(p_items) i;

  return (
    select to_jsonb(t) || jsonb_build_object(
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', ti.name, 'qty', ti.qty, 'price', ti.price)), '[]'::jsonb)
                from public.transaction_items ti where ti.transaction_id = t.id))
    from public.transactions t where t.id = v_id);
end $$;

revoke all on function public.create_transaction(text,text,text,jsonb,numeric,integer) from public;
grant execute on function public.create_transaction(text,text,text,jsonb,numeric,integer) to authenticated;

-- ---------------------------------------------------------------- RPC: laporan
-- security invoker: RLS tetap berlaku, jadi hanya manajer yang dapat data penuh.
create or replace function public.sales_report(p_from date, p_to date)
returns jsonb language sql stable set search_path = public as $$
with tx as (
  select * from public.transactions
  where not voided and biz_date between p_from and p_to
),
li as (
  select ti.* from public.transaction_items ti join tx on tx.id = ti.transaction_id
),
day_qty as (
  select t.biz_date d, coalesce(sum(i.qty), 0) qty
  from tx t left join li i on i.transaction_id = t.id group by t.biz_date
),
days as (
  select t.biz_date d, count(*) n, sum(t.subtotal) sub, sum(t.tax) tax, sum(t.total) total,
         (select qty from day_qty q where q.d = t.biz_date) qty
  from tx t group by t.biz_date
)
select jsonb_build_object(
  'totals', (select jsonb_build_object(
      'sub',   coalesce(sum(subtotal), 0),
      'tax',   coalesce(sum(tax), 0),
      'total', coalesce(sum(total), 0),
      'count', count(*),
      'qty',   (select coalesce(sum(qty), 0) from li)) from tx),
  'by_payment', (select coalesce(jsonb_object_agg(payment, jsonb_build_object('n', n, 'total', total)), '{}'::jsonb)
                 from (select payment, count(*) n, sum(total) total from tx group by payment) s),
  'by_channel', (select coalesce(jsonb_object_agg(channel, jsonb_build_object('n', n, 'total', total)), '{}'::jsonb)
                 from (select channel, count(*) n, sum(total) total from tx group by channel) s),
  'by_day', (select coalesce(jsonb_agg(jsonb_build_object(
      'date', d, 'n', n, 'sub', sub, 'tax', tax, 'total', total, 'qty', qty) order by d desc), '[]'::jsonb) from days),
  'top', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'total', total) order by qty desc), '[]'::jsonb)
          from (select name, sum(qty) qty, sum(qty * price) total from li group by name order by sum(qty) desc limit 8) s)
);
$$;

grant execute on function public.sales_report(date, date) to authenticated;

-- ---------------------------------------------------------------- menu contoh
insert into public.menu_items (name, category, price, price_online)
select * from (values
  ('Nasi Goreng Spesial','Makanan',25000,32500),
  ('Mie Goreng Jawa','Makanan',23000,30000),
  ('Ayam Bakar Madu','Makanan',32000,41500),
  ('Sate Ayam 10 Tusuk','Makanan',30000,39000),
  ('Soto Ayam Lamongan','Makanan',22000,28500),
  ('Gado-Gado','Makanan',20000,26000),
  ('Nasi Putih','Makanan',6000,8000),
  ('Es Teh Manis','Minuman',6000,8000),
  ('Es Jeruk','Minuman',9000,12000),
  ('Kopi Susu Gula Aren','Minuman',18000,23500),
  ('Jus Alpukat','Minuman',20000,26000),
  ('Air Mineral','Minuman',5000,6500)
) as v(name, category, price, price_online)
where not exists (select 1 from public.menu_items);
