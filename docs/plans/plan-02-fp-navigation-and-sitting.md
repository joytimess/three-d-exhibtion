# Plan 02 — Navigasi Hybrid First-Person & Interaksi Duduk Opsi A — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pengunjung bergerak first-person dengan WASD, joystick mobile, atau tap-to-move (dengan `footprint_marker.glb`), tertahan `Collider_Wall`, dan bisa mengklik kursi dari jauh untuk berjalan otomatis lalu duduk (kamera `1.60 ↔ 1.18 m`, tween 0.35 s).

**Architecture:** Semua keputusan gerak ada di fungsi murni (`locomotion.ts`, `locomotionMachine.ts`, `pointerIntent.ts`, `seatFlow.ts`) dan satu store zustand `useLocomotionStore`. `NonVrControls` adalah satu-satunya pemilik input pointer/keyboard dan translasi kamera. `SofaInteraction` menjadi pengendali efek kursi (cek cache, minta kunci lewat `SeatPort`, transisi kamera, berdiri) tanpa listener DOM. Di plan ini `SeatPort` adalah implementasi lokal/offline; Plan 3 menggantinya dengan versi Supabase.

**Tech Stack:** R3F 9 (`useFrame`, `useThree`), drei 10 (`useGLTF`), three 0.175 (`Raycaster`), zustand 5, vitest + jsdom.

**Spec:** PRD FR-02, FR-03 · Indeks keputusan #5, #6, #7 (`docs/plans/plan-00-index-layout-c.md`)

## Global Constraints

- Tinggi mata berdiri `y = 1.600 m` (`STANDING_EYE_HEIGHT`); kamera duduk `y = 1.18 m` absolut (bukan seat.y + offset).
- Kecepatan jalan `2.8 m/s` untuk WASD, joystick, dan auto-walk.
- Tap valid hanya jika durasi tekan `< 200 ms` **dan** pergeseran pointer `< 8 px`.
- Kolisi: radius `0.35 m`, probe horizontal pada `y = 0.5 m` dan `y = 1.2 m` terhadap mesh `Collider_Wall`.
- Marker di `(hit.x, 0.0, hit.z)` (mesh internal sudah `+0.015 m`); tampil hanya selama `AUTO_WALK`/`SEAT_APPROACH`.
- `REQUEST_SEAT` dikirim saat jarak horizontal ke kursi `<= 0.6 m`.
- Tween kamera duduk/berdiri `0.35 s`.
- Input chat aktif (`<input>`, `<textarea>`, `<select>`, `contenteditable`) → semua tombol gerak di-bypass.
- Teks toast (dikunci): cache terisi → `"Kursi sudah ditempati pengunjung lain"`; `SEAT_DENIED` → `"Kursi baru saja ditempati pengunjung lain"`; jalur buntu → `"Jalur terhalang, coba titik lain"`.
- Setiap task: `npx tsc --noEmit` 0 error sebelum commit.

## Review Focus

1. **Auto-walk ke titik di balik collider** tidak boleh macet selamanya → deteksi macet (`< 0.05 m` progres dalam `0.75 s`) mengakhiri dengan `BLOCKED` + toast; untuk `SEAT_APPROACH` yang macet dalam `0.6 m` dari kursi dianggap tiba. Test: Task 1 `stuck tracker`, Task 6 `blocked auto-walk ends`.
2. **Tombol W ditahan lalu fokus pindah ke kolom chat / jendela blur** → set tombol dikosongkan, avatar tidak terus berjalan. Test: Task 6 `clears held keys on focusin/blur`.
3. **`SEAT_GRANTED` datang setelah pengguna membatalkan** (menekan W saat `SEAT_PENDING`) → kursi langsung dilepas, kamera tidak duduk. Test: Task 9 `late grant is released`.
4. **Tap kursi yang sudah terisi di cache** → toast, tidak ada gerak, tidak ada request. Test: Task 9 `occupied seat shows toast`.
5. **Tap kursi lain saat sedang duduk** → berdiri dulu (release kursi lama) lalu approach kursi baru; tidak pernah memegang dua kursi. Test: Task 2 `seat intent while sitting`, Task 9 `switching seats releases old seat`.

---

### Task 1: Fungsi gerak murni `locomotion.ts`

**Files:**
- Create: `src/lib/three/locomotion.ts`
- Test: `tests/layout-c/p2/locomotion.test.ts`

