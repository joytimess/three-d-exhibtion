# Product Requirements Document (PRD): Integrasi Interior Museum Layout C & Sistem Avatar Multiplayer

**Versi Dokumen:** 1.0  
**Tanggal:** 2026-12-05  
**Status:** Disetujui untuk Implementasi Teknis  
**Target Codebase:** `joytimess/three-d-exhibtion` (Next.js App Router + React Three Fiber + `@react-three/drei`)  
**Referensi Handoff Aset:** `HANDOFF_3D_ASSETS_PIPELINE.md` (Blender 5.3.0, glTF 2.0 Draco Level 6 + WebP, Y-Up)

---

## 1. Ringkasan Eksekutif & Konteks Arsitektur

Dokumen ini mendefinisikan spesifikasi teknis dan fungsional untuk mengintegrasikan pipeline aset 3D final (`museum_layout_c.glb`, 3 varian avatar `KAR-01..03`, serta penanda jejak kaki `PRO-02`) ke dalam aplikasi **Web 3D Exhibition** berbasis **React Three Fiber (R3F)**.

Sistem berjalan dengan sudut pandang **First-Person**, mendukung **multiplayer real-time hingga 20 pengunjung per room** (lengkap dengan nametag dan fitur chat existing), suasana pencahayaan **siang cerah permanen**, navigasi hybrid (**WASD / Mobile Joystick + Click-to-Move**), serta interaksi duduk jarak jauh (**Opsi A: Auto-Walk + Atomic Seat Locking**). Seluruh data konten 32 booth diambil dari backend **JSON API Next.js** dan diproses melalui auto-normalisasi bounding box.

---

## 2. Inventaris Aset 3D & Kontrak Integrasi (`public/models/` & `public/textures/`)

### 2.1 Daftar File Aset Final

| ID Modul | Path File Target | Ukuran | Poly Count | Spesifikasi Teknis |
| :--- | :--- | :---: | :---: | :--- |
| **`ARS-01`** | `/models/museum_layout_c.glb` | `4.30 MB` | `87,079` unik / `152,560` instanced | 9 zona, 12 koridor, 4 baked lightmap atlas (`TEXCOORD_1`), patung `Hero_Joseph_Plateau` ter-embed permanen (`y = 2.60 m`), tanpa lampu live (`KHR_lights_punctual = False`). |
| **`KAR-01`** | `/models/avatar_01_terracotta.glb` | `0.205 MB` | `4,608` tris | Tinggi `1.700 m` (mata `1.600 m`), 22-bone armature, 3 clip NLA case-sensitive: `Idle`, `Walk`, `Sitting`. |
| **`KAR-02`** | `/models/avatar_02_sage.glb` | `0.212 MB` | `4,762` tris | Idem `KAR-01`, dengan kacamata rigid-parented ke bone `Head`. |
| **`KAR-03`** | `/models/avatar_03_charcoal.glb` | `0.214 MB` | `4,746` tris | Idem `KAR-01`, dengan tote bag terisolasi pada `Shoulder.R`/`Chest`/`Spine`. |
| **`PRO-02`** | `/models/footprint_marker.glb` | `0.043 MB` | `2` tris | Ukuran `0.55 × 0.55 m`, elevasi `y = +0.015 m` (anti z-fighting), material `MAT_Footprint_Marker` (`alphaMode: BLEND`). |
| **Kiosk Map** | `/textures/kiosk_map_frame_a.png`<br>`/textures/kiosk_map_frame_b.png`<br>`/textures/kiosk_map_emissive.png` | `268.9 KB`<br>`264.3 KB`<br>`149.2 KB` | — | Resolusi `2048×2730` RGB (rasio 3:4) untuk animasi kedip marker `"ANDA DI SINI"` pada material `MAT_Directory_Map`. |

### 2.2 Kontrak Node Eksak di dalam `museum_layout_c.glb`

Semua transformasi menggunakan sistem koordinat **glTF Y-Up**:

