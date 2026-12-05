# Web 3D Metaverse Exhibition — Museum Animasi Pra-Sinema (v2)

Website pameran virtual 3D yang berjalan langsung di browser. Pengunjung masuk lewat tirai 3D, lalu berjalan di museum bertema alat animasi pra-sinema (Thaumatrope sampai Phenakistoscope), memeriksa karya 3D dan poster, duduk di sofa atau bangku, dan mengobrol dengan pengunjung lain lewat avatar low-poly. Karya dikelola oleh satu admin lewat dashboard.

Proyek ini adalah tugas perkuliahan (Animasi 3D Pipeline), dikerjakan bertahap. Versi sekarang adalah **v2.0.0**.

---

## 1. Apa yang Baru di v2

| Area | v1 | v2 |
| :--- | :--- | :--- |
| Tampilan | Tema gelap | **Editorial Light Gallery**, rasio warna 60–30–10 |
| Peran | Exhibitor, admin kurator, pengunjung | Hanya **pengunjung tamu** dan **admin** (tanpa pendaftaran) |
| Alur karya | Exhibitor unggah, kurator setujui/tolak | **Admin** mengunggah langsung ke `/dashboard`, status `draft` atau `published` (label `Tayang`) |
| Kategori | Teks bebas | 6 kategori pra-sinema ternormalisasi (tabel `categories`) |
| Gedung | Koridor modular auto-expand | **Layout C**: `museum_layout_c.glb` dengan 32 slot tetap |
| Avatar | Capsule/primitif | 3 avatar **rigged `.glb`** (Terracotta, Sage, Charcoal) dengan klip `Idle`, `Walk`, `Sitting` |
| Masuk pertama | Langsung ke galeri | **Onboarding tirai 3D** + loading bar aset sebelum tur |
| Interior | Greybox | Soft shadow, hybrid lighting, 32 booth dari API, kiosk peta, patung Hero |
| Duduk | Satu sofa | 10 kursi dari GLB + 2 kursi bangku turunan runtime, dikunci atomik di server |
| Beranda | Daftar kategori statis | **Showcase koleksi 3D** dari karya `published` |

---

## 2. Latar Belakang

1. **Katalog 2D tidak cukup.** Foto statis tidak memperlihatkan struktur dan cara kerja alat ilusi optik seperti *Phenakistoscope* dan *Zoetrope* yang harus diputar. Karena itu objek ditampilkan sebagai model 3D yang bisa diputar dengan kecepatan (RPM) yang bisa diatur.
2. **Performa di HP dan akses VR.** Aset memakai lighting yang sudah di-*bake*, pemuatan terbatas, dan pembuangan memori GPU yang disiplin. Mode VR cukup memakai Google Cardboard tanpa controller, memakai gaze reticle (tatapan 1,5 detik).
3. **Hosting sederhana dan gratis.** Frontend di Vercel, backend di Supabase. Tidak perlu VPS atau server multiplayer sendiri.

### Di luar cakupan
Pembuatan model 3D otomatis dari AI, transaksi atau pembayaran, voice/video call, dan controller VR 6DoF (Meta Quest, PCVR).

---

## 3. Peran Pengguna

| Peran | Akses | Yang bisa dilakukan |
| :--- | :--- | :--- |
| **Pengunjung tamu** | Publik, tanpa login | Menonton onboarding, memilih mode (Non-VR atau VR Cardboard) dan karakter, berjalan, melihat karya `published`, duduk, chat dengan nama tamu. |
| **Admin** | Login di `/login` | Membuka `/dashboard`: menambah, mengubah, menghapus karya, mengatur kategori, slot, RPM, dan status `Draft` atau `Tayang`. |
| **Superadmin** | Admin dengan email = `SUPERADMIN_EMAIL` | Semua hak admin, plus menu **Tambah Admin** di dashboard untuk membuat akun admin baru (`POST /api/admins`). |

Tidak ada pendaftaran publik. Akun superadmin pertama dibuat dengan `npm run seed:superadmin`, akun admin berikutnya lewat menu Tambah Admin.

---

## 4. Cara Sistem Bekerja

