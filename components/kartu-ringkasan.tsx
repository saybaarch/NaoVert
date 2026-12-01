import type { ReactNode } from "react";

/**
 * Kartu angka panel admin.
 *
 * Dipakai halaman Ringkasan, Akun, Perangkat, dan Kuota supaya satu angka tidak
 * tampil dengan ukuran atau label yang berbeda di dua halaman.
 */
export default function KartuRingkasan({
  label,
  nilai,
  catatan,
}: {
  label: string;
  nilai: number | string;
  catatan?: ReactNode;
}) {
  return (
    <div className="kartu p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-tinta-2">
        {label}
      </p>
      <p className="mt-2 font-mono text-[27px] font-medium leading-none tabular-nums text-tinta sm:text-[31px]">
        {nilai}
      </p>
      {catatan ? <p className="mt-2 text-[11.5px] leading-snug text-tinta-2">{catatan}</p> : null}
    </div>
  );
}
