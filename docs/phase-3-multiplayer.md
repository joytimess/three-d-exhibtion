# Phase 3 — Multiplayer Realtime, Avatar Low-Poly, Sofa & Bubble Chat 3D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Wajib baca [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md) sebelum mulai.

**Goal:** Menghadirkan interaksi sosial multiplayer *real-time* (`FR-009`, `FR-010`, `FR-013`) berbasis Supabase Realtime (Broadcast $10\text{–}15\text{ Hz}$ + `lerp`, Presence join/leave, room sharding 20–30 pemain, proximity culling $d \le 2$), avatar *low-poly* (`idle`/`walking`/`sitting`), interaksi duduk di sofa (`Seat_XX`, $y = 1.15\text{ m}$), serta Bubble Chat 3D Billboard Sprite (`CanvasTexture`, 5–7 detik lalu `dispose()`) dan Chat Log 2D.

**Architecture:** Seluruh aturan protokol jaringan (sharding kapasitas 20–30 pemain, throttle 10–15 Hz, sanitasi XSS, cooldown 1.5–2 detik, exponential backoff reconnect) diisolasi di `src/lib/multiplayer/` sehingga dapat diuji deterministik. Layer 3D (`LowPolyAvatar`, `ChatBubble3D`, `SofaInteraction`) membaca target pose dari `multiplayerStore` via transient ref di dalam `useFrame` (tanpa React re-render 60x/detik) dan secara ketat menjalankan `dispose()` untuk `CanvasTexture` bubble chat.

**Tech Stack:** Supabase Realtime (Broadcast & Presence), Three.js (`THREE.CanvasTexture`, `THREE.Sprite`), React Three Fiber, Zustand, TypeScript, Tailwind CSS, Vitest.

**Spec:** [prd_web_3d_metaverse_exhibition.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/prd_web_3d_metaverse_exhibition.md) (§7 `FR-009`, `FR-010`, `FR-013`, §8 `NFR-001`, `NFR-004`–`NFR-006`, §10, §11, §12 Fase 3) & [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md).

## Global Constraints

- Broadcast update posisi maksimal $10\text{–}15\text{ Hz}$ (`BROADCAST_INTERVAL_MS = 80` ms $\approx 12.5\text{ Hz}$) dan dihaluskan menggunakan `lerp` berbasis *delta time* (`FR-009`).
- Room sharding otomatis per 20–30 pemain (`ROOM_MAX_PLAYERS = 25`); hanya avatar pada jarak segmen $d \le 2$ dari kamera yang dirender (`FR-009`, `NFR-006`).
- Presence `leave` event wajib menghapus avatar pemain yang keluar/tutup tab tanpa menyisakan "avatar hantu"; koneksi putus melakukan *auto-reconnect* dengan *exponential backoff* (`FR-009`, §10).
- Interaksi sofa (`Seat_XX`): duduk memindahkan kamera ke titik kursi pada tinggi mata $y = 1.15\text{ m}$ dengan state multiplayer `'sitting'`; berdiri mengembalikan $y = 1.6\text{ m}$ dan state `'idle'` (`FR-013`).
- Bubble Chat 3D: maks 100 karakter, cooldown $1.5\text{–}2\text{ detik}$ (`1800ms`), sanitasi XSS, maks 1 balon aktif per avatar, tampil $5\text{–}7\text{ detik}$ (`6000ms`), dirender sebagai `THREE.Sprite` Billboard (`CanvasTexture`) agar terbaca stereo VR, lalu wajib memanggil `texture.dispose()` dan `material.dispose()` (`FR-010`, `NFR-004`, `NFR-005`).

## Review Focus