**Interfaces:**
- Produces:
```ts
export const WALK_SPEED_MPS = 2.8;
export const TAP_MAX_DURATION_MS = 200;
export const TAP_MAX_MOVE_PX = 8;
export const COLLISION_RADIUS_M = 0.35;
export const COLLISION_PROBE_HEIGHTS_M = [0.5, 1.2] as const;
export const ARRIVAL_EPSILON_M = 0.05;
export const STUCK_WINDOW_S = 0.75;
export const STUCK_MIN_PROGRESS_M = 0.05;
export function isTapGesture(durationMs: number, dxPx: number, dyPx: number): boolean;
export function isTypingTarget(el: Element | null): boolean;
export function keyboardAxes(pressedCodes: ReadonlySet<string>): { forward: number; strafe: number }; // KeyW/ArrowUp=+1 fwd, KeyS/ArrowDown=-1, KeyD/ArrowRight=+1 strafe, KeyA/ArrowLeft=-1
export function moveVectorFromAxes(forward: number, strafe: number, yaw: number): { x: number; z: number }; // panjang <= 1; forward dir (-sin yaw, -cos yaw), right (cos yaw, -sin yaw)
export function stepToward(x: number, z: number, tx: number, tz: number, speed: number, dt: number): { x: number; z: number; arrived: boolean };
export type CollisionProbe = (originX: number, originZ: number, dirX: number, dirZ: number, maxDistance: number) => boolean; // true = terhalang
export function resolveCollisionMove(x: number, z: number, dx: number, dz: number, probe: CollisionProbe, radius?: number): { dx: number; dz: number };
export interface StuckTracker { elapsed: number; anchorX: number; anchorZ: number }
export function createStuckTracker(x: number, z: number): StuckTracker;
export function updateStuckTracker(t: StuckTracker, x: number, z: number, dt: number): boolean; // true = macet
```

- [ ] **Step 1: Tulis test yang gagal**
```ts
it('tap gesture', () => {
  expect(isTapGesture(199, 7, 0)).toBe(true);
  expect(isTapGesture(200, 0, 0)).toBe(false);
  expect(isTapGesture(100, 6, 6)).toBe(false); // hypot 8.49
});
it('typing targets', () => {
  expect(isTypingTarget(document.createElement('input'))).toBe(true);
  expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
  const div = document.createElement('div'); div.contentEditable = 'true';
  expect(isTypingTarget(div)).toBe(true);
  expect(isTypingTarget(document.createElement('canvas'))).toBe(false);
  expect(isTypingTarget(null)).toBe(false);
});
it('keyboard axes cancel opposite keys', () => {
  expect(keyboardAxes(new Set(['KeyW', 'KeyS']))).toEqual({ forward: 0, strafe: 0 });
  expect(keyboardAxes(new Set(['ArrowUp', 'KeyD']))).toEqual({ forward: 1, strafe: 1 });
});
it('move vector relative to yaw, normalized diagonal', () => {
  const v = moveVectorFromAxes(1, 0, 0);
  expect(v.x).toBeCloseTo(0); expect(v.z).toBeCloseTo(-1);
  const d = moveVectorFromAxes(1, 1, 0);
  expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
  const y = moveVectorFromAxes(1, 0, Math.PI / 2);
  expect(y.x).toBeCloseTo(-1); expect(y.z).toBeCloseTo(0);
});
it('stepToward moves at constant speed and snaps on arrival', () => {
  expect(stepToward(0, 0, 10, 0, 2.8, 0.5)).toEqual({ x: 1.4, z: 0, arrived: false });
  expect(stepToward(0, 0, 0.03, 0, 2.8, 0.5)).toEqual({ x: 0.03, z: 0, arrived: true });
});
it('collision: full move, axis slide, full block', () => {
  const free: CollisionProbe = () => false;
  expect(resolveCollisionMove(0, 0, 0.1, 0.1, free)).toEqual({ dx: 0.1, dz: 0.1 });
  const wallOnX: CollisionProbe = (_x, _z, dirX) => Math.abs(dirX) > 0.5; // blok arah x murni & diagonal
  expect(resolveCollisionMove(0, 0, 0.1, 0.1, wallOnX)).toEqual({ dx: 0, dz: 0.1 });
  expect(resolveCollisionMove(0, 0, 0.1, 0.1, () => true)).toEqual({ dx: 0, dz: 0 });
});
it('stuck tracker', () => {
  const t = createStuckTracker(0, 0);
  expect(updateStuckTracker(t, 0.01, 0, 0.5)).toBe(false);
  expect(updateStuckTracker(t, 0.02, 0, 0.3)).toBe(true);  // 0.8 s, progres 0.02 m
  const u = createStuckTracker(0, 0);
  expect(updateStuckTracker(u, 0.5, 0, 0.8)).toBe(false); // progres cukup → reset anchor
});
```
- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run tests/layout-c/p2/locomotion.test.ts` → FAIL (module not found).
- [ ] **Step 3: Implementasi.** `resolveCollisionMove`: coba `(dx,dz)`, lalu `(dx,0)`, lalu `(0,dz)`, lalu nol; probe dipanggil dengan arah ternormalisasi dan `maxDistance = panjang langkah + radius`. `updateStuckTracker`: bila jarak dari anchor `>= STUCK_MIN_PROGRESS_M` → reset anchor & elapsed, return false; jika `elapsed >= STUCK_WINDOW_S` → true.
- [ ] **Step 4: Jalankan test + typecheck** → PASS, 0 error.
- [ ] **Step 5: Commit** — `git commit -m "feat(nav): pure locomotion helpers (tap, keys, steering, collision slide, stuck)"`

---

### Task 2: Mesin state locomotion + `useLocomotionStore` + `useNoticeStore`

**Files:**
- Create: `src/lib/three/locomotionMachine.ts`
- Create: `src/stores/locomotionStore.ts`
- Create: `src/stores/noticeStore.ts`
- Test: `tests/layout-c/p2/locomotion-machine.test.ts`

**Interfaces:**
- Consumes: `SeatNodeId` (Plan 1 Task 1).
- Produces:
```ts
export type LocomotionMode = 'FREE' | 'AUTO_WALK' | 'SEAT_APPROACH' | 'SEAT_PENDING' | 'SITTING';
export interface LocomotionState { mode: LocomotionMode; target: { x: number; z: number } | null; seatId: SeatNodeId | null }
export type LocomotionEvent =
  | { type: 'FLOOR_TAP'; x: number; z: number }
  | { type: 'SEAT_APPROACH'; seatId: SeatNodeId; x: number; z: number }
  | { type: 'MANUAL_INPUT' } | { type: 'ARRIVED' } | { type: 'BLOCKED' }
  | { type: 'SEAT_GRANTED'; seatId: SeatNodeId } | { type: 'SEAT_DENIED' }
  | { type: 'STAND_UP' } | { type: 'RESET' };