| Kategori | Nama Node Eksak | Jumlah | Koordinat / Atribut Teknis | Pemetaan Komponen R3F |
| :--- | :--- | :---: | :--- | :--- |
| **Slot Model** | `Slot_Model_01` .. `Slot_Model_32` | 32 | Empty di puncak pedestal `y = 1.000 m`, rotasi menghadap koridor/ruang | `BoothSlot.tsx` |
| **Slot Poster** | `Slot_Poster_01` .. `Slot_Poster_32` | 32 | Plane `1.10 × 1.55 m` (`y = 2.025 m`, UV `0..1` tegak) | `BoothSlot.tsx` |
| **Hero Centerpiece** | `Hero_Slot_Joseph_Plateau`<br>`Hero_Joseph_Plateau`<br>`Hero_Joseph_Plateau_Collider` | 3 | Patung sudah terpasang di `(0.0, 1.10, 14.5)` puncak `y = 2.60 m`. Gunakan `Hero_Joseph_Plateau_Collider` untuk raycast klik/gaze | `LayoutCArchitecture.tsx` |
| **Kursi Lounge** | `Seat_Lounge_01` .. `Seat_Lounge_04` | 4 | Empty di **`y = 0.450 m`**, rotasi Y menghadap meja tengah | `SofaInteraction.tsx` |
| **Kursi Courtyard** | `Seat_Courtyard_01` .. `Seat_Courtyard_06` | 6 | Empty di **`y = 0.450 m`**, tersebar tiap `60°` mengelilingi bangku pohon | `SofaInteraction.tsx` |
| **Navigasi & Kolisi** | `Nav_Floor`<br>`Collider_Wall` | 2 | `Nav_Floor` berada pada `y = 0.000 m`; `Collider_Wall` sebagai mesh pembatas | `NonVrControls.tsx` |
| **Directory Kiosk** | `OBJ_Lobby_Directory_Totem` | 1 | Mesh layar memiliki material bernama `MAT_Directory_Map` | `LayoutCArchitecture.tsx` |

---

## 3. Spesifikasi Teknis & Functional Requirements (FR)

### FR-01: Arsitektur Scene, Hybrid Lighting, & Skybox Siang Cerah
- **Target File:** `src/components/three/SceneCanvas.tsx`, `src/components/three/LayoutCArchitecture.tsx`, `src/components/three/WindowSkybox.tsx`
- **Spesifikasi:**
  1. `LayoutCArchitecture.tsx` memuat `/models/museum_layout_c.glb` via `useGLTF` (dengan decoder Draco aktif) dan melakukan *scene graph traversal* satu kali saat mount untuk memetakan 78+ node kontrak ke dalam registry/ref terstruktur.
  2. **Larangan Duplikasi Hero:** Jangan me-mount `hero_joseph_plateau.glb` secara terpisah karena mesh `Hero_Joseph_Plateau` sudah tertanam di dalam `museum_layout_c.glb`.
  3. **Setup Hybrid Lighting (`SceneCanvas.tsx`):**
     - Tone mapping: `THREE.ACESFilmicToneMapping` dengan `toneMappingExposure = 1.05`.
     - Environment IBL: `PMREMGenerator` dari `RoomEnvironment` dengan `scene.environmentIntensity = 0.65` untuk pantulan lantai kayu satin (`MAT_Wood_Floor_Z1..Z4`), kaca, dan kuningan.
     - Ambient Light: `<hemisphereLight args={[0xfff8ec, 0x6e5643, 0.75]} />`.
     - Key Light: `<directionalLight color={0xfff4e0} intensity={1.1} position={[10, 22, 8]} />`.
     - Dilarang menambah `pointLight` atau `spotLight` real-time baru agar tidak menimpa 4 atlas lightmap baked (`emissiveMap` di `TEXCOORD_1`) dan menjaga performa 60 FPS.
  4. **Skybox Permanen (`WindowSkybox.tsx`):** Dikunci pada suasana **siang cerah permanen** (langit biru cerah dengan gradasi horizon hangat yang tampak melalui jendela kaca, clerestory, skylight, dan oculus Courtyard `Ø 7.5 m`). Tidak ada UI atau state untuk mode malam.
- **Acceptance Criteria:**
  - Seluruh node kontrak terpetakan tanpa nilai `undefined`/`null`.
  - Lantai kayu coklat menampilkan tekstur `plank_flooring_04` dengan pantulan satin natural tanpa silau putih berlebih (*overexposure*).

---

