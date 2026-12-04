# MASTER CONTEXT — Web 3D Metaverse Exhibition (Auto-Expand Gallery)

> **Aturan Global Wajib:** Setiap engineer dan agentic worker **WAJIB** membaca dokumen ini sebelum mengeksekusi fase mana pun (`phase-1` s.d. `phase-5`). Semua konstanta geometri, kontrak penamaan node Blender, aturan Next.js/R3F, dan disiplin manajemen memori GPU di sini bersifat mengikat dan tidak boleh diubah sepihak.

**Sumber Spesifikasi (PRD):** [prd_web_3d_metaverse_exhibition.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/prd_web_3d_metaverse_exhibition.md)

---

## 1. Tech Stack Fiks & Aturan Framework

| Layer | Teknologi Fiks | Aturan Wajib |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js (App Router) + React + TypeScript | Strict TypeScript (`"strict": true`). Deploy di **Vercel** (HTTPS wajib untuk *gyroscope* iOS/Android). |
| **Styling** | Tailwind CSS | Utility-first untuk UI 2D (Dashboard, Admin, Inspect Devices, HUD Non-VR). |
| **3D Engine** | Three.js + React Three Fiber (`@react-three/fiber`) + `@react-three/drei` | Komponen yang merender `<Canvas>` **WAJIB** memiliki direktif `'use client'` dan diimpor melalui `next/dynamic(..., { ssr: false })`. |
| **State Management** | Zustand | Pisahkan state 3D/transien dari re-render React; jangan memanggil `setState` di dalam `useFrame`. |
| **Backend & Database** | Supabase PostgreSQL + Auth + Row Level Security (RLS) | RLS aktif di **seluruh** tabel publik dan bucket Storage. |
| **Storage** | Supabase Storage — bucket `exhibition-assets` | Public Read, Write hanya `authenticated` pada folder `user_id` sendiri (atau `admin`). |
| **Multiplayer** | Supabase Realtime (Broadcast & Presence) | Tanpa VPS / server WebSocket kustom. |
| **Testing & QA** | Vitest + `@testing-library/react` + `jsdom` | Setiap task mengikuti siklus TDD (Red $\rightarrow$ Green $\rightarrow$ Refactor) sebelum commit. |

---

## 2. Kontrak Penamaan Node (Blender $\rightarrow$ Three.js)

Seluruh kode Greybox (Fase 2–4) dan 3 file aset Blender (Fase 5) **WAJIB** menggunakan nama node (`Object3D.name`) yang identik agar swap aset pada Fase 5 berjalan tanpa mengubah logika interaksi:

### 2.1 Tiga Modul Arsitektur
1. `public/models/architecture/start_lobby.glb` (`Start_Cap`) — Lobi awal di $z \ge 0$, memuat papan direktori & titik spawn awal.
2. `public/models/architecture/gallery_segment.glb` — 1 segmen lorong modular berukuran $12\text{ m} \times 12\text{ m} \times 5\text{ m}$ ($K = 4$ booth).
3. `public/models/architecture/end_cap.glb` (`End_Cap`) — Dinding penutup ujung galeri, diposisikan dinamis pada $z_{\text{end}} = -(S \times 12)\text{ m}$.

### 2.2 Konvensi Nama Node Wajib
| Pola Nama Node | Tipe Node | Peran di Three.js |
| :--- | :--- | :--- |
| `Slot_Model_01` .. `Slot_Model_04` | Empty / Anchor | Titik tengah permukaan atas pedestal ($y = 1.0\text{ m}$). Model `.glb` booth dipasang sebagai child/tersejajarkan di sini. |
| `Slot_Poster_01` .. `Slot_Poster_04` | Mesh / Anchor | Bidang frame poster edukatif di dinding belakang pedestal; target raycast inspeksi poster (`FR-007`, `FR-012`). |
| `Seat_01`, `Seat_02`, ... | Empty / Anchor | Titik duduk di sofa; rotasi $+Z$ atau `-Z` menghadap koridor. Ketinggian mata saat duduk = $1.15\text{ m}$ (`FR-013`). |
| `Waypoint_01`, `Waypoint_02`, ... | Empty / Anchor | Titik teleport lantai untuk Mode Non-VR klik & Mode VR Gaze Reticle (`FR-002`, `FR-012`). |
| `Nav_Floor` | Mesh | Permukaan lantai yang boleh diklik untuk berpindah posisi (`FR-002`). |
| `Collider_Wall` | Mesh | Dinding dan bodi pedestal penghalang raycast/pergerakan agar kamera tidak menembus objek (`FR-002`). |