export const INITIAL_LOCOMOTION: LocomotionState; // FREE, null, null
export function reduceLocomotion(s: LocomotionState, e: LocomotionEvent): LocomotionState;
export function isMarkerVisible(s: LocomotionState): boolean; // AUTO_WALK | SEAT_APPROACH
```
- Store `useLocomotionStore`: `LocomotionState & { joystick: { x: number; y: number }; seatIntent: { seatId: SeatNodeId; token: number } | null; dispatch(e: LocomotionEvent): void; setJoystick(x: number, y: number): void; requestSeatIntent(seatId: SeatNodeId): void /* token++ */ ; reset(): void }`.
- Store `useNoticeStore`: `{ notice: { id: number; text: string } | null; showNotice(text: string): void /* id++ */; clearNotice(id: number): void /* hanya jika id cocok */ }`.

**Tabel transisi (yang tidak tercantum → state tidak berubah):**

| Dari | Event | Ke |
|---|---|---|
| FREE / AUTO_WALK / SEAT_APPROACH | FLOOR_TAP | AUTO_WALK (target = x,z; seatId null) |
| SITTING | FLOOR_TAP | FREE (seatId null) — keputusan indeks #7 |
| FREE / AUTO_WALK / SEAT_APPROACH | SEAT_APPROACH | SEAT_APPROACH (target, seatId) |
| AUTO_WALK / SEAT_APPROACH / SEAT_PENDING / SITTING | MANUAL_INPUT | FREE (target null, seatId null) |
| AUTO_WALK | ARRIVED / BLOCKED | FREE |
| SEAT_APPROACH | ARRIVED | SEAT_PENDING (seatId dipertahankan) |
| SEAT_APPROACH | BLOCKED | FREE |
| SEAT_PENDING | SEAT_GRANTED (seatId sama) | SITTING |
| SEAT_PENDING | SEAT_DENIED | FREE |
| SITTING | STAND_UP | FREE |
| apa pun | RESET | INITIAL |

- [ ] **Step 1: Tulis test yang gagal** — test tabel (`it.each`) untuk setiap baris di atas, plus:
  - `ignores grant for other seat`: SEAT_PENDING(seat A) + SEAT_GRANTED(seat B) → tetap SEAT_PENDING(A).
  - `seat intent while sitting`: SITTING + SEAT_APPROACH → tetap SITTING (efek berdiri-lalu-approach diatur `SofaInteraction`, Task 9).
  - `marker visibility`: true hanya untuk AUTO_WALK & SEAT_APPROACH.
  - `requestSeatIntent increments token`; `showNotice` dua kali → `id` naik; `clearNotice(oldId)` tidak menghapus notice baru.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** reducer murni + dua store.
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(nav): locomotion state machine, store and notice store"`

---

### Task 3: Resolver intent pointer `pointerIntent.ts`

**Files:**
- Create: `src/lib/three/pointerIntent.ts`
- Test: `tests/layout-c/p2/pointer-intent.test.ts`

**Interfaces:**
- Consumes: `isSeatNodeId`, `HERO_NODE_NAMES` (Plan 1); `isNavFloorNodeName`, `isColliderWallNodeName` (`blenderContract.ts`).
- Produces:
```ts
export const FLOOR_LEVEL_MAX_Y_M = 0.05;
export type PointerIntent =
  | { kind: 'seat'; seatId: SeatNodeId }
  | { kind: 'floor'; x: number; z: number }
  | { kind: 'booth'; boothId: string; target: 'poster' | 'model' }
  | { kind: 'hero' }
  | { kind: 'none' };
export interface IntentHit { object: THREE.Object3D; point: THREE.Vector3; distance: number }
export function resolvePointerIntent(hits: readonly IntentHit[]): PointerIntent;
```
**Aturan (hit terdekat dulu; untuk tiap hit telusuri object → parent):**
1. Ancestor dengan `userData.raycastIgnore === true` → lewati hit ini.
2. `userData.interactable === 'seat'` & `isSeatNodeId(userData.seatId)` → seat. Nama ancestor ∈ `SEAT_NODE_IDS` → seat.
3. `userData.interactable` `'poster'`/`'model'` dengan `userData.boothId` string → booth.
4. `userData.interactable === 'hero'` atau nama `Hero_Joseph_Plateau_Collider` → hero.
5. `Nav_Floor` atau nama berawalan `Waypoint_` → floor (`hit.point.x/z`).
6. `Collider_Wall` → none (terhalang).
7. Mesh lain: jika `hit.point.y <= FLOOR_LEVEL_MAX_Y_M` → lewati (lantai kayu/karpet visual di atas `Nav_Floor`); jika tidak → none.
8. Habis → none.