### FR-02: Navigasi Hybrid First-Person & Click-to-Move (`NonVrControls.tsx`)
- **Target File:** `src/components/three/NonVrControls.tsx`
- **Spesifikasi:**
  1. **Sudut Pandang First-Person:** Kamera utama dikunci pada ketinggian mata berdiri **`y = 1.600 m`**. Rotasi kamera dikendalikan melalui pointer-drag (desktop) dan touch-drag (mobile), serta orientasi sensor/gaze saat `VrStereoRenderer` aktif.
  2. **Kontrol Manual (WASD & Mobile Virtual Joystick):**
     - Desktop: `W/A/S/D` atau `Arrow Keys` menggerakkan posisi horizontal `(x, z)` relatif terhadap arah pandang (*yaw*) kamera.
     - Mobile: Virtual joystick pada HUD kiri bawah memetakan vektor `(dx, dz)` ke kecepatan jalan yang sama (`~2.8 m/s`).
     - **Isolasi Input Chat:** Ketika elemen input chat sedang aktif (`document.activeElement` adalah `<input>` atau `<textarea>`), seluruh listener keyboard `WASD`/spasi wajib di-bypass agar mengetik pesan tidak menggerakkan avatar.
  3. **Kontrol Click-to-Move (`footprint_marker.glb`):**
     - Raycaster pada event pointer click/tap mendeteksi perpotongan dengan mesh `Nav_Floor`.
     - Untuk membedakan *tap* dengan *drag kamera* di mobile/desktop, Click-to-Move hanya dipicu jika durasi tekan `< 200 ms` dan pergeseran pointer `< 8 px`.
     - Saat valid: sistem menempatkan instance `OBJ_Footprint_Marker` (`/models/footprint_marker.glb`) pada koordinat `(hit.point.x, 0.0, hit.point.z)` (mesh internalnya sudah berada pada offset `y = +0.015 m`) dan mengaktifkan mode `AUTO_WALK`.
     - Jika user menekan tombol `WASD` atau menggerakkan joystick saat `AUTO_WALK` berlangsung, auto-walk langsung dibatalkan (*interrupted*) dan marker disembunyikan.
  4. **Deteksi Kolisi (`Collider_Wall`):**
     - Setiap frame pergerakan (`useFrame`), sistem melakukan raycast/sphere-cast horizontal radius `0.35 m` pada ketinggian `y = 0.5 m` dan `y = 1.2 m` terhadap mesh `Collider_Wall` untuk mencegah kamera menembus dinding, pedestal, maupun pot tanaman.
- **Acceptance Criteria:**
  - Transisi mulus antara kontrol WASD/Joystick dan Click-to-Move tanpa konflik arah.
  - Marker jejak kaki tampil bersih di atas lantai kayu tanpa z-fighting dan hilang otomatis saat tiba di titik tujuan.

---

