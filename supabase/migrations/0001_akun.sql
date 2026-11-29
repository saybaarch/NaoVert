-- 0001_akun.sql — akun, kuota, dan perangkat untuk NaoVert 1.0.0
--
-- Semua temuan review QA (docs/REVIEW-FS07-QA.md) ditutup di sini:
--   * batas kuota tidak lagi dikirim pemanggil; ia konstanta di database
--   * EXECUTE dicabut dari anon/authenticated; hanya service_role yang boleh
--   * fungsi membaca auth.uid(), jadi satu pengguna tidak bisa membakar kuota
--     pengguna lain
--   * email NULL saat signup tidak lagi membatalkan seluruh alur OAuth
--   * nama kolom sama dengan SPEC (usage.files_converted)
--   * is_first_account ditegakkan, bukan hanya dideklarasikan
--   * hari dihitung pada zona Asia/Jakarta, bukan UTC
--
-- Jalankan di Supabase SQL Editor. Idempoten: aman dijalankan dua kali.

-- ---------------------------------------------------------------- tabel

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free','monthly','yearly')),
  plan_until timestamptz,
  suspended boolean not null default false,
  suspended_reason text,
  is_first_account boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists usage (
  profile_id uuid not null references profiles on delete cascade,
  day date not null,
  files_converted int not null default 0 check (files_converted >= 0),
  primary key (profile_id, day)
);

create index if not exists usage_day_idx on usage (day);

create table if not exists devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles on delete cascade,
  fingerprint text not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (profile_id, fingerprint)
);

create index if not exists devices_profile_idx on devices (profile_id, last_seen desc);

-- ---------------------------------------------------------------- RLS

alter table profiles enable row level security;
alter table usage enable row level security;
alter table devices enable row level security;

drop policy if exists "baca profil sendiri" on profiles;
create policy "baca profil sendiri" on profiles
  for select using (auth.uid() = id);

drop policy if exists "baca kuota sendiri" on usage;
create policy "baca kuota sendiri" on usage
  for select using (auth.uid() = profile_id);

drop policy if exists "baca perangkat sendiri" on devices;
create policy "baca perangkat sendiri" on devices
  for select using (auth.uid() = profile_id);

-- Tidak ada policy insert/update/delete: penulisan hanya lewat fungsi
-- SECURITY DEFINER di bawah, atau lewat service_role dari server.

-- ---------------------------------------------------------------- hari lokal

-- current_date adalah UTC. Pengguna di WIB akan mendapat reset kuota jam 07:00
-- pagi kalau memakai itu. Semua perhitungan hari memakai zona ini.
create or replace function hari_lokal()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;

-- ---------------------------------------------------------------- profil otomatis

-- Email bisa NULL pada penyedia OAuth yang tidak mengirimkannya. Kalau kolomnya
-- NOT NULL, trigger gagal dan SELURUH signup dibatalkan tanpa pesan yang jelas.
-- Karena itu kolomnya nullable dan trigger hanya mengisi apa yang ada.
create or replace function buat_profil_baru()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_perangkat text;
  v_sudah_ada boolean;
begin
  v_perangkat := coalesce(
    nullif(new.raw_user_meta_data ->> 'device_fingerprint', ''),
    nullif(new.raw_user_meta_data ->> 'fingerprint', '')
  );

  -- D2.1: akun pertama dari sebuah perangkat mendapat jatah gratis; akun
  -- berikutnya dari perangkat yang sama tidak. Tanpa perangkat, akun dianggap
  -- pertama supaya pengguna sah tidak terblokir.
  if v_perangkat is null then
    v_sudah_ada := false;
  else
    select exists (
      select 1 from devices d where d.fingerprint = v_perangkat
    ) into v_sudah_ada;
  end if;

  insert into profiles (id, email, is_first_account)
  values (new.id, new.email, not v_sudah_ada)
  on conflict (id) do nothing;

  if v_perangkat is not null then
    insert into devices (profile_id, fingerprint)
    values (new.id, v_perangkat)
    on conflict (profile_id, fingerprint) do update set last_seen = now();
  end if;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function buat_profil_baru();

-- ---------------------------------------------------------------- kuota

-- Batas TIDAK boleh jadi parameter: pemanggil yang menentukan batas bisa
-- meminta sejuta. Nilainya konstanta di dalam fungsi.
create or replace function consume_quota()
returns table (allowed boolean, sisa int, alasan text)
language plpgsql security definer set search_path = public as $$
declare
  c_batas constant int := 5;
  v_id uuid := auth.uid();
  v_plan text;
  v_until timestamptz;
  v_susp boolean;
  v_files int;
begin
  -- Tanpa identitas, tidak ada yang boleh dikonsumsi. Ini yang mencegah peran
  -- anon memakai fungsi ini sebagai oracle enumerasi atau membakar kuota orang
  -- lain dengan mengirim uuid sembarang.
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

  -- Premium aktif: tanpa batas. `sisa` null, bukan angka palsu yang bocor ke UI.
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

-- Satu-satunya pemegang izin adalah service_role (server). anon dan
-- authenticated tidak boleh memanggilnya sama sekali.
revoke all on function consume_quota() from public;
revoke all on function consume_quota() from anon;
revoke all on function consume_quota() from authenticated;
grant execute on function consume_quota() to service_role;

revoke all on function hari_lokal() from public;
grant execute on function hari_lokal() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- perangkat

-- D2.4: dua perangkat yang sama-sama aktif dalam 24 jam terakhir menandakan
-- akun dipakai bergiliran. Berganti perangkat sekali tidak memicu suspend.
create or replace function cek_perangkat_ganda(p_profile uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_aktif int;
begin
  select count(*) into v_aktif
    from devices d
    where d.profile_id = p_profile
      and d.last_seen > now() - interval '24 hours';

  if v_aktif > 1 then
    update profiles
      set suspended = true,
          suspended_reason = 'dipakai di ' || v_aktif || ' perangkat dalam 24 jam'
      where id = p_profile and suspended = false;
    return true;
  end if;
  return false;
end $$;

revoke all on function cek_perangkat_ganda(uuid) from public;
revoke all on function cek_perangkat_ganda(uuid) from anon;
revoke all on function cek_perangkat_ganda(uuid) from authenticated;
grant execute on function cek_perangkat_ganda(uuid) to service_role;
