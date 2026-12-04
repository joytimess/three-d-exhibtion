# Phase 2 — Greybox Auto-Expand Gallery, Upload Mandiri, Kurasi & Inspeksi 3D (Core MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Wajib baca [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md) sebelum mulai.

**Goal:** Membangun MVP fungsional penuh (`FR-002` s.d. `FR-008`): ruang galeri *greybox* skala 1:1 berbasis `InstancedMesh` yang meluas otomatis ($K = 4$), *Sliding Window Lazy Loading* ($d \le 1$, $d = 2$, $d \ge 3$ + GPU `dispose()`), upload mandiri `.glb` & poster bervalidasi klien, kurasi admin atomik, walkaround Non-VR, inspeksi poster, dan inspeksi objek 3D 360° dengan kontrol RPM independen *refresh rate*.

**Architecture:** Logika geometri auto-expand, normalisasi bounding box `.glb`, GPU `dispose()`, kalkulasi RPM berbasis *delta time*, dan validasi file upload dipisahkan sebagai pure TypeScript modules di `src/lib/` agar 100% dapat diuji dengan Vitest tanpa browser WebGL. Komponen R3F (`GreyboxArchitecture`, `BoothSlot`, `NonVrControls`) menggunakan penamaan node persis kontrak Blender (`Slot_Model_01..04`, `Slot_Poster_01..04`, `Waypoint_01..`, `Nav_Floor`, `Collider_Wall`) sehingga siap di-swap pada Fase 5.

**Tech Stack:** Next.js App Router, React, TypeScript, Tailwind CSS, Three.js, `@react-three/fiber`, `@react-three/drei`, Zustand, Supabase DB & Storage, Vitest, `@testing-library/react`.

**Spec:** [prd_web_3d_metaverse_exhibition.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/prd_web_3d_metaverse_exhibition.md) (§6 Flow B, §7 `FR-002`–`FR-008`, §8 `NFR-001`–`NFR-006`, §9.3, §10, §12 Fase 2) & [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md).

## Global Constraints

- Rumus auto-expand terkunci: $S = \max(1, \lceil N/4 \rceil)$, $z_{\text{end}} = -(S \times 12)$, $x_i = side \times 4.0\text{ m}$, $z_i = -(s \times 12 + row \times 6 + 3)\text{ m}$, $\theta_Y = -side \times \frac{\pi}{2}$ (`FR-003`).
- Sliding Window: $d \le 1$ load `.glb` + poster; $d = 2$ arsitektur + placeholder ringan; $d \ge 3$ unmount + wajib `dispose()` geometry, material, texture, dan `useGLTF.clear(url)` (`FR-004`, `NFR-004`).
- Normalisasi `.glb`: sisi terpanjang = $0.9\text{ m}$, pusat X/Z = `0`, `min.y` tepat pada permukaan pedestal $y = 1.0\text{ m}$ (`FR-005`).
- Validasi upload klien: `.glb` $\le 8\text{ MB}$, $\le 80.000$ triangles, magic bytes `glTF`; poster $\le 3\text{ MB}$ WebP/PNG/JPG magic bytes valid (`FR-005`, `NFR-005`).
- Presisi RPM: $\omega = \frac{2\pi \times \text{RPM}}{60}\text{ rad/s}$ memakai clamped `delta` ($\le 0.1\text{ s}$), deviasi $< 2\%$ antara 60Hz dan 120Hz; `0 RPM` menghentikan rotasi (`FR-008`, `NFR-003`).
- Struktur segmen berulang menggunakan `InstancedMesh` agar *draw call* konstan dari 1 ke 25+ segmen (`NFR-006`).
- Zero allocation dan zero React `setState` di dalam `useFrame`.

## Review Focus

- **Pameran kosong ($N = 0$ booth approved):** Harus merender `Start_Cap` + 1 segmen (`S = 1`) + `End_Cap` di $z = -12\text{ m}$ beserta papan info *"Belum ada karya tayang"* tanpa error JS atau `NaN` (diuji pada Task 1 & Task 4).
- **Skala `.glb` ekstrem atau mesh kosong (`maxDim = 0`, `0.0001m`, `500m`):** `normalizeGlbToPedestal` harus menskalakan model sangat kecil/besar tepat ke $0.9\text{ m}$ pada $y = 1.0\text{ m}$, dan melempar error terkendali untuk mesh kosong tanpa menghasilkan `Infinity`/`NaN` (diuji pada Task 2).
- **1 model `.glb` korup / 404 di Storage:** `BoothErrorBoundary` per booth harus menangkap error, menampilkan placeholder 3D ringan + panel judul/deskripsi, sementara booth lain tetap aktif normal (diuji pada Task 5).
- **File `.glb` / poster dipalsukan ekstensinya (magic bytes tidak cocok) atau melebihi batas 8 MB / 80k tris:** Validator klien wajib menolak file sebelum request jaringan ke Supabase Storage dimulai (diuji pada Task 8).
- **Klik di balik `Collider_Wall` atau pedestal saat walkaround Non-VR:** Raycast harus memprioritaskan objek terdekat (`Collider_Wall` / pedestal memblokir `Nav_Floor` di belakangnya) sehingga kamera tidak pernah menembus dinding atau pedestal (diuji pada Task 6).