### FR-03: Interaksi Duduk Jarak Jauh — Opsi A (`SofaInteraction.tsx`)
- **Target File:** `src/components/three/SofaInteraction.tsx`, `src/components/three/VrWorldPanels.tsx`
- **Spesifikasi:**
  1. **Trigger Jarak Jauh (Opsi A):** Pengunjung dapat mengklik/tap (atau menatap via `GazeReticle` pada mode VR) salah satu dari 10 node kursi (`Seat_Lounge_01..04`, `Seat_Courtyard_01..06`) atau mesh sofa/bangku di sekitarnya dari jarak jauh.
  2. **Fase Auto-Walk Menuju Kursi:**
     - Sistem mengecek cache lokal `occupiedSeats` terlebih dahulu. Jika sudah terisi, tampilkan notifikasi toast `"Kursi sudah ditempati pengunjung lain"`.
     - Jika kosong, sistem memicu `AUTO_WALK` menuju titik pendekatan tepat di depan kursi, menampilkan `footprint_marker.glb` di depan kursi tersebut.
     - Interupsi: Jika user menekan `WASD` atau mengklik `Nav_Floor` di tengah jalan, rencana duduk dibatalkan.
  3. **Fase Eksekusi Duduk & Atomic Seat Locking:**
     - Saat jarak horizontal ke kursi `<= 0.6 m`, klien mengirim event `REQUEST_SEAT { seatId }` ke server multiplayer.
     - Server memvalidasi kepemilikan kursi secara atomik:
       - **Jika `SEAT_GRANTED`:** Server mengunci `seatId` atas nama `playerId` tersebut dan mem-broadcast status duduk ke seluruh room.
       - **Jika `SEAT_DENIED` (race condition keduluan pemain lain):** Klien menghentikan avatar di depan kursi, menyembunyikan marker, mengembalikan state ke `Idle`, dan menampilkan toast notifikasi.
  4. **Transisi Kamera & Kontrol Saat Duduk (`SITTING`):**
     - Posisi kamera First-Person di-lerp secara halus (`~0.35 detik`) menuju koordinat `(seat.position.x, 1.18, seat.position.z)` dan orientasi awal disejajarkan dengan rotasi Y kursi.
     - Pengunjung tetap dapat memutar pandangan (*look-around* 360° terbatas/bebas) saat duduk, namun translasi posisi `(x, z)` dikunci.
     - HUD menampilkan tombol **"Berdiri"** (dan pada mode VR menampilkan panel tombol world-space di `VrWorldPanels.tsx`).
  5. **Berdiri (`STAND_UP`):**
     - Menekan tombol **"Berdiri"**, menekan tombol gerak `WASD`/Joystick, atau mengklik `Nav_Floor` akan mengirim `STAND_UP { seatId }` ke server, mengembalikan tinggi kamera ke `y = 1.600 m` pada titik aman di depan kursi, dan mengubah state animasi ke `Idle` / `Walk`.
- **Acceptance Criteria:**
  - Klik kursi dari seberang ruangan menggerakkan pengunjung sampai ke kursi lalu mendudukkannya secara otomatis.
  - Kamera duduk berada di `y = 1.18 m` (sejajar pandangan duduk avatar), dan ketika berdiri kembali ke `y = 1.600 m` tanpa tersangkut di collider sofa.

---

### FR-04: Sistem Avatar Multiplayer, Animasi, & Sosial (Max 20 User/Room)
- **Target File:** `src/components/three/RiggedAvatar.tsx`, `src/lib/three/bubbleTexture.ts`
- **Spesifikasi:**
  1. **Kapasitas Room:** Dibatasi maksimal **20 pengunjung aktif per room**. Pengunjung ke-21 diarahkan ke instance room baru atau mendapat status room penuh.
  2. **Isolasi Avatar Lokal vs Remote:**
     - **Local Player:** Mesh 3D avatar lokal tidak dirender pada kamera First-Person sendiri (atau `visible = false` pada layer kamera utama) untuk mencegah clipping geometri kepala/tubuh di layar, namun koordinat `(x, 0.0, z)`, rotasi `yaw`, `avatarId`, `animState`, dan `seatId` dikirim ke server pada tick rate `15–20 Hz`.
     - **Remote Players:** Setiap remote player di-render menggunakan `SkeletonUtils.clone()` dari glTF cache (`avatar_01_terracotta.glb`, `avatar_02_sage.glb`, atau `avatar_03_charcoal.glb`) agar `AnimationMixer` masing-masing pemain terisolasi.
  3. **State Machine & Crossfade Animasi (`Idle`, `Walk`, `Sitting`):**
     - Nama clip wajib *case-sensitive*: `Idle`, `Walk`, `Sitting`.
     - Setiap perubahan state menggunakan `action.crossFadeFrom(prevAction, 0.25, true)` agar transisi tulang mulus.
     - **Kalibrasi State `Sitting`:** Saat remote player berstatus `Sitting` pada `seatId`, posisikan root avatar persis di `(seat.position.x, 0.0, seat.position.z)` dengan rotasi Y mengikuti node kursi. Rig avatar sudah terkalibrasi sehingga paha berada di `y = 0.450 m` dan telapak sepatu menapak `y = 0.000 m`.
     - **Interpolasi Posisi:** Pergerakan `(x, z)` dan rotasi `yaw` remote player di-lerp di dalam `useFrame` menggunakan faktor smoothing berbasis `delta` agar bebas patah-patah pada latensi jaringan hingga `150 ms`.
  4. **Penyesuaian Posisi Nametag & Chat Bubble (`bubbleTexture.ts`):**
     - Anchor posisi Y untuk billboard nametag dan chat bubble di atas kepala avatar diatur dinamis berdasarkan state animasi:
       - Saat `Idle` / `Walk`: `y = 1.92 m` (di atas tinggi kepala `1.70 m`).
       - Saat `Sitting`: `y = 1.48 m` (turun `0.44 m` mengikuti penurunan tinggi kepala saat duduk agar tidak melayang terlalu tinggi).
