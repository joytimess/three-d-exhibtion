# Plan 05 — Kompatibilitas Cardboard VR Gaze & QA Verification — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Di mode Cardboard VR, menatap kursi/tombol Berdiri/karya/Hero memakai alur yang sama dengan non-VR (kunci kursi atomik, toast terbaca di world-space), lalu seluruh checklist QA PRD §7 diverifikasi dengan bukti terukur (FPS, 0 node null, stress 20 avatar).

**Architecture:** VR tidak berjalan otomatis; `SofaInteraction` mendapat `approachMode: 'teleport'` yang melompati fase berjalan (langsung `SEAT_PENDING`), dan transisi kamera di-route ke `vrStore.requestVrTeleport`. Notice dari `useNoticeStore` (Plan 2) dirender juga sebagai panel world-space di `VrWorldPanels`. Stress test memakai bot lokal (`?bots=19`, dev-only) yang menyuntik pose ke `multiplayerStore` lewat jalur yang sama dengan pemain remote.

**Tech Stack:** R3F, drei `Text`, `VrStereoRenderer`/`GazeReticle`/`gazeEngine` yang ada, zustand, vitest, Chrome DevTools (remote debugging Android).

**Spec:** PRD FR-03.1/4 (gaze & panel VR), FR-05.4 (gaze inspeksi), NFR-01..04, §7 checklist QA

## Global Constraints

- Gaze memakai `GAZE_FUSE_SECONDS` yang ada; tidak ada mekanisme trigger baru.
- Duduk VR: kamera `y = 1.18 m` di koordinat kursi; berdiri `y = 1.60 m` 0.6 m di depan kursi (fungsi Plan 2).
- Kunci kursi VR memakai `SeatPort` yang sama (Plan 3) — tidak ada jalur duduk yang melewati `request()`.
- Target performa: `>= 60 FPS` desktop, `>= 30 FPS` mobile, dengan 20 avatar (1 lokal + 19 remote/bot).
- Budget core assets `<= 6.5 MB` (museum + 3 avatar + footprint + 3 PNG kiosk).
- Bot swarm tidak pernah aktif di build produksi.
- Setiap task: `npx tsc --noEmit` 0 error sebelum commit.

## Review Focus

1. **Gaze ke kursi saat sudah duduk di kursi lain (VR)** → kursi lama dilepas sebelum request baru; tidak pernah memegang dua kursi. Test: Task 1 `teleport mode switches seats`.
2. **Mode berganti non-VR ↔ VR saat `AUTO_WALK`/`SEAT_APPROACH`** → locomotion di-reset ke `FREE`, marker hilang, tidak macet di `SEAT_PENDING`. Test: Task 1 `mode switch resets locomotion`.
3. **Toast DOM tidak terlihat di stereo** → notice juga tampil sebagai panel world-space dan hilang bersama notice. Test: Task 2.
4. **Bot swarm aktif di produksi** → tidak mungkin; `NODE_ENV === 'production'` selalu menolak. Test: Task 3 `never in production`.
5. **Bot menghabiskan kursi** sehingga penguji tidak bisa menguji duduk → bot duduk maksimal 4 kursi dan tidak pernah di `Seat_Lounge_01`. Test: Task 3 `bots leave seats free`.

---

### Task 1: Alur kursi & Hero lewat gaze (teleport mode)

**Files:**
- Modify: `src/components/three/SofaInteraction.tsx` (prop `approachMode`)
- Modify: `src/components/three/VrWorldPanels.tsx` (`parseVrGazeTarget`: `'Hero_Joseph_Plateau_Collider'` → `{ type: 'hero' }`; tambah varian ke `VrGazeAction`)
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (`handleVrGazeTrigger`: `seat` → `requestSeatIntent`; `stand` → `dispatch STAND_UP`; `waypoint` saat duduk → `STAND_UP` lalu teleport; `hero` → `routeInspectIntent({kind:'hero'})`; `onCameraTransition` VR → `useVrStore.getState().requestVrTeleport(position, yaw)`; reset locomotion saat `vrMode` berubah)
- Test: `tests/layout-c/p5/vr-seat-flow.test.tsx`

