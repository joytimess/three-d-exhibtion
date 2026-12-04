# Phase 4 — Inspect Devices, Mode VR Cardboard & Gaze Reticle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Wajib baca [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md) sebelum mulai.

**Goal:** Menghadirkan layar **Inspect Devices** (`FR-001`) dan **Mode VR Google Cardboard tanpa controller** (`FR-011`, `FR-012`): `StereoEffect` *split-screen*, izin *gyroscope* iOS/Android yang dipicu langsung pada event klik tombol, *Fullscreen* + *Screen Wake Lock*, serta **Gaze Reticle** (*fuse timer* 1.5 detik) untuk teleport *waypoint* (dengan *comfort fade* 0.2 detik), baca poster 3D, kontrol RPM 3D, duduk/berdiri di sofa, dan *Quick Chat* VR.

**Architecture:** Deteksi kapabilitas perangkat, izin sensor iOS, matematika 3DoF `DeviceOrientation -> Quaternion`, dan mesin *fuse timer* Gaze 1.5 detik dibangun sebagai pure TypeScript modules di `src/lib/vr/` agar dapat diuji unit secara penuh. Seluruh UI interaktif di Mode VR dirender di dalam ruang 3D (`VrWorldPanels.tsx`) dan bukan HTML DOM overlay supaya terbaca proporsional di kedua mata *split-screen* `StereoEffect`.

**Tech Stack:** Three.js (`StereoEffect` dari `three/examples/jsm/effects/StereoEffect.js`), React Three Fiber, `@react-three/drei`, Web APIs (`DeviceOrientationEvent`, Fullscreen API, Screen Wake Lock API), Zustand, TypeScript, Tailwind CSS, Vitest, `@testing-library/react`.

**Spec:** [prd_web_3d_metaverse_exhibition.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/prd_web_3d_metaverse_exhibition.md) (§6 Flow A, §7 `FR-001`, `FR-011`, `FR-012`, §8 `NFR-001`, `NFR-005`, `NFR-007`, §10, §12 Fase 4, §13 Risiko 2) & [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md).

## Global Constraints

- `DeviceOrientationEvent.requestPermission()` (iOS Safari) **WAJIB** dipanggil langsung di dalam *synchronous call stack* event klik tombol "Masuk Mode VR" — tidak boleh ditunda lewat `useEffect` atau `setTimeout` (`FR-001`, `FR-011`).
- Jika izin *gyroscope* ditolak atau sensor tidak tersedia, sistem wajib menampilkan notifikasi singkat dan otomatis beralih ke Mode Non-VR tanpa macet (§10).
- Mode VR wajib menjalankan *split-screen* `StereoEffect`, *Fullscreen*, dan *Screen Wake Lock* (serta melepas *Wake Lock* saat keluar sesi VR atau tab tidak aktif) (`FR-011`).
- *Gaze Reticle* menggunakan *fuse timer* tepat $1.5\text{ detik}$ (`GAZE_FUSE_SECONDS = 1.5`); teleport *waypoint* menggunakan *comfort fade* $0.2\text{ detik}$ untuk mencegah *motion sickness* (`FR-012`, §13 Risiko 2).
- Seluruh UI Mode VR (poster, tombol RPM, tombol Berdiri, Quick Chat) **WAJIB** dirender di ruang 3D agar terbaca stereo kiri-kanan (`FR-012`).
- Zero allocation di `useFrame` pada raycast Gaze Reticle dan `StereoEffect` render loop (`NFR-001` target $\ge 45\text{–}60\text{ FPS}$).

## Review Focus

