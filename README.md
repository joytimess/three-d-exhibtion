# Web 3D Metaverse Exhibition (Auto-Expand Gallery)

Website pameran virtual 3D yang berjalan langsung di browser. Pengunjung bisa berjalan-jalan di ruang galeri, memeriksa poster dan objek 3D, duduk di sofa, melihat keluar jendela, dan mengobrol dengan pengunjung lain lewat avatar low-poly. Ruang galeri meluas otomatis mengikuti jumlah karya yang disetujui.

Proyek ini adalah tugas perkuliahan (Animasi 3D Pipeline) dan dikerjakan bertahap sesuai fase di `docs/`.

---

## 1. Latar Belakang

Ada tiga masalah yang mendasari proyek ini:

1. **Katalog 2D tidak cukup.** Foto statis tidak memperlihatkan struktur fisik, kedalaman, dan cara kerja produk. Ini terutama berlaku untuk alat ilusi optik seperti *Phenakistoscope* dan *Zoetrope* yang harus diputar dan dilihat geraknya. Karena itu objek perlu ditampilkan sebagai model 3D yang bisa diputar dengan kecepatan (RPM) yang bisa diatur.
2. **Pameran 3D manual sulit membesar.** Ruang yang didesain satu per satu harus dirombak setiap kali karya bertambah. Di sini, ruang dibangun dari segmen modular dengan aturan geometri tetap, sehingga kapasitasnya bertambah sendiri.
3. **Performa di HP dan akses VR.** Banyak pameran web 3D berat di HP karena memuat semua aset sekaligus atau memakai pencahayaan real-time yang mahal. Proyek ini memakai aset yang sudah di-*bake* (lighting dibakar di Blender), pemuatan terbatas, dan pembuangan memori GPU yang disiplin. Mode VR cukup memakai Google Cardboard tanpa controller, memakai gaze reticle (tatapan 1,5 detik).

Selain itu, hosting dibuat sederhana dan gratis: frontend di Vercel, backend di Supabase. Tidak perlu VPS atau server multiplayer sendiri.

### Tujuan
- Ruang galeri 3D bergaya *walkaround* yang otomatis meluas per segmen (4 karya per segmen).
- Stabil di HP dan Mode VR Cardboard.
- Exhibitor bisa mengunggah `.glb` dan poster sendiri. Kurator menyetujui atau menolak.
- Interaksi sosial real-time: avatar, duduk, dan bubble chat 3D.

### Di luar cakupan
- Pembuatan model 3D otomatis dari foto atau AI.
- Transaksi, keranjang belanja, atau pembayaran.
- Voice chat atau video call.
- Controller VR 6DoF (Meta Quest, PCVR).

---

## 2. Peran Pengguna

| Peran | Siapa | Yang bisa dilakukan |
| :--- | :--- | :--- |
| **Pengunjung** | Publik, tanpa login | Masuk Mode Non-VR atau VR Cardboard, berjalan, melihat poster, memutar objek 3D, duduk, chat dengan nama tamu. |
| **Exhibitor** | Pembuat karya, login Supabase | Mengunggah `.glb` dan poster, mengatur kategori dan RPM, memantau status kurasi. |
| **Admin Kurator** | Akun dengan `role = 'admin'` di tabel `profiles` | Meninjau pratinjau 3D, menyetujui atau menolak karya dengan alasan, dan menentukan `slot_index`. |

---

## 3. Cara Sistem Bekerja

### Alur karya
1. Exhibitor login, lalu mengunggah file `.glb` (maks 8 MB, maks 80.000 triangle) dan poster (WebP/PNG/JPG, maks 3 MB).
2. Validasi di browser memeriksa magic bytes, ukuran, dan jumlah triangle. Model dinormalisasi ke ukuran 0,9 m.
3. Karya tersimpan di tabel `booths` dengan status `pending_review`.
4. Admin kurator meninjau karya di `/admin/curation`. Admin menyetujui (fungsi RPC `approve_booth`, memberi `slot_index` secara atomik) atau menolak (`reject_booth`, wajib alasan).
5. Karya `approved` muncul di galeri publik `/exhibition`.