**Interfaces:**
- Consumes: `SofaInteractionProps`, `SeatPort` (Plan 2/3), `routeInspectIntent` (Plan 4), `requestVrTeleport(position, yaw?)` (`vrStore`, ada).
- Produces: `SofaInteractionProps.approachMode?: 'walk' | 'teleport'` (default `'walk'`). Pada `'teleport'`, intent kursi kosong → `dispatch SEAT_APPROACH` lalu langsung `dispatch ARRIVED` (masuk `SEAT_PENDING`), sisa alur identik.
- `parseVrGazeTarget('Hero_Joseph_Plateau_Collider')` → `{ type: 'hero' }`. Pick volume kursi sudah membawa `userData.gazeTargetId = seatId` (Plan 2 Task 9) sehingga `gazeEngine` mengklasifikasikannya sebagai `seat` lewat aturan explicit-id.

- [ ] **Step 1: Tulis test yang gagal**
  - `teleport mode requests seat without walking`: `approachMode='teleport'`, `requestSeatIntent('Seat_Courtyard_03')` → `seatPort.request` dipanggil tanpa frame apa pun; GRANTED → `onCameraTransition` dengan `position[1] === 1.18`.
  - `teleport mode switches seats`: SITTING di Courtyard_03, intent Courtyard_04 → `release('Seat_Courtyard_03')` dipanggil sebelum `request('Seat_Courtyard_04')`.
  - `teleport occupied shows notice`: occupied → notice `'Kursi sudah ditempati pengunjung lain'`, `request` tidak dipanggil.
  - `parses hero gaze`: `parseVrGazeTarget('Hero_Joseph_Plateau_Collider')` → `{ type: 'hero' }`; `parseVrGazeTarget('Seat_Lounge_02')` → `{ type: 'seat', id: 'Seat_Lounge_02' }` (tidak berubah).
  - `gaze engine classifies pick volume`: mesh `userData.gazeTargetId='Seat_Lounge_02'` → `findClosestGazeHit` menghasilkan targetId `'Seat_Lounge_02'`.
  - `mode switch resets locomotion`: ekstrak `useResetLocomotionOnModeChange(mode)` (hook di `src/stores/locomotionStore.ts`); render dengan mode `'non-vr'`, dispatch `FLOOR_TAP`, rerender `'vr'` → mode `FREE`, `target === null`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** Hapus pemanggilan `computeSitPose`/`client.updatePresenceState('sitting', …)` langsung di `handleVrGazeTrigger` — status duduk hanya diset oleh `SeatPort` saat GRANTED.
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p5 tests/phase4 && npx tsc --noEmit` → PASS (perbarui `tests/phase4/vr-interactions.test.ts` bila mematok duduk langsung tanpa port).
- [ ] **Step 5: Verifikasi VR** — ponsel Android + Chrome (`chrome://inspect` remote debugging), `/exhibition` mode VR: tatap `Seat_Lounge_03` hingga fuse → pandangan berpindah ke posisi duduk 1.18 m menghadap meja; panel tombol "Berdiri" world-space muncul; tatap tombol → berdiri 1.60 m di depan sofa; tatap patung Joseph Plateau → modal inspeksi Hero.
- [ ] **Step 6: Commit** — `git commit -m "feat(vr): gaze seats, stand and hero through shared seat flow"`

---

### Task 2: Panel notice world-space di `VrWorldPanels`

**Files:**
- Modify: `src/components/three/VrWorldPanels.tsx`
- Test: `tests/layout-c/p5/vr-notice-panel.test.tsx`

**Interfaces:**
- Consumes: `useNoticeStore` (Plan 2 Task 2), `useVrStore` mode.
- Produces: `export function VrNoticePanel(): JSX.Element | null` — hanya saat mode VR dan `notice !== null`; grup `name="VrNotice_Panel"` mengikuti kamera di jarak `PANEL_DISTANCE_METERS` (konstanta yang ada) dan `y` offset `+0.35 m`; `Text` berisi `notice.text`; mesh tidak bisa di-gaze (`userData.raycastIgnore = true`, `raycast` no-op).