- [ ] **Step 1: Tulis test yang gagal** — buat objek bernama/ber-userData dan hit sintetis:
  - `seat pick volume wins`: hit mesh `{interactable:'seat', seatId:'Seat_Lounge_02'}` → `{kind:'seat', seatId:'Seat_Lounge_02'}`.
  - `rejects unknown seat id`: `seatId:'Seat_Lounge_09'` → tidak dianggap seat (lanjut ke aturan berikut).
  - `wood floor visual passes through to Nav_Floor`: hit[0] mesh `MAT_Wood_Floor` di `y=0.0`, hit[1] `Nav_Floor` di `(3,0,-4)` → `{kind:'floor', x:3, z:-4}`.
  - `wall blocks floor behind it`: hit[0] `Collider_Wall`, hit[1] `Nav_Floor` → `{kind:'none'}`.
  - `opaque prop above floor blocks`: hit[0] mesh tanpa nama di `y=0.8` → none.
  - `booth poster`: mesh `Slot_Poster_03` dengan `userData {interactable:'poster', boothId:'b-1'}` → booth/poster.
  - `hero collider`: mesh `Hero_Joseph_Plateau_Collider` → hero.
  - `raycastIgnore skipped`: hit[0] `userData.raycastIgnore=true`, hit[1] Nav_Floor → floor.
  - `empty hits` → none.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** Jangan alokasi per-hit selain hasil akhir.
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(nav): single pointer intent resolver"`

---

### Task 4: Geometri kursi `seatFlow.ts` + koreksi tinggi duduk 1.18 m

**Files:**
- Create: `src/lib/three/seatFlow.ts`
- Modify: `src/lib/constants/exhibition.ts` (`SITTING_EYE_HEIGHT = 1.18`)
- Modify: `src/lib/three/sofa.ts` (`computeSitPose` → y absolut; hapus `resolveSeatClickHit`)
- Modify: `tests/phase1/constants.test.ts`, `tests/phase3/sofa-interaction.test.ts`, `tests/phase4/review-fixes.test.tsx` (ganti `1.15` → `1.18`; hapus describe `resolveSeatClickHit` dan test `SofaInteraction` lama yang bergantung pada listener DOM — digantikan Task 9)
- Test: `tests/layout-c/p2/seat-flow.test.ts`

**Interfaces:**
- Consumes: `SeatAnchorC` (Plan 1 Task 2), `STAND_STEP_OUT_DISTANCE` (`sofa.ts`, 0.6), `clampWalkBounds`.
- Produces:
```ts
export const SEAT_APPROACH_OFFSET_M = 0.55;
export const SEAT_TRIGGER_DISTANCE_M = 0.6;
export const SIT_TRANSITION_S = 0.35;
export const SEAT_FACING_CORRECTION_RAD: Readonly<Partial<Record<SeatNodeId, number>>> = { Seat_Lounge_04: Math.PI };
export function resolveSeatFacingYaw(seat: SeatAnchorC): number;          // yaw kamera (konvensi forward = (-sin, -cos)), dibungkus ke (-π, π]
export function computeSeatApproachPoint(seat: SeatAnchorC): { x: number; z: number }; // seat + forward * 0.55
export function computeSitCameraPose(seat: SeatAnchorC): { position: [number, number, number]; yaw: number }; // [seat.x, 1.18, seat.z]
export function computeSeatStandPose(seat: SeatAnchorC, walkBounds: WalkBounds | null): { position: [number, number, number]; yaw: number }; // seat + forward*0.6, y 1.6, clamp bounds
export function horizontalDistance(ax: number, az: number, bx: number, bz: number): number;
```
- `computeSitPose(seatPos, yaw)` (`sofa.ts`) sekarang mengembalikan `position: [x, SITTING_EYE_HEIGHT, z]` (tidak lagi `seatPos[1] + …`).