### Onboarding tirai 3D (kunjungan pertama)
Halaman `/` menampilkan tirai hitam 3D yang bergelombang. Pengunjung menggulir untuk membuka tirai dan masuk ke lorong galeri (dinding putih, lantai kayu, cahaya natural, patung Joseph Plateau di ujung). Ada empat tahap:

1. Membuka tirai.
2. Sambutan dan denah museum.
3. Memilih mode jelajah. Scroll **terkunci** sampai satu mode dipilih.
4. Memilih karakter dan `Mulai Tur Pameran`.

Aturan penting:
- Status disimpan di `localStorage` kunci `exhibition_onboarding_v1` (nilai `completed`). Semua akses dibungkus `try/catch`, jadi tetap jalan di mode privat Safari.
- Bisa dilewati dengan tombol `Lewati` atau tombol `Esc`.
- Diputar ulang lewat tombol di Beranda atau `/?replay=1`.
- Dilewati otomatis untuk deep link `/exhibition?booth=…`, `/login`, dan `/dashboard`.
- Tanpa WebGL2 atau dengan `prefers-reduced-motion`, tampil versi kartu 2D tanpa Canvas, dan pemilihan mode tetap wajib.

### Loading aset sebelum tur
Setelah `Mulai Tur Pameran`, bar loading memuat berurutan: daftar karya `published` dan kategori, `museum_layout_c.glb`, tiga avatar `.glb`, lalu model dan poster di area awal. Satu karya yang gagal dimuat tidak menghentikan tur, tetapi dilaporkan lewat banner kuning. Kegagalan gedung, avatar, atau metadata menampilkan layar error dengan `Coba Lagi` dan `Kembali`.

### Alur karya (admin)
1. Admin login lalu membuka `/dashboard/upload`.
2. Mengunggah `.glb` (maks 8 MB, maks 80.000 triangle) dan poster (WebP/PNG/JPG, maks 3 MB). Semua kolom wajib diisi.
3. Validasi dijalankan di klien **dan** di server (modul validator yang sama). Respons server: `400` JSON rusak, `401` tanpa sesi, `403` bukan admin, `409` slot terpakai, `422` kesalahan kolom. Berkas yang sudah terunggah dihapus kembali bila gagal.
4. Karya disimpan di `booths` dengan status `draft` atau `published`. Hanya `published` yang terlihat pengunjung.
5. Satu slot (`Slot 01`–`Slot 32`) hanya bisa dipakai satu karya, termasuk draft.

### Gedung dan slot (Layout C)
- `museum_layout_c.glb` (dimuat sekali) punya node `Slot_Model_01..32`, `Slot_Poster_01..32`, `Seat_*`, `Nav_Floor`, dan `Collider_Wall`. Nomor slot UI `01..32` sesuai `slot_index` `0..31`.
- Kursi: 4 `Seat_Lounge_*` dan 6 `Seat_Courtyard_*` dari GLB, ditambah `Seat_Bench_01/02` yang diturunkan saat runtime dari node `OBJ_KaryaSelatan_Bench` (tinggi 0,45 m).
- Pencahayaan: hybrid lighting (hemisphere + satu matahari bershadow lembut + PMREM), tanpa point/spot light.
- Karya: `GET /api/booths` memetakan karya `published` ke slot secara deterministik, model dipaskan ke volume aman 0,65 × 0,85 × 0,65 m di atas pedestal, poster dipasang di mesh `Slot_Poster_*`. Peta kiosk berkedip tiap 700 ms.
- Patung **Joseph Plateau** (`hero_joseph_plateau.glb`) adalah monumen permanen di Hall Utama, lengkap dengan profil biografi dan prinsip persistensi penglihatan.
- Titik waypoint untuk VR dibuat saat runtime di depan tiap slot.