### Ruang galeri auto-expand
Ruang dibangun dari segmen berukuran 12 m × 12 m × 5 m, dengan 4 slot karya per segmen.

- Jumlah segmen: `S = max(1, ceil(N / 4))`, dengan `N` = jumlah karya yang disetujui.
- Posisi penutup ujung galeri: `z_end = -(S × 12) m`.
- Slot ke-`i` berada di segmen `floor(i / 4)`, di sisi kiri atau kanan koridor.

Rumus ini ada di `docs/MASTER_CONTEXT.md`. Konstanta ada di `src/lib/constants/exhibition.ts`.

### Kontrak penamaan node Blender
Arsitektur Blender dan kode interaksi terhubung lewat nama node yang harus sama persis, misalnya `Slot_Model_01`, `Slot_Poster_01`, `Seat_01`, `Waypoint_01`, `Nav_Floor`, dan `Collider_Wall`. Dengan ini, aset greybox bisa diganti aset Blender tanpa mengubah logika interaksi.

### Mode pengunjung
- **Non-VR:** klik lantai atau lingkaran biru untuk berpindah, klik sofa untuk duduk, seret untuk menoleh, klik poster atau objek untuk inspeksi.
- **VR Cardboard:** layar terbagi dua (stereo), gaze reticle dengan dwell 1,5 detik untuk memilih.

Sebelum masuk, `/exhibition` memeriksa perangkat: dukungan WebGL 2.0, sensor gyroscope, dan HTTPS.

---

## 4. Tech Stack

| Lapisan | Teknologi | Catatan |
| :--- | :--- | :--- |
| Framework | Next.js 15 (App Router), React 19, TypeScript (strict) | Deploy target Vercel (HTTPS dibutuhkan untuk gyroscope iOS/Android) |
| Styling | Tailwind CSS 4 | UI 2D: dashboard, admin, HUD |
| 3D | Three.js 0.175, React Three Fiber 9, @react-three/drei 10 | Komponen `<Canvas>` wajib `'use client'` dan dimuat dengan `next/dynamic(..., { ssr: false })` |
| Loader 3D | GLTFLoader + DRACOLoader + MeshoptDecoder | Mendukung model terkompresi Draco dan Meshopt |
| State | Zustand 5 | State 3D dipisah dari render React; tidak ada `setState` di `useFrame` |
| Backend | Supabase: PostgreSQL, Auth, Storage, Realtime (Broadcast & Presence), Row Level Security | Tanpa server WebSocket sendiri |
| Auth di Next.js | `@supabase/ssr` 0.6 + `@supabase/supabase-js` 2 | Cookie sesi lewat `lib/supabase/server.ts` dan `client.ts` |
| Test | Vitest 3, @testing-library/react 16, jsdom 26 | TDD per fase |
| Aset 3D | Blender (3 modul GLB + skybox 360° WebP) | Dibuat dan diekspor dari Blender 5.3 |

---

## 5. Struktur Folder

```
src/
  app/                  Route Next.js (App Router)
    page.tsx            Beranda
    login/              Login exhibitor & admin
    exhibition/         Galeri 3D publik (?booth=<id> untuk deep link)
    dashboard/upload/   Upload karya exhibitor
    admin/curation/     Antrean kurasi admin
    auth/callback/      Callback OAuth/magic link Supabase
  components/
    three/              Scene R3F: arsitektur, booth, avatar, skybox, VR
    exhibition/         HUD, direktori karya, modal inspeksi, layar perangkat
    dashboard/          Form upload karya
    admin/              Antrean kurasi
  lib/
    supabase/           Client, server, dan query booth
    three/              Loader GLTF, normalisasi, dispose GPU, navigasi, layout
    vr/                 Deteksi perangkat, sensor, gaze engine
    multiplayer/        Protokol dan client Realtime, preset avatar
    validation/         Validasi file upload
    constants/          Konstanta geometri dan batas upload
  stores/               Zustand: exhibition, multiplayer, vr
  types/database.ts     Tipe tabel Supabase
supabase/migrations/    Schema, RLS, bucket Storage, fungsi approve/reject
public/models/architecture/   3 modul Blender (.glb)
public/textures/              Skybox 360° (.webp)
scripts/verify-blender-glb.mjs  Validasi kontrak node GLB
tests/phase1 … phase5/        Test Vitest per fase
docs/                         PRD, MASTER_CONTEXT, dan rencana per fase
```