---

## File Structure

| File | Aksi | Tanggung Jawab |
| :--- | :--- | :--- |
| `src/lib/three/layout.ts` | Create | Pure math auto-expand (`calculateSegmentCount`, `calculateEndCapZ`, `calculateBoothTransform`, `getCameraSegmentIndex`, `getBoothLoadZone`, `generateSegmentWaypoints`). |
| `src/lib/three/normalize.ts` | Create | Normalisasi bounding box `.glb` ke $0.9\text{ m}^3$ tepat di atas pedestal $y = 1.0\text{ m}$. |
| `src/lib/three/dispose.ts` | Create | Pembersihan memori GPU (`disposeObject3D`, `disposeMaterial`, `disposeTexture`). |
| `src/lib/three/rpm.ts` | Create | Perhitungan kecepatan sudut RPM independen *refresh rate* & `timeScale` animation clip. |
| `src/stores/exhibitionStore.ts` | Create | State galeri: daftar `booths`, `cameraSegment`, posisi/rotasi target kamera, state modal Poster & Inspeksi 3D (RPM, Play/Pause, `cameraReturnPose`). |
| `src/lib/supabase/booths.ts` | Create | Query & mutasi tabel `booths` + upload ke bucket `exhibition-assets` + panggil RPC `approve_booth`/`reject_booth`. |
| `src/lib/validation/upload.ts` | Create | Validasi file klien (magic bytes, ukuran `.glb` $\le 8\text{ MB}$ & poster $\le 3\text{ MB}$, penghitung triangle count $\le 80.000$, sanitasi teks XSS). |
| `src/components/three/GreyboxArchitecture.tsx` | Create | Geometri greybox 1:1 ($12\times12\times5\text{ m}$) memakai `InstancedMesh` dengan nama node standar Blender + papan kosong saat $N=0$. |
| `src/components/three/BoothErrorBoundary.tsx` | Create | React Error Boundary per booth yang merender placeholder 3D fallback saat load `.glb`/poster gagal. |
| `src/components/three/BoothSlot.tsx` | Create | Pengelola Sliding Window per booth ($d \le 1$, $d = 2$, $d \ge 3$ + `dispose()` & `useGLTF.clear`). |
| `src/components/three/NonVrControls.tsx` | Create | Kontrol First-Person Non-VR: klik `Nav_Floor`/`Waypoint_XX` untuk berpindah halus, klik-geser kamera, blokir kolisi `Collider_Wall`. |
| `src/components/exhibition/PosterInspectModal.tsx` | Create | Overlay pembaca poster resolusi penuh + tombol tutup mengembalikan kamera ke posisi semula. |
| `src/components/exhibition/Inspect3DModal.tsx` | Create | Viewer 360° 3D (`OrbitControls` berbatas aman) + kontrol Play/Pause & slider RPM (`0..max_rpm`). |
| `src/app/exhibition/page.tsx` | Create | Halaman utama galeri 3D yang memuat booth `approved` dan merakit `<SceneLoader>` + modal inspeksi. |
| `src/components/dashboard/UploadBoothForm.tsx`, `src/app/dashboard/upload/page.tsx` | Create | Form upload mandiri exhibitor dengan validasi klien + pratinjau 3D lokal + progress upload ke Storage. |
| `src/components/admin/CurationQueue.tsx`, `src/app/admin/curation/page.tsx` | Create | Panel kurasi Admin: daftar `pending_review`, pratinjau 3D, tombol Approve (RPC atomik) & Reject (dengan alasan). |
| `tests/phase2/*.test.ts(x)` | Create | Suite tes unit & komponen untuk seluruh modul Fase 2. |

---

## Tasks

### Task 1: Auto-Expand Layout Math & Sliding Window Zone Calculator