---

## 3. Rumus Geometri Ruangan Auto-Expand ($K = 4$)

Konstanta dimensi 1 segmen (`src/lib/constants/exhibition.ts`):
- Kapasitas booth per segmen: $K = 4$
- Dimensi segmen: Lebar $W = 12\text{ m}$ ($x \in [-6, +6]$), Panjang $L = 12\text{ m}$, Tinggi $H = 5\text{ m}$ ($y \in [0, 5]$)
- Lebar koridor tengah: $6\text{ m}$ ($x \in [-3, +3]$)
- Tinggi permukaan pedestal: $y_{\text{pedestal}} = 1.0\text{ m}$
- Tinggi mata berdiri: $y_{\text{stand}} = 1.6\text{ m}$; tinggi mata duduk: $y_{\text{sit}} = 1.15\text{ m}$

Untuk jumlah booth berstatus `approved` sebanyak $N \ge 0$:
1. **Jumlah Segmen Aktif:**
   $$S = \max\!\left(1,\; \lceil N / 4 \rceil\right)$$
   *(Jika $N = 0$, sistem tetap merender $S = 1$ segmen kosong + papan info "Belum ada karya tayang".)*
2. **Posisi `End_Cap`:**
   $$z_{\text{end}} = -(S \times 12)\text{ m}$$
3. **Koordinat Booth pada `slot_index` $= i$ ($i \in \{0, 1, 2, \dots\}$):**
   - Indeks segmen: $s = \lfloor i / 4 \rfloor$
   - Slot lokal (0..3 $\rightarrow$ `Slot_Model_01..04`): $local = i \bmod 4$
   - Sisi dinding (`-1` kiri, `+1` kanan): $side = (local \bmod 2 == 0) \text{ ? } -1 \text{ : } +1$
   - Baris dalam segmen (`0` depan, `1` belakang): $row = \lfloor local / 2 \rfloor$
   - Posisi X: $x_i = side \times 4.0\text{ m}$
   - Posisi Z: $z_i = -(s \times 12 + row \times 6 + 3)\text{ m}$
   - Rotasi Y (menghadap koridor): $\theta_Y = -side \times \frac{\pi}{2}$
4. **Indeks Segmen Kamera & Jarak Sliding Window:**
   - Indeks segmen kamera: $s_{\text{cam}} = \text{clamp}\!\left(\lfloor -z_{\text{cam}} / 12 \rfloor,\; 0,\; S - 1\right)$
   - Jarak segmen: $d = |s_{\text{booth}} - s_{\text{cam}}|$
   - **Zona Aktif ($d \le 1$):** Muat `.glb` penuh + tekstur poster.
   - **Zona Buffer ($d = 2$):** Render arsitektur + placeholder ringan (jangan unduh `.glb`).
   - **Zona Unload ($d \ge 3$):** Unmount komponen booth & jalankan GPU `dispose()` penuh + bersihkan cache `useGLTF`.

---

## 4. Aturan Normalisasi Skala `.glb`

Setiap model `.glb` unggahan exhibitor yang dimuat ke pedestal **WAJIB** melewati fungsi normalisasi tunggal (`normalizeGlbToPedestal` di `src/lib/three/normalize.ts`):
1. Hitung bounding box aktual: `box = new THREE.Box3().setFromObject(root)`.
2. Hitung dimensi: `size = box.getSize(new THREE.Vector3())` dan `maxDim = Math.max(size.x, size.y, size.z)`.
3. **Guard ekstrem:** Jika `!Number.isFinite(maxDim) || maxDim <= 1e-6`, hentikan normalisasi skala (biarkan skala `1` dan lempar/tangani error aman agar tidak menghasilkan `Infinity`/`NaN`).
4. Hitung faktor skala seragam agar pas dalam kubus $0.9\text{ m}^3$:
   $$\text{scale} = \frac{0.9}{\text{maxDim}}$$
