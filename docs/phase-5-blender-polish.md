# Phase 5 — Integrasi 3 Modul Blender, Skybox 360°, Fitur Opsional & Audit Produksi Vercel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Wajib baca [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md) sebelum mulai.

**Goal:** Mengganti geometri greybox dengan 3 modul Blender produksi (`start_lobby.glb`, `gallery_segment.glb`, `end_cap.glb`) ber-*baked lightmap*, menambahkan jendela transparan + Skybox 360° WebP (`FR-014`), mengimplementasikan fitur opsional direktori lobi + *deep link* `/exhibition?booth=<id>` (`FR-015`) dan 3 preset avatar (`FR-016`), serta menuntaskan audit performa/memori HP (`NFR-001`–`NFR-007`) dan checklist deploy produksi ke Vercel.

**Architecture:** `ModularArchitecture.tsx` menggunakan validator kontrak node Blender (`blenderContract.ts`) untuk mengekstrak seluruh anchor (`Slot_Model_01..04`, `Slot_Poster_01..04`, `Seat_01..`, `Waypoint_01..`, `Nav_Floor`, `Collider_Wall`) dari ketiga `.glb`, meng-instance geometri `gallery_segment.glb` lewat `InstancedMesh` agar *draw call* konstan ($1 \rightarrow 25+$ segmen), dan menyediakan fallback otomatis ke `GreyboxArchitecture` jika salah satu aset belum tersedia atau gagal dimuat.

**Tech Stack:** Blender 5.x (glTF 2.0 + Draco/Meshopt + Baked Lightmap), Three.js, React Three Fiber, `@react-three/drei`, Next.js App Router, Supabase Presence, Vercel Production Hosting, Vitest.

**Spec:** [prd_web_3d_metaverse_exhibition.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/prd_web_3d_metaverse_exhibition.md) (§7 `FR-014`–`FR-016`, §8 `NFR-001`–`NFR-007`, §9.3, §11, §12 Fase 5, §13 Risiko 1) & [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md).

## Global Constraints

- 3 modul Blender (`public/models/architecture/start_lobby.glb`, `gallery_segment.glb`, `end_cap.glb`) wajib mematuhi dimensi $12\text{ m} \times 12\text{ m} \times 5\text{ m}$ dan kontrak penamaan node `Slot_Model_01..04`, `Slot_Poster_01..04`, `Seat_01..`, `Waypoint_01..`, `Nav_Floor`, `Collider_Wall` (`MASTER_CONTEXT.md` §2).
- Pencahayaan ruangan menggunakan *baked lightmap* (tanpa *real-time shadow maps* berat) dan jendela eksterior menggunakan Skybox 360° WebP tanpa geometri 3D eksterior (`FR-014`, `NFR-001`).
- Instancing struktur `gallery_segment.glb` wajib menjaga *draw call* ruangan tetap konstan dari 1 hingga 25+ segmen (`NFR-006`).
- Deep link `/exhibition?booth=<id>` wajib langsung memindahkan posisi spawn pengunjung tepat di depan booth terkait (`FR-015`).
- Pilihan 1 dari 3 preset avatar tersimpan di state Supabase Presence dan terlihat identik oleh semua klien di room yang sama (`FR-016`).
- Aset statis arsitektur `.glb` dan `skybox-360.webp` wajib dikirim dengan HTTP caching agresif (`Cache-Control: public, max-age=31536000, immutable`) untuk menghemat egress (`Risiko 1`, `NFR-002`).

## Review Focus

- **Node wajib hilang atau salah eja saat ekspor dari Blender:** Misalnya `Slot_Model_04` atau `Nav_Floor` terlewat saat ekspor — validator kontrak (`validateBlenderModule`) dan script CLI `verify-blender-glb.mjs` wajib mendeteksi dan melaporkan nama node yang hilang secara spesifik sebelum deploy (diuji pada Task 1).
- **Deep link `/exhibition?booth=<id>` menunjuk ID booth tidak ada atau belum `approved`:** Parser deep link wajib mengembalikan `null` secara aman dan men-spawn pengunjung di Lobi Awal (`Start_Cap`) dengan notifikasi singkat tanpa crash (diuji pada Task 4).
- **Kegagalan unduh salah satu modul `.glb` arsitektur di koneksi 4G lemah:** `ModularArchitecture` dibungkus error boundary yang otomatis jatuh balik ke `GreyboxArchitecture` sehingga pameran tetap bisa diakses (diuji pada Task 2).
- **Kebocoran memori setelah bolak-balik 10+ segmen dengan modul Blender & Skybox:** Verifikasi `dispose()` pada tekstur booth ($d \ge 3$) dan `skybox-360.webp` saat unmount sehingga pertumbuhan JS Heap / VRAM tetap $< 15\%$ (`NFR-004`, §11) (diuji pada Task 3 & Task 6).
- **Preset avatar asing/korup diterima dari Presence pemain lain:** `resolveAvatarPreset(id)` wajib fallback ke preset default `'cyan-explorer'` agar render avatar tidak pernah menghasilkan warna `undefined` (diuji pada Task 5).