### Mode pengunjung
- **Non-VR:** WASD atau joystick mobile untuk berjalan, atau klik lantai (jejak kaki mengikuti kursor dan menghadap arah jalan). Seret untuk menoleh 360°. Klik kursi untuk berjalan otomatis lalu duduk (kamera 1,60 → 1,18 m), klik karya, poster, atau Hero untuk inspeksi dan mengatur RPM.
- **Inspeksi hanya saat dekat:** detail karya (≤ 2,5 m) atau Hero (≤ 4 m) terbuka bila pengunjung menghadapnya. Klik dari jauh menampilkan petunjuk "Dekati karya terlebih dahulu". Kartu aksi muncul saat menghadap karya.
- **Multiplayer:** maksimal 20 pengunjung per room, pose dikirim ±16,7 Hz, avatar ber-rig crossfade `Idle/Walk/Sitting` 0,25 s. Kursi dikunci atomik lewat RPC (satu pemenang, heartbeat, lepas saat disconnect atau menutup tab).
- **VR Cardboard:** layar terbagi dua (stereo) dengan sensor gyroscope, gaze reticle 1,5 detik untuk memilih kursi, tombol Berdiri, karya, dan Hero lewat alur yang sama dengan non-VR. Notifikasi kursi tampil di panel world-space.
- **Uji beban (dev saja):** tambahkan `?bots=N` (1–19) pada URL `/exhibition` untuk menambah bot avatar. Diabaikan di produksi.

---

## 5. Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| Framework | Next.js 15 (App Router), React 19, TypeScript strict |
| Styling | Tailwind CSS 4 (token tema di `src/app/globals.css`), font Barlow Condensed, Plus Jakarta Sans, Space Mono |
| 3D | Three.js 0.175, React Three Fiber 9, @react-three/drei 10 |
| State | Zustand 5 |
| Backend | Supabase: PostgreSQL, Auth, Storage, Realtime (Broadcast dan Presence), Row Level Security |
| Auth di Next.js | `@supabase/ssr` dan `@supabase/supabase-js` 2 |
| Test | Vitest 3, Testing Library, jsdom (719 tes lulus) |
| CLI | `tsx` (hanya untuk seeder) |

### Palet warna (satu-satunya yang dipakai di UI)
`#FFFAE7` kanvas, `#FFFFFF` permukaan, `#EFEDEA` muted, `#DEDBC8` garis, `#18171F` tinta, `#2F2F32` tinta lembut, `#DAED39` aksen, `#EDFA39` aksen hover, `#2498EF` info, `#FF2875` bahaya, `#FEAD38` peringatan/draft, `#8CBA4D` sukses/tayang.

### Kategori (urutan tetap)
Thaumatrope, Zoetrope, Flipbook / Kineograph, Praxinoscope, Zoopraxiscope, Phenakistoscope.

---

## 6. Struktur Folder

```
src/
  app/
    page.tsx              Beranda + gerbang onboarding
    login/                Login admin
    exhibition/           Galeri 3D publik (?booth=<id> untuk deep link)
    dashboard/            Workspace admin (counter, filter, tabel, drawer)
    dashboard/upload/     Form unggah karya
    api/booths/           GET (publik), POST /api/booths, PATCH/DELETE /api/booths/[id]
    api/admins/           POST /api/admins (khusus superadmin)
    api/categories/       Daftar kategori
    auth/callback/        Callback Supabase
  components/
    onboarding/           CurtainOnboarding, kartu tahap, scene tirai (three/)
    home/                 HomeGate, CollectionShowcase + ShowcaseCanvas (showcase 3D)
    three/                Scene R3F: Layout C, booth, avatar rigged, kontrol, kursi, VR
    exhibition/           HUD, modal inspeksi, kartu proximity, pre-tour loader
    dashboard/            Workspace, form upload, AddAdminModal
    ui/                   Button, Badge, Banner, Switch, icons
  lib/
    onboarding/           Math scroll/tahap, penyimpanan, geometri tirai dan lorong
    api/                  boothsHandler, adminAccountsHandler (bisa dites)
    auth/                 Sesi admin, cek superadmin
    validation/           Validator booth, file upload, akun admin
    supabase/             Client, server, admin (service role, server-only)
    exhibition/           Hero, proximity (jarak dan arah hadap)
    home/                 Pemetaan karya ke showcase
    three/                Loader, registry Layout C, lighting, navigasi, seat flow
    vr/                   Deteksi perangkat, sensor, gaze engine
    multiplayer/          Protokol Realtime, seat lock, avatar, bot swarm (dev)
    loading/preTour.ts    Manifest dan progres terbobot
  stores/                 Zustand: exhibition, multiplayer, vr, preTour
supabase/migrations/      0001–0006 (0003–0004 = v2, 0005–0006 = kursi)
public/models/            architecture/ (Layout C), avatars/, hero/ (Plateau), props/ (footprint marker)
scripts/                  seed-superadmin, verifikasi aset, RLS, kebocoran key
tests/phase1…phase5, v2/  Test Vitest
docs/                     PRD, rencana per fase, plan v2, plan Layout C (00–05), QA
evidance/                 Screenshot bukti verifikasi visual
```