5. Terapkan `root.scale.setScalar(scale)` lalu hitung ulang `scaledBox = new THREE.Box3().setFromObject(root)`.
6. Pusatkan X dan Z ke titik asal pedestal, dan sejajarkan dasar objek (`scaledBox.min.y`) tepat ke permukaan atas pedestal ($y = 1.0\text{ m}$):
   - `root.position.x -= scaledCenter.x`
   - `root.position.z -= scaledCenter.z`
   - `root.position.y += (1.0 - scaledBox.min.y)`

---

## 5. Aturan Wajib GPU `dispose()` & Anti-Memory-Leak (`NFR-004`)

Browser HP memiliki batas VRAM ketat. Setiap kali objek 3D keluar dari Sliding Window ($d \ge 3$), modal Inspeksi 3D ditutup, atau *Bubble Chat* selesai tayang (5–7 detik), kode **WAJIB** memanggil helper `disposeObject3D` / `disposeTexture` (`src/lib/three/dispose.ts`):

1. **Traversal Mesh/Sprite/Line/Points:**
   - Panggil `geometry.dispose()` pada setiap `BufferGeometry`.
   - Untuk `material` (tangani `Array.isArray(material)` maupun tunggal):
     - Panggil `.dispose()` pada seluruh slot tekstur yang terisi: `map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`, `aoMap`, `lightMap`, `alphaMap`, `bumpMap`, `envMap`.
     - Panggil `material.dispose()`.
2. **Cache Loader:** Saat booth memasuki $d \ge 3$, panggil `useGLTF.clear(modelUrl)` agar referensi scene/buffer tidak tertahan di cache global `@react-three/drei`.
3. **Bubble Chat `CanvasTexture`:**
   - Maksimal **1 balon aktif** per avatar.
   - Ketika pesan baru menimpa pesan lama, timer 5–7 detik berakhir, avatar *leave*, atau komponen unmount, **WAJIB** memanggil `texture.dispose()` dan `spriteMaterial.dispose()`.
4. **Dilarang Men-dispose Aset Instanced Bersama:** Jangan memanggil `disposeObject3D` pada geometri/material arsitektur `InstancedMesh` yang masih dipakai segmen lain.

---

## 6. Batasan Keamanan, Validasi & Performa (Ringkasan PRD)

| Parameter | Batas Keras | Sumber |
| :--- | :--- | :--- |
| Ukuran file `.glb` | $\le 8\text{ MB}$ (`8_388_608` bytes), magic bytes `0x67 0x6C 0x54 0x46` (`glTF`) | `FR-005`, `NFR-002`, `NFR-005` |
| Batas poligon `.glb` | $\le 80.000$ triangles | `FR-005`, `NFR-002` |
| Ukuran file poster | $\le 3\text{ MB}$ (`3_145_728` bytes), WebP/PNG/JPG valid magic bytes | `FR-005`, `NFR-002`, `NFR-005` |
| Presisi RPM | $\omega = \frac{2\pi \times \text{RPM}}{60}\text{ rad/s}$, deviasi $< 2\%$ antara 60Hz & 120Hz | `FR-008`, `NFR-003` |
| Multiplayer Broadcast | $10\text{–}15\text{ Hz}$ (interval $67\text{–}100\text{ ms}$), smoothing via `lerp` | `FR-009` |
| Kapasitas Room Sharding | 20–30 pemain per room (default `ROOM_MAX_PLAYERS = 25`) | `FR-009`, `NFR-006` |
| Proximity Culling Avatar | Render hanya avatar dalam jarak $d \le 2$ segmen | `FR-009` |
| Bubble Chat | Maks 100 karakter, cooldown 1.5–2 detik, TTL 5–7 detik, sanitasi XSS | `FR-010`, `NFR-005` |
| Gaze Reticle Fuse Timer | $1.5\text{ detik}$ dwell; comfort teleport fade $0.2\text{ detik}$ | `FR-012`, Risiko 2 |
| Target FPS | Desktop $\ge 60\text{ FPS}$, Mobile Non-VR $\ge 30\text{ FPS}$, VR Cardboard $\ge 45\text{–}60\text{ FPS}$ | `NFR-001` |