- **iOS Safari menolak `requestPermission()` atau user klik "Deny":** Klik tombol VR wajib menangkap penolakan/`'denied'`, menampilkan notice singkat (*"Izin sensor gerak ditolak — beralih ke Mode Non-VR"*), dan langsung masuk Mode Non-VR (diuji pada Task 1 & Task 2).
- **Double-trigger pada Gaze Reticle setelah 1.5 detik:** Jika pengguna tetap menatap `Waypoint_02` atau tombol `RPM +` lebih dari 1.5 detik tanpa memindahkan pandangan, aksi hanya boleh terpicu 1 kali per tatapan (atau dengan cooldown re-arm eksplisit) sampai reticle meninggalkan target (diuji pada Task 4).
- **Orientation gimbal/landscape vs portrait saat HP dimasukkan ke Google Cardboard:** `orientationToQuaternion` wajib memperhitungkan `screen.orientation.angle` (`0`, `90`, `-90`/`270`) agar horizon tidak miring saat HP diputar landscape (diuji pada Task 1).
- **Wake Lock lepas saat tab di-minimize / kembali aktif & cleanup saat keluar VR:** Listener `visibilitychange` mengembalikan Wake Lock jika masih di Mode VR, dan keluar dari Mode VR wajib mereset `gl.setScissorTest(false)` + viewport penuh agar Mode Non-VR tidak terpotong setengah layar (diuji pada Task 1 & Task 3).
- **DOM modal 2D (`PosterInspectModal`, `Inspect3DModal`, `ChatHud2D`) bocor tampil di Mode VR:** Saat `vrStore.mode === 'vr'`, seluruh overlay 2D tersebut wajib disembunyikan dan seluruh interaksi diarahkan ke `VrWorldPanels` 3D (diuji pada Task 5).

---

## File Structure

| File | Aksi | Tanggung Jawab |
| :--- | :--- | :--- |
| `src/lib/vr/deviceCheck.ts` | Create | Deteksi WebGL 2.0, `DeviceOrientationEvent`, iOS `requestPermission`, Fullscreen, dan Wake Lock. |
| `src/lib/vr/sensors.ts` | Create | Peminta izin *gyroscope* iOS click-triggered, konversi 3DoF `alpha/beta/gamma + screenAngle` $\rightarrow$ `Quaternion`, helper Fullscreen & Wake Lock lifecycle. |
| `src/lib/vr/gazeEngine.ts` | Create | Pure state machine Gaze Reticle (*fuse timer* 1.5 detik, progress `0..1`, one-shot trigger per dwell, reset saat target berubah). |
| `src/stores/vrStore.ts` | Create | Zustand store Mode (`'select' | 'non-vr' | 'vr'`), `nickname`, status izin gyro, `fallbackNotice`, `teleportFadeOpacity`, serta state panel 3D VR (`vrPosterBoothId`, `vrInspectBoothId`, `vrQuickChatOpen`). |
| `src/components/exhibition/InspectDevicesScreen.tsx` | Create | Layar awal Inspect Devices (`FR-001`): deteksi WebGL2 + Gyro, input nickname, tombol Mode Non-VR & Mode VR Cardboard. |
| `src/components/three/VrStereoRenderer.tsx` | Create | Renderer `StereoEffect` di `useFrame` priority 1, kontrol kamera 3DoF gyro, manajemen Fullscreen/Wake Lock, serta *comfort fade* 0.2s saat teleport. |
| `src/components/three/GazeReticle.tsx` | Create | Ring reticle 3D menempel di tengah kamera (terlihat di kedua mata stereo) + progress fuse 1.5s + raycaster target interaktif. |
| `src/components/three/VrWorldPanels.tsx` | Create | Panel UI ruang 3D khusus Mode VR: 3D Poster Reader, 3D RPM Control Panel, 3D Stand-Up Button, dan 3D Quick Chat Preset Palette. |
| `src/app/exhibition/page.tsx` | Modify | Tampilkan `InspectDevicesScreen` sebelum masuk galeri, nonaktifkan overlay 2D & `NonVrControls` saat `mode === 'vr'`, dan aktifkan stack VR. |
| `tests/phase4/*.test.ts(x)` | Create | Suite tes unit & komponen untuk seluruh modul Fase 4. |

---

## Tasks

### Task 1: Device Capability Detector, iOS Click-Triggered Sensors & `vrStore`

**Files:**
- Create: `src/lib/vr/deviceCheck.ts`
- Create: `src/lib/vr/sensors.ts`
- Create: `src/stores/vrStore.ts`
- Test: `tests/phase4/vr-sensors.test.ts`