- [ ] **Step 1: Tulis test yang gagal** — mode VR + `showNotice('Kursi baru saja ditempati pengunjung lain')` → elemen `text` berisi teks tersebut; `clearNotice(id)` → tidak dirender; mode non-VR → tidak dirender; grup memiliki `userData.raycastIgnore === true`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** `NoticeToast` DOM tetap menjadi pemilik timer 3000 ms (`clearNotice`); panel VR hanya membaca state.
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(vr): world-space notice panel for seat toasts"`

---

### Task 3: Bot swarm dev-only untuk stress test 20 avatar (`?bots=19`)

**Files:**
- Create: `src/lib/multiplayer/botSwarm.ts`
- Create: `src/components/exhibition/BotSwarmDriver.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (render `<BotSwarmDriver />`)
- Test: `tests/layout-c/p5/bot-swarm.test.ts`

**Interfaces:**
- Consumes: `PlayerPosePayload`, `BROADCAST_INTERVAL_MS`, `upsertRemotePose`, `removeRemotePlayer` (`multiplayerStore`), `WalkBounds`, `SEAT_NODE_IDS`, `layoutRegistry.seats`.
- Produces:
```ts
export const BOT_MAX = 19;
export const BOT_MAX_SITTING = 4;
export function parseBotCount(search: string, nodeEnv: string | undefined): number; // 0 bila produksi/tanpa query/invalid; clamp 1..19
export interface BotSwarm { tick(nowMs: number, dtSeconds: number): PlayerPosePayload[]; ids: readonly string[] }
export function createBotSwarm(count: number, bounds: WalkBounds, seats: Readonly<Record<SeatNodeId, SeatAnchorC>>, rng?: () => number): BotSwarm;
// id 'bot-01'..; nickname 'Bot 01'..; avatarPreset bergilir terracotta/sage/charcoal;
// bot berjalan 2.8 m/s ke titik acak dalam bounds (state 'walking'), diam 1–3 s ('idle');
// maksimal BOT_MAX_SITTING bot duduk sekaligus, tidak pernah di 'Seat_Lounge_01' (disisakan untuk penguji)
```
- `BotSwarmDriver(): null` — aktif bila `parseBotCount(location.search, process.env.NODE_ENV) > 0` dan registry siap; tiap `BROADCAST_INTERVAL_MS` memanggil `upsertRemotePose` untuk tiap pose; unmount → `removeRemotePlayer` semua id bot.

- [ ] **Step 1: Tulis test yang gagal**
  - `never in production`: `parseBotCount('?bots=19', 'production') === 0`.
  - `parses and clamps`: `('?bots=19','development')` → 19; `('?bots=50','development')` → 19; `('?bots=abc','development')` → 0; `('','development')` → 0.
  - `bots stay in bounds`: rng deterministik (`mulberry32(1)` didefinisikan di test), 19 bot, 600 tick @ 0.1 s → semua `x`, `z` dalam bounds.
  - `bots leave seats free`: selama 600 tick, jumlah bot `state==='sitting'` ≤ 4 dan tidak ada `seatId === 'Seat_Lounge_01'`; setiap `seatId` milik paling banyak satu bot.
  - `distinct presets`: ketiga preset muncul.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "test(perf): dev-only bot swarm for 20-avatar stress testing"`

---

### Task 4: Test budget aset & checklist QA rilis

**Files:**
- Create: `tests/layout-c/p5/asset-budget.test.ts`
- Create: `docs/qa/layout-c-release-checklist.md`

**Interfaces:**
- Consumes: `readGlbJson` & `LAYOUT_C_REQUIRED_NODE_NAMES` (Plan 1), URL konstanta aset.