---

## 7. Standar Best Practices Three.js / R3F & Status Skills

> **Status Skills Repo:** Saat dokumen rencana ini dibuat, skill `three-best-practices` dan `r3f-best-practices` **belum terpasang** di repositori ini (referensi PRD §9.4: `emalorenzo/three-agent-skills`, `emiliodominguez/threejs-skills`, `RobLe3/cc-blender-skill`). Jika skill tersebut dipasang sebelum atau selama eksekusi, setiap worker **WAJIB** membacanya pada task 3D terkait.

Sementara itu, prinsip inti Three.js & R3F berikut berlaku wajib di seluruh fase:
1. **Zero Allocation di `useFrame`:** Jangan pernah membuat `new THREE.Vector3()`, `Quaternion`, `Matrix4`, `Raycaster`, atau `Color` di dalam `useFrame`. Deklarasikan objek scratch di luar fungsi/via `useMemo` atau module-level constants.
2. **Delta Clamping:** Semua animasi berbasis frame (rotasi RPM, `lerp` avatar, fuse timer gaze) wajib memakai `const dt = Math.min(delta, 0.1)` agar tab tidak melompat setelah *backgrounded* dan tetap konsisten antara layar 60Hz & 120Hz.
3. **Instancing Arsitektur:** Struktur segmen berulang (`gallery_segment`) wajib menggunakan `InstancedMesh` sehingga *draw call* arsitektur tetap konstan dari 1 hingga 25+ segmen (`NFR-006`).
4. **No Real-Time Shadow Maps di Mobile/VR:** Hindari `castShadow`/`receiveShadow` mahal pada lampu dinamis; gunakan ambient/hemisphere ringan di Fase Greybox dan *baked lightmap* penuh di Fase 5.
5. **Isolasi Error Per Booth:** Setiap pemuatan `.glb` booth dibungkus React Error Boundary tersendiri agar 1 aset korup tidak meruntuhkan seluruh ruang pameran.

---

## 8. Peta Direktori Kanonik Lintas Fase

```text
supabase/
  migrations/
    0001_initial_schema.sql
    0002_rls_and_storage.sql
public/
  models/architecture/
    start_lobby.glb
    gallery_segment.glb
    end_cap.glb
  textures/
    skybox-360.webp
scripts/
  verify-blender-glb.mjs
src/
  types/database.ts
  lib/
    constants/exhibition.ts
    supabase/{env.ts,client.ts,server.ts,booths.ts}
    three/{layout.ts,normalize.ts,dispose.ts,rpm.ts,bubbleTexture.ts,blenderContract.ts}
    validation/upload.ts
    multiplayer/{protocol.ts,realtimeClient.ts,avatarPresets.ts}
    vr/{deviceCheck.ts,sensors.ts,gazeEngine.ts}
    exhibition/directory.ts
  stores/{exhibitionStore.ts,multiplayerStore.ts,vrStore.ts}
  components/
    three/{SceneCanvas.tsx,SceneLoader.tsx,GreyboxArchitecture.tsx,ModularArchitecture.tsx,WindowSkybox.tsx,BoothSlot.tsx,BoothErrorBoundary.tsx,NonVrControls.tsx,LowPolyAvatar.tsx,ChatBubble3D.tsx,SofaInteraction.tsx,VrStereoRenderer.tsx,GazeReticle.tsx,VrWorldPanels.tsx}
    exhibition/{InspectDevicesScreen.tsx,PosterInspectModal.tsx,Inspect3DModal.tsx,ChatHud2D.tsx,LobbyDirectoryBoard.tsx}
    dashboard/UploadBoothForm.tsx
    admin/CurationQueue.tsx
  app/
    layout.tsx
    page.tsx
    login/page.tsx
    auth/callback/route.ts
    exhibition/page.tsx
    dashboard/upload/page.tsx
    admin/curation/page.tsx
tests/
  phase1/ ... phase5/
```
