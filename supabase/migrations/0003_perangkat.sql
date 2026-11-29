-- 0003_perangkat.sql — pasangan kode + token perangkat untuk aplikasi desktop
--
-- Kenapa ada: aplikasi desktop berjalan di origin `http://tauri.localhost`.
-- Login Google terjadi di peramban sistem, jadi cookie sesi Supabase tidak
-- pernah sampai ke WebView, dan `fetch` lintas origin ke situs gagal. Jalur
-- cookie karena itu tidak bisa dipakai desktop.
--
-- Yang dipakai: kode pairing sekali pakai (10 menit) yang ditukar menjadi token
-- perangkat. Server menyimpan HANYA sha256(token); token mentah hanya ada di
-- mesin pengguna (`%APPDATA%\NaoVert\akun.json`).
--
-- Jalankan di Supabase SQL Editor. Idempoten: aman dijalankan dua kali.
-- 0001 TIDAK diubah: berkas itu sudah terpasang di produksi.

-- ---------------------------------------------------------------- tabel

create table if not exists pairing (
  kode text primary key,
  profile_id uuid not null references profiles on delete cascade,
  dibuat timestamptz not null default now(),
  kedaluwarsa timestamptz not null default now() + interval '10 minutes'
);

create table if not exists token_perangkat (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles on delete cascade,
  token_hash text not null unique,
  dibuat timestamptz not null default now(),
  terakhir timestamptz
);

create index if not exists token_perangkat_profile_idx on token_perangkat (profile_id);

-- Tanpa policy: hanya service_role yang menyentuh kedua tabel ini. anon dan
-- authenticated tidak punya alasan membaca daftar token siapa pun.
alter table pairing enable row level security;
alter table token_perangkat enable row level security;

-- ---------------------------------------------------------------- kuota

-- Isi fungsi ini SAMA PERSIS dengan consume_quota() di 0001, hanya identitas
-- pemanggil yang menjadi parameter. Batas c_batas tetap konstanta di sini, jadi
-- pemanggil tidak bisa meminta batas yang lebih besar.
create or replace function _kuota_inti(p_id uuid)
returns table (allowed boolean, sisa int, alasan text)
language plpgsql security definer set search_path = public as $$
declare
  c_batas constant int := 5;
  v_id uuid := p_id;
  v_plan text;
  v_until timestamptz;
  v_susp boolean;
  v_files int;
begin
  if v_id is null then
    return query select false, 0, 'belum masuk';
    return;
  end if;

  select p.plan, p.plan_until, p.suspended
    into v_plan, v_until, v_susp
    from profiles p where p.id = v_id;

  if not found then
    return query select false, 0, 'profil tidak ada';
    return;
  end if;

  if v_susp then
    return query select false, 0, 'akun ditangguhkan';
    return;
  end if;

  if v_plan <> 'free' and (v_until is null or v_until > now()) then
    return query select true, null::int, 'premium';
    return;
  end if;

  insert into usage (profile_id, day, files_converted)
  values (v_id, hari_lokal(), 0)
  on conflict (profile_id, day) do nothing;

  select u.files_converted into v_files
    from usage u where u.profile_id = v_id and u.day = hari_lokal()
    for update;

  if v_files >= c_batas then
    return query select false, 0, 'kuota harian habis';
    return;
  end if;

  update usage set files_converted = files_converted + 1
    where profile_id = v_id and day = hari_lokal();

  return query select true, c_batas - v_files - 1, 'ok';
end $$;

-- Jalur cookie: perilaku lama, identitas dari sesi.
create or replace function consume_quota()
returns table (allowed boolean, sisa int, alasan text)
language plpgsql security definer set search_path = public as $$
begin
  return query select * from _kuota_inti(auth.uid());
end $$;

-- Jalur token perangkat: identitas sudah diverifikasi server lewat token_hash,
-- jadi profile_id yang sampai ke sini bukan masukan pengguna.
create or replace function consume_quota_untuk(p_profile uuid)
returns table (allowed boolean, sisa int, alasan text)
language plpgsql security definer set search_path = public as $$
begin
  return query select * from _kuota_inti(p_profile);
end $$;

revoke all on function _kuota_inti(uuid) from public;
revoke all on function _kuota_inti(uuid) from anon;
revoke all on function _kuota_inti(uuid) from authenticated;
grant execute on function _kuota_inti(uuid) to service_role;

revoke all on function consume_quota() from public;
revoke all on function consume_quota() from anon;
revoke all on function consume_quota() from authenticated;
grant execute on function consume_quota() to service_role;

revoke all on function consume_quota_untuk(uuid) from public;
revoke all on function consume_quota_untuk(uuid) from anon;
revoke all on function consume_quota_untuk(uuid) from authenticated;
grant execute on function consume_quota_untuk(uuid) to service_role;