---

## File Structure

| File | Aksi | Tanggung Jawab |
| :--- | :--- | :--- |
| `public/models/architecture/{start_lobby,gallery_segment,end_cap}.glb` | Create | 3 aset arsitektur Blender 5.x (Draco/Meshopt + baked lightmap + node standar). |
| `public/textures/skybox-360.webp` | Create | Panorama eksterior equirectangular 360° WebP ringan untuk pemandangan jendela. |
| `src/lib/three/blenderContract.ts` | Create | Validator & ekstraktor node Blender (`validateBlenderModule`, `extractModuleAnchors`) untuk 3 modul. |
| `scripts/verify-blender-glb.mjs` | Create | Script verifikasi CLI untuk mengecek keberadaan, batas ukuran, dan seluruh nama node pada 3 file `.glb`. |
| `src/components/three/ModularArchitecture.tsx` | Create | Loader & renderer 3 modul Blender dengan `InstancedMesh` untuk `gallery_segment.glb`, baked lightmap, dan fallback ke `GreyboxArchitecture`. |
| `src/components/three/WindowSkybox.tsx` | Create | Skybox 360° WebP (`THREE.BackSide` sphere / `scene.background`) terlihat melalui kusen jendela transparan + GPU `dispose()` saat unmount. |
| `src/lib/exhibition/directory.ts` | Create | Filter/pencarian karya (`filterBooths`), parser deep link (`resolveDeepLinkSpawnPose`), dan builder URL share (`buildBoothShareUrl`). |
| `src/components/exhibition/LobbyDirectoryBoard.tsx` | Create | UI Papan Direktori di Lobi Awal (`Start_Cap`): pencarian judul, filter kategori, quick teleport ke depan booth, dan salin deep link. |
| `src/lib/multiplayer/avatarPresets.ts` | Create | Definisi 3 preset avatar *low-poly* (`cyan-explorer`, `amber-curator`, `violet-maker`) + resolver aman. |
| `src/components/exhibition/InspectDevicesScreen.tsx`, `src/components/three/LowPolyAvatar.tsx`, `src/app/exhibition/page.tsx` | Modify | Tambah pemilih 3 preset avatar, pasang `ModularArchitecture` + `WindowSkybox` + `LobbyDirectoryBoard`, dan baca query `?booth=<id>`. |
| `vercel.json`, `next.config.ts` | Modify | Header HTTP cache agresif untuk `.glb`/`.webp`, security headers (`X-Content-Type-Options`, `Referrer-Policy`), dan optimasi build produksi Vercel. |
| `tests/phase5/*.test.ts(x)` | Create | Suite tes unit & komponen untuk seluruh modul Fase 5. |

---

## Tasks

### Task 1: Validator Kontrak Node Blender & Script Verifikasi `.glb`

> **Catatan 3D Best Practices:** Gunakan `blenderContract.ts` sebagai gerbang tunggal antara pipeline Blender 5.x dan Three.js agar setiap revisi file `.glb` tervalidasi otomatis. (Jika skill Blender / `three-best-practices` terpasang, rujuk standar ekspor glTF 2.0 + Draco + UV2 lightmap.)