**Interfaces:**
- Consumes: `src/components/three/SceneCanvas.tsx` (`isWebGL2Supported`).
- Produces:
  - `src/lib/vr/deviceCheck.ts`:
    - `export interface DeviceCapabilities { webgl2: boolean; hasDeviceOrientation: boolean; requiresIosOrientationPermission: boolean; supportsFullscreen: boolean; supportsWakeLock: boolean; isHttpsOrLocalhost: boolean; }`
    - `export function detectDeviceCapabilities(): DeviceCapabilities`
  - `src/lib/vr/sensors.ts`:
    - `export type GyroPermissionResult = 'granted' | 'denied' | 'unsupported';`
    - `export async function requestGyroscopePermission(): Promise<GyroPermissionResult>`
    - `export function applyDeviceOrientationToQuaternion(target: THREE.Quaternion, alphaDeg: number, betaDeg: number, gammaDeg: number, screenOrientationDeg: number): THREE.Quaternion`
    - `export async function acquireScreenWakeLock(): Promise<WakeLockSentinel | null>`
    - `export async function requestAppFullscreen(el: HTMLElement): Promise<boolean>`
  - `src/stores/vrStore.ts`:
    - `export type ExperienceMode = 'select' | 'non-vr' | 'vr';`
    - `export const useVrStore` dengan `mode`, `nickname`, `fallbackNotice`, `teleportFadeOpacity`, `vrPosterBoothId`, `vrInspectBoothId`, `vrQuickChatOpen`, `enterNonVr`, `enterVr`, `fallbackToNonVr(reason)`, `exitToSelect`, `setTeleportFade`, `openVrPoster`, `openVrInspect`, `closeVrPanels`, `toggleVrQuickChat`.

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase4/vr-sensors.test.ts`:
  - Saat `DeviceOrientationEvent.requestPermission` ada dan resolve `'granted'`, `requestGyroscopePermission()` mengembalikan `'granted'`; saat resolve `'denied'` atau throw, mengembalikan `'denied'` tanpa uncaught error (Review Focus #1).
  - Saat `DeviceOrientationEvent` tidak ada, mengembalikan `'unsupported'`.
  - `applyDeviceOrientationToQuaternion` menghasilkan quaternion ternormalisasi (`length() ≈ 1`) untuk orientasi `screenOrientationDeg = 0`, `90`, dan `-90` (landscape Cardboard — Review Focus #3).
  - `useVrStore.getState().fallbackToNonVr('Izin ditolak')` mengubah `mode` menjadi `'non-vr'` dan mengisi `fallbackNotice`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase4/vr-sensors.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `deviceCheck.ts`, `sensors.ts`, dan `vrStore.ts`**

  Implementasikan rumus standar Three.js `DeviceOrientationControls` (`YXZ` Euler `(beta, alpha, -gamma)` $\times$ `-PI/2` X-offset $\times$ `-screenOrientation` Z-offset) menggunakan scratch objects tanpa alokasi per frame, serta helper Wake Lock & Fullscreen aman.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase4/vr-sensors.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/vr/deviceCheck.ts src/lib/vr/sensors.ts src/stores/vrStore.ts tests/phase4/vr-sensors.test.ts
  git commit -m "feat(phase-4): add device capability check, click-triggered gyro permission, 3DoF math, and vrStore"
  ```

---

### Task 2: Layar Inspect Devices & Graceful Fallback ke Non-VR

**Files:**
- Create: `src/components/exhibition/InspectDevicesScreen.tsx`
- Test: `tests/phase4/inspect-devices.test.tsx`