- **Acceptance Criteria:**
  - 20 avatar dapat tampil bersamaan tanpa saling berbagi state animasi.
  - Avatar yang duduk menempel presisi pada permukaan bangku Courtyard dan sofa Lounge tanpa tenggelam atau melayang.
  - Nametag dan bubble chat tetap terbaca jelas dan proporsional baik saat avatar berdiri maupun duduk.

---

### FR-05: Integrasi 32 Slot Karya & Poster dari JSON API Next.js
- **Target File:** `src/components/three/BoothSlot.tsx`, `src/components/three/Inspect3DCanvas.tsx`, `src/lib/three/normalize.ts`, `src/components/three/BoothErrorBoundary.tsx`
- **Spesifikasi:**
  1. **Sumber Data:** Mengambil daftar karya berstatus `Tayang` dari endpoint JSON API Next.js (`GET /api/exhibits` atau endpoint existing) dan memetakannya ke indeks slot `01` s/d `32`.
  2. **Mounting & Auto-Normalize Model 3D (`Slot_Model_01..32`):**
     - Setiap model `.glb` karya dilewatkan ke utilitas `src/lib/three/normalize.ts` untuk menghitung `Box3`, menormalkan skala agar dimensi terbesar masuk ke dalam volume aman pedestal (`maksimal 0.65 × 0.85 × 0.65 m` di atas pedestal `0.75 × 0.75 m`), serta menggeser titik pivot bawah (*bottom-center*) ke `(0, 0, 0)` sehingga duduk presisi di puncak pedestal `y = 1.000 m`.
  3. **Mounting Poster (`Slot_Poster_01..32`):**
     - Tekstur gambar poster di-load dengan `colorSpace = THREE.SRGBColorSpace` dan dipasang ke material mesh plane pada `Slot_Poster_01..32` (`1.10 × 1.55 m`).
  4. **Interaksi Inspeksi Karya & Hero Joseph Plateau:**
     - Klik/tap/gaze pada mesh karya di `Slot_Model_*`, `Slot_Poster_*`, maupun `Hero_Joseph_Plateau_Collider` membuka panel detail informasi dan modal pratinjau 3D (`Inspect3DCanvas.tsx`).
     - Saat modal `Inspect3DCanvas.tsx` terbuka, kontrol navigasi ruangan utama di-pause sementara tanpa memutus koneksi multiplayer room.
  5. **Isolasi Error & Memory Disposal:**
     - Setiap slot dibungkus `BoothErrorBoundary` sehingga kegagalan unduh 1 aset tidak merusak keseluruhan scene museum.
     - Geometri dan tekstur yang di-unmount dibersihkan menggunakan `src/lib/three/dispose.ts`.
- **Acceptance Criteria:**
  - Seluruh karya yang dimuat dari JSON API Next.js berdiri tepat di atas permukaan pedestal (`y = 1.000 m`) dan tidak keluar batas bingkai poster.
  - Slot tanpa data dari API tampil bersih sebagai pedestal kosong tanpa error console.

---

### FR-06: Animasi Berkedip Peta Directory Kiosk Victorian
- **Target File:** `src/components/three/LayoutCArchitecture.tsx`
- **Spesifikasi:**
  1. Saat inisialisasi `museum_layout_c.glb`, ambil referensi material `MAT_Directory_Map` pada node `OBJ_Lobby_Directory_Totem`.
  2. Preload ke-3 tekstur peta (`/textures/kiosk_map_frame_a.png`, `/textures/kiosk_map_frame_b.png`, `/textures/kiosk_map_emissive.png`) dengan `flipY = false` (sesuai standar glTF UV) dan `colorSpace = THREE.SRGBColorSpace`.
  3. Set `material.emissiveMap = emissiveTex`, `material.emissive = new THREE.Color(0xffffff)`, dan `material.emissiveIntensity = 0.7`.
  4. Gunakan akumulator waktu di dalam `useFrame` (interval `0.70` detik / `700 ms`) untuk menukar referensi `material.map` antara `frameATex` dan `frameBTex` secara bergantian (`material.needsUpdate = true` hanya saat inisialisasi awal; swap referensi `Texture` yang sudah ter-upload ke GPU tidak memicu re-upload tekstur).
