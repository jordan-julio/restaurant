-- =====================================================================
--  Migrasi 01 — foto menu + halaman menu publik (QR)
--  Jalankan sekali di Supabase SQL Editor bila database sudah terlanjur
--  dibuat dengan schema.sql versi lama. Aman dijalankan ulang.
-- =====================================================================

-- ---------------------------------------------------------------- kolom foto
alter table public.menu_items add column if not exists image_url text;

-- ---------------------------------------------------------------- bucket foto
insert into storage.buckets (id, name, public)
values ('menu-photos', 'menu-photos', true)
on conflict (id) do update set public = true;

drop policy if exists menu_photos_read   on storage.objects;
drop policy if exists menu_photos_insert on storage.objects;
drop policy if exists menu_photos_update on storage.objects;
drop policy if exists menu_photos_delete on storage.objects;

-- Foto dibaca siapa saja: pelanggan yang memindai QR belum tentu punya akun.
create policy menu_photos_read on storage.objects for select to public
  using (bucket_id = 'menu-photos');

create policy menu_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-photos' and public.is_manager());

create policy menu_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'menu-photos' and public.is_manager())
  with check (bucket_id = 'menu-photos' and public.is_manager());

create policy menu_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'menu-photos' and public.is_manager());

-- ---------------------------------------------------------------- menu publik
-- Satu-satunya pintu untuk pengunjung tanpa akun. Tabel tetap tertutup:
-- fungsi ini hanya membocorkan menu yang dijual dan harga toko — tidak ada
-- harga aplikasi, tidak ada transaksi, tidak ada data pengguna.
create or replace function public.public_menu()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'restaurant', (
      select jsonb_build_object(
        'name', name, 'address', address, 'phone', phone,
        'tax_label', tax_label, 'tax_rate', tax_rate)
      from public.settings where id),
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'category', category,
        'price', price, 'image_url', image_url) order by category, name), '[]'::jsonb)
      from public.menu_items where active)
  );
$$;

revoke all on function public.public_menu() from public;
grant execute on function public.public_menu() to anon, authenticated;