- [ ] **Step 1: Tulis test yang gagal** (seat dari data GLB nyata):
```ts
const lounge01: SeatAnchorC = { id: 'Seat_Lounge_01', position: [-18.7, 0.45, -13.9], nodeYaw: -Math.PI / 2 };
const lounge04: SeatAnchorC = { id: 'Seat_Lounge_04', position: [-16.1, 0.45, -17.92], nodeYaw: 0 };
it('lounge seats face the coffee table (+X for 01..03, +Z for 04)', () => {
  const a = computeSeatApproachPoint(lounge01);
  expect(a.x).toBeCloseTo(-18.15, 2); expect(a.z).toBeCloseTo(-13.9, 2);
  const b = computeSeatApproachPoint(lounge04);
  expect(b.x).toBeCloseTo(-16.1, 2); expect(b.z).toBeCloseTo(-17.37, 2);
});
it('approach point is within trigger distance', () => {
  const a = computeSeatApproachPoint(lounge01);
  expect(horizontalDistance(a.x, a.z, -18.7, -13.9)).toBeLessThanOrEqual(SEAT_TRIGGER_DISTANCE_M);
});
it('sit camera at absolute 1.18 m', () => {
  expect(computeSitCameraPose(lounge01).position).toEqual([-18.7, 1.18, -13.9]);
});
it('stand pose 0.6 m in front at 1.6 m', () => {
  const p = computeSeatStandPose(lounge01, null);
  expect(p.position[0]).toBeCloseTo(-18.1, 2); expect(p.position[1]).toBe(1.6);
});
it('facing yaw wraps into (-π, π]', () => {
  const y = resolveSeatFacingYaw({ ...lounge04, nodeYaw: Math.PI });
  expect(y).toBeGreaterThan(-Math.PI); expect(y).toBeLessThanOrEqual(Math.PI);
});
```
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** `seatFlow.ts`, ubah konstanta & `computeSitPose`, hapus `resolveSeatClickHit`, perbarui test lama.
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p2 tests/phase1 tests/phase3 tests/phase4 && npx tsc --noEmit` → PASS, 0 error (pemakai `resolveSeatClickHit` hanya `SofaInteraction.tsx`; bila `tsc` gagal di sana, ganti isi `SofaInteraction` sementara dengan `return null` — ditulis ulang di Task 9).
- [ ] **Step 5: Commit** — `git commit -m "feat(sit): seat geometry helpers, absolute 1.18 m seated eye height"`

---

### Task 5: Tween kamera paksa 0.35 s di `NonVrControls`

**Files:**
- Create: `src/lib/three/cameraTween.ts`
- Modify: `src/components/three/NonVrControls.tsx` (hanya jalur `forcedTarget`)
- Test: `tests/layout-c/p2/camera-tween.test.ts`

**Interfaces:**
- Produces:
```ts
export interface CameraTween { fromPos: THREE.Vector3; toPos: THREE.Vector3; fromYaw: number; toYaw: number | null; elapsed: number; duration: number }
export function smoothstep01(t: number): number;
export function sampleCameraTween(tw: CameraTween, outPos: THREE.Vector3): { yaw: number | null; done: boolean }; // yaw lewat jalur sudut terpendek
```
- `ForcedCameraTarget` mendapat field opsional `durationS?: number` (default `SIT_TRANSITION_S` = 0.35). `instant: true` tetap langsung.

- [ ] **Step 1: Tulis test yang gagal** — `smoothstep01(0)=0, (1)=1, (0.5)=0.5`, clamp di luar [0,1]; tween dari `(0,1.6,0)` ke `(1,1.18,0)` durasi 0.35: `elapsed=0.175` → y ≈ 1.39, `done=false`; `elapsed=0.35` → posisi = target, `done=true`; yaw dari `3.0` ke `-3.0` melewati ±π (nilai tengah |yaw| > 3.0).
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** + ganti lerp eksponensial `forcedTarget` di `NonVrControls` dengan `CameraTween` yang dimajukan di `useFrame`; selama tween aktif, input gerak diabaikan.
- [ ] **Step 4: Jalankan** test task + `tests/phase3 tests/phase4` + `tsc` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(nav): timed 0.35s camera tween for sit/stand transitions"`

---

### Task 6: `NonVrControls` — tap intent, WASD + bypass chat, joystick, auto-walk, kolisi

**Files:**
- Modify: `src/components/three/NonVrControls.tsx`
- Test: `tests/layout-c/p2/non-vr-controls.test.tsx`

**Interfaces:**
- Consumes: Task 1–3, 5; `useExhibitionStore.layoutRegistry` (Plan 1); `useLocomotionStore`, `useNoticeStore`.
- Produces (props baru):
```ts
export type InspectIntent = Extract<PointerIntent, { kind: 'booth' } | { kind: 'hero' }>;
export interface NonVrControlsProps {
  enabled: boolean;
  forcedTarget?: ForcedCameraTarget | null;
  onPoseChange?: (pose: CameraPose) => void;
  onMovementStateChange?: (isMoving: boolean) => void;
  onInspectIntent?: (intent: InspectIntent) => void; // dipakai Plan 4
}
```
**Perilaku per frame (`useFrame`)** — urutan prioritas:
1. Tween aktif → majukan tween, selesai.
2. `manual = keyboardAxes(keys)` digabung joystick (`forward = joystick.y`, `strafe = joystick.x`); `hasManual = |forward|+|strafe| > 0.05`.
3. Mode `SITTING` atau `SEAT_PENDING`: bila `hasManual` → `dispatch MANUAL_INPUT`; tidak ada translasi di frame ini.
4. `hasManual`: bila mode `AUTO_WALK`/`SEAT_APPROACH` → `dispatch MANUAL_INPUT`; langkah = `moveVectorFromAxes(...) * WALK_SPEED_MPS * dt` → `resolveCollisionMove` → terapkan.
5. Mode `AUTO_WALK`/`SEAT_APPROACH`: `stepToward` → `resolveCollisionMove` → terapkan; `arrived` → `ARRIVED`; macet (`updateStuckTracker`) → untuk `SEAT_APPROACH` dengan jarak ke kursi `<= SEAT_TRIGGER_DISTANCE_M` kirim `ARRIVED`, selain itu `BLOCKED` + `showNotice('Jalur terhalang, coba titik lain')`.
6. `camera.position.y = STANDING_EYE_HEIGHT` di luar tween/duduk; clamp `walkBounds` tetap.
7. `onMovementStateChange(true)` hanya bila perpindahan frame > 1e-4 m.