---

## 7. Skema Database (v2)

- **`profiles`**: `id` (= `auth.users.id`), `display_name`, `role` (hanya `admin`).
- **`categories`**: `slug`, `name`, `sort_order` (1–6). Dapat dibaca publik.
- **`booths`**: `title`, `model_url`, `poster_url`, `category_id` (wajib), `interaction_type`, `spin_axis`, `default_rpm`, `max_rpm`, `status` (`draft` atau `published`), `slot_index` (0–31, unik untuk semua status), `owner_id` (boleh kosong).
- RLS: anon hanya membaca `published`. Tulis (insert, update, delete) khusus admin. Bucket `exhibition-assets` hanya bisa ditulis admin di folder `models/` dan `posters/`.
- **`seat_locks`**: kunci kursi atomik (lease, heartbeat, release lewat RPC `request_seat`, `heartbeat_seat`, `release_seat`). Kontrak `seat_id` mencakup 12 kursi (termasuk `Seat_Bench_01/02`).
- Kunci `service_role` hanya dipakai CLI seeder di `scripts/` dan satu klien server-only `src/lib/supabase/admin.ts`, yang hanya boleh diimpor oleh route `/api/admins` (dijaga test).

---

## 8. Menjalankan Proyek

Prasyarat: Node.js 22 dan satu proyek Supabase.

### 8.1 Instal dan jalankan
```bash
npm install
cp .env.local.example .env.local
npm run dev        # http://localhost:3000
```

### 8.2 Isi `.env.local`
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# server/CLI saja — jangan pernah diberi awalan NEXT_PUBLIC_
SUPABASE_SERVICE_ROLE_KEY=      # "Secret key" (sb_secret_…) di Project Settings → API Keys
SUPERADMIN_EMAIL=               # juga menentukan siapa yang melihat menu Tambah Admin
SUPERADMIN_PASSWORD=            # minimal 8 karakter
SUPERADMIN_DISPLAY_NAME=
```
`.env.local` sudah di-ignore git. Jangan pernah memasukkan service-role/secret key ke kode klien atau meng-commit-nya.

### 8.3 Terapkan migrasi database
Jalankan isi file ini di Supabase SQL Editor, **berurutan**. Tiap file satu transaksi. Backup dulu bila project sudah berisi data.

1. `supabase/migrations/0001_initial_schema.sql` dan `0002_rls_and_storage.sql` (hanya bila project masih kosong).
2. `0003_v2_admin_categories_schema.sql`: enum, tabel `categories` dan seed, bentuk ulang `booths`. Data lama dipetakan: `approved` menjadi `published`, sisanya `draft`. Migrasi berhenti bila ada lebih dari 32 booth.
3. `0004_v2_rls_storage.sql`: kebijakan RLS dan storage khusus admin.
4. `0005_seat_locks.sql`: tabel `seat_locks` dan RPC kunci kursi atomik.
5. `0006_bench_seats.sql`: izinkan `Seat_Bench_01/02` pada kontrak `seat_id`. Bila belum diterapkan, klien memakai fallback lokal sehingga kursi tidak terkunci lintas pengunjung.

Cek hasil:
```sql
select slug, name, sort_order from public.categories order by sort_order;          -- 6 baris
select enum_range(null::public.booth_status), enum_range(null::public.user_role); -- {draft,published} | {admin}
```

### 8.4 Buat akun admin
```bash
npm run seed:superadmin
```
Aman dijalankan ulang (hasil `created` atau `updated`). Lalu masuk di `/login`.

### 8.5 Perintah lain
```bash
npm run typecheck              # tsc --noEmit
npm run lint                   # ESLint (flat config)
npm test                       # vitest run
npm run build                  # build produksi
npm run verify:v2-assets       # kontrak node GLB Layout C dan avatar
npm run verify:rls             # cek anon tidak melihat draft (butuh migrasi terpasang)
npm run verify:no-service-role # pastikan bundel klien bersih dari service-role key
```

---

## 9. Status

| Tahap | Isi | Status |
| :--- | :--- | :--- |
| Fase 1–5 | Fondasi, greybox, multiplayer, VR, polish Blender | Selesai |
| v2 M1 | Skema, kategori, RLS, seeder superadmin | Selesai (kode dan test) |
| v2 M2 | Tema Editorial Light, login admin, dashboard | Selesai |
| v2 M3 | API booth tervalidasi dan form upload | Selesai |
| v2 M4 | Layout C, avatar rigged, loader pra-tur, HUD responsif | Selesai |
| v2 M5 | Onboarding tirai 3D, Beranda, pra-masuk `/exhibition` | Selesai, desain disesuaikan ulang dengan referensi dan revisi lorong |
| v2 M6 | Lint, cek RLS dan kebocoran key, verifikasi visual | Sebagian, lihat di bawah |
| v2 M7 | Tambah Admin (superadmin), showcase koleksi 3D di Beranda | Selesai |
| Layout C 01–05 | Scene dan lighting, navigasi dan duduk, multiplayer dan kursi, booth dan inspeksi, VR gaze dan QA | Kode dan test selesai; checklist rilis di `docs/qa/layout-c-release-checklist.md` |

### Belum selesai atau diketahui
- **Migrasi `0003`–`0006` harus diterapkan manual** ke proyek Supabase (langkah 8.3). Sampai itu dilakukan, `/dashboard` dan `/exhibition` tidak bisa memakai data v2, dan kunci kursi lintas pengunjung belum aktif.
- **Menu Tambah Admin butuh `SUPABASE_SERVICE_ROLE_KEY`** di environment server (Vercel) selain `SUPERADMIN_EMAIL`.
- **`npm run verify:rls` belum dijalankan terhadap database nyata.** Perlu migrasi terpasang dan setidaknya satu karya `draft`.
- **Verifikasi visual masih sebagian.** Keadaan login admin, mobile 375 px, dan Lighthouse belum terdokumentasi. Daftar jujurnya ada di `evidance/v2/m6/CHECKLIST.md`.
- Banner peringatan galeri dan toast petunjuk kontrol bisa saling tumpang tindih selama 4 detik pertama.
- Model `.glb` (gedung, avatar, patung) memakai kompresi Draco dan decoder diambil dari CDN. Tanpa internet, model tidak tampil, sedangkan scene onboarding tetap berjalan.
- `ModularArchitecture.tsx` dan `GreyboxArchitecture.tsx` adalah sisa v1 yang tidak lagi dipakai galeri utama.

---

## 10. Dokumen Lanjutan

- `docs/gemini-code-1796446607194.md`: PRD v2.0.0.
- `docs/product_requirements_document_web_3d_exhibition_layout_c_multiplayer.md`: PRD Layout C interior dan multiplayer avatar.
- `docs/plans/plan-00-index-layout-c.md` sampai `plan-05-vr-gaze-and-qa-audit.md`: rencana implementasi Layout C.
- `docs/qa/layout-c-release-checklist.md`: checklist QA rilis Layout C.
- `docs/plans/plan-v2-ui-dashboard-onboarding.md`: rencana implementasi v2 (M1–M6).
- `docs/ref/3d_curtain_zoom_in_scroll_onboarding_web_3d_exhibition.html`: referensi desain onboarding tirai.
- `docs/prd_web_3d_metaverse_exhibition.md` dan `docs/MASTER_CONTEXT.md`: PRD dan aturan teknis v1 yang masih berlaku untuk R3F, dispose GPU, dan kontrak Blender.
- `docs/phase-1-foundation.md` sampai `docs/phase-5-blender-polish.md`: rencana fase sebelumnya.
- `AGENTS.md`: aturan kerja untuk developer dan agen (TDD, GPU dispose, aturan R3F).
- `evidance/`: screenshot bukti verifikasi.
