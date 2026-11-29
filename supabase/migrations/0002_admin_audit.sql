-- 0002_admin_audit.sql — jejak tindakan admin pada akun
--
-- `catatan_admin` yang sudah ada terikat ke `pesanan_id` (pembayaran), jadi tidak
-- bisa dipakai untuk mencatat perubahan paket atau suspend. Tabel ini terpisah
-- dan hanya ditulis oleh service_role dari panel admin.
--
-- Idempoten: aman dijalankan dua kali.

create table if not exists admin_audit (
  id bigint generated always as identity primary key,
  admin_email text not null,
  profile_id uuid references profiles on delete set null,
  aksi text not null,
  detail jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now()
);

create index if not exists admin_audit_profile_idx on admin_audit (profile_id, dibuat_pada desc);
create index if not exists admin_audit_time_idx on admin_audit (dibuat_pada desc);

alter table admin_audit enable row level security;

-- Tidak ada policy: tabel ini hanya dibaca dan ditulis lewat service_role.
-- Pengguna biasa tidak boleh melihat jejak admin, dan admin sendiri melihatnya
-- lewat panel yang memakai service key di server.

-- Fungsi bantu: satu tempat yang menulis jejak, supaya tidak ada aksi admin yang
-- lolos tanpa catatan.
create or replace function catat_admin(
  p_admin text,
  p_profile uuid,
  p_aksi text,
  p_detail jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into admin_audit (admin_email, profile_id, aksi, detail)
  values (p_admin, p_profile, p_aksi, coalesce(p_detail, '{}'::jsonb));
end $$;

revoke all on function catat_admin(text, uuid, text, jsonb) from public;
revoke all on function catat_admin(text, uuid, text, jsonb) from anon;
revoke all on function catat_admin(text, uuid, text, jsonb) from authenticated;
grant execute on function catat_admin(text, uuid, text, jsonb) to service_role;