- **Acceptance Criteria:**
  - Cincin merah/emas marker `"ANDA DI SINI"` pada kiosk lobi berkedip stabil tiap `700 ms` tanpa kenaikan `renderer.info.memory.textures`.

---

## 4. Kontrak Protokol State Multiplayer (Sync Payload)

Berikut skema data minimal yang disinkronkan antara klien R3F dan layer real-time multiplayer:

```typescript
export type AvatarModelId =
  | 'avatar_01_terracotta'
  | 'avatar_02_sage'
  | 'avatar_03_charcoal';

export type AvatarAnimState = 'Idle' | 'Walk' | 'Sitting';

export type SeatNodeId =
  | 'Seat_Lounge_01' | 'Seat_Lounge_02' | 'Seat_Lounge_03' | 'Seat_Lounge_04'
  | 'Seat_Courtyard_01' | 'Seat_Courtyard_02' | 'Seat_Courtyard_03'
  | 'Seat_Courtyard_04' | 'Seat_Courtyard_05' | 'Seat_Courtyard_06';

export interface PlayerSyncState {
  playerId: string;
  displayName: string;
  avatarId: AvatarModelId;
  position: [number, number, number]; // [x, 0.0, z]
  rotationY: number;                  // radian (yaw)
  animState: AvatarAnimState;
  seatId: SeatNodeId | null;          // terisi hanya saat animState === 'Sitting'
  lastChatMessage?: {
    id: string;
    text: string;
    timestamp: number;
  };
}

export interface RoomSeatLockMap {
  [seatId in SeatNodeId]?: string;    // mapping seatId -> playerId pemilik lock
}
```

### Aturan Resolusi Konflik Kursi di Server:
1. Event `REQUEST_SEAT` diterima dengan `{ roomId, playerId, seatId }`.
2. Server memeriksa `room.seatLocks[seatId]`:
   - Jika `undefined`: set `room.seatLocks[seatId] = playerId`, kirim `SEAT_GRANTED` ke pengirim, dan update `player.animState = 'Sitting'`, `player.seatId = seatId`.
   - Jika sudah terisi oleh `playerId` lain: kirim `SEAT_DENIED` ke pengirim tanpa mengubah state room.
3. Event `STAND_UP` atau `DISCONNECT` dari `playerId` secara otomatis menghapus seluruh entri `seatId` yang dimiliki oleh `playerId` tersebut di `room.seatLocks`.

---

## 5. Non-Functional Requirements (NFR)

| Kode | Kategori | Target Metrik | Strategi Implementasi Teknis |
| :--- | :--- | :--- | :--- |
| **NFR-01** | **Frame Rate** | `>= 60 FPS` (Desktop)<br>`>= 30 FPS` (Mobile) | Menggunakan baked lightmap 4 zona tanpa lampu real-time tambahan; 32 booth menggunakan instanced mesh dari glTF; 20 avatar menggunakan material atlas `1024×1024` tunggal. |
| **NFR-02** | **Budget Memori & Payload** | Core assets `<= 6.5 MB` | `museum_layout_c.glb` (`4.30 MB`) + 3 avatar (`~0.63 MB` total) + footprint & kiosk (`~0.73 MB`). 32 model karya di-load progresif dari API Next.js. |
| **NFR-03** | **Responsivitas & Input** | Zero input conflict | Pemisahan threshold tap vs drag (`< 200 ms`, `< 8 px`), bypass keyboard `WASD` saat chat fokus, serta dukungan penuh `GazeReticle` + `VrStereoRenderer`. |
| **NFR-04** | **Stabilitas WebGL** | Zero memory leak | Pembersihan eksplisit via `dispose.ts` saat unmount model booth, reuse instance texture pada kiosk blink, dan `BoothErrorBoundary` per slot. |