- [ ] **Step 1: Tulis test yang gagal** — `core assets within 6.5 MB`: jumlah `fs.statSync().size` dari `museum_layout_c.glb`, 3 avatar, `footprint_marker.glb`, 3 PNG kiosk `<= 6.5 * 1024 * 1024`; `no hero GLB referenced by museum scene`: baca semua file `src/components/three/*.tsx` kecuali `Inspect3DCanvas.tsx` → tidak ada `HERO_MODEL_URL`/`hero_joseph_plateau`.
- [ ] **Step 2: Jalankan** — `npx vitest run tests/layout-c/p5/asset-budget.test.ts`. Test ini diharapkan langsung PASS bila Plan 1–4 benar (ini guard regresi); jika FAIL, perbaiki penyebabnya, bukan test-nya.
- [ ] **Step 3: Tulis `docs/qa/layout-c-release-checklist.md`** — tabel dengan kolom `Item PRD §7 | Bukti otomatis (file test) | Prosedur manual | Hasil | Tanggal/Perangkat`, satu baris per butir di bawah. Isi kolom bukti otomatis:
  - Node kontrak → `tests/layout-c/p1/glb-contract.test.ts`, `layout-registry.test.ts`; manual: `?diag=1` → `contractMissing = []`.
  - Lighting & skybox → `hybrid-lighting.test.tsx`, `no-realtime-lights.test.ts`, `clear-day-sky.test.ts`; manual: Courtyard (oculus), Lounge, Hall Utama, lantai tidak silau.
  - Navigasi hybrid → `p2/locomotion.test.ts`, `non-vr-controls.test.tsx`, `virtual-joystick.test.tsx`, `footprint-marker.test.tsx`; manual: WASD, joystick (perangkat sentuh), tap-to-move tertahan dinding/pedestal/pot, marker tanpa z-fighting di lantai kayu & karpet.
  - Duduk Opsi A & race → `p2/sofa-interaction.test.tsx`, `p3/seat-locks-sql.test.ts`, `seat-lock-client.test.ts`; manual: prosedur dua klien Plan 3 Task 4 Step 5.
  - Sosial & chat → `non-vr-controls.test.tsx` (`typing bypass`), `p3/remote-avatar-placement.test.ts`; manual: ketik "wasd" di chat → tidak bergerak; nametag/bubble turun saat duduk.
  - Booth & kiosk → `p4/*`; manual: karya rapi di pedestal `y = 1.00`, kedip 700 ms, `textures` stabil 30 s.
  - VR → `p5/vr-seat-flow.test.tsx`, `vr-notice-panel.test.tsx`; manual: Plan 5 Task 1 Step 5.
  - Performa 20 avatar → `p5/bot-swarm.test.ts`; manual: Step 4 di bawah.
- [ ] **Step 4: Jalankan pengukuran & isi kolom Hasil**
  1. `npm run build && npm run start` (build produksi; bot swarm nonaktif) → buka `/exhibition?diag=1` di desktop, jelajahi 60 s, catat `fps` min/rata-rata (target ≥ 60).
  2. `npm run dev` → `/exhibition?diag=1&bots=19` desktop, 60 s di Hall Utama & Courtyard: catat `fps` (≥ 60), `remoteAvatars === 19`, `drawCalls`.
  3. Ulangi langkah 2 di ponsel Android mid-range via `chrome://inspect` (`__EXHIBITION_DIAG__.fps` ≥ 30).
  4. Diam 60 s di depan kiosk → `textures` & `geometries` tidak naik; pindah route ke `/` dan kembali ke `/exhibition` 3× → `textures` kembali ke baseline ±3 (tidak ada leak).
  5. Kamera rendah di Lobby: marker jejak & lantai tidak berkedip (z-fighting) saat bergerak.
- [ ] **Step 5: Verifikasi akhir**
Run: `npx tsc --noEmit && npx vitest run && npm run lint && npm run build`
Expected: 0 error TypeScript; semua test PASS (baseline 438 + test baru); lint bersih; build sukses.
- [ ] **Step 6: Commit** — `git commit -m "docs(qa): layout C release checklist with measured results"`