---

## 6. Skema Database (ringkas)

- **`profiles`**: `id` (= `auth.users.id`), `display_name`, `role` (`exhibitor` atau `admin`). Dibuat otomatis saat user baru daftar (trigger `handle_new_user`).
- **`booths`**: `owner_id`, `title`, `model_url`, `poster_url`, `interaction_type` (`static`, `axis_spin`, `animation_clip`), `spin_axis`, `default_rpm`, `max_rpm`, `status` (`pending_review`, `approved`, `rejected`, `archived`), `rejection_reason`, `slot_index`.
- Indeks unik `slot_index` untuk karya `approved`, sehingga dua karya tidak bisa menempati slot yang sama.
- RLS aktif di semua tabel dan di bucket `exhibition-assets`.

---

## 7. Menjalankan Proyek

Prasyarat: Node.js 22 dan proyek Supabase yang sudah berisi migrasi `supabase/migrations/`.

```bash
npm install
cp .env.local.example .env.local   # isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                        # http://localhost:3000
```

Perintah lain:

```bash
npm run typecheck     # tsc --noEmit
npm test              # vitest run
npm run build         # build produksi
node scripts/verify-blender-glb.mjs   # validasi kontrak node 3 modul GLB
```

Jangan pernah memasukkan `service_role` key ke kode klien. Kunci yang dipakai aplikasi hanya anon key.

---

## 8. Status Fase

| Fase | Isi | Status |
| :--- | :--- | :--- |
| 1 | Fondasi: Next.js, Supabase, schema, RLS, auth | Ada test di `tests/phase1` |
| 2 | Greybox MVP, upload, kurasi, inspeksi | Ada test di `tests/phase2` |
| 3 | Multiplayer: presence, avatar, bubble chat, sofa | Ada test di `tests/phase3` |
| 4 | VR Cardboard: gaze reticle, stereo, deteksi perangkat | Ada test di `tests/phase4` |
| 5 | Polish Blender: 3 modul GLB, skybox, deep link, preset avatar | Task 1–5 selesai; task 6 (konfigurasi deploy Vercel) dilewati atas permintaan |

### Masalah yang diketahui

- **Arsitektur Blender belum tampil di browser.** `src/components/three/ModularArchitecture.tsx` crash saat render karena atribut `data-*` disebar ke `<instancedMesh>`. Akibatnya ruang galeri jatuh ke `GreyboxArchitecture`. Tes tetap lolos karena tes me-mock drei dan tidak menjalankan R3F sungguhan. Detail ada di `evidance/screenshoot/README.md`.
- Layout mobile di ruang 3D perlu diperbaiki: header dan tombol terpotong, toast petunjuk menimpa input chat.
- Kotak pratinjau 3D di beranda kosong.
- Bucket `exhibition-assets` publik-baca untuk semua file, termasuk karya yang belum disetujui.
- Tidak ada `middleware.ts`, sehingga sesi Supabase tidak di-refresh otomatis.

---

## 9. Dokumen Lanjutan

- `docs/prd_web_3d_metaverse_exhibition.md`: PRD lengkap dengan requirement FR/NFR.
- `docs/MASTER_CONTEXT.md`: aturan teknis wajib, rumus geometri, dan kontrak Blender.
- `docs/phase-1-foundation.md` sampai `docs/phase-5-blender-polish.md`: rencana tiap fase.
- `AGENTS.md`: aturan kerja untuk developer dan agen (TDD, GPU dispose, aturan R3F).