---

## 6. Diagram Alur Sistem: Auto-Walk ke Kursi & Multiplayer Seat Lock

```mermaid
sequenceDiagram
    autonumber
    participant U as Visitor (R3F Client)
    participant N as NonVrControls & SofaInteraction
    participant S as Multiplayer Room Server (Max 20)
    participant R as Remote Clients

    U->>N: Klik / Gaze Node Seat_Lounge_01 (jarak jauh)
    N->>N: Cek cache lokal occupiedSeats["Seat_Lounge_01"]
    alt Kursi Sudah Terisi di Cache
        N-->>U: Tampilkan Toast "Kursi sudah ditempati"
    else Kursi Kosong
        N->>N: Tampilkan footprint_marker.glb & aktifkan AUTO_WALK
        loop Setiap Frame (useFrame)
            N->>N: Gerakkan kamera menuju kursi + cek Collider_Wall
            opt Interupsi Input (WASD / Joystick / Klik Lantai)
                N->>N: Batalkan AUTO_WALK & sembunyikan marker
            end
        end
        N->>S: Emit REQUEST_SEAT { seatId: "Seat_Lounge_01" }
        S->>S: Atomic Check room.seatLocks["Seat_Lounge_01"]
        alt SEAT_DENIED (Keduluan Pemain Lain)
            S-->>N: SEAT_DENIED
            N->>N: Stop di depan kursi & sembunyikan marker
            N-->>U: Tampilkan Toast "Kursi baru saja ditempati"
        else SEAT_GRANTED
            S-->>N: SEAT_GRANTED
            S->>R: Broadcast PlayerSyncState (animState: "Sitting", seatId: "Seat_Lounge_01")
            N->>N: Lerp kamera First-Person ke (seat.x, 1.18, seat.z) & tampilkan UI "Berdiri"
            R->>R: Posisikan avatar di (seat.x, 0.0, seat.z), crossfade "Sitting", turunkan nametag ke y=1.48m
        end
    end
```

---

## 7. Checklist Verifikasi QA Sebelum Rilis

- [ ] **Verifikasi Node Kontrak:** Seluruh 32 `Slot_Model_*`, 32 `Slot_Poster_*`, 10 `Seat_*`, `Nav_Floor`, `Collider_Wall`, `Hero_Joseph_Plateau_Collider`, dan `MAT_Directory_Map` terdeteksi saat load `museum_layout_c.glb`.
- [ ] **Verifikasi Pencahayaan & Skybox:** Tampilan siang cerah konsisten di Courtyard (oculus `Ø 7.5 m`), Lounge, dan Hall Utama; lantai kayu tidak silau berlebih; tidak ada lampu real-time liar.
- [ ] **Verifikasi Navigasi Hybrid:** WASD, virtual joystick mobile, dan Click-to-Move (`footprint_marker.glb` di `y = +0.015 m`) berjalan mulus dan tertahan oleh `Collider_Wall`.
- [ ] **Verifikasi Duduk Opsi A & Race Condition:** Klik kursi dari jauh memicu auto-walk lalu duduk di `y = 1.18 m` (kamera) dan `y = 0.45 m` (avatar remote); simulasi 2 klien mengklik kursi yang sama bersamaan hanya meloloskan 1 klien; disconnect saat duduk otomatis melepas kunci kursi.
- [ ] **Verifikasi Sosial & Chat:** Mengetik huruf `W/A/S/D` di kolom chat tidak menggerakkan avatar; nametag & bubble chat turun proporsional saat avatar duduk.
- [ ] **Verifikasi 32 Booth & Kiosk:** Karya dari JSON API Next.js ter-normalize rapi di atas pedestal `y = 1.00 m`; marker peta kiosk berkedip tiap `700 ms` tanpa kebocoran memori tekstur.
```

Dokumen PRD teknis telah disusun dan disimpan di `docs/PRD_WEB_3D_EXHIBITION_LAYOUT_C.md`, mencakup kontrak node `museum_layout_c.glb`, pemetaan komponen React Three Fiber existing, spesifikasi hybrid lighting & skybox siang cerah, protokol seat-locking multiplayer 20 user, serta alur auto-walk duduk Opsi A.