# Web 3D Metaverse Exhibition (Auto-Expand Gallery) - PRD

## 1. Ringkasan & Tujuan

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | Web 3D Metaverse Exhibition (*Auto-Expand Modular Gallery*) |
| **Versi Dokumen** | 1.0 (Baseline Arsitektur & Fase Implementasi) |
| **Tanggal** | 4 Desember 2026 |
| **Owner** | Product Owner / Developer (User) |
| **Status** | Draft Siap Review & Implementasi |

**Tujuan Produk:** Membangun website pameran virtual 3D bergaya Metaverse (*walkaround the atmosphere*) di browser yang memungkinkan setiap kontributor/exhibitor mengunggah (*embed*) model 3D produk nyata (`.glb`) beserta poster edukatifnya ke ruang galeri yang **meluas secara otomatis (*auto-expand*)**. Pengunjung dapat berkeliling menggunakan **Mode Non-VR (klik mouse)** atau **Mode VR Cardboard di HP tanpa controller (*gaze reticle*)**, menginspeksi poster, memutar objek 3D 360° beserta simulasi kecepatan putar (**RPM**), duduk di sofa, melihat keluar jendela, serta berinteraksi multiplayer melalui avatar *low-poly* dan *bubble chat* di atas kepala.

---

## 2. Latar Belakang / Masalah

1. **Keterbatasan pameran web 2D**: Katalog foto statis tidak mampu memperlihatkan struktur fisik, kedalaman, dan mekanisme kerja produk nyata—khususnya objek interaktif seperti alat animasi ilusi optik (*Phenakistoscope*, *Zoetrope*, dll.) yang membutuhkan rotasi dengan kontrol kecepatan (RPM).
2. **Skalabilitas ruang pameran manual**: Pameran 3D statis yang didesain manual sulit menampung jumlah karya yang terus bertambah tanpa merombak tata letak dan koordinat ruangan.
3. **Beban performa di perangkat HP & aksesibilitas VR**: Banyak pameran web 3D tidak berjalan mulus di browser HP karena memuat semua aset `.glb` sekaligus, memakai pencahayaan *real-time* berat, atau mensyaratkan headset VR mahal dengan controller.
4. **Keterbatasan biaya & infrastruktur hosting**: Solusi server 3D multiplayer konvensional sering mewajibkan VPS berbayar atau penyimpanan berbasis kartu kredit; dibutuhkan arsitektur modern yang ringan, aman (HTTPS), dan dapat dimulai menggunakan *free tier* tanpa kartu kredit (**Vercel + Supabase**).

---

## 3. Goals, Non-Goals & Scope

### Goals
- Menyediakan ruang galeri 3D *walkaround* (First-Person) yang otomatis meluas secara modular mengikuti jumlah produk berstatus `Approved`.
- Menjaga performa stabil di HP dan Mode VR Cardboard melalui arsitektur *greybox-to-Blender* (3 modul *baked lighting*) serta *Sliding Window Lazy Loading & GPU Dispose*.
- Mendukung unggah mandiri objek `.glb` + poster oleh exhibitor dengan normalisasi skala otomatis dan kontrol interaksi RPM fleksibel.
- Menghadirkan interaksi sosial *real-time* (avatar *low-poly*, duduk di sofa, dan *bubble chat* 3D Billboard) tanpa perlu mengelola VPS atau cPanel.

### Non-Goals (Out of Scope Rilis Ini)
- Pembuatan model 3D otomatis dari foto 2D/video (*photogrammetry* atau AI 3D generator) di dalam server.
- Sistem transaksi e-commerce, keranjang belanja, dan *payment gateway*.
- *Spatial voice chat* atau panggilan suara/video *real-time*.
- Dukungan controller headset VR 6DoF (Meta Quest/PCVR WebXR) — fokus rilis ini adalah VR HP Google Cardboard tanpa controller.
- *Editor* desain piringan/tekstur objek 3D secara kustom di dalam browser oleh pengunjung.

### Scope Arsitektur & Hosting Disepakati
- **Frontend 3D**: Next.js (App Router) + React + TypeScript + Tailwind CSS + Three.js + React Three Fiber (R3F) + `@react-three/drei`, di-deploy di **Vercel** (komponen `<Canvas>` wajib `'use client'` + `ssr: false`).
- **Backend, Database, Auth, Storage & Realtime**: **Supabase (All-in-One)** — PostgreSQL + Auth + Row Level Security (RLS) + Supabase Storage (`exhibition-assets`) + Supabase Realtime (Broadcast & Presence).
- **Aset Ruangan**: Pendekatan **Hybrid** (*Greyboxing* skala 1:1 via kode pada fase MVP $\rightarrow$ *swap* ke 3 modul Blender `.glb` dengan *baked lightmap*).

---

## 4. User, Role & Persona

| Role | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| **Pengunjung (*Visitor*)** | Publik umum (HP/Desktop) yang datang menikmati pameran tanpa wajib login. | Masuk Mode VR Cardboard atau Non-VR, *walkaround*, inspeksi poster & objek 3D 360°, atur RPM (*client-side*), duduk di sofa, kirim/baca *bubble chat* (dengan nama panggilan tamu). |
| **Exhibitor (Kontributor)** | Pembuat karya/pemilik produk 3D yang telah login via Supabase Auth. | Mengunggah file `.glb` + gambar poster, mengisi metadata & parameter RPM, memantau status kurasi, mengedit/menghapus karya miliknya sendiri. |
| **Admin Kurator** | Pengelola pameran dengan role `admin` di tabel `profiles`. | Meninjau pratinjau 3D submission, menyetujui (`Approved`) atau menolak (`Rejected`) beserta alasan, mengatur urutan `slot_index` jika diperlukan, serta moderasi konten. |

---

## 5. User Stories

1. **Sebagai Pengunjung**, gue ingin sistem mengecek perangkat gue di awal dan menawarkan Mode VR (Cardboard) atau Non-VR, agar gue bisa langsung masuk sesuai alat yang gue pakai tanpa bingung.
2. **Sebagai Pengunjung Non-VR**, gue ingin berkeliling ruangan dengan klik mouse dan mengklik poster atau objek 3D untuk menginspeksi 360° serta mengatur kecepatan RPM-nya, agar gue bisa memahami cara kerja produk nyata secara detail.
3. **Sebagai Pengunjung VR Cardboard**, gue ingin berpindah tempat, membaca poster, memutar alat, dan mengirim *quick chat* cukup dengan tatapan mata (*gaze reticle*), agar gue tetap bisa menikmati pameran di HP tanpa controller.
4. **Sebagai Pengunjung**, gue ingin melihat avatar *low-poly* pengunjung lain, duduk santai di sofa ruangan, dan membaca *bubble chat* di atas kepala mereka sambil melihat pemandangan lewat jendela, agar pameran terasa hidup seperti datang ke galeri nyata.
5. **Sebagai Exhibitor**, gue ingin mengunggah file `.glb` dan poster produk gue sendiri lewat formulir web lalu otomatis ditempatkan di ruangan yang meluas sendiri, agar gue tidak perlu mengatur koordinat 3D secara manual.
6. **Sebagai Admin Kurator**, gue ingin meninjau pratinjau 3D dan menyetujui karya sebelum tampil di ruang publik, agar kualitas pameran dan performa HP pengunjung tetap terjaga.

---

## 6. User Flow

### Flow A: Kunjungan Pameran (Device Check $\rightarrow$ Walkaround $\rightarrow$ Inspect & Chat)
1. Pengunjung membuka URL pameran di Vercel (HTTPS).
2. Layar **Inspect Devices** mengecek dukungan WebGL 2.0 dan `DeviceOrientationEvent` (*gyroscope*), lalu meminta nama tampilan (*nickname*) dan pilihan mode: **Mode VR (Cardboard)** atau **Mode Non-VR**.
3. Jika memilih **Mode VR**: klik tombol langsung memicu `DeviceOrientationEvent.requestPermission()` (wajib untuk iOS), mengaktifkan *Fullscreen* + *Screen Wake Lock*, serta merender *split-screen* (`StereoEffect`) dengan *Gaze Reticle* di tengah layar.
4. Jika memilih **Mode Non-VR**: masuk ke tampilan layar penuh First-Person dengan navigasi klik lantai/*waypoint* dan klik-geser kamera.
5. Sistem memuat `Start_Cap` (Lobi Awal), menghitung jumlah segmen aktif dari total booth `Approved`, dan hanya mengunduh `.glb` pada Zona Aktif ($d \le 1$ segmen).
6. Pengunjung terhubung ke channel **Supabase Realtime** untuk melihat avatar *low-poly* lain dan *bubble chat* 3D Billboard.
7. Pengunjung berinteraksi di ruangan:
   - Klik / *gaze* 1,5 detik pada **Waypoint Lantai** $\rightarrow$ berpindah posisi.
   - Klik / *gaze* pada **Sofa (`Seat_XX`)** $\rightarrow$ duduk (tinggi mata turun ke $1.15\text{ m}$, state multiplayer `sitting`).
   - Klik / *gaze* pada **Poster (`Slot_Poster_XX`)** $\rightarrow$ tampilan baca poster diperbesar.
   - Klik / *gaze* pada **Objek 3D (`Slot_Model_XX`)** $\rightarrow$ masuk Mode Inspeksi 360° + kontrol *Play/Pause* & **RPM**.

### Flow B: Upload Mandiri & Auto-Expand (Exhibitor $\rightarrow$ Admin)
1. Exhibitor login menggunakan Supabase Auth dan membuka halaman **Dashboard Upload**.
2. Exhibitor memilih file `.glb` dan gambar poster (WebP/PNG/JPG), mengisi judul, deskripsi, kategori, dan pengaturan mekanik (Statis / Putar Sumbu X-Y-Z / *Animation Clip* + rentang RPM default).
3. Browser menjalankan **validasi sisi klien** (format file, ukuran $\le 8\text{ MB}$, batas *triangle count* $\le 80.000$ tris, dan pratinjau 3D lokal).
4. Jika valid, browser mengunggah file langsung ke **Supabase Storage** (`exhibition-assets/models/` dan `/posters/`), lalu menyimpan metadata ke tabel `booths` dengan status `pending_review`.
5. Admin membuka **Panel Kurasi**, mengecek pratinjau 3D, lalu menekan **Approve**.
6. Sistem menetapkan `slot_index` berurutan secara atomik; saat pengunjung membuka pameran, rumus *auto-expand* otomatis menambah segmen lorong jika kapasitas kelipatan 4 booth terlampaui.

---

## 7. Functional Requirements

| ID | Requirement | Prioritas | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **FR-001** | Sistem mendeteksi kapabilitas WebGL & *gyroscope* perangkat di halaman awal dan menawarkan pilihan Mode Non-VR atau Mode VR Cardboard. | **Must** | Perangkat tanpa WebGL menampilkan pesan *fallback*; perangkat dengan *gyroscope* mengaktifkan kedua tombol pilihan; klik tombol VR memicu izin sensor pada event klik langsung. |
| **FR-002** | Pengunjung Mode Non-VR dapat berjalan mengelilingi ruangan (POV First-Person) dengan klik *waypoint*/lantai dan klik-geser kamera tanpa menembus dinding atau pedestal. | **Must** | Klik pada `Nav_Floor` atau `Waypoint` memindahkan kamera secara mulus; klik pada `Collider_Wall` atau pedestal tidak menyebabkan kamera menembus objek. |
| **FR-003** | Sistem membangun segmen ruang pameran secara otomatis (*auto-expand*) berdasarkan jumlah booth `Approved` ($S = \max(1, \lceil N/4 \rceil)$) dan menempatkan tiap booth sesuai rumus `slot_index`. | **Must** | Penambahan booth ke-5 otomatis merender segmen ke-2 dan menggeser `End_Cap` ke $z = -24\text{ m}$; seluruh posisi pedestal & poster identik di semua klien. |
| **FR-004** | Sistem menerapkan *Sliding Window Lazy Loading* berbasis jarak segmen kamera ($d = \|s_{\text{booth}} - s_{\text{cam}}\|$) dan membuang memori GPU (*dispose*) pada segmen jauh. | **Must** | Model `.glb` penuh hanya dimuat saat $d \le 1$; saat $d = 2$ hanya tampil arsitektur + *placeholder*; saat $d \ge 3$ seluruh geometry, material, dan texture booth tersebut di-`dispose()`. |
| **FR-005** | Exhibitor terautentikasi dapat mengunggah file `.glb` ($\le 8\text{ MB}$, $\le 80.000$ tris), poster ($\le 3\text{ MB}$), metadata, dan konfigurasi RPM langsung ke Supabase Storage dengan normalisasi skala otomatis di ruang pameran. | **Must** | File melebihi batas ukuran/poligon ditolak sebelum upload; file valid tersimpan dengan status `pending_review`; saat tampil di pedestal, *bounding box* objek otomatis diskalakan ke maks $0.9\text{ m}^3$ tepat di atas permukaan pedestal ($y = 1.0\text{ m}$). |
| **FR-006** | Admin dapat meninjau pratinjau 3D submission, mengubah status menjadi `approved` (dengan pemberian `slot_index` unik) atau `rejected` (dengan catatan alasan). | **Must** | Hanya booth berstatus `approved` yang diambil dan dirender di pameran publik; dua persetujuan bersamaan tidak pernah menghasilkan `slot_index` duplikat. |
| **FR-007** | Pengunjung dapat menginspeksi poster di setiap booth dalam tampilan fokus resolusi penuh lalu kembali ke posisi semula. | **Must** | Memilih `Slot_Poster` memfokuskan poster hingga seluruh teks terbaca jelas; tombol tutup mengembalikan kontrol *walkaround* ke koordinat sebelum inspeksi. |
| **FR-008** | Pengunjung dapat menginspeksi objek 3D 360° (orbit, zoom berbatas aman) dan mengontrol pemutaran alat serta nilai **RPM** secara *real-time*. | **Must** | Kontrol orbit bekerja 360° tanpa kamera menembus *mesh*; perubahan slider RPM langsung mengubah kecepatan sudut ($\omega = \frac{2\pi \times \text{RPM}}{60}\text{ rad/s}$) atau `timeScale` *animation clip*; nilai 0 RPM menghentikan putaran. |
| **FR-009** | Sistem menyinkronkan posisi, rotasi, dan state (`idle`/`walking`/`sitting`) avatar *low-poly* pengunjung lain secara *real-time* melalui Supabase Realtime. | **Should** | Update posisi dikirim maksimal $10\text{–}15\text{ Hz}$ dan dihaluskan dengan `lerp`; hanya avatar dalam jarak $d \le 2$ segmen yang dirender; kapasitas room dibatasi 20–30 pemain; avatar langsung hilang saat *disconnect*. |
| **FR-010** | Pengunjung dapat mengirim pesan teks (maks 100 karakter, *cooldown* 1,5–2 detik) yang muncul sebagai *bubble chat* 3D Billboard Sprite (`CanvasTexture`) di atas kepala avatar selama 5–7 detik. | **Should** | Pesan ter-render sebagai 3D Billboard yang menghadap kamera (kompatibel stereo VR), otomatis hilang dan `dispose()` tekstur setelah 5–7 detik, tersanitasi dari XSS, dan tercatat di *Chat Log* 2D pada Mode Non-VR. |
| **FR-011** | Pengunjung di HP dapat menjalankan Mode VR Google Cardboard (*split-screen* `StereoEffect`, *gyroscope* 3DoF, *Fullscreen*, *Wake Lock*) tanpa controller. | **Should** | Tampilan terbelah stereo kiri-kanan proporsional; gerakan kepala memutar kamera secara *real-time* di Android Chrome dan iOS Safari; layar HP tidak mati otomatis selama sesi VR aktif. |
| **FR-012** | Pengunjung Mode VR dapat bernavigasi dan berinteraksi menggunakan *Gaze Reticle* (*fuse timer* 1,5 detik) untuk teleport *waypoint*, baca poster 3D, kontrol RPM 3D, dan *Quick Chat* preset. | **Should** | Menahan pandangan pada target interaktif selama 1,5 detik memicu aksi yang sesuai tanpa klik layar; seluruh tombol UI di Mode VR dirender di ruang 3D agar terbaca stereo. |
| **FR-013** | Pengunjung dapat mengklik atau menatap sofa (`Seat_XX`) untuk duduk dengan ketinggian mata $1.15\text{ m}$ dan tetap bisa menoleh 360° serta menggunakan *bubble chat*. | **Should** | Kamera berpindah ke titik `Seat_XX` pada $y = 1.15\text{ m}$, state multiplayer berubah ke `sitting`, dan aksi klik lantai / tombol "Berdiri" mengembalikan tinggi mata ke $1.6\text{ m}$. |
| **FR-014** | Ruang pameran menampilkan jendela transparan ringan dengan pemandangan luar menggunakan *Skybox/Panorama 360°* WebP dan pencahayaan *baked* di lantai. | **Should** | Pemandangan luar terlihat alami melalui kusen jendela tanpa merender geometri 3D eksterior dan tanpa menurunkan frame rate di bawah target NFR. |
| **FR-015** | Pengunjung dapat mencari/memfilter karya di papan direktori Lobi Awal (`Start_Cap`) untuk *quick teleport* langsung ke booth terkait, serta membagikan *deep link* URL produk. | **Could** | Membuka URL `/exhibition?booth=<id>` langsung memindahkan posisi awal pengunjung tepat di depan booth terkait. |
| **FR-016** | Pengunjung dapat memilih 1 dari 3 preset warna/model avatar *low-poly* sebelum masuk ruangan. | **Could** | Pilihan preset avatar tersimpan di state Presence dan terlihat identik oleh semua pengunjung di room yang sama. |
| **FR-017** | Konversi otomatis foto 2D atau video produk menjadi model 3D (*photogrammetry* / AI 3D generator) di server. | **Won't** | Tidak tersedia pada rilis ini; exhibitor wajib mengunggah file `.glb` yang sudah jadi. |
| **FR-018** | Fitur transaksi e-commerce (*checkout/payment gateway*) serta *spatial voice chat* antar-pengunjung. | **Won't** | Tidak tersedia pada rilis ini; interaksi sosial hanya menggunakan teks *bubble chat* dan *quick chat*. |

*(Distribusi MoSCoW: 8 Must [44%], 6 Should [33%], 2 Could [11%], 2 Won't [11%] — proporsi Must terjaga di bawah 50% agar MVP realistis.)*

---

## 8. Non-Functional Requirements

| Kategori | ID | Spesifikasi Terukur |
| :--- | :--- | :--- |
| **Performa Rendering** | **NFR-001** | Minimal **60 FPS** di desktop modern, minimal **30 FPS** di smartphone kelas menengah (Non-VR), dan stabil **$\ge 45\text{–}60$ FPS** pada Mode VR Cardboard dengan maksimal 12 booth aktif ($d \le 1$) dan hingga 20 avatar *low-poly*. |
| **Waktu Muat & Aset** | **NFR-002** | *Time to Interactive* (TTI) halaman awal & Lobi $\le 4$ detik pada koneksi 4G standar; model `.glb` terkompresi Draco/Meshopt ($\le 8\text{ MB}$, $\le 80.000$ tris); tekstur poster WebP resolusi 1024px–2048px ($\le 3\text{ MB}$). |
| **Presisi Animasi** | **NFR-003** | Rotasi alat (RPM) dihitung menggunakan *delta time* independen terhadap *refresh rate* layar, dengan deviasi kecepatan aktual $< 2\%$ antara layar 60Hz dan 120Hz. |
| **Manajemen Memori** | **NFR-004** | Tidak terjadi peningkatan penggunaan heap/VRAM GPU secara terus-menerus setelah pengunjung berjalan bolak-balik melewati 10+ segmen (seluruh aset $d \ge 3$ dan tekstur *bubble chat* lama wajib di-`dispose()`). |
| **Keamanan & Akses** | **NFR-005** | Wajib berjalan di **HTTPS** (syarat mutlak *gyroscope* iOS/Android); Supabase RLS aktif di seluruh tabel & bucket; validasi *magic bytes* file `.glb`/gambar; sanitasi XSS pada input chat & metadata. |
| **Skalabilitas** | **NFR-006** | Arsitektur segmen menggunakan `InstancedMesh` sehingga *draw call* struktur ruangan tetap konstan meski jumlah segmen bertambah dari 1 ke 25+ segmen; room multiplayer otomatis *sharding* per 20–30 pengguna. |
| **Kompatibilitas** | **NFR-007** | Mendukung Chrome, Edge, Firefox (Desktop), Chrome Android, dan Safari iOS (Mobile) dengan WebGL 2.0. |

---

## 9. Data & Integrasi

### 9.1 Skema Database (Supabase PostgreSQL)

1. **Tabel `profiles`**
   - `id` (UUID, PK, referensi `auth.users.id`)
   - `display_name` (TEXT, NOT NULL)
   - `role` (ENUM: `'exhibitor'`, `'admin'`, default `'exhibitor'`)
   - `created_at` (TIMESTAMPTZ)
2. **Tabel `booths`**
   - `id` (UUID, PK)
   - `owner_id` (UUID, FK $\rightarrow$ `profiles.id`)
   - `title` (TEXT, NOT NULL)
   - `description` (TEXT)
   - `category` (TEXT)
   - `model_url` (TEXT, NOT NULL — URL publik Supabase Storage)
   - `poster_url` (TEXT, NOT NULL — URL publik Supabase Storage)
   - `interaction_type` (ENUM: `'static'`, `'axis_spin'`, `'animation_clip'`, default `'static'`)
   - `spin_axis` (ENUM: `'x'`, `'y'`, `'z'`, nullable)
   - `default_rpm` (INTEGER, default `0`)
   - `max_rpm` (INTEGER, default `120`)
   - `status` (ENUM: `'pending_review'`, `'approved'`, `'rejected'`, `'archived'`, default `'pending_review'`)
   - `rejection_reason` (TEXT, nullable)
   - `slot_index` (INTEGER, UNIQUE WHERE `status = 'approved'`, nullable)
   - `created_at` / `updated_at` (TIMESTAMPTZ)

### 9.2 Supabase Storage & RLS
- **Bucket**: `exhibition-assets` (Public Read) dengan subfolder `/models/{user_id}/{uuid}.glb` dan `/posters/{user_id}/{uuid}.webp`.
- **Policy RLS**:
  - `SELECT`: Diizinkan untuk `anon` & `authenticated`.
  - `INSERT` / `UPDATE` / `DELETE`: Hanya untuk `authenticated` pada folder `user_id` miliknya sendiri (atau role `admin`).

### 9.3 Kontrak Penamaan Node & Rumus Geometri (Blender $\rightarrow$ Three.js)
- **Dimensi 1 `gallery_segment.glb`**: Lebar $12\text{ m} \times$ Panjang $12\text{ m} \times$ Tinggi $5\text{ m}$ ($K = 4$ booth, koridor tengah $6\text{ m}$).
- **Rumus Penempatan Booth ke-$i$ ($i = \text{slot\_index}$)**:
  - $S = \max(1, \lceil N / 4 \rceil)$, $z_{\text{end}} = -(S \times 12)$
  - $s = \lfloor i / 4 \rfloor$, $local = i \bmod 4$, $side = (local \bmod 2 == 0) \text{ ? } -1 \text{ : } +1$, $row = \lfloor local / 2 \rfloor$
  - $x_i = side \times 4.0\text{ m}$, $z_i = -(s \times 12 + row \times 6 + 3)\text{ m}$, rotasi $Y = -side \times \frac{\pi}{2}$
- **Standar Nama Node Blender**: `Slot_Model_01..04`, `Slot_Poster_01..04`, `Seat_01..`, `Waypoint_01..`, `Nav_Floor`, `Collider_Wall`.

### 9.4 Layanan Eksternal & Referensi Repositori GitHub
- **Hosting Frontend**: Vercel (Hobby/Pro Plan, HTTPS otomatis).
- **Backend/DB/Storage/Realtime**: Supabase (PostgreSQL, Auth, Storage, Realtime Broadcast/Presence).
- **Referensi Agent Skills & Starter GitHub (untuk percepatan development)**:
  - Three.js & R3F Skills: `emalorenzo/three-agent-skills`, `emiliodominguez/threejs-skills`.
  - Blender MCP Skills: `RobLe3/cc-blender-skill`, `QwenLM/Qwen-MM-Plugins` (`blender/skill/SKILL.md`).
  - Template Referensi Galeri R3F: `homemadegarbage/r3f-gallery-template`, `cynthiachiu/3D-Art-Gallery`.

---

## 10. Edge Case & Error Handling

| Skenario Edge Case | Perilaku Sistem yang Diharapkan |
| :--- | :--- |
| **Pameran Kosong (0 Booth `Approved`)** | Sistem tetap merender `Start_Cap` + 1 `gallery_segment` + `End_Cap` dengan pedestal kosong dan papan info *"Belum ada karya tayang"* tanpa error JS. |
| **Skala `.glb` Ekstrem (Terlalu Kecil/Besar)** | Normalisasi *Bounding Box* otomatis menskalakan sisi terpanjang ke $0.9\text{ m}$ dan menyejajarkan `min.y` tepat ke permukaan pedestal ($y = 1.0\text{ m}$). |
| **Race Condition Approval Slot Admin** | Pemberian `slot_index` dilakukan via fungsi SQL/transaksi atomik dengan *partial unique index* (`WHERE status = 'approved'`) agar tidak ada 2 produk menempati slot yang sama. |
| **Izin Gyroscope Ditolak di iOS / Sensor Tidak Ada** | Sistem menangkap penolakan izin, menampilkan notifikasi singkat, dan otomatis beralih ke Mode Non-VR tanpa layar macet. |
| **Koneksi Realtime Putus / Pengunjung Tutup Tab** | Supabase Presence `leave` event otomatis menghapus avatar pemain dari semua klien lain agar tidak ada "avatar hantu"; klien melakukan *auto-reconnect* dengan *exponential backoff*. |
| **Gagal Load 1 Model `.glb` / Poster dari Storage** | Dibungkus *React Error Boundary* per booth; booth gagal menampilkan *placeholder* 3D ringan + panel teks deskripsi tanpa mengganggu booth lain. |
| **Spam Bubble Chat / Teks Terlalu Panjang** | Batasi 100 karakter di klien & filter di penerima, terapkan *throttle* 1,5–2 detik per pengirim, dan batasi antrean render maksimum 1 balon aktif per avatar. |
| **Kuota Free Tier Storage/Bandwidth Penuh** | Tampilkan pesan error upload yang ramah di dashboard exhibitor; siapkan jalur migrasi storage ke UploadThing atau cPanel + Cloudflare Free DNS tanpa mengubah kode 3D inti. |

---

## 11. Success Metrics (KPI)

| Metrik | Target | Cara Mengukur |
| :--- | :--- | :--- |
| **Stabilitas Frame Rate (Mobile Non-VR)** | $\ge 30\text{ FPS}$ pada 95% sesi | Telemetry `requestAnimationFrame` / Chrome DevTools Performance di HP kelas menengah |
| **Initial Load Time (Lobi Ready)** | $\le 4\text{ detik}$ di jaringan 4G | Lighthouse & Vercel Speed Insights |
| **Keberhasilan Upload Exhibitor** | $\ge 90\%$ submission valid berhasil tayang tanpa revisi teknis skala/format | Rasio `approved` vs total percobaan upload di Supabase logs |
| **Stabilitas Memori *Sliding Window*** | Pertumbuhan VRAM/JS Heap $< 15\%$ setelah berjalan melewati 10 segmen | Profiling memori browser (*Memory Snapshot*) |
| **Latensi Sinkronisasi Multiplayer & Chat** | $< 250\text{ ms}$ antar-pengunjung di region sama | Timestamp selisih kirim-terima pada Supabase Realtime Broadcast |

---

## 12. Milestone & Release Plan (Berbasis 5 Fase)

### Fase 1 — Pondasi Data, Storage & Kontrak Sistem
- Setup proyek Supabase (skema tabel `profiles` & `booths`, *partial unique index* `slot_index`, bucket `exhibition-assets`, dan seluruh aturan RLS).
- Setup repo Next.js + R3F + Tailwind + koneksi Supabase + `AGENTS.md` (termasuk instalasi agent skills GitHub yang dipilih).
- **Output**: Skema DB aktif, autentikasi login jalan, dan kontrak penamaan node terkunci.

### Fase 2 — *Greybox* Auto-Expand + Upload & Inspeksi 3D (Core MVP)
- Bangun ruangan *greybox* skala 1:1 ($12\text{ m} \times 12\text{ m}$) via kode dengan rumus *auto-expand* dan *Sliding Window Lazy Loading* (`dispose()`).
- Implementasi halaman Upload Exhibitor (validasi klien `.glb`/poster) & Panel Kurasi Admin.
- Implementasi *walkaround* Mode Non-VR, normalisasi skala `.glb`, Inspeksi Poster, dan Inspeksi Objek 3D 360° + kontrol RPM.
- **Output**: MVP fungsional ter-deploy di Vercel (`FR-001` s.d. `FR-008` selesai).

### Fase 3 — Multiplayer Avatar *Low-Poly*, Sofa & Bubble Chat 3D
- Integrasi Supabase Realtime (Broadcast posisi $10\text{–}15\text{ Hz}$ + `lerp`, Presence join/leave, *room sharding* 20–30 orang).
- Render avatar *low-poly* (`Idle`/`Walk`/`Sitting`), interaksi duduk di sofa (`Seat_XX`), dan *Bubble Chat* 3D Billboard Sprite (`CanvasTexture`) + *Chat Log* 2D.
- **Output**: Ruang pameran interaktif multi-pengguna (`FR-009`, `FR-010`, `FR-013`).

### Fase 4 — Mode VR Cardboard & *Gaze Reticle* di HP
- Implementasi `StereoEffect` (*split-screen*), izin *gyroscope* iOS/Android pada klik tombol, *Fullscreen* + *Wake Lock*.
- Implementasi *Gaze Reticle* (*fuse timer* 1,5 detik) untuk *waypoint teleport*, baca poster 3D, panel tombol RPM 3D, duduk di sofa, dan *Quick Chat* VR.
- **Output**: Pengalaman VR HP tanpa controller berjalan mulus (`FR-011`, `FR-012`).

### Fase 5 — Produksi 3 Modul Blender, Jendela Skybox & Polish Final
- Produksi `start_lobby.glb`, `gallery_segment.glb`, dan `end_cap.glb` di Blender (lengkap dengan *baked lightmap*, *frame* poster, sofa, dan jendela *skybox* 360° WebP) mengikuti konvensi penamaan node.
- *Swap* modul *greybox* dengan aset Blender, audit performa HP & *memory leak*, penambahan fitur opsional (`FR-015`, `FR-016`), dan rilis produksi di Vercel.
- **Output**: Versi rilis penuh siap digunakan publik (`FR-014` s.d. `FR-016`).

---

## 13. Dependensi, Asumsi & Risiko

### Dependensi
- Ketersediaan layanan **Vercel** (HTTPS & hosting frontend) dan **Supabase** (DB, Auth, Storage, Realtime).
- Akses ke **Blender 5.x** untuk pembuatan 3 modul arsitektur dan *light baking* pada Fase 5.

### Asumsi
- **Asumsi 1**: Seluruh pengunjung dan exhibitor memiliki koneksi internet minimal setara 4G standar saat mengakses pameran.
- **Asumsi 2**: Kontributor/exhibitor mengunggah file `.glb` yang sudah diekspor dengan *pivot* yang wajar (dan jika memiliki animasi putar, sudah menyertakan *animation clip* atau memilih sumbu putar yang tepat saat form upload).
- **Asumsi 3**: Proyek pada tahap awal bersifat non-komersial/portofolio/pameran komunitas sehingga sesuai dengan ketentuan paket *Free Tier* Vercel (Hobby) dan Supabase.
- **Asumsi 4**: Jumlah pengunjung simultan per sesi pada tahap awal berada di bawah 100 orang (terbagi ke 3–4 room @ 20–30 orang) sehingga kuota *Free Tier* Supabase Realtime (200 *concurrent connections*) dan Storage (1 GB / 5 GB *egress*) mencukupi.

### Risiko & Mitigasi
- **Risiko 1 — Kuota *Egress* Supabase Storage (5 GB/bulan) Cepat Habis Saat Ramai**: *Mitigasi* — Wajibkan kompresi Draco/WebP (target $\le 2\text{ MB}$/karya), aktifkan *browser HTTP caching* agresif, dan siapkan opsi migrasi storage ke UploadThing atau cPanel + Cloudflare Free DNS.
- **Risiko 2 — *Motion Sickness* di Mode VR Cardboard**: *Mitigasi* — Gunakan *teleport* antar-*waypoint* dengan *fade* $0.2\text{ detik}$ (bukan jalan meluncur terus-menerus) dan jaga performa lewat *baked lighting*.
- **Risiko 3 — File `.glb` Kontributor Tanpa Kompresi Membuat HP *Crash***: *Mitigasi* — Pasang gerbang validasi ukuran & jumlah poligon ketat di sisi browser sebelum file diizinkan masuk ke Storage.

---

## 14. Pertanyaan Terbuka

1. **Nama resmi pameran & branding visual**: Nama aplikasi, palet warna aksen galeri, dan tema *skybox* luar jendela (kota senja, taman, atau langit minimalis)? *(Status: TBD)*
2. **Alur moderasi submission**: Apakah setiap karya baru wajib lewat persetujuan Admin dulu (`pending_review`), atau ada opsi *auto-approve* untuk exhibitor tertentu? *(Status: TBD)*
3. **Target tanggal rilis per fase**: Berapa estimasi durasi pengerjaan yang diinginkan untuk Fase 1 hingga Fase 5? *(Status: TBD)*