- **Spam & payload XSS lewat Broadcast chat langsung:** Klien jahat dapat mengirim pesan > 100 karakter, tag `<script>`, atau spam cepat langsung ke channel Realtime — baik pengirim **maupun** penerima wajib memotong 100 karakter, mensanitasi teks, dan menerapkan cooldown per `senderId` (diuji pada Task 1).
- **Avatar hantu setelah tab ditutup mendadak / jaringan putus:** Ketika Presence menerima event `leave` atau saat reconnect, state `remotePlayers` harus disinkronisasi ulang dari `presenceState()` dan men-`dispose()` tekstur bubble milik pemain yang hilang (diuji pada Task 2 & Task 5).
- **Kebocoran VRAM dari `CanvasTexture` saat percakapan ramai:** Pesan baru yang menimpa pesan lama pada avatar yang sama sebelum timer 6 detik habis wajib langsung memanggil `dispose()` pada tekstur lama sebelum memasang tekstur baru (diuji pada Task 5).
- **Room penuh (> 25 pemain) pada room pertama:** Algoritma sharding harus otomatis mengarahkan pemain baru ke `exhibition-room-2` (dan seterusnya) tanpa membuat room penuh melebihi batas 30 (diuji pada Task 1).
- **Walkaround sambil duduk di sofa:** Saat pemain dalam state `'sitting'` di `Seat_XX`, menoleh 360° dan mengirim chat tetap berfungsi, sementara klik `Nav_Floor` atau tombol "Berdiri" harus secara atomik mengubah state ke `'idle'` dan mengembalikan tinggi mata ke $1.6\text{ m}$ (diuji pada Task 4).

---

## File Structure

| File | Aksi | Tanggung Jawab |
| :--- | :--- | :--- |
| `src/lib/multiplayer/protocol.ts` | Create | Konstanta & pure functions protokol: sharding room (`20–30`), throttle `10–15 Hz`, sanitasi XSS + potong 100 karakter, cooldown `1800ms`, proximity culling $d \le 2$, dan kalkulasi exponential backoff. |
| `src/stores/multiplayerStore.ts` | Create | Zustand store untuk `roomId`, `connectionStatus`, `localPlayer`, `remotePlayers`, active bubble per player, dan `chatLog` 2D (ring buffer 50 pesan). |
| `src/lib/multiplayer/realtimeClient.ts` | Create | Adapter Supabase Realtime Channel: Presence join/leave/sync, Broadcast pose & chat ter-throttle, serta auto-reconnect dengan exponential backoff. |
| `src/lib/three/bubbleTexture.ts` | Create | Renderer offscreen `<canvas>` $\rightarrow$ `THREE.CanvasTexture` untuk Bubble Chat 3D (word-wrap, sanitized text only) + helper `disposeBubbleResources`. |
| `src/components/three/LowPolyAvatar.tsx` | Create | Avatar *low-poly* hemat draw call dengan animasi prosedural `idle`/`walking`/`sitting`, `lerp` halus di `useFrame`, dan culling $d \le 2$ segmen. |
| `src/components/three/ChatBubble3D.tsx` | Create | `THREE.Sprite` 3D Billboard di atas kepala avatar dengan TTL 6 detik dan mandatory GPU `dispose()` saat expired/replaced/unmount. |
| `src/components/three/SofaInteraction.tsx` | Create | Handler klik `Seat_XX` untuk duduk ($y = 1.15\text{ m}$, state `'sitting'`) dan berdiri ($y = 1.6\text{ m}$, state `'idle'`). |
| `src/components/exhibition/ChatHud2D.tsx` | Create | HUD Non-VR: input chat (counter 100 char + cooldown), Chat Log 2D, indikator jumlah pemain/room, dan tombol "Berdiri" saat duduk. |
| `src/app/exhibition/page.tsx`, `src/components/three/NonVrControls.tsx` | Modify | Integrasikan `realtimeClient`, render `LowPolyAvatar` + `SofaInteraction` + `ChatHud2D`, dan kirim pose kamera ke Broadcast. |
| `tests/phase3/*.test.ts(x)` | Create | Suite tes unit & komponen untuk seluruh modul Fase 3. |

---

## Tasks

### Task 1: Protokol Multiplayer, Room Sharding, Sanitasi Chat & Cooldown

**Files:**
- Create: `src/lib/multiplayer/protocol.ts`
- Test: `tests/phase3/protocol.test.ts`