**Interfaces:**
- Consumes: `src/lib/vr/deviceCheck.ts`, `src/lib/vr/sensors.ts`, `src/stores/vrStore.ts`, `src/stores/multiplayerStore.ts`.
- Produces:
  - `export function InspectDevicesScreen(props: { onEnter?: (mode: 'non-vr' | 'vr', nickname: string) => void }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase4/inspect-devices.test.tsx`:
  - Jika `detectDeviceCapabilities()` mengembalikan `webgl2: false`, layar menampilkan pesan fallback WebGL 2.0 dan menonaktifkan kedua tombol masuk (`FR-001`).
  - Jika `webgl2: true` dan `hasDeviceOrientation: true`, tombol **Mode Non-VR** dan **Mode VR Cardboard** keduanya aktif.
  - Klik **Mode VR Cardboard** langsung memanggil `requestGyroscopePermission()` di handler klik; jika hasilnya `'denied'`, store memanggil `fallbackToNonVr(...)` dan menampilkan notifikasi fallback tanpa crash (Review Focus #1).
  - Input nickname default/trimmed diterapkan ke `vrStore` & `multiplayerStore` (fallback `'Tamu'` jika kosong).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase4/inspect-devices.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/components/exhibition/InspectDevicesScreen.tsx`**

  Implementasikan UI Inspect Devices yang ringkas, jelas di layar HP & desktop, menampilkan indikator status WebGL 2.0, Gyroscope, HTTPS, input nama tampilan, serta tombol pilihan Mode Non-VR dan Mode VR Cardboard.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase4/inspect-devices.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/exhibition/InspectDevicesScreen.tsx tests/phase4/inspect-devices.test.tsx
  git commit -m "feat(phase-4): add Inspect Devices entry screen with iOS gyro permission and Non-VR fallback"
  ```

---

### Task 3: `StereoEffect` Split-Screen Renderer, 3DoF Gyro Camera & 0.2s Teleport Comfort Fade

> **Catatan 3D Best Practices:** Gunakan `useFrame((state) => ..., 1)` untuk mengambil alih render pass hanya saat `mode === 'vr'`, dan wajib mereset `gl.setScissorTest(false)` + `gl.setViewport(0, 0, size.width, size.height)` pada cleanup saat keluar dari Mode VR agar rendering Non-VR tidak terpotong. Ikuti `r3f-best-practices` / `three-best-practices` jika tersedia.

**Files:**
- Create: `src/components/three/VrStereoRenderer.tsx`
- Test: `tests/phase4/vr-stereo.test.ts`

**Interfaces:**
- Consumes: `src/lib/vr/sensors.ts`, `src/stores/vrStore.ts`, `src/lib/three/rpm.ts` (`clampFrameDelta`).
- Produces:
  - `export const TELEPORT_FADE_DURATION_SEC = 0.2;`
  - `export function computeTeleportFadeAlpha(elapsedSec: number, durationSec?: number): number` (naik $0 \rightarrow 1$ pada paruh pertama $0.1\text{ s}$, teleport di puncak gelap, turun $1 \rightarrow 0$ pada paruh kedua $0.1\text{ s}$).
  - `export function VrStereoRenderer(props: { active: boolean }): JSX.Element | null`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase4/vr-stereo.test.ts`:
  - `computeTeleportFadeAlpha(0, 0.2) === 0`, `computeTeleportFadeAlpha(0.1, 0.2) === 1`, `computeTeleportFadeAlpha(0.2, 0.2) === 0`.
  - Verifikasi cleanup keluar Mode VR memanggil `gl.setScissorTest(false)` dan melepas `WakeLockSentinel.release()` (Review Focus #4).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase4/vr-stereo.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/components/three/VrStereoRenderer.tsx`**

  Inisialisasi `StereoEffect` (`three/examples/jsm/effects/StereoEffect.js`) via `useMemo`, sinkronkan `effect.setSize(size.width, size.height)` saat resize, pasangkan event listener `deviceorientation` + `visibilitychange` (re-acquire Wake Lock), dan render sphere/quad hitam tipis di depan kamera yang dikontrol `teleportFadeOpacity` (0.2s comfort fade).

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase4/vr-stereo.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/three/VrStereoRenderer.tsx tests/phase4/vr-stereo.test.ts
  git commit -m "feat(phase-4): add StereoEffect split-screen renderer, 3DoF gyro camera, Wake Lock, and 0.2s teleport fade"
  ```

---

### Task 4: Gaze Reticle 1.5s Fuse Engine & Camera-Attached 3D Reticle

> **Catatan 3D Best Practices:** Deklarasikan `THREE.Raycaster` dan `THREE.Vector2(0, 0)` sekali via `useMemo` di luar `useFrame`. Update progres ring fuse lewat mutasi ref geometry/uniform/scale tanpa `setState` di setiap frame.

**Files:**
- Create: `src/lib/vr/gazeEngine.ts`
- Create: `src/components/three/GazeReticle.tsx`
- Test: `tests/phase4/gaze-engine.test.ts`

**Interfaces:**
- Consumes: `src/lib/three/rpm.ts` (`clampFrameDelta`).
- Produces:
  - `src/lib/vr/gazeEngine.ts`:
    - `export const GAZE_FUSE_SECONDS = 1.5;`
    - `export interface GazeState { targetId: string | null; elapsedSeconds: number; triggered: boolean; }`
    - `export interface GazeStepResult { state: GazeState; progress: number; triggeredTargetId: string | null; }`
    - `export function createInitialGazeState(): GazeState`
    - `export function advanceGaze(prev: GazeState, hitTargetId: string | null, deltaSeconds: number, fuseSeconds?: number): GazeStepResult`
  - `src/components/three/GazeReticle.tsx`:
    - `export function GazeReticle(props: { active: boolean; onTriggerTarget: (targetId: string, object: THREE.Object3D) => void }): JSX.Element | null`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase4/gaze-engine.test.ts`:
  - Menatap `'Waypoint_01'` selama `0.75s` $\rightarrow$ `progress === 0.5`, `triggeredTargetId === null`.
  - Melanjutkan tatapan hingga total `1.5s` $\rightarrow$ `progress === 1`, `triggeredTargetId === 'Waypoint_01'`, `state.triggered === true`.
  - Melanjutkan tatapan pada `'Waypoint_01'` setelah terpicu (`+0.5s`) $\rightarrow$ `triggeredTargetId === null` (mencegah double-trigger — Review Focus #2).
  - Mengalihkan pandangan (`hitTargetId = null` atau target lain) mereset `elapsedSeconds = 0` dan `triggered = false`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase4/gaze-engine.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `gazeEngine.ts` & `GazeReticle.tsx`**

  Implementasikan state machine pure di `gazeEngine.ts` dan reticle 3D (dot tengah + ring progres 3D di depan kamera `z = -1.2` dengan `depthTest={false}` dan `renderOrder={999}`) yang melakukan raycast terhadap objek ber-`userData.gazeTargetId` atau nama `Waypoint_*`, `Seat_*`, `Slot_Poster_*`, `Slot_Model_*`, `VrBtn_*`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase4/gaze-engine.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/vr/gazeEngine.ts src/components/three/GazeReticle.tsx tests/phase4/gaze-engine.test.ts
  git commit -m "feat(phase-4): add 1.5s Gaze Reticle fuse engine and stereo-compatible 3D reticle"
  ```

---

### Task 5: Panel Interaksi Ruang 3D VR (Teleport, Poster 3D, RPM 3D, Sofa & Quick Chat VR)

**Files:**
- Create: `src/components/three/VrWorldPanels.tsx`
- Modify: `src/app/exhibition/page.tsx`
- Test: `tests/phase4/vr-interactions.test.ts`

**Interfaces:**
- Consumes: `src/stores/vrStore.ts`, `src/stores/exhibitionStore.ts`, `src/stores/multiplayerStore.ts`, `src/lib/three/sofa.ts`, `src/lib/three/rpm.ts`, `src/components/three/VrStereoRenderer.tsx`, `GazeReticle.tsx`, `InspectDevicesScreen.tsx`.
- Produces:
  - `export const VR_QUICK_CHAT_PRESETS = ['Halo semua!', 'Karya ini keren!', 'Lihat detail mekaniknya!', 'Yuk duduk di sofa!'] as const;`
  - `export type VrGazeAction = { type: 'waypoint'; id: string } | { type: 'seat'; id: string } | { type: 'stand' } | { type: 'poster'; boothId: string } | { type: 'model'; boothId: string } | { type: 'rpm_delta'; delta: number } | { type: 'rpm_toggle' } | { type: 'quick_chat'; message: string } | { type: 'close_panel' };`
  - `export function parseVrGazeTarget(targetId: string): VrGazeAction | null`
  - `export function VrWorldPanels(props: { onSendQuickChat: (msg: string) => void; onStandUp: () => void }): JSX.Element | null`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase4/vr-interactions.test.ts`:
  - `parseVrGazeTarget('Waypoint_03')` $\rightarrow$ `{ type: 'waypoint', id: 'Waypoint_03' }`.
  - `parseVrGazeTarget('Seat_01')` $\rightarrow$ `{ type: 'seat', id: 'Seat_01' }`.
  - `parseVrGazeTarget('VrBtn_RpmPlus')` $\rightarrow$ `{ type: 'rpm_delta', delta: 15 }`; `'VrBtn_RpmMinus'` $\rightarrow$ `{ type: 'rpm_delta', delta: -15 }`; `'VrBtn_RpmToggle'` $\rightarrow$ `{ type: 'rpm_toggle' }`.
  - `parseVrGazeTarget('VrBtn_QuickChat_0')` $\rightarrow$ `{ type: 'quick_chat', message: 'Halo semua!' }`.
  - Verifikasi saat `vrStore.mode === 'vr'`, halaman `/exhibition` menyembunyikan `PosterInspectModal`, `Inspect3DModal`, dan `ChatHud2D` (Review Focus #5) serta mengaktifkan `VrStereoRenderer`, `GazeReticle`, dan `VrWorldPanels`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase4/vr-interactions.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `VrWorldPanels.tsx` & integrasikan ke `src/app/exhibition/page.tsx`**

  Bangun panel ruang 3D yang selalu diposisikan nyaman di depan pandangan pengguna (jarak $1.8\text{–}2.2\text{ m}$):
  - **Poster 3D Panel:** Plane bertekstur poster resolusi penuh + tombol gaze 3D "Tutup".
  - **RPM 3D Control Panel:** Tampilan objek berputar + tombol gaze 3D `Play/Pause`, `RPM -15`, `RPM +15`, readout RPM, dan `Tutup`.
  - **Sofa 3D Control:** Saat duduk (`state === 'sitting'`), muncul tombol gaze 3D "Berdiri" di tepi bawah pandangan.
  - **Quick Chat 3D Palette:** Bar kecil di sudut pandang bawah untuk membuka/memilih 4 pesan preset yang langsung mengirim Bubble Chat 3D via `realtimeClient.sendChat`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase4/vr-interactions.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/three/VrWorldPanels.tsx src/app/exhibition/page.tsx tests/phase4/vr-interactions.test.ts
  git commit -m "feat(phase-4): add 3D world-space VR panels for poster, RPM, sofa, and Quick Chat"
  ```

---

## Verification & Definition of Done

Sebelum menandai Fase 4 selesai, jalankan `superpowers:verification-before-completion` dan `superpowers:requesting-code-review`:

1. **Automated Tests & Build:**
   - `npm run typecheck` $\rightarrow$ 0 errors.
   - `npx vitest run tests/phase1 tests/phase2 tests/phase3 tests/phase4` $\rightarrow$ seluruh test PASS.
   - `npm run build` $\rightarrow$ sukses.
2. **Real-Device HTTPS Verification (`FR-001`, `FR-011`, `FR-012`):**
   - Deploy preview ke Vercel (HTTPS) dan buka di **Android Chrome** & **iOS Safari**:
     - Layar Inspect Devices mendeteksi WebGL 2.0 + Gyroscope.
     - Klik **Mode VR Cardboard** di iOS Safari memunculkan dialog izin Motion & Orientation; jika ditolak, otomatis fallback mulus ke Mode Non-VR.
     - Saat izin diterima: masuk Fullscreen, split-screen `StereoEffect` proporsional, gerakan kepala 3DoF responsif, dan layar HP tidak sleep (Wake Lock aktif).
     - Tatap `Waypoint_XX` selama 1.5 detik $\rightarrow$ *comfort fade* 0.2s lalu pindah lokasi.
     - Tatap `Slot_Poster_XX` 1.5 detik $\rightarrow$ baca poster di ruang 3D $\rightarrow$ tatap "Tutup".
     - Tatap `Slot_Model_XX` 1.5 detik $\rightarrow$ atur RPM lewat tombol 3D `RPM +`/`RPM -`/`Play/Pause`.
     - Tatap `Seat_01` 1.5 detik $\rightarrow$ duduk ($y = 1.15\text{ m}$), kirim *Quick Chat* VR $\rightarrow$ muncul Bubble Chat 3D Billboard di tab lain.
3. **Code Review Gate:**
   - Jalankan `superpowers:requesting-code-review` memastikan `StereoEffect` membersihkan scissor/viewport saat keluar VR, tidak ada DOM overlay bocor di Mode VR, dan tidak ada alokasi per frame di `GazeReticle`.