**Probe kolisi:** satu `Raycaster` scratch; untuk tiap `y` di `COLLISION_PROBE_HEIGHTS_M` → `raycaster.set(origin(x, y, z), dir)`, `raycaster.far = maxDistance`, `intersectObject(registry.colliderWall, false).length > 0`. Bila `layoutRegistry` null → probe selalu `false`.

**Keyboard:** `keydown/keyup` di `window` menyimpan `event.code` di `Set`, diabaikan bila `isTypingTarget(document.activeElement)` atau `isTypingTarget(event.target)`; `window blur` dan `focusin` pada elemen typing → `keys.clear()`.

**Pointer:** `pointerdown` mencatat `performance.now()` + posisi; drag > `TAP_MAX_MOVE_PX` memutar kamera (sensitivitas & pitch clamp yang ada); `pointerup` dengan `isTapGesture` → raycast `scene.children` → `resolvePointerIntent`:
- `floor` → `dispatch FLOOR_TAP`; `seat` → `requestSeatIntent(seatId)`; `booth`/`hero` → `onInspectIntent?.(intent)`; `none` → abaikan.

- [ ] **Step 1: Tulis test yang gagal** (mock fiber: `useFrame` menangkap callback ke `frameCb`; `useThree` → camera, `gl.domElement` canvas dengan `getBoundingClientRect`, scene berisi fixture Plan 1 dengan `Nav_Floor` berupa box datar di `y = 0` dan `Collider_Wall` berupa box `20 × 3 × 0.5` yang permukaan depannya di `z = -3` (pusat `z = -3.25`); kamera mulai di `(0, 1.6, 0)`, yaw 0):
  - `W moves forward at 2.8 m/s`: keydown `KeyW`, `frameCb(_, 0.1)` → `camera.position.z` ≈ `-0.28` dari awal (yaw 0).
  - `typing bypass`: fokus `<input>` di document, keydown `KeyW` → posisi tidak berubah.
  - `clears held keys on focusin/blur`: keydown `KeyW`, lalu `input.focus()` (event `focusin`) → frame berikutnya tidak bergerak; ulangi dengan `window.dispatchEvent(new Event('blur'))`.
  - `wall stops movement`: mulai `z = -2.5`, tahan W 1 s (10 frame 0.1) → `camera.position.z >= -3 + 0.35 - 1e-3` (tidak menembus).
  - `tap on floor starts AUTO_WALK`: pointerdown/up di tengah canvas dalam 50 ms, 0 px → `useLocomotionStore.getState().mode === 'AUTO_WALK'`.
  - `long press is not a tap`: `pointerup` 250 ms kemudian → mode tetap FREE.
  - `manual input interrupts auto-walk`: mode AUTO_WALK, keydown `KeyA` + satu frame → mode FREE.
  - `blocked auto-walk ends`: target di balik dinding, majukan frame total 1.0 s → mode FREE dan `useNoticeStore.getState().notice?.text === 'Jalur terhalang, coba titik lain'`.
  - `translation locked while sitting`: set mode SITTING (via dispatch SEAT_APPROACH→ARRIVED→SEAT_GRANTED), frame tanpa input → posisi x/z tetap; drag pointer 40 px → yaw berubah.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** sesuai perilaku di atas. Hapus `resolveWalkClickTarget`/`resolveHitNodeName` dari komponen ini (fungsi di `navigation.ts` boleh tetap ada untuk test lama).
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p2 tests/phase2 tests/phase3 && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(nav): WASD/joystick/tap-to-move with collider sliding and chat bypass"`

---

### Task 7: `FootprintMarker` (`footprint_marker.glb`)