**Interfaces:**
- Consumes: `src/lib/three/layout.ts` (`getCameraSegmentIndex`).
- Produces:
  - `export type AvatarState = 'idle' | 'walking' | 'sitting';`
  - `export interface PlayerPosePayload { id: string; nickname: string; avatarPreset: string; x: number; y: number; z: number; yaw: number; state: AvatarState; seatId?: string | null; sentAt: number; }`
  - `export interface ChatMessagePayload { id: string; senderId: string; senderName: string; text: string; sentAt: number; }`
  - Konstanta: `ROOM_MAX_PLAYERS = 25`, `BROADCAST_INTERVAL_MS = 80`, `CHAT_MAX_LENGTH = 100`, `CHAT_COOLDOWN_MS = 1800`, `BUBBLE_TTL_MS = 6000`, `AVATAR_CULL_MAX_DISTANCE = 2`.
  - `export function selectShardRoom(roomCounts: Record<string, number>, maxPlayers?: number): string`
  - `export function shouldBroadcastPose(lastSentAt: number, now: number): boolean`
  - `export function sanitizeChatText(raw: string): string`
  - `export function canSendChat(lastSentAt: number | null, now: number): boolean`
  - `export function isAvatarWithinProximity(avatarZ: number, cameraSegment: number, segmentCount: number): boolean`
  - `export function computeReconnectDelayMs(attempt: number): number`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase3/protocol.test.ts`:
  - `selectShardRoom({ 'exhibition-room-1': 25, 'exhibition-room-2': 12 }, 25)` $\rightarrow$ `'exhibition-room-2'`; jika semua penuh (`25`), mengembalikan `'exhibition-room-3'` (Review Focus #4).
  - `shouldBroadcastPose(1000, 1050) === false`, `shouldBroadcastPose(1000, 1080) === true` (memastikan laju $\le 12.5\text{ Hz}$, dalam rentang $10\text{–}15\text{ Hz}$).
  - `sanitizeChatText('<img src=x onerror=alert(1)>Halo dunia!')` membuang tag HTML berbahaya dan memotong teks panjang ke maksimal 100 karakter (Review Focus #1).
  - `canSendChat(1000, 2500) === false`, `canSendChat(1000, 2800) === true`.
  - `isAvatarWithinProximity(-25, 0, 5) === true` ($s_{\text{avatar}}=2$, $d=2$), `isAvatarWithinProximity(-37, 0, 5) === false` ($s_{\text{avatar}}=3$, $d=3$).
  - `computeReconnectDelayMs`: `attempt 0 -> 1000`, `1 -> 2000`, `2 -> 4000`, `10 -> 16000` (capped).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase3/protocol.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/multiplayer/protocol.ts`**

  Implementasikan seluruh konstanta, tipe payload, sanitasi teks murni (strip control chars & HTML tags + trim + slice 100), room shard selector, proximity check, dan backoff helper.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase3/protocol.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/multiplayer/protocol.ts tests/phase3/protocol.test.ts
  git commit -m "feat(phase-3): add multiplayer protocol, room sharding, chat sanitization, and proximity helpers"
  ```

---

### Task 2: Multiplayer Store & Supabase Realtime Client (Broadcast, Presence & Backoff Reconnect)

**Files:**
- Create: `src/stores/multiplayerStore.ts`
- Create: `src/lib/multiplayer/realtimeClient.ts`
- Test: `tests/phase3/realtime-client.test.ts`

**Interfaces:**
- Consumes: `src/lib/multiplayer/protocol.ts`, `src/lib/supabase/client.ts`.
- Produces:
  - `src/stores/multiplayerStore.ts`:
    - `export interface RemotePlayerRecord { pose: PlayerPosePayload; activeBubble: { id: string; text: string; expiresAt: number } | null; lastChatAt: number | null; }`
    - `export const useMultiplayerStore` dengan `roomId`, `connectionStatus` (`'disconnected' | 'connecting' | 'connected' | 'reconnecting'`), `localPlayer`, `remotePlayers: Record<string, RemotePlayerRecord>`, `chatLog: ChatMessagePayload[]`, dan actions `setLocalPlayer`, `setLocalState`, `upsertRemotePose`, `syncPresenceIds`, `removeRemotePlayer`, `receiveChatMessage`, `clearExpiredBubble`.
  - `src/lib/multiplayer/realtimeClient.ts`:
    - `export class ExhibitionRealtimeClient` dengan `connect(roomId, localPlayer)`, `broadcastPose(pose)`, `sendChat(rawText)`, `updatePresenceState(state, seatId)`, `disconnect()`.

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase3/realtime-client.test.ts` dengan mock Supabase `channel()`:
  - `broadcastPose` yang dipanggil 10 kali dalam 100ms hanya mengirim 1 event Broadcast (throttle `80ms`).
  - Saat event Presence `leave` diterima untuk `player-2`, `remotePlayers['player-2']` langsung dihapus (zero ghost avatars — Review Focus #2).
  - Saat `receiveChatMessage` menerima 2 pesan dari `player-2` dalam jarak 500ms, pesan kedua ditolak oleh receiver-side cooldown (Review Focus #1).
  - Saat status channel berubah ke `'CHANNEL_ERROR'` atau `'TIMED_OUT'`, client menjadwalkan reconnect memakai `computeReconnectDelayMs` dengan exponential backoff.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase3/realtime-client.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `multiplayerStore.ts` & `realtimeClient.ts`**

  Implementasikan Zustand store dan `ExhibitionRealtimeClient` menggunakan Supabase Realtime `channel(roomId)` (`broadcast` event `'pose'` & `'chat'`, `presence` event `'sync'`, `'join'`, `'leave'`), lengkap dengan cleanup timer pada `disconnect()`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase3/realtime-client.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/stores/multiplayerStore.ts src/lib/multiplayer/realtimeClient.ts tests/phase3/realtime-client.test.ts
  git commit -m "feat(phase-3): add multiplayer store and Supabase Realtime Broadcast/Presence client"
  ```

---

### Task 3: Avatar Low-Poly dengan `lerp`, State Animasi & Proximity Culling ($d \le 2$)

> **Catatan 3D Best Practices:** Gunakan geometri bersama (shared `CapsuleGeometry`/`SphereGeometry`/`BoxGeometry` via `useMemo`) dan zero allocation di `useFrame` agar hingga 20 avatar *low-poly* tetap berjalan $\ge 30\text{ FPS}$ di HP (`NFR-001`). Ikuti `r3f-best-practices` / `three-best-practices` jika terpasang.

**Files:**
- Create: `src/components/three/LowPolyAvatar.tsx`
- Test: `tests/phase3/low-poly-avatar.test.ts`

**Interfaces:**
- Consumes: `src/lib/multiplayer/protocol.ts` (`AvatarState`, `isAvatarWithinProximity`), `src/stores/multiplayerStore.ts`.
- Produces:
  - `export function stepAvatarTransform(current: { x: number; y: number; z: number; yaw: number }, target: { x: number; y: number; z: number; yaw: number }, deltaSeconds: number): { x: number; y: number; z: number; yaw: number }`
  - `export function getAvatarPostureOffsets(state: AvatarState, elapsedTime: number): { bodyY: number; legSwingRad: number; seatedKneeBendRad: number }`
  - `export function RemoteAvatarsLayer(props: { cameraSegment: number; segmentCount: number }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase3/low-poly-avatar.test.ts`:
  - `stepAvatarTransform` mendekatkan posisi dan shortest-angle yaw ke target tanpa overshoot saat `deltaSeconds = 0.016` maupun `0.5` (clamped).
  - `getAvatarPostureOffsets('sitting', 0)` menurunkan `bodyY` dan menghasilkan `seatedKneeBendRad > 0`; `'walking'` menghasilkan ayunan kaki sinusoidal; `'idle'` menghasilkan `legSwingRad === 0`.
  - Filtering `RemoteAvatarsLayer` hanya merender avatar yang lolos `isAvatarWithinProximity` ($d \le 2$).

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase3/low-poly-avatar.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/components/three/LowPolyAvatar.tsx`**

  Implementasikan fungsi pure interpolasi/postur, komponen `LowPolyAvatar` (kepala, badan, 2 lengan, 2 kaki low-poly + label nama + slot mount `ChatBubble3D` di atas kepala), dan `RemoteAvatarsLayer`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase3/low-poly-avatar.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/three/LowPolyAvatar.tsx tests/phase3/low-poly-avatar.test.ts
  git commit -m "feat(phase-3): add low-poly multiplayer avatars with lerp smoothing, states, and proximity culling"
  ```

---

### Task 4: Interaksi Duduk di Sofa (`Seat_XX`, $y = 1.15\text{ m} \leftrightarrow 1.6\text{ m}$)

**Files:**
- Create: `src/lib/three/sofa.ts`
- Create: `src/components/three/SofaInteraction.tsx`
- Modify: `src/components/three/NonVrControls.tsx`
- Test: `tests/phase3/sofa-interaction.test.ts`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`SITTING_EYE_HEIGHT`, `STANDING_EYE_HEIGHT`, `BLENDER_NODE_NAMES`), `src/stores/multiplayerStore.ts`.
- Produces:
  - `src/lib/three/sofa.ts`:
    - `export function computeSitPose(seatPos: [number, number, number], seatRotationY: number): { position: [number, number, number]; yaw: number; eyeHeight: number }`
    - `export function computeStandPose(currentPos: [number, number, number], seatRotationY: number): { position: [number, number, number]; eyeHeight: number }`
  - `src/components/three/SofaInteraction.tsx`:
    - `export function SofaInteraction(props: { onSit: (seatId: string, pose: { position: [number, number, number]; yaw: number }) => void; onStand: () => void }): null`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase3/sofa-interaction.test.ts`:
  - `computeSitPose([2, 0, -6], Math.PI)` menghasilkan `position: [2, 1.15, -6]`, `eyeHeight: 1.15`, `yaw: Math.PI` (FR-013).
  - `computeStandPose([2, 1.15, -6], Math.PI)` mengembalikan `eyeHeight: 1.6` dengan langkah keluar kecil ($0.6\text{ m}$) ke arah koridor agar tidak tersangkut di mesh sofa (Review Focus #5).
  - Saat duduk, `localPlayer.state` berubah ke `'sitting'`, klik `Nav_Floor` atau `onStand()` mengembalikan state ke `'idle'` dan tinggi mata $1.6\text{ m}$.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase3/sofa-interaction.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `sofa.ts`, `SofaInteraction.tsx`, dan update `NonVrControls.tsx`**

  Tambahkan deteksi klik node `Seat_XX` di raycast Non-VR, transisi halus kamera ke tinggi $1.15\text{ m}$ sambil tetap membolehkan drag-to-look 360°, serta auto-stand saat klik `Nav_Floor` atau menekan tombol "Berdiri".

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase3/sofa-interaction.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/sofa.ts src/components/three/SofaInteraction.tsx src/components/three/NonVrControls.tsx tests/phase3/sofa-interaction.test.ts
  git commit -m "feat(phase-3): add Seat_XX sofa sitting interaction with 1.15m eye height and state sync"
  ```

---

### Task 5: Bubble Chat 3D Billboard Sprite (`CanvasTexture` + 6s Auto-`dispose()`) & Chat Log 2D

> **Catatan 3D Best Practices:** Wajib menggunakan `THREE.Sprite` + `THREE.CanvasTexture` (bukan HTML DOM overlay) agar terbaca stereo kiri-kanan pada Mode VR Cardboard Fase 4. Wajib memanggil `texture.dispose()` dan `material.dispose()` saat TTL 6 detik berakhir, saat pesan baru menimpa pesan lama, atau saat unmount (`NFR-004`).

**Files:**
- Create: `src/lib/three/bubbleTexture.ts`
- Create: `src/components/three/ChatBubble3D.tsx`
- Create: `src/components/exhibition/ChatHud2D.tsx`
- Modify: `src/components/three/LowPolyAvatar.tsx`
- Modify: `src/app/exhibition/page.tsx`
- Test: `tests/phase3/bubble-chat.test.tsx`

**Interfaces:**
- Consumes: `src/lib/multiplayer/protocol.ts` (`BUBBLE_TTL_MS`, `CHAT_MAX_LENGTH`, `CHAT_COOLDOWN_MS`, `sanitizeChatText`), `src/lib/three/dispose.ts`, `src/stores/multiplayerStore.ts`.
- Produces:
  - `src/lib/three/bubbleTexture.ts`:
    - `export function wrapBubbleLines(text: string, maxCharsPerLine?: number): string[]`
    - `export function createBubbleCanvasTexture(senderName: string, text: string): { texture: THREE.CanvasTexture; aspect: number }`
  - `src/components/three/ChatBubble3D.tsx`:
    - `export function ChatBubble3D(props: { senderName: string; bubble: { id: string; text: string; expiresAt: number } | null; onExpired: () => void }): JSX.Element | null`
  - `src/components/exhibition/ChatHud2D.tsx`:
    - `export function ChatHud2D(props: { onSendChat: (text: string) => boolean; onStandUp?: () => void }): JSX.Element`

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase3/bubble-chat.test.tsx`:
  - `wrapBubbleLines` memecah pesan 100 karakter secara rapi tanpa overflow.
  - Saat `ChatBubble3D` menerima pesan A lalu ditimpa pesan B sebelum 6000ms, `dispose()` dipanggil pada `CanvasTexture` dan `SpriteMaterial` pesan A (Review Focus #3).
  - Saat timer 6000ms (`vi.advanceTimersByTime(6000)`) berakhir, `onExpired()` terpanggil dan `dispose()` dipanggil pada tekstur + material pesan B.
  - `ChatHud2D` membatasi input maksimal 100 karakter, menonaktifkan kirim selama cooldown `1800ms`, menampilkan pesan di Chat Log 2D, dan menampilkan tombol "Berdiri" saat `localPlayer.state === 'sitting'`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase3/bubble-chat.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `bubbleTexture.ts`, `ChatBubble3D.tsx`, `ChatHud2D.tsx`, dan sambungkan ke `LowPolyAvatar` & `/exhibition`**

  Render balon chat rounded-rect di canvas 2D (`fillText` saja, zero HTML injection), tempelkan pada `<sprite>` di atas kepala avatar (`position={[0, 2.25, 0]}`), dan pasang `ChatHud2D` pada halaman `/exhibition` (hanya tampil pada Mode Non-VR).

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase3/bubble-chat.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/lib/three/bubbleTexture.ts src/components/three/ChatBubble3D.tsx src/components/exhibition/ChatHud2D.tsx src/components/three/LowPolyAvatar.tsx src/app/exhibition/page.tsx tests/phase3/bubble-chat.test.tsx
  git commit -m "feat(phase-3): add 3D Billboard CanvasTexture Bubble Chat with auto-dispose and 2D Chat Log"
  ```

---

## Verification & Definition of Done

Sebelum menandai Fase 3 selesai, jalankan `superpowers:verification-before-completion` dan `superpowers:requesting-code-review`:

1. **Automated Tests & Build:**
   - `npm run typecheck` $\rightarrow$ 0 errors.
   - `npx vitest run tests/phase1 tests/phase2 tests/phase3` $\rightarrow$ seluruh test PASS.
   - `npm run build` $\rightarrow$ sukses.
2. **Multi-Tab / Multi-Device Verification (`FR-009`, `FR-010`, `FR-013`):**
   - Buka `/exhibition` di 2 tab browser berbeda: gerakan avatar terlihat mulus (`lerp`) dengan latensi $< 250\text{ ms}$, trafik Broadcast terjaga di $10\text{–}15\text{ Hz}$.
   - Tutup tab kedua $\rightarrow$ avatar di tab pertama langsung hilang tanpa avatar hantu.
   - Klik `Seat_01` $\rightarrow$ kamera turun ke $y = 1.15\text{ m}$, tab lain melihat avatar dalam postur duduk; klik "Berdiri" / lantai $\rightarrow$ kembali berdiri $y = 1.6\text{ m}$.
   - Kirim pesan chat $\rightarrow$ muncul Bubble Chat 3D Billboard di atas kepala avatar di kedua tab + tercatat di Chat Log 2D; setelah 6 detik balon menghilang dan `renderer.info.memory.textures` kembali turun.
   - Uji spam cepat & input `<script>` $\rightarrow$ tertahan cooldown 1.8 detik & tersanitasi.
3. **Code Review Gate:**
   - Jalankan `superpowers:requesting-code-review` untuk memastikan tidak ada leak `CanvasTexture`, tidak ada alokasi di `useFrame`, dan proximity culling $d \le 2$ berjalan.