**Files:**
- Create: `src/lib/three/blenderContract.ts`
- Create: `scripts/verify-blender-glb.mjs`
- Test: `tests/phase5/blender-contract.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`BLENDER_NODE_NAMES`).
- Produces:
  - `export type ArchitectureModuleKind = 'start_lobby' | 'gallery_segment' | 'end_cap';`
  - `export interface ModuleValidationResult { valid: boolean; missingNodes: string[]; }`
  - `export interface ExtractedSegmentAnchors { slotModels: Record<string, { position: [number, number, number]; rotationY: number }>; slotPosters: Record<string, { position: [number, number, number]; rotationY: number }>; seats: Array<{ id: string; position: [number, number, number]; rotationY: number }>; waypoints: Array<{ id: string; position: [number, number, number] }>; }`
  - `export function validateBlenderModule(root: THREE.Object3D, kind: ArchitectureModuleKind): ModuleValidationResult`
  - `export function extractSegmentAnchors(root: THREE.Object3D): ExtractedSegmentAnchors`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase5/blender-contract.test.ts`:
  - `THREE.Group` tiruan `gallery_segment` yang memiliki `Slot_Model_01..04`, `Slot_Poster_01..04`, `Seat_01`, `Waypoint_01`, `Nav_Floor`, `Collider_Wall` $\rightarrow$ `validateBlenderModule(group, 'gallery_segment')` mengembalikan `{ valid: true, missingNodes: [] }`.
  - Jika `Slot_Model_04` dan `Nav_Floor` dihapus $\rightarrow$ mengembalikan `{ valid: false, missingNodes: ['Slot_Model_04', 'Nav_Floor'] }` (Review Focus #1).
  - `extractSegmentAnchors` mengekstrak koordinat world-space seluruh slot, seat, dan waypoint secara akurat.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase5/blender-contract.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/three/blenderContract.ts` & `scripts/verify-blender-glb.mjs`**

  Implementasikan validator per `ArchitectureModuleKind` (`start_lobby` mewajibkan `Nav_Floor`, `Collider_Wall`, minimal 1 `Waypoint_`; `gallery_segment` mewajibkan `Slot_Model_01..04`, `Slot_Poster_01..04`, `Nav_Floor`, `Collider_Wall`, minimal 1 `Waypoint_`; `end_cap` mewajibkan `Collider_Wall`) serta CLI script Node yang membaca JSON chunk header `.glb` untuk memvalidasi daftar `nodes[].name` dan ukuran file.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase5/blender-contract.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/blenderContract.ts scripts/verify-blender-glb.mjs tests/phase5/blender-contract.test.ts
  git commit -m "feat(phase-5): add Blender node contract validator and GLB verification script"
  ```

---

### Task 2: Swap Greybox ke 3 Modul Blender (`InstancedMesh` + Baked Lightmap + Fallback)

> **Catatan 3D Best Practices:** Ekstrak mesh statis dari `gallery_segment.glb` lalu render $S$ salinannya melalui `InstancedMesh` sehingga *draw call* ruangan tetap konstan meski $S$ naik dari 1 ke 25+ (`NFR-006`). Pastikan *baked lightmap* memakai material ringan tanpa *real-time shadow casting*. Ikuti `r3f-best-practices` / `three-best-practices` jika tersedia.

**Files:**
- Create: `public/models/architecture/start_lobby.glb`, `gallery_segment.glb`, `end_cap.glb` *(diproduksi via Blender 5.x & diverifikasi dengan `node scripts/verify-blender-glb.mjs`)*
- Create: `src/components/three/ModularArchitecture.tsx`
- Modify: `src/app/exhibition/page.tsx`
- Test: `tests/phase5/modular-architecture.test.tsx`

**Interfaces:**
- Consumes: `src/lib/three/blenderContract.ts`, `src/lib/three/layout.ts` (`calculateEndCapZ`), `src/components/three/GreyboxArchitecture.tsx`.
- Produces:
  - `export function ModularArchitecture(props: { segmentCount: number; approvedCount: number; architectureMode?: 'blender' | 'greybox' }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase5/modular-architecture.test.tsx`:
  - Saat `architectureMode === 'greybox'`, `ModularArchitecture` merender `GreyboxArchitecture`.
  - Saat loader modul Blender melempar error (file korup/404), Error Boundary internal otomatis fallback merender `GreyboxArchitecture` tanpa crash (Review Focus #3).
  - Verifikasi jumlah instance matrix pada `InstancedMesh` segmen persis sama dengan `segmentCount` (1, 5, 25) dan posisi `End_Cap` tepat di `-(segmentCount * 12)`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase5/modular-architecture.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/components/three/ModularArchitecture.tsx` & integrasikan aset Blender**

  Implementasikan komponen `ModularArchitecture` dengan error boundary fallback ke `GreyboxArchitecture`, instancing mesh `gallery_segment.glb` via `InstancedMesh` dengan `matrixAutoUpdate = false`, pengikatan collider `Nav_Floor`/`Collider_Wall`, dan jalankan `node scripts/verify-blender-glb.mjs` setelah ketiga file `.glb` diekspor dari Blender 5.x.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase5/modular-architecture.test.tsx` dan `node scripts/verify-blender-glb.mjs`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add public/models/architecture src/components/three/ModularArchitecture.tsx src/app/exhibition/page.tsx tests/phase5/modular-architecture.test.tsx
  git commit -m "feat(phase-5): swap greybox to instanced Blender architecture modules with fallback"
  ```

---

### Task 3: Jendela Transparan & Skybox Panorama 360° WebP (`FR-014`)

> **Catatan 3D Best Practices:** Gunakan 1 tekstur equirectangular WebP ringan (`skybox-360.webp`) pada inverted sphere low-segment (`SphereGeometry(120, 24, 16)`) dengan `MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false })` tanpa geometri 3D eksterior, dan wajib panggil `disposeObject3D` + `disposeTexture` saat unmount (`NFR-004`).

**Files:**
- Create: `public/textures/skybox-360.webp`
- Create: `src/components/three/WindowSkybox.tsx`
- Modify: `src/app/exhibition/page.tsx`
- Test: `tests/phase5/window-skybox.test.tsx`

**Interfaces:**
- Consumes: `src/lib/three/dispose.ts` (`disposeTexture`).
- Produces:
  - `export const DEFAULT_SKYBOX_URL = '/textures/skybox-360.webp';`
  - `export function WindowSkybox(props: { textureUrl?: string }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase5/window-skybox.test.tsx`:
  - Memverifikasi `WindowSkybox` memuat tekstur equirectangular WebP dengan `THREE.SRGBColorSpace` dan memanggil `disposeTexture` pada cleanup unmount (Review Focus #4).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase5/window-skybox.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `WindowSkybox.tsx`, tambahkan `public/textures/skybox-360.webp` & pasang di `/exhibition`**

  Implementasikan `WindowSkybox` dan pastikan material kaca jendela pada modul arsitektur menggunakan transparansi ringan (`transparent: true`, `opacity: 0.22`, tanpa `transmission` berat) agar pemandangan luar terlihat alami tanpa menurunkan FPS.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase5/window-skybox.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add public/textures/skybox-360.webp src/components/three/WindowSkybox.tsx src/app/exhibition/page.tsx tests/phase5/window-skybox.test.tsx
  git commit -m "feat(phase-5): add transparent windows and 360 WebP Skybox with GPU dispose"
  ```

---

### Task 4: Papan Direktori Lobi Awal, Quick Teleport & Deep Link `/exhibition?booth=<id>` (`FR-015`)

**Files:**
- Create: `src/lib/exhibition/directory.ts`
- Create: `src/components/exhibition/LobbyDirectoryBoard.tsx`
- Modify: `src/app/exhibition/page.tsx`
- Test: `tests/phase5/directory-deeplink.test.tsx`

**Interfaces:**
- Consumes: `src/types/database.ts` (`Booth`), `src/lib/three/layout.ts` (`calculateBoothTransform`), `src/lib/constants/exhibition.ts` (`STANDING_EYE_HEIGHT`).
- Produces:
  - `src/lib/exhibition/directory.ts`:
    - `export function filterBooths(booths: Booth[], query: string, category: string): Booth[]`
    - `export function computeFrontOfBoothPose(slotIndex: number): { position: [number, number, number]; yaw: number }`
    - `export function resolveDeepLinkSpawnPose(boothIdParam: string | null, approvedBooths: Booth[]): { booth: Booth; position: [number, number, number]; yaw: number } | null`
    - `export function buildBoothShareUrl(origin: string, boothId: string): string`
  - `src/components/exhibition/LobbyDirectoryBoard.tsx`:
    - `export function LobbyDirectoryBoard(props: { booths: Booth[]; onTeleportToBooth: (booth: Booth) => void }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase5/directory-deeplink.test.tsx`:
  - `filterBooths` memfilter berdasarkan potongan judul/deskripsi (case-insensitive) dan kategori.
  - `resolveDeepLinkSpawnPose(validBooth.id, approvedBooths)` mengembalikan posisi berdiri (`y = 1.6`) di koridor (`x = side * 1.5`) tepat menghadap booth terkait.
  - `resolveDeepLinkSpawnPose('non-existent-id', approvedBooths)` mengembalikan `null` dengan aman (Review Focus #2).
  - `buildBoothShareUrl('https://expo.vercel.app', 'abc-123') === 'https://expo.vercel.app/exhibition?booth=abc-123'`.
  - Klik item pada `LobbyDirectoryBoard` memanggil `onTeleportToBooth(booth)` dan tombol salin tautan memanggil clipboard dengan URL deep link.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase5/directory-deeplink.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `directory.ts`, `LobbyDirectoryBoard.tsx`, dan baca query `?booth=<id>` di `/exhibition`**

  Implementasikan fungsi pencarian/deep link, papan direktori interaktif di `Start_Cap` (serta tombol akses cepat di HUD Non-VR), dan pemindahan spawn otomatis saat `/exhibition?booth=<id>` dibuka.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase5/directory-deeplink.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/exhibition/directory.ts src/components/exhibition/LobbyDirectoryBoard.tsx src/app/exhibition/page.tsx tests/phase5/directory-deeplink.test.tsx
  git commit -m "feat(phase-5): add Lobby Directory search, quick teleport, and /exhibition?booth deep links"
  ```

---

### Task 5: Pemilih 3 Preset Avatar Low-Poly Tersinkronisasi via Presence (`FR-016`)

**Files:**
- Create: `src/lib/multiplayer/avatarPresets.ts`
- Modify: `src/components/exhibition/InspectDevicesScreen.tsx`
- Modify: `src/components/three/LowPolyAvatar.tsx`
- Test: `tests/phase5/avatar-presets.test.tsx`

**Interfaces:**
- Consumes: `src/stores/multiplayerStore.ts`, `src/lib/multiplayer/realtimeClient.ts`.
- Produces:
  - `export type AvatarPresetId = 'cyan-explorer' | 'amber-curator' | 'violet-maker';`
  - `export interface AvatarPresetSpec { id: AvatarPresetId; label: string; bodyColor: string; accentColor: string; headShape: 'sphere' | 'octahedron' | 'box'; }`
  - `export const AVATAR_PRESETS: readonly AvatarPresetSpec[]`
  - `export function resolveAvatarPreset(id: string | null | undefined): AvatarPresetSpec`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase5/avatar-presets.test.tsx`:
  - `AVATAR_PRESETS` berisi tepat 3 preset dengan `id` unik.
  - `resolveAvatarPreset('amber-curator')` mengembalikan spec `'amber-curator'`; input korup/tidak dikenal (`'unknown-999'` atau `undefined`) fallback aman ke `'cyan-explorer'` (Review Focus #5).
  - Memilih preset di `InspectDevicesScreen` menyimpannya ke `multiplayerStore.localPlayer.avatarPreset` sehingga ikut terkirim pada Supabase Presence `track()` dan Broadcast pose.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase5/avatar-presets.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `avatarPresets.ts` dan integrasikan ke `InspectDevicesScreen.tsx` & `LowPolyAvatar.tsx`**

  Tambahkan kartu pemilih 3 preset avatar pada `InspectDevicesScreen` dan gunakan `resolveAvatarPreset(pose.avatarPreset)` di `LowPolyAvatar` untuk mewarnai tubuh, aksen, dan bentuk kepala avatar secara konsisten di semua klien.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase5/avatar-presets.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/multiplayer/avatarPresets.ts src/components/exhibition/InspectDevicesScreen.tsx src/components/three/LowPolyAvatar.tsx tests/phase5/avatar-presets.test.tsx
  git commit -m "feat(phase-5): add 3 selectable low-poly avatar presets synced over Supabase Presence"
  ```

---

### Task 6: Audit Performa/Memori HP (`NFR-001`–`NFR-007`) & Konfigurasi Deploy Produksi Vercel

**Files:**
- Create: `vercel.json`
- Modify: `next.config.ts`
- Test: `tests/phase5/production-config.test.ts`

**Interfaces:**
- Consumes: `docs/prd_web_3d_metaverse_exhibition.md` (§8 `NFR-001`–`NFR-007`, §11 KPI, §13 Risiko 1).
- Produces:
  - `vercel.json`: Header `Cache-Control: public, max-age=31536000, immutable` untuk `/models/(.*)` dan `/textures/(.*)`, plus security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: accelerometer=(self), gyroscope=(self), magnetometer=(self)`).

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase5/production-config.test.ts`:
  - Memverifikasi `vercel.json` valid JSON, menetapkan `Cache-Control` immutable untuk `/models/(.*)` & `/textures/(.*)`, dan mengizinkan `gyroscope=(self)` pada `Permissions-Policy` agar sensor VR Cardboard tidak terblokir di produksi.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase5/production-config.test.ts`
  Expected: FAIL karena `vercel.json` belum ada.

- [ ] **Step 3: Implement `vercel.json` & finalisasi `next.config.ts`**

  Tambahkan konfigurasi header cache & permissions di `vercel.json` serta konfigurasi domain `images.remotePatterns` Supabase Storage di `next.config.ts`.

- [ ] **Step 4: Run test & full production verification**

  Run: `npx vitest run` (seluruh fase 1–5), `npm run typecheck`, `npm run lint`, dan `npm run build`
  Expected: 100% PASS, 0 errors.

- [ ] **Step 5: Commit**

  ```powershell
  git add vercel.json next.config.ts tests/phase5/production-config.test.ts
  git commit -m "chore(phase-5): add Vercel caching/security headers and finalize production config"
  ```

---

## Verification & Definition of Done

Sebelum rilis produksi publik, jalankan `superpowers:verification-before-completion` dan `superpowers:requesting-code-review`:

1. **Automated Suite & Asset Gates:**
   - `npm run typecheck` $\rightarrow$ 0 errors.
   - `npm run lint` $\rightarrow$ 0 errors.
   - `npx vitest run` (seluruh `tests/phase1` s.d. `tests/phase5`) $\rightarrow$ 100% PASS.
   - `node scripts/verify-blender-glb.mjs` $\rightarrow$ ke-3 modul Blender valid ukuran & nama node.
   - `npm run build` $\rightarrow$ produksi build bersih.
2. **Audit Performa & Memori HP (`NFR-001`–`NFR-007`, §11 KPI):**
   - **FPS:** Desktop $\ge 60\text{ FPS}$, Smartphone menengah Non-VR $\ge 30\text{ FPS}$, Mode VR Cardboard $\ge 45\text{–}60\text{ FPS}$ (uji dengan 12 booth aktif $d \le 1$ dan simulasi avatar).
   - **Initial Load (TTI):** $\le 4\text{ detik}$ pada throttle jaringan 4G di Lighthouse / Vercel Speed Insights.
   - **Draw Calls (`NFR-006`):** Bandingkan `renderer.info.render.calls` antara 1 segmen vs 10+ segmen — *draw call* struktur ruangan tetap konstan berkat `InstancedMesh`.
   - **Memory Leak Profiling (`NFR-004`):** Ambil Chrome DevTools Memory Snapshot & catat `renderer.info.memory` sebelum dan sesudah berjalan bolak-balik melewati 10+ segmen + mengirim 20+ Bubble Chat $\rightarrow$ pertumbuhan JS Heap/VRAM $< 15\%$ dan tidak naik monoton.
   - **Presisi RPM (`NFR-003`):** Verifikasi deviasi putaran RPM antara monitor 60Hz & 120Hz $< 2\%$.
3. **Checklist Deploy Produksi ke Vercel:**
   - [ ] Environment variables produksi terpasang di Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) — **tanpa** `service_role` key di frontend.
   - [ ] Migrasi SQL `0001_initial_schema.sql` dan `0002_rls_and_storage.sql` aktif di proyek Supabase produksi; minimal 1 akun Admin terverifikasi.
   - [ ] URL produksi berjalan di **HTTPS**, `Permissions-Policy` mengizinkan `gyroscope=(self)`, dan aset `/models/*` + `/textures/*` mengembalikan `Cache-Control: public, max-age=31536000, immutable`.
   - [ ] Uji lintas browser produksi (`NFR-007`): Chrome/Edge/Firefox Desktop, Chrome Android (Non-VR + VR Cardboard), Safari iOS (Non-VR + VR Cardboard).
   - [ ] Uji deep link `/exhibition?booth=<id>` langsung men-spawn di depan booth terkait dan 3 preset avatar tersinkronisasi antar-perangkat.
4. **Final Code Review Gate:**
   - Jalankan `superpowers:requesting-code-review` pada keseluruhan rilis sebelum menandai proyek selesai.
