# Evidence — Screenshot & Diagnosa UI (web-exhibition)

Tanggal capture: 2026-12-04. Dev server lokal `next dev` port 3100, branch `feat/phase-5-blender-polish`.
Browser: Google Chrome (headless, ANGLE/SwiftShader untuk WebGL). Script capture ada di luar repo (scratchpad).

## Indeks screenshot

| File | Route | Kondisi |
|---|---|---|
| desktop-01-home.png / mobile-01-home.png | `/` | Kotak "Pratinjau 3D" kosong (Canvas tanpa children) |
| desktop-02-login.png / mobile-02-login.png | `/login` | Form login Exhibitor/Admin |
| desktop-03-exhibition.png / mobile-03-exhibition.png | `/exhibition` | Gerbang Inspect Devices + pilih avatar & mode |
| desktop-04-exhibition-bad-booth.png / mobile-04-... | `/exhibition?booth=<uuid tidak ada>` | Sama dengan 03 (tidak ada notice booth tidak valid di gerbang) |
| desktop-05-admin-curation-anon.png / mobile-05-... | `/admin/curation` (anon) | Redirect ke `/login?next=/admin/curation` |
| desktop-06-dashboard-upload-anon.png / mobile-06-... | `/dashboard/upload` (anon) | Redirect ke `/login?next=/dashboard/upload` |
| desktop-07-auth-callback-no-code.png / mobile-07-... | `/auth/callback` tanpa code | Redirect ke `/login?error=auth_callback_failed` |
| desktop-05-exhibition-nonvr-3d.png | `/exhibition` → Mode Non-VR | Ruang 3D: fallback GreyboxArchitecture |
| mobile-05-exhibition-nonvr-3d.png | `/exhibition` → Mode Non-VR (390px) | Ruang 3D mobile, header terpotong |

Catatan: file bernama `*-05-exhibition-nonvr-3d.png` berbeda dari `*-05-admin-curation-anon.png` (prefix nomor sama, nama beda).

## Yang TIDAK tertangkap

- **Admin Kurasi (`/admin/curation`) dan Upload Exhibitor (`/dashboard/upload`) dalam keadaan login: tidak bisa di-screenshot.** Kedua halaman memeriksa sesi di server (`getUser`) dan role `admin` di tabel `profiles`. Tanpa kredensial akun exhibitor dan admin, halaman hanya memperlihatkan redirect. Dibutuhkan akun uji untuk menangkap UI tersebut.

## Log

- `capture-log.json` — status HTTP, URL akhir, page error, console error per route (2 viewport).
- `capture3d-log.json` — error runtime pada ruang 3D (desktop & mobile).

## Temuan utama (ringkas, dengan bukti)

1. **Blender architecture tidak pernah tampil di browser** (P1). `ModularArchitecture` crash saat render, lalu jatuh ke `GreyboxArchitecture`.
   - Error: `R3F: Cannot set "data-instance-count". Ensure it is an object before setting "instance-count".` + `Cannot convert undefined or null to object`.
   - Penyebab: `src/components/three/ModularArchitecture.tsx:197-200` menyebar `data-shared-instanced` dan `data-instance-count` sebagai prop ke `<instancedMesh>`. R3F memperlakukan key bertanda hubung sebagai path bersarang, sehingga `data` tidak ada pada objek `InstancedMesh` (pesan error ada di `node_modules/@react-three/fiber/dist/events-*.esm.js:477`).
   - Tes lolos karena `tests/phase5/modular-architecture.test.tsx` me-mock drei dan hanya memeriksa tag DOM `instancedmesh`; tidak menjalankan `applyProps` R3F pada objek THREE asli.
   - Dampak: tiga GLB Blender yang sudah lolos `verify-blender-glb.mjs` tidak pernah dirender.
   - Error kedua (`Cannot convert undefined or null to object`) belum ditemukan sumbernya di kode proyek; kemungkinan turunan dari error pertama.
2. **Kotak pratinjau 3D di home kosong** (`src/components/three/SceneLoader.tsx` dipasang tanpa children; `src/app/page.tsx:34`).
3. **Layout mobile ruang 3D rusak** (`mobile-05-exhibition-nonvr-3d.png`): header "3D Exhibition" dan tombol "Upload Karya" terpotong di tepi kanan, judul "Auto-Expand 3D Gallery" terpotong, toast petunjuk menimpa input chat dan tombol Kirim.
4. **Judul "Auto-Expand 3D Gallery" menutupi pandangan** di desktop (`desktop-05-exhibition-nonvr-3d.png`), dan dinding greybox hampir hitam.
5. **Favicon 404** (`/favicon.ico`): tidak ada ikon di `public/`.
6. **Tombol "Upload Karya" dan "Kurasi Admin" tampil di HUD 3D untuk semua pengunjung**, termasuk anonim. Akses halaman tetap dilindungi di server, jadi ini UX, bukan celah.
7. Gerbang `/exhibition` tidak menampilkan notice untuk `?booth=<id tidak valid>` (`desktop-04`). Janji fitur phase-5 Task 4 belum terlihat di UI gerbang.

## Temuan kode (dibaca, belum diuji di browser karena butuh login)

- Halaman kurasi menelan error data: `src/app/admin/curation/page.tsx:58-61` (`catch {}` → daftar kosong, pesan "Tidak ada karya" palsu).
- Bucket `exhibition-assets` publik-baca untuk semua objek, termasuk karya pending/rejected: `supabase/migrations/0002_rls_and_storage.sql:122-126`.
- Validasi jumlah triangle (maks 80.000) hanya di klien: `src/components/dashboard/UploadBoothForm.tsx:145`, `src/lib/validation/upload.ts`. Server hanya membatasi ukuran (8 MB) dan MIME lewat bucket.
- Upload tidak membersihkan aset jika `submitBooth` gagal setelah upload berhasil: `src/lib/supabase/booths.ts` (`uploadBoothAssets` lalu `submitBooth`, tanpa rollback untuk kasus ini).
- Exhibitor tidak punya UI untuk mengajukan ulang karya yang ditolak, padahal RLS mengizinkan update oleh pemilik saat status `rejected` (`0002_rls_and_storage.sql:70-83`).
- Tidak ada `src/middleware.ts`: sesi Supabase tidak di-refresh di middleware, dan `server.ts:33-35` menelan kegagalan set cookie. Risiko: admin/upload bisa terlempar ke login setelah token kedaluwarsa. Belum direproduksi.

## Yang sudah diverifikasi lewat perintah

- `npx tsc --noEmit`: exit 0, tanpa error.
- `npx vitest run`: 36 file, 196 tes lulus. Stderr berisi warning R3F di jsdom, bukan kegagalan.
- `node scripts/verify-blender-glb.mjs`: 3/3 PASS (lihat temuan 1: lolos kontrak, tapi tidak tampil).
- Supabase REST merespons (401 untuk request anon tanpa header API key, tanda server hidup); daftar "1 Karya" di HUD membuktikan data approved terbaca.
- drei `useGLTF` default mengaktifkan Draco dan Meshopt, jadi preview kurasi sejalan dengan validator upload (tidak ada ketidakcocokan).