**Files:**
- Create: `src/components/three/FootprintMarker.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (mount di dalam `<SceneLoader>`, di dalam `Suspense`)
- Test: `tests/layout-c/p2/footprint-marker.test.tsx`

**Interfaces:**
- Consumes: `FOOTPRINT_MARKER_URL` (Plan 1), `useLocomotionStore`, `isMarkerVisible`.
- Produces: `FootprintMarker(): JSX.Element` — `useGLTF(FOOTPRINT_MARKER_URL)`, satu clone di `useMemo`; group `name="Footprint_Marker_Root"` di `(target.x, 0, target.z)`; `visible = isMarkerVisible(state)`; semua mesh `raycast = () => {}` dan `userData.raycastIgnore = true`; `renderOrder = 1`. `useGLTF.preload(FOOTPRINT_MARKER_URL)` di level modul.

- [ ] **Step 1: Tulis test yang gagal** — fixture GLTF: group berisi mesh `OBJ_Footprint_Marker` di `y=0.015`. `dispatch FLOOR_TAP(2, -5)` → root `position` = `(2, 0, -5)`, `visible === true`; `dispatch ARRIVED` → `visible === false`; mesh `userData.raycastIgnore === true`; menjalankan `raycaster.intersectObject(root, true)` dari atas → `[]`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** (subscribe store dengan selector; tidak re-render per frame).
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Verifikasi visual** — `/exhibition`, tap lantai kayu Lobby: marker teal + jejak sepatu tampil bersih tanpa kedip z-fighting, hilang saat tiba; ulangi di atas karpet Lounge.
- [ ] **Step 6: Commit** — `git commit -m "feat(nav): footprint marker for click-to-move"`

---

### Task 8: `VirtualJoystick` mobile (HUD kiri bawah)

**Files:**
- Create: `src/components/exhibition/VirtualJoystick.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (render saat non-VR, tur siap, tidak ada modal)
- Test: `tests/layout-c/p2/virtual-joystick.test.tsx`

**Interfaces:**
- Produces:
```ts
export const JOYSTICK_RADIUS_PX = 48;
export function joystickVectorFromDrag(dxPx: number, dyPx: number, radiusPx?: number): { x: number; y: number }; // y positif = maju (drag ke atas); panjang <= 1
export function VirtualJoystick(): JSX.Element | null; // hanya bila matchMedia('(pointer: coarse)').matches
```
- Pointer events pada base `aria-label="Joystick gerak"` (`touch-action: none`, `setPointerCapture`); `pointermove` → `setJoystick`; `pointerup/cancel` → `setJoystick(0, 0)`. Posisi: `fixed left-4 bottom-24` (di atas `ChatHud2D`; cek tumpang tindih di Step 5).

- [ ] **Step 1: Tulis test yang gagal** — `joystickVectorFromDrag(0, -48)` → `{x: 0, y: 1}`; `(96, 0)` → `{x: 1, y: 0}` (clamp); `(0, 0)` → `{0, 0}`; render dengan `matchMedia` coarse → elemen ada; drag lalu `pointerup` → store `joystick` kembali `{0,0}`; `matchMedia` fine → `null`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Verifikasi mobile** — Chrome DevTools device mode (Pixel 7): joystick tampil kiri bawah, tidak menutupi tombol chat; dorong ke atas → berjalan maju; drag kamera di area kanan tetap memutar pandangan.
- [ ] **Step 6: Commit** — `git commit -m "feat(nav): mobile virtual joystick"`

---

### Task 9: `SofaInteraction` — seat flow Opsi A, pick volume, `SeatPort` lokal, wiring HUD & toast