**Files:**
- Create: `src/lib/three/layout.ts`
- Test: `tests/phase2/layout.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`BOOTHS_PER_SEGMENT`, `SEGMENT_LENGTH`, `SEGMENT_WIDTH`, `PEDESTAL_HEIGHT`).
- Produces:
  - `export type BoothLoadZone = 'active' | 'placeholder' | 'dispose';`
  - `export interface BoothTransform { segmentIndex: number; localSlot: number; side: -1 | 1; row: 0 | 1; x: number; y: number; z: number; rotationY: number; modelNodeName: string; posterNodeName: string; }`
  - `export function calculateSegmentCount(approvedBoothCount: number): number`
  - `export function calculateEndCapZ(segmentCount: number): number`
  - `export function calculateBoothTransform(slotIndex: number): BoothTransform`
  - `export function getCameraSegmentIndex(cameraZ: number, segmentCount: number): number`
  - `export function getBoothLoadZone(boothSegment: number, cameraSegment: number): BoothLoadZone`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/layout.test.ts` menguji:
  - `calculateSegmentCount(0) === 1` (Review Focus #1), `(1) === 1`, `(4) === 1`, `(5) === 2`, `(8) === 2`, `(9) === 3`.
  - `calculateEndCapZ(1) === -12`, `calculateEndCapZ(2) === -24`.
  - `calculateBoothTransform(0)` $\rightarrow$ `{ segmentIndex: 0, localSlot: 0, side: -1, row: 0, x: -4, y: 1.0, z: -3, rotationY: Math.PI / 2, modelNodeName: 'Slot_Model_01', posterNodeName: 'Slot_Poster_01' }`.
  - `calculateBoothTransform(1)` $\rightarrow$ `side: 1, x: 4, z: -3, rotationY: -Math.PI / 2, modelNodeName: 'Slot_Model_02'`.
  - `calculateBoothTransform(4)` (booth ke-5) $\rightarrow$ `segmentIndex: 1, localSlot: 0, x: -4, z: -15`.
  - `getCameraSegmentIndex(2, 3) === 0` (lobi $z > 0$ ter-clamp ke `0`), `getCameraSegmentIndex(-13, 3) === 1`, `getCameraSegmentIndex(-999, 3) === 2`.
  - `getBoothLoadZone(0, 0) === 'active'`, `(1, 0) === 'active'`, `(2, 0) === 'placeholder'`, `(3, 0) === 'dispose'`, `(0, 4) === 'dispose'`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/layout.test.ts`
  Expected: FAIL karena `src/lib/three/layout.ts` belum ada.

- [ ] **Step 3: Implement `src/lib/three/layout.ts`**

  Implementasikan seluruh fungsi persis mengikuti rumus `MASTER_CONTEXT.md` §3.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/layout.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/layout.ts tests/phase2/layout.test.ts
  git commit -m "feat(phase-2): implement auto-expand room math and sliding window zone calculator"
  ```

---

### Task 2: Normalisasi Skala `.glb` & Helper GPU `dispose()`

> **Catatan 3D Best Practices:** Mengacu pada `MASTER_CONTEXT.md` §4, §5, §7 (serta `three-best-practices` jika terpasang). Pastikan seluruh slot tekstur pada `Material` di-`dispose()` untuk mencegah VRAM leak (`NFR-004`).

**Files:**
- Create: `src/lib/three/normalize.ts`
- Create: `src/lib/three/dispose.ts`
- Test: `tests/phase2/normalize-dispose.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`NORMALIZED_MODEL_SIZE`, `PEDESTAL_HEIGHT`).
- Produces:
  - `export interface NormalizeResult { scale: number; boundingSize: { x: number; y: number; z: number }; }`
  - `export function normalizeGlbToPedestal(root: THREE.Object3D, targetMaxDim?: number, pedestalTopY?: number): NormalizeResult`
  - `export function disposeTexture(texture: THREE.Texture | null | undefined): void`
  - `export function disposeMaterial(material: THREE.Material | THREE.Material[] | null | undefined): void`
  - `export function disposeObject3D(root: THREE.Object3D): void`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/normalize-dispose.test.ts` dengan objek `THREE.Mesh` nyata (`BoxGeometry`):
  - Model ekstrem besar (`BoxGeometry(100, 200, 50)` pada posisi `(15, -30, 20)`) setelah `normalizeGlbToPedestal(group)`: sisi terpanjang bounding box hasil mendekati `0.9` ($\pm 10^{-4}$), `box.min.y` mendekati `1.0` ($\pm 10^{-4}$), dan pusat `x` & `z` mendekati `0` (Review Focus #2).
  - Model ekstrem kecil (`BoxGeometry(0.002, 0.001, 0.001)`) juga ternormalisasi tepat ke `0.9` di atas `y = 1.0`.
  - Group kosong (`new THREE.Group()` tanpa geometri) melempar error `'Cannot normalize empty 3D object'` (Review Focus #2).
  - `disposeObject3D(group)` memanggil `geometry.dispose()`, `material.dispose()`, dan `texture.dispose()` pada `map`, `normalMap`, `roughnessMap`, termasuk array material (`Material[]`) dan `THREE.Sprite`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/normalize-dispose.test.ts`
  Expected: FAIL karena modul belum dibuat.

- [ ] **Step 3: Implement `src/lib/three/normalize.ts` & `src/lib/three/dispose.ts`**

  Implementasikan kalkulasi `Box3` dua-tahap (skala dulu, `updateMatrixWorld(true)`, lalu hitung ulang `Box3` untuk pergeseran `center.x`, `center.z`, dan `pedestalTopY - min.y`) serta traversal `disposeObject3D` lengkap untuk semua properti tekstur standar Three.js.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/normalize-dispose.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/normalize.ts src/lib/three/dispose.ts tests/phase2/normalize-dispose.test.ts
  git commit -m "feat(phase-2): add GLB bounding-box normalizer and GPU dispose utilities"
  ```

---

### Task 3: Engine RPM Independen *Refresh Rate* & Exhibition Store

**Files:**
- Create: `src/lib/three/rpm.ts`
- Create: `src/stores/exhibitionStore.ts`
- Test: `tests/phase2/rpm-and-store.test.ts`

**Interfaces:**
- Consumes: `src/types/database.ts` (`Booth`), `src/lib/three/layout.ts` (`calculateSegmentCount`, `getCameraSegmentIndex`).
- Produces:
  - `src/lib/three/rpm.ts`:
    - `export const MAX_FRAME_DELTA = 0.1;`
    - `export function clampFrameDelta(deltaSeconds: number): number`
    - `export function rpmToRadPerSec(rpm: number): number`
    - `export function computeRotationStep(rpm: number, deltaSeconds: number, isPlaying: boolean): number`
    - `export function computeClipTimeScale(rpm: number, defaultRpm: number, isPlaying: boolean): number`
  - `src/stores/exhibitionStore.ts`:
    - `export type InspectionModalMode = 'none' | 'poster' | 'inspect3d';`
    - `export interface CameraPose { position: [number, number, number]; yaw: number; pitch: number; }`
    - `export const useExhibitionStore` dengan state `booths`, `segmentCount`, `cameraSegment`, `activeModal`, `selectedBoothId`, `inspectRpm`, `isPlaying`, `cameraReturnPose`, dan actions `setBooths`, `updateCameraZ`, `openPoster(boothId, returnPose)`, `openInspect3D(boothId, returnPose)`, `setInspectRpm(rpm)`, `togglePlaying()`, `closeInspection()`.

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/rpm-and-store.test.ts`:
  - `rpmToRadPerSec(60)` mendekati `2 * Math.PI`; `rpmToRadPerSec(0) === 0`.
  - Simulasi 60 frame @ `1/60s` vs 120 frame @ `1/120s` pada `30 RPM`: total rotasi sama dengan deviasi $< 0.1\%$ (memenuhi target $< 2\%$ `NFR-003`).
  - `computeRotationStep(60, 0.016, false) === 0` dan `computeRotationStep(0, 0.016, true) === 0`.
  - `computeClipTimeScale(60, 30, true) === 2`, `computeClipTimeScale(0, 30, true) === 0`, `computeClipTimeScale(60, 0, true) === 1`.
  - Store: `openInspect3D(boothId, pose)` menyimpan `cameraReturnPose`, mengisi `inspectRpm = booth.default_rpm`, `isPlaying = booth.default_rpm > 0`; `closeInspection()` mereset `activeModal = 'none'` dan mempertahankan `cameraReturnPose` untuk dibaca kontrol kamera.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/rpm-and-store.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/three/rpm.ts` & `src/stores/exhibitionStore.ts`**

  Implementasikan fungsi matematika RPM dan Zustand store sesuai signature di atas.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/rpm-and-store.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/rpm.ts src/stores/exhibitionStore.ts tests/phase2/rpm-and-store.test.ts
  git commit -m "feat(phase-2): add frame-rate-independent RPM math and exhibition Zustand store"
  ```

---

### Task 4: Ruangan Greybox 1:1 Modular dengan `InstancedMesh` & Papan Kosong ($N=0$)

> **Catatan 3D Best Practices:** Gunakan `InstancedMesh` untuk dinding kiri/kanan, lantai, plafon, pedestal, dan frame poster per segmen sehingga *draw call* arsitektur tetap konstan meski jumlah segmen bertambah dari 1 ke 25+ (`NFR-006`). Beri `name` & `userData` persis kontrak `BLENDER_NODE_NAMES`. Ikuti `r3f-best-practices` / `three-best-practices` jika tersedia.

**Files:**
- Create: `src/components/three/GreyboxArchitecture.tsx`
- Test: `tests/phase2/greybox-architecture.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts`, `src/lib/three/layout.ts` (`calculateEndCapZ`, `calculateBoothTransform`).
- Produces:
  - `export interface SegmentWaypoint { id: string; position: [number, number, number]; segmentIndex: number; }`
  - `export interface SegmentSeat { id: string; position: [number, number, number]; rotationY: number; segmentIndex: number; }`
  - `export function buildArchitectureAnchors(segmentCount: number): { endCapZ: number; waypoints: SegmentWaypoint[]; seats: SegmentSeat[]; }`
  - `export function GreyboxArchitecture(props: { segmentCount: number; approvedCount: number }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/greybox-architecture.test.ts`:
  - `buildArchitectureAnchors(1)`: `endCapZ === -12`, memiliki minimal 2 waypoint di koridor tengah (`x === 0`) bernama `Waypoint_01`, `Waypoint_02`, serta minimal 1 sofa (`Seat_01`) di area tengah/lobi.
  - `buildArchitectureAnchors(3)`: `endCapZ === -36`, waypoint menjangkau segmen 0, 1, dan 2 dengan nama unik berurutan `Waypoint_01..`.
  - Verifikasi komponen `GreyboxArchitecture` menandai lantai dengan `name="Nav_Floor"`, dinding/pedestal dengan `name="Collider_Wall"`, serta merender papan info *"Belum ada karya tayang"* saat `approvedCount === 0` (Review Focus #1).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/greybox-architecture.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/components/three/GreyboxArchitecture.tsx`**

  Implementasikan `buildArchitectureAnchors` dan komponen R3F yang membangun:
  - `Start_Cap` di $z \in [0, 8]$ (dinding belakang lobi + titik spawn + area direktori).
  - `InstancedMesh` untuk $S$ segmen (lantai `Nav_Floor`, dinding kiri/kanan + pedestal `Collider_Wall`, plafon, frame poster, dan dudukan sofa `Seat_XX` + indikator `Waypoint_XX`).
  - `End_Cap` pada `position={[0, 0, endCapZ]}`.
  - Papan `<Text>` dari `@react-three/drei` bertuliskan *"Belum ada karya tayang"* saat `approvedCount === 0`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/greybox-architecture.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/three/GreyboxArchitecture.tsx tests/phase2/greybox-architecture.test.ts
  git commit -m "feat(phase-2): build 1:1 modular greybox gallery using InstancedMesh and Blender node contract"
  ```

---

### Task 5: Sliding Window `BoothSlot` & Per-Booth `BoothErrorBoundary`

> **Catatan 3D Best Practices:** `BoothSlot` wajib menjalankan `disposeObject3D` dan `useGLTF.clear(booth.model_url)` saat berpindah ke zona `'dispose'` ($d \ge 3$) atau unmount. Bungkus loader `.glb` di dalam `BoothErrorBoundary` tersendiri agar 1 aset korup tidak meruntuhkan galeri (`NFR-004`, §10).

**Files:**
- Create: `src/components/three/BoothErrorBoundary.tsx`
- Create: `src/components/three/BoothSlot.tsx`
- Test: `tests/phase2/booth-slot.test.tsx`

**Interfaces:**
- Consumes: `src/types/database.ts` (`Booth`), `src/lib/three/layout.ts` (`calculateBoothTransform`, `getBoothLoadZone`), `src/lib/three/normalize.ts` (`normalizeGlbToPedestal`), `src/lib/three/dispose.ts` (`disposeObject3D`, `disposeTexture`), `src/stores/exhibitionStore.ts`.
- Produces:
  - `export class BoothErrorBoundary` (props: `boothTitle: string`, `boothDescription?: string | null`, `fallback?: React.ReactNode`, `children: React.ReactNode`).
  - `export function BoothSlot(props: { booth: Booth; cameraSegment: number; onSelectPoster: (boothId: string) => void; onSelectModel: (boothId: string) => void; }): JSX.Element | null`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/booth-slot.test.tsx`:
  - Saat `BoothErrorBoundary` membungkus child yang melempar `new Error('404 GLB')`, boundary menangkap error dan merender fallback placeholder bertuliskan judul booth tanpa melempar error ke root (Review Focus #3).
  - Saat `BoothSlot` berpindah dari `cameraSegment = 0` (`d = 0`, active) ke `cameraSegment = 3` (`d = 3`, dispose), hook cleanup memanggil `disposeObject3D` dan `useGLTF.clear(booth.model_url)` serta mengembalikan `null`.
  - Saat `d = 2` (`placeholder`), komponen merender placeholder ringan tanpa memicu pemanggilan loader `.glb`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/booth-slot.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `BoothErrorBoundary.tsx` & `BoothSlot.tsx`**

  Implementasikan `BoothErrorBoundary` (class component React dengan `getDerivedStateFromError` + fallback mesh placeholder + label teks) dan `BoothSlot` dengan 3 cabang tegas (`'active'`, `'placeholder'`, `'dispose'`), normalisasi `.glb` pada `useLayoutEffect`, klik `Slot_Poster_XX` memanggil `onSelectPoster`, dan klik `Slot_Model_XX` memanggil `onSelectModel`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/booth-slot.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/three/BoothErrorBoundary.tsx src/components/three/BoothSlot.tsx tests/phase2/booth-slot.test.tsx
  git commit -m "feat(phase-2): add Sliding Window BoothSlot with GPU dispose and per-booth Error Boundary"
  ```

---

### Task 6: Walkaround Non-VR First-Person & Proteksi Kolisi (`Nav_Floor` vs `Collider_Wall`)

> **Catatan 3D Best Practices:** Jangan alokasikan `Vector3` / `Raycaster` di `useFrame`. Gunakan scratch vectors pada `useMemo` dan delta clamping.

**Files:**
- Create: `src/lib/three/navigation.ts`
- Create: `src/components/three/NonVrControls.tsx`
- Test: `tests/phase2/navigation.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`STANDING_EYE_HEIGHT`, `BLENDER_NODE_NAMES`), `src/stores/exhibitionStore.ts`.
- Produces:
  - `src/lib/three/navigation.ts`:
    - `export interface RayHitInfo { objectName: string; point: { x: number; y: number; z: number }; distance: number; }`
    - `export function resolveWalkClickTarget(hits: RayHitInfo[], segmentCount: number): [number, number, number] | null`
    - `export function clampWalkBounds(x: number, z: number, segmentCount: number): { x: number; z: number }`
  - `src/components/three/NonVrControls.tsx`:
    - `export function NonVrControls(props: { enabled: boolean; eyeHeight?: number; onPoseChange?: (pose: CameraPose) => void }): null`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/navigation.test.ts`:
  - Jika raycast mengenai `Collider_Wall` pada `distance: 2.0` di depan `Nav_Floor` pada `distance: 5.0`, `resolveWalkClickTarget` mengembalikan `null` (kamera tidak boleh menembus dinding/pedestal — Review Focus #5).
  - Jika raycast pertama mengenai `Nav_Floor` di `(1.2, 0, -6.5)`, `resolveWalkClickTarget` mengembalikan `[1.2, 1.6, -6.5]` yang ter-clamp aman di koridor (`|x| <= 2.6`).
  - Jika raycast pertama mengenai `Waypoint_02` di `(0, 0.05, -9)`, `resolveWalkClickTarget` mengembalikan `[0, 1.6, -9]`.
  - `clampWalkBounds(10, -999, 2)` menjaga kamera di dalam koridor dan sebelum `End_Cap` (`z >= -23.2`).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/navigation.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/three/navigation.ts` & `src/components/three/NonVrControls.tsx`**

  Implementasikan resolver kolisi raycast, drag-to-look (yaw + clamped pitch `[-1.2, 1.2]` rad), smooth movement di `useFrame`, sinkronisasi `updateCameraZ` ke `useExhibitionStore`, dan restore kamera dari `cameraReturnPose` saat modal inspeksi ditutup.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/navigation.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/navigation.ts src/components/three/NonVrControls.tsx tests/phase2/navigation.test.ts
  git commit -m "feat(phase-2): add Non-VR First-Person click walkaround with wall and pedestal collision blocking"
  ```

---

### Task 7: Inspeksi Poster, Inspeksi 3D 360° + Kontrol RPM & Halaman `/exhibition`

> **Catatan 3D Best Practices:** Canvas kecil di dalam `Inspect3DModal` harus memakai `OrbitControls` dengan `minDistance={0.9}` dan `maxDistance={3.2}` agar kamera tidak menembus mesh ($0.9\text{ m}^3$), serta memanggil `disposeObject3D` pada model inspeksi saat modal ditutup.

**Files:**
- Create: `src/components/exhibition/PosterInspectModal.tsx`
- Create: `src/components/exhibition/Inspect3DModal.tsx`
- Create: `src/app/exhibition/page.tsx`
- Test: `tests/phase2/inspection-modals.test.tsx`

**Interfaces:**
- Consumes: `src/types/database.ts` (`Booth`), `src/lib/three/rpm.ts`, `src/lib/three/normalize.ts`, `src/lib/three/dispose.ts`, `src/stores/exhibitionStore.ts`, `src/components/three/SceneLoader.tsx`, `GreyboxArchitecture.tsx`, `BoothSlot.tsx`, `NonVrControls.tsx`.
- Produces:
  - `export function PosterInspectModal(): JSX.Element | null`
  - `export function Inspect3DModal(): JSX.Element | null`
  - Halaman `/exhibition` yang memuat booth `approved` dan menampilkan ruang 3D + modal inspeksi.

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/inspection-modals.test.tsx`:
  - Saat `activeModal === 'poster'`, `PosterInspectModal` menampilkan `<img src={booth.poster_url} alt={booth.title} />`, judul, deskripsi, dan tombol "Tutup" memanggil `closeInspection()`.
  - Saat `activeModal === 'inspect3d'`, `Inspect3DModal` menampilkan tombol Play/Pause dan slider RPM (`min=0`, `max=booth.max_rpm`); menggeser slider ke `0` memperbarui `inspectRpm === 0`, menggeser ke `60` memperbarui `inspectRpm === 60`; tombol "Tutup" memanggil `closeInspection()`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/inspection-modals.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `PosterInspectModal.tsx`, `Inspect3DModal.tsx` & `src/app/exhibition/page.tsx`**

  Implementasikan kedua modal (mendukung interaksi `static`, `axis_spin` pada sumbu `x`/`y`/`z`, dan `animation_clip` via `THREE.AnimationMixer` dengan `timeScale` dari `computeClipTimeScale`), serta rakit halaman `/exhibition`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/inspection-modals.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/exhibition/PosterInspectModal.tsx src/components/exhibition/Inspect3DModal.tsx src/app/exhibition/page.tsx tests/phase2/inspection-modals.test.tsx
  git commit -m "feat(phase-2): add poster inspection, 360 3D inspection with RPM controls, and /exhibition page"
  ```

---

### Task 8: Validasi Upload Klien & Dashboard Upload Exhibitor (`/dashboard/upload`)

**Files:**
- Create: `src/lib/validation/upload.ts`
- Create: `src/lib/supabase/booths.ts`
- Create: `src/components/dashboard/UploadBoothForm.tsx`
- Create: `src/app/dashboard/upload/page.tsx`
- Test: `tests/phase2/upload-validation.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`MAX_MODEL_BYTES`, `MAX_MODEL_TRIS`, `MAX_POSTER_BYTES`, `STORAGE_BUCKET`), `src/lib/supabase/client.ts`, `src/types/database.ts`.
- Produces:
  - `src/lib/validation/upload.ts`:
    - `export interface ValidationResult { valid: boolean; error?: string; }`
    - `export function hasValidMagicBytes(bytes: Uint8Array, kind: 'glb' | 'poster'): boolean`
    - `export function countObjectTriangles(root: THREE.Object3D): number`
    - `export function validateGlbConstraints(sizeBytes: number, triangleCount: number, headerBytes: Uint8Array): ValidationResult`
    - `export function validatePosterConstraints(sizeBytes: number, headerBytes: Uint8Array): ValidationResult`
    - `export function sanitizePlainText(input: string, maxLength: number): string`
  - `src/lib/supabase/booths.ts`:
    - `export async function fetchApprovedBooths(): Promise<Booth[]>`
    - `export async function fetchMyBooths(userId: string): Promise<Booth[]>`
    - `export async function fetchPendingBooths(): Promise<Booth[]>`
    - `export async function uploadBoothAssets(userId: string, modelFile: File, posterFile: File): Promise<{ modelUrl: string; posterUrl: string }>`
    - `export async function submitBooth(payload: BoothInsert): Promise<Booth>`
    - `export async function approveBooth(boothId: string, requestedSlot?: number): Promise<number>`
    - `export async function rejectBooth(boothId: string, reason: string): Promise<void>`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/upload-validation.test.ts`:
  - `hasValidMagicBytes`: menerima header `glTF` (`[0x67, 0x6c, 0x54, 0x46]`), PNG (`89 50 4E 47`), JPEG (`FF D8 FF`), WebP (`RIFF....WEBP`); menolak file teks yang diganti ekstensi `.glb` (Review Focus #4).
  - `validateGlbConstraints`: menolak ukuran `8 * 1024 * 1024 + 1` bytes, menolak `80_001` triangles, menerima `8 * 1024 * 1024` bytes & `80_000` triangles.
  - `validatePosterConstraints`: menolak `3 * 1024 * 1024 + 1` bytes.
  - `countObjectTriangles`: menghitung tepat jumlah triangle dari `BufferGeometry` ber-index maupun non-index.
  - `sanitizePlainText('<script>alert(1)</script>Zoetrope', 100)` menghilangkan tag HTML berbahaya.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/upload-validation.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `upload.ts`, `booths.ts`, `UploadBoothForm.tsx`, dan `/dashboard/upload`**

  Implementasikan seluruh validator, helper upload ke path `models/{userId}/{uuid}.glb` & `posters/{userId}/{uuid}.{ext}`, form upload lengkap (judul, deskripsi, kategori, `interaction_type`, `spin_axis`, `default_rpm`, `max_rpm`, pratinjau 3D lokal via `URL.createObjectURL` + `revokeObjectURL` & `disposeObject3D` saat cleanup), pesan error ramah saat kuota storage penuh (§10), dan daftar status karya milik exhibitor.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/upload-validation.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/validation/upload.ts src/lib/supabase/booths.ts src/components/dashboard/UploadBoothForm.tsx src/app/dashboard/upload/page.tsx tests/phase2/upload-validation.test.ts
  git commit -m "feat(phase-2): add client-side GLB/poster validation and Exhibitor upload dashboard"
  ```

---

### Task 9: Panel Kurasi Admin (`/admin/curation`) dengan Atomic Slot Assignment

**Files:**
- Create: `src/components/admin/CurationQueue.tsx`
- Create: `src/app/admin/curation/page.tsx`
- Test: `tests/phase2/curation-queue.test.tsx`

**Interfaces:**
- Consumes: `src/lib/supabase/booths.ts` (`fetchPendingBooths`, `approveBooth`, `rejectBooth`), `src/components/exhibition/Inspect3DModal.tsx` (pratinjau 3D), `src/types/database.ts`.
- Produces:
  - `export function CurationQueue(props: { initialBooths: Booth[]; onApprove: (id: string, slot?: number) => Promise<number>; onReject: (id: string, reason: string) => Promise<void>; }): JSX.Element`
  - Halaman `/admin/curation` yang memverifikasi role `'admin'` dari tabel `profiles` sebelum merender panel kurasi.

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase2/curation-queue.test.tsx`:
  - Klik tombol **Approve** memanggil `onApprove(booth.id)` dan menghapus item dari antrean `pending_review`.
  - Klik tombol **Reject** tanpa mengisi alasan ditolak dengan pesan validasi; setelah mengisi alasan *"Melebihi budget material"*, `onReject(booth.id, 'Melebihi budget material')` dipanggil.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase2/curation-queue.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `CurationQueue.tsx` & `src/app/admin/curation/page.tsx`**

  Implementasikan proteksi role admin server-side di `/admin/curation`, pratinjau 3D + poster untuk tiap submission, input opsional `slot_index`, tombol Approve memanggil RPC `approve_booth`, dan tombol Reject memanggil RPC `reject_booth`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase2/curation-queue.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/admin/CurationQueue.tsx src/app/admin/curation/page.tsx tests/phase2/curation-queue.test.tsx
  git commit -m "feat(phase-2): add Admin curation queue with 3D preview and atomic slot approval"
  ```

---

## Verification & Definition of Done

Sebelum menandai Fase 2 selesai, jalankan `superpowers:verification-before-completion` dan `superpowers:requesting-code-review`:

1. **Automated Tests & Build:**
   - `npm run typecheck` $\rightarrow$ 0 errors.
   - `npx vitest run tests/phase1 tests/phase2` $\rightarrow$ seluruh test PASS.
   - `npm run build` $\rightarrow$ production build sukses.
2. **End-to-End MVP Verification (`FR-002`–`FR-008`):**
   - Buka `/exhibition` saat 0 booth approved $\rightarrow$ 1 segmen greybox + papan *"Belum ada karya tayang"* tanpa error konsol.
   - Upload 5 karya `.glb` + poster via `/dashboard/upload`, approve kelimanya di `/admin/curation` $\rightarrow$ booth ke-5 otomatis memicu segmen ke-2 dan menggeser `End_Cap` ke $z = -24\text{ m}$.
   - Uji upload file `.glb` > 8 MB atau > 80.000 tris atau ekstensi palsu $\rightarrow$ ditolak di browser sebelum network upload.
   - Uji walkaround klik `Nav_Floor`/`Waypoint_XX` & klik `Collider_Wall` $\rightarrow$ kamera bergerak halus dan tidak menembus dinding/pedestal.
   - Uji klik `Slot_Poster_XX` (baca penuh + tutup kembali ke posisi semula) dan klik `Slot_Model_XX` (orbit 360° + slider RPM `0` berhenti, `60` berputar stabil).
   - Verifikasi Sliding Window di DevTools Network & `renderer.info.memory`: berjalan ke segmen jauh ($d \ge 3$) mengurangi jumlah geometries/textures (`dispose()` berjalan).
3. **Deploy Preview Vercel & Code Review Gate:**
   - Deploy preview ke Vercel dan pastikan seluruh flow berjalan di HTTPS.
   - Jalankan `superpowers:requesting-code-review` untuk memastikan zero allocation di `useFrame`, disiplin `dispose()`, dan kesesuaian kontrak `MASTER_CONTEXT.md`.