**Files:**
- Create: `src/lib/three/seatPort.ts`
- Modify (tulis ulang): `src/components/three/SofaInteraction.tsx`
- Create: `src/components/exhibition/NoticeToast.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (hapus `handleSit`/`handleStandFromFloor`/`handleStandUpButton` lama; tombol "Berdiri" di `ChatHud2D` → `dispatch({ type: 'STAND_UP' })`; render `<NoticeToast />`)
- Test: `tests/layout-c/p2/sofa-interaction.test.tsx`

**Interfaces:**
- Consumes: Task 2, 4, 5; `layoutRegistry.seats` (Plan 1).
- Produces (`seatPort.ts`):
```ts
export type SeatRequestOutcome = 'SEAT_GRANTED' | 'SEAT_DENIED';
export interface SeatPort {
  isOccupiedByOther(seatId: SeatNodeId): boolean;
  request(seatId: SeatNodeId): Promise<SeatRequestOutcome>;
  release(seatId: SeatNodeId): void;
}
export function occupiedSeatIdsFromRemotes(remotePlayers: Record<string, RemotePlayerRecord>): Set<SeatNodeId>; // state 'sitting' & seatId valid
export function createLocalSeatPort(): SeatPort; // occupied dari multiplayerStore; request → GRANTED bila kosong lalu setLocalState('sitting', seatId); release → setLocalState('idle', null)
```
- Produces (`SofaInteraction`):
```ts
export interface CameraTransitionRequest { position: [number, number, number]; yaw?: number; durationS: number }
export interface SofaInteractionProps {
  seatPort: SeatPort;
  onCameraTransition: (req: CameraTransitionRequest) => void;
}
```
**Perilaku:**
- Render 1 pick volume per kursi di registry: `mesh name="SeatPick_<id>"` posisi `[seat.x, 0.45, seat.z]`, `cylinderGeometry args={[0.42, 0.42, 0.9, 12]}`, `userData={{ interactable: 'seat', seatId: id, gazeTargetId: id }}`, material tak terlihat sesuai `makeInvisibleRaycastable` (Plan 1 Task 3).
- `seatIntent` baru (token berubah): jika `seatPort.isOccupiedByOther` → `showNotice('Kursi sudah ditempati pengunjung lain')`. Jika sedang `SITTING` di kursi lain → jalankan efek berdiri (di bawah) dulu. Lalu `dispatch SEAT_APPROACH` dengan `computeSeatApproachPoint`.
- Masuk `SEAT_PENDING(seatId)` → `await seatPort.request(seatId)`; ketika selesai: jika mode masih `SEAT_PENDING` dengan seat sama → GRANTED: `dispatch SEAT_GRANTED` + `onCameraTransition({ ...computeSitCameraPose(seat), durationS: SIT_TRANSITION_S })`; DENIED: `dispatch SEAT_DENIED` + `showNotice('Kursi baru saja ditempati pengunjung lain')`. Jika mode sudah berubah dan hasilnya GRANTED → `seatPort.release(seatId)` (late grant).
- Transisi `SITTING → FREE` (sebab apa pun) → `seatPort.release(prevSeatId)` + `onCameraTransition({ ...computeSeatStandPose(seat, walkBounds), durationS: SIT_TRANSITION_S })`. Bila sebabnya `MANUAL_INPUT`, `yaw` tidak dikirim (pengguna tetap memandang arah yang sama).
- Tidak ada listener DOM.
- `ExhibitionExperience` membuat port: `const seatPort = useMemo(createLocalSeatPort, [])` (Plan 3 menggantinya) dan `onCameraTransition` → `setForcedCameraTarget({ position, yaw, durationS, token: ++ref })`.
- `NoticeToast`: tampilkan `notice.text` (`role="status"`, `aria-live="polite"`), hilang otomatis 3000 ms via `clearNotice(id)`.

- [ ] **Step 1: Tulis test yang gagal** (fake `SeatPort` dengan promise yang dikendalikan test; registry dari fixture Plan 1):
  - `renders 10 seat pick volumes`: 10 elemen `mesh` bernama `SeatPick_*`.
  - `occupied seat shows toast`: `isOccupiedByOther → true`, `requestSeatIntent('Seat_Lounge_01')` → notice teks cache; mode tetap FREE; `request` tidak dipanggil.
  - `free seat starts approach`: → mode `SEAT_APPROACH`, target ≈ `(-18.15, -13.9)`.
  - `grant seats the visitor`: dispatch `ARRIVED` → `request('Seat_Lounge_01')` dipanggil 1×; resolve GRANTED → mode SITTING; `onCameraTransition` dipanggil dengan `position [-18.7, 1.18, -13.9]`, `durationS 0.35`.
  - `denied returns to FREE with toast`: resolve DENIED → mode FREE; notice `'Kursi baru saja ditempati pengunjung lain'`.
  - `late grant is released`: ARRIVED → `dispatch MANUAL_INPUT` → resolve GRANTED → `release('Seat_Lounge_01')` dipanggil; mode FREE; `onCameraTransition` tidak dipanggil dengan y 1.18.
  - `standing up releases and steps out`: dari SITTING, `dispatch STAND_UP` → `release` 1× + `onCameraTransition` dengan `position[1] === 1.6`.
  - `switching seats releases old seat`: SITTING di Lounge_01, `requestSeatIntent('Seat_Lounge_02')` → `release('Seat_Lounge_01')` sebelum mode menjadi `SEAT_APPROACH`.
  - `createLocalSeatPort`: remote player `{state:'sitting', seatId:'Seat_Courtyard_03'}` → `isOccupiedByOther('Seat_Courtyard_03') === true`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** — subscribe `useLocomotionStore.subscribe` (bandingkan state sebelumnya untuk mendeteksi transisi); simpan `prevSeatId` di ref.
- [ ] **Step 4: Jalankan** `npx vitest run && npx tsc --noEmit` → semua PASS.
- [ ] **Step 5: Verifikasi manual alur Opsi A + kalibrasi arah kursi** — `npm run dev`, `/exhibition`:
  1. Dari pintu Lounge klik `Seat_Lounge_02` → marker muncul di depan kursi, berjalan, kamera turun halus ke 1.18 m menghadap meja bundar. Ulangi untuk Lounge_01, 03, 04 — **keempatnya harus menghadap meja**. Jika ada yang membelakangi, tambahkan `Math.PI` untuknya di `SEAT_FACING_CORRECTION_RAD` dan perbarui test Task 4.
  2. Courtyard: klik `Seat_Courtyard_01..06` — arah hadap harus konsisten (keluar dari bak pohon, sesuai bangku melingkar). Jika semua berlawanan, koreksi keenamnya dengan `Math.PI`.
  3. Saat duduk: drag melihat sekeliling bebas; W → berdiri 0.6 m di depan kursi (y 1.6) dan langsung berjalan; tombol "Berdiri" di HUD dan tap lantai → berdiri tanpa tersangkut collider sofa.
  4. Tekan W saat berjalan menuju kursi → marker hilang, tidak duduk.
- [ ] **Step 6: Commit** — `git commit -m "feat(sit): option A remote seat flow with seat port, pick volumes and toasts"`
