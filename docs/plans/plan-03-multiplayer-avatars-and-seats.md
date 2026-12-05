# Plan 03 — Multiplayer Sync, Rigged Avatar & Seat Locking — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Maksimal 20 pengunjung per room saling melihat avatar ber-rig dengan crossfade `Idle/Walk/Sitting` 0.25 s, duduk presisi di node kursi, nametag/bubble turun saat duduk, dan kursi dikunci atomik di server (satu pemenang saat rebutan, lepas otomatis saat disconnect).

**Architecture:** Wire protocol Presence/Broadcast yang ada dipertahankan (keputusan indeks #2); hanya konstanta dan sanitasi `seatId` yang berubah. Otoritas kursi = tabel Postgres `seat_locks` + 3 fungsi RPC `SECURITY DEFINER` (keputusan indeks #3). `createSupabaseSeatPort()` mengimplementasikan `SeatPort` dari Plan 2 sehingga `SofaInteraction` tidak berubah. Posisi avatar remote dihitung oleh fungsi murni `resolveRemoteAvatarTarget()` yang membaca `layoutRegistry.seats`.

**Tech Stack:** Supabase (Postgres 15, Realtime Presence/Broadcast, `supabase-js` 2 `rpc`), three `AnimationMixer` + `SkeletonUtils`, drei `Billboard`/`Text`, zustand, vitest.

**Spec:** PRD FR-04, §4 (protokol & resolusi konflik), §6 diagram · Indeks keputusan #2, #3

## Global Constraints

- Kapasitas `ROOM_MAX_PLAYERS = 20`; pengunjung ke-21 di-shard ke `exhibition-room-<n+1>` (perilaku `selectShardRoom` yang ada).
- Tick pose `BROADCAST_INTERVAL_MS = 60` (≈16.7 Hz, dalam rentang 15–20 Hz). Posisi keluar dikirim dengan `y = 0`.
- Clip case-sensitive `Idle`, `Walk`, `Sitting`; transisi `next.crossFadeFrom(prev, 0.25, true)`.
- Avatar remote duduk: root di `(seat.x, 0.0, seat.z)`, rotasi Y mengikuti arah hadap kursi (`resolveSeatFacingYaw` Plan 2 + `Math.PI` karena model menghadap +Z).
- Anchor nametag: `1.92 m` saat `idle`/`walking`, `1.48 m` saat `sitting`; bubble chat `0.40 m` di atas nametag.
- Avatar lokal tidak pernah dirender.
- Kunci kursi: lease `15 s`, heartbeat `5 s`; `STAND_UP`/disconnect menghapus semua kunci milik `playerId` di room itu.
- Teks toast kunci hilang (dikunci): `"Koneksi kursi terputus, Anda berdiri kembali"`.
- Setiap task: `npx tsc --noEmit` 0 error sebelum commit.

## Review Focus

1. **Tab ditutup / crash saat duduk** → kursi bebas lagi: segera lewat `fetch(..., { keepalive: true })` ke `release_seat`, paling lambat 15 s lewat lease. Test: Task 3 `unload release uses keepalive`, Task 2 `stale locks are reclaimed`.
2. **Heartbeat gagal atau ditolak** (kunci sudah diambil orang lain setelah lease habis) → pemain lokal berdiri + toast, tidak ada "duduk hantu". Test: Task 3 `lock lost after false heartbeat` dan `tolerates one heartbeat error`.
3. **Dua klien meminta kursi sama bersamaan** → tepat satu `SEAT_GRANTED`. Test: Task 2 (verifikasi SQL dua sesi) + Task 3 `parses denied`.
4. **Payload remote dengan `seatId` sampah** (`'Seat_<script>'`, `'Seat_Lounge_09'`) → disanitasi ke `null`; avatar tidak dipindah ke kursi. Test: Task 1 `sanitizes remote seatId`.
5. **Room penuh 20** → pengunjung ke-21 masuk room-2 dan kunci kursinya terpisah per room. Test: Task 1 `shards the 21st visitor`, Task 2 `primary key is per room`.

---

### Task 1: Konstanta protokol 20/room & 16.7 Hz, sanitasi `seatId`, render semua remote

**Files:**
- Modify: `src/lib/multiplayer/protocol.ts` (`ROOM_MAX_PLAYERS = 20`, `BROADCAST_INTERVAL_MS = 60`, `PlayerPosePayload.seatId?: SeatNodeId | null`; hapus `isAvatarWithinProximity` + `AVATAR_CULL_MAX_DISTANCE`)
- Modify: `src/stores/multiplayerStore.ts` (normalisasi `seatId` lewat `isSeatNodeId`, selain itu `null`)
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (`handlePoseChange`: `scratch.y = 0`; `<RemoteAvatarsLayer />` tanpa props `cameraSegment`/`segmentCount`)
- Modify: `src/components/three/RiggedAvatar.tsx` (`RemoteAvatarsLayer` tanpa props; render semua `remotePlayerIds` kecuali `localPlayer.id`)
- Modify: `tests/phase3/protocol.test.ts`, `tests/phase3/realtime-client.test.ts` (25 → 20, 80 → 60; hapus test `isAvatarWithinProximity`)
- Test: `tests/layout-c/p3/protocol-capacity.test.ts`

**Interfaces:**
- Consumes: `SeatNodeId`, `isSeatNodeId` (Plan 1).
- Produces: `RemoteAvatarsLayer(): JSX.Element` (tanpa props); `export function selectRenderableRemoteIds(ids: readonly string[], localId: string | null): string[]` di `RiggedAvatar.tsx`.

- [ ] **Step 1: Tulis test yang gagal**
  - `capacity and tick`: `ROOM_MAX_PLAYERS === 20`; `1000 / BROADCAST_INTERVAL_MS` antara 15 dan 20.
  - `shards the 21st visitor`: `selectShardRoom({ 'exhibition-room-1': 20 })` → `'exhibition-room-2'`; `({ 'exhibition-room-1': 19 })` → `'exhibition-room-1'`.
  - `sanitizes remote seatId`: `upsertRemotePose({...validPose, state:'sitting', seatId:'Seat_<script>'})` → `remotePlayers[id].pose.seatId === null`; `'Seat_Lounge_09'` → `null`; `'Seat_Courtyard_06'` → tetap.
  - `never renders the local player`: `selectRenderableRemoteIds(['a','me','b'], 'me')` → `['a','b']`.
- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run tests/layout-c/p3/protocol-capacity.test.ts`.
- [ ] **Step 3: Implementasi** perubahan di atas; perbarui test phase3 yang mematok 25/80.
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p3 tests/phase3 && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(mp): 20-player rooms, 16.7Hz pose tick, sanitized seat ids"`

---

### Task 2: Migrasi `0005_seat_locks.sql` — kunci kursi atomik

**Files:**
- Create: `supabase/migrations/0005_seat_locks.sql`
- Test: `tests/layout-c/p3/seat-locks-sql.test.ts`

**Interfaces:**
- Produces (Postgres, schema `public`):
  - Tabel `seat_locks(room_id text, seat_id text, player_id text, locked_at timestamptz default now(), heartbeat_at timestamptz default now())`, `PRIMARY KEY (room_id, seat_id)`, index `(room_id, player_id)`. CHECK: `room_id ~ '^exhibition-room-[1-9][0-9]*$'`, `seat_id IN (<10 SeatNodeId>)`, `char_length(player_id) BETWEEN 1 AND 64`. RLS aktif tanpa policy; `REVOKE ALL ON public.seat_locks FROM anon, authenticated`.
  - `request_seat(p_room_id text, p_seat_id text, p_player_id text) RETURNS jsonb` → `{"status":"SEAT_GRANTED","seatId":…}` atau `{"status":"SEAT_DENIED","seatId":…,"holderId":…}`.
  - `heartbeat_seat(p_room_id text, p_seat_id text, p_player_id text) RETURNS boolean` (true bila baris milik pemain ada & diperbarui).
  - `release_seat(p_room_id text, p_player_id text) RETURNS void` (hapus semua kursi pemain di room).
  - Ketiganya `LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`; `REVOKE EXECUTE … FROM PUBLIC`; `GRANT EXECUTE … TO anon, authenticated`.

**Algoritma `request_seat` (urutan dalam satu fungsi):**
```sql
DELETE FROM public.seat_locks
 WHERE room_id = p_room_id AND seat_id = p_seat_id
   AND heartbeat_at < now() - interval '15 seconds';
DELETE FROM public.seat_locks
 WHERE room_id = p_room_id AND player_id = p_player_id AND seat_id <> p_seat_id;
INSERT INTO public.seat_locks (room_id, seat_id, player_id)
VALUES (p_room_id, p_seat_id, p_player_id)
ON CONFLICT (room_id, seat_id) DO UPDATE SET heartbeat_at = now()
  WHERE public.seat_locks.player_id = EXCLUDED.player_id
RETURNING player_id INTO v_holder;
-- v_holder NOT NULL → GRANTED; else SELECT holder → DENIED
```
`INSERT … ON CONFLICT` menyerialkan dua transaksi bersamaan pada PK yang sama: yang kedua menunggu, melihat konflik, `WHERE` gagal → tidak ada baris → DENIED.

Catatan keamanan (diterima, dicatat): `player_id` dibuat klien (identitas anonim yang sudah ada), sehingga klien jahat bisa memalsukan pelepasan. Tabel tidak bisa diakses langsung; satu-satunya jalan adalah 3 RPC ini.

- [ ] **Step 1: Tulis test yang gagal** (gaya `tests/phase1/rls-storage-sql.test.ts`, baca file SQL):
  - `primary key is per room`: `/PRIMARY KEY \(room_id, seat_id\)/i`.
  - `restricts seat ids to the 10 contract seats`: setiap `SEAT_NODE_IDS` muncul di klausa CHECK; `'Seat_Lounge_05'` tidak muncul.
  - `functions are security definer with pinned search_path`: untuk `request_seat|heartbeat_seat|release_seat` → `SECURITY DEFINER` dan `SET search_path = public`.
  - `atomic upsert`: `/ON CONFLICT \(room_id, seat_id\) DO UPDATE SET heartbeat_at = now\(\)\s+WHERE public\.seat_locks\.player_id = EXCLUDED\.player_id/i`.
  - `stale locks are reclaimed`: `/heartbeat_at < now\(\) - interval '15 seconds'/i`.
  - `no direct table access`: `/REVOKE ALL ON public\.seat_locks FROM anon, authenticated/i` dan tidak ada `CREATE POLICY` untuk `seat_locks`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Tulis migrasi** dalam `BEGIN; … COMMIT;` seperti `0004_v2_rls_storage.sql`.
- [ ] **Step 4: Jalankan test** → PASS.
- [ ] **Step 5: Terapkan & verifikasi di Supabase** (SQL Editor proyek dev, atau `supabase db push` bila CLI terpasang):
  1. `select public.request_seat('exhibition-room-1','Seat_Lounge_01','p-a');` → `SEAT_GRANTED`.
  2. `select public.request_seat('exhibition-room-1','Seat_Lounge_01','p-b');` → `SEAT_DENIED`, `holderId = p-a`.
  3. Race: buka dua tab SQL Editor, di tab 1 `begin; select public.request_seat('exhibition-room-1','Seat_Courtyard_02','p-c');` (jangan commit), di tab 2 jalankan request yang sama untuk `p-d` (menunggu), commit tab 1 → tab 2 selesai dengan `SEAT_DENIED`.
  4. `update public.seat_locks set heartbeat_at = now() - interval '20 seconds' where player_id='p-a';` lalu request `p-b` → `SEAT_GRANTED`.
  5. `select public.release_seat('exhibition-room-1','p-b');` → `select count(*) from public.seat_locks where player_id='p-b'` = 0.
  6. Sebagai `anon` (REST): `GET /rest/v1/seat_locks` → 401/permission denied.
- [ ] **Step 6: Commit** — `git commit -m "feat(db): atomic seat locks with lease, heartbeat and release RPCs"`

---

### Task 3: `createSupabaseSeatPort()` — klien kunci kursi

**Files:**
- Create: `src/lib/multiplayer/seatLockClient.ts`
- Test: `tests/layout-c/p3/seat-lock-client.test.ts`

**Interfaces:**
- Consumes: `SeatPort`, `SeatRequestOutcome` (Plan 2 Task 9); `SupabaseEnv` (`src/lib/supabase/env.ts`).
- Produces:
```ts
export const SEAT_HEARTBEAT_MS = 5000;
export interface SeatRpcClient {
  rpc(fn: 'request_seat' | 'heartbeat_seat' | 'release_seat', args: Record<string, string>):
    PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
export interface SupabaseSeatPortOptions {
  rpc: SeatRpcClient;
  getRoomId: () => string;
  playerId: string;
  isOccupiedByOther: (seatId: SeatNodeId) => boolean;
  onPresenceSeat: (seatId: SeatNodeId | null) => void; // dipanggil saat GRANTED (seatId) dan release (null)
  onLockLost: (seatId: SeatNodeId) => void;
  setIntervalFn?: typeof setInterval; clearIntervalFn?: typeof clearInterval;
}
export function parseSeatRpcResult(data: unknown): SeatRequestOutcome; // GRANTED hanya bila data.status === 'SEAT_GRANTED'
export function createSupabaseSeatPort(opts: SupabaseSeatPortOptions): SeatPort & { dispose(): void };
export function releaseSeatOnUnload(env: SupabaseEnv, roomId: string, playerId: string, fetchFn?: typeof fetch): void;
```
**Perilaku:** `request` → rpc `request_seat` `{ p_room_id, p_seat_id, p_player_id }`; error → `SEAT_DENIED` + `console.warn`; GRANTED → `onPresenceSeat(seatId)` + mulai interval heartbeat. Heartbeat: `data === false` → `onLockLost` seketika; error → toleransi 1, error kedua beruntun → `onLockLost`; sukses mereset hitungan. `onLockLost` menghentikan interval. `release(seatId)` → hentikan interval, `onPresenceSeat(null)`, rpc `release_seat` (fire-and-forget, error di-`warn`). `releaseSeatOnUnload` → `fetchFn(`${env.url}/rest/v1/rpc/release_seat`, { method: 'POST', keepalive: true, headers: { apikey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_room_id, p_player_id }) })`, error ditelan.

- [ ] **Step 1: Tulis test yang gagal** (fake rpc + fake interval yang dipicu manual):
  - `parses granted/denied/garbage`: `{status:'SEAT_GRANTED'}` → GRANTED; `{status:'SEAT_DENIED', holderId:'x'}` → DENIED; `null`, `'SEAT_GRANTED'` (string), `{}` → DENIED.
  - `grant announces presence and starts heartbeat`: rpc dipanggil `('request_seat', { p_room_id: 'exhibition-room-1', p_seat_id: 'Seat_Lounge_01', p_player_id: 'p-1' })`; `onPresenceSeat('Seat_Lounge_01')`; tick interval → rpc `heartbeat_seat` dengan args sama.
  - `rpc error is a denial`: `error: {message:'boom'}` → `SEAT_DENIED`, `onPresenceSeat` tidak dipanggil.
  - `lock lost after false heartbeat`: heartbeat `data:false` → `onLockLost('Seat_Lounge_01')` 1×; tick berikutnya tidak memanggil rpc lagi.
  - `tolerates one heartbeat error`: error, lalu sukses, lalu error → `onLockLost` belum dipanggil; dua error beruntun → dipanggil.
  - `release stops heartbeat and clears presence`: `release` → `onPresenceSeat(null)`, rpc `release_seat` `{ p_room_id, p_player_id }`, tick → tidak ada heartbeat.
  - `uses current room id at request time`: `getRoomId` berubah ke `exhibition-room-2` sebelum request → args memakai room-2.
  - `unload release uses keepalive`: `releaseSeatOnUnload({url:'https://x.supabase.co', anonKey:'k'}, 'exhibition-room-1', 'p-1', fetchSpy)` → URL `https://x.supabase.co/rest/v1/rpc/release_seat`, `keepalive: true`, header `apikey: 'k'`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(mp): Supabase-backed seat port with heartbeat and unload release"`

---

### Task 4: Wiring seat port ke `ExhibitionExperience` + pelepasan saat disconnect

**Files:**
- Modify: `src/components/exhibition/ExhibitionExperience.tsx`
- Test: `tests/layout-c/p3/seat-port-wiring.test.tsx`

**Interfaces:**
- Consumes: `createSupabaseSeatPort`, `releaseSeatOnUnload` (Task 3); `createLocalSeatPort`, `SofaInteraction` (Plan 2); `ExhibitionRealtimeClient.updatePresenceState` (ada); `useMultiplayerStore.roomId`, `getSupabaseEnv`, `createBrowserSupabaseClient`.
- Produces: `export function chooseSeatPort(args: { online: boolean; makeOnline: () => SeatPort & { dispose(): void }; makeLocal: () => SeatPort }): SeatPort` — dipakai untuk test pemilihan port.

**Perilaku:**
- Di effect koneksi realtime yang sudah ada: bila `client.connect` sukses dan `getSupabaseEnv()` tidak throw → buat port Supabase dengan `rpc` dari `createBrowserSupabaseClient()`, `getRoomId: () => useMultiplayerStore.getState().roomId`, `playerId: identity.id`, `isOccupiedByOther: (id) => occupiedSeatIdsFromRemotes(useMultiplayerStore.getState().remotePlayers).has(id)`, `onPresenceSeat: (seat) => client.updatePresenceState(seat ? 'sitting' : 'idle', seat)`, `onLockLost: () => { useLocomotionStore.getState().dispatch({ type: 'STAND_UP' }); useNoticeStore.getState().showNotice('Koneksi kursi terputus, Anda berdiri kembali'); }`. Jika tidak → `createLocalSeatPort()` (perilaku offline Plan 2).
- Port disimpan di `useState` dan diteruskan ke `<SofaInteraction seatPort={…} />`.
- Listener `pagehide`: bila `useLocomotionStore.getState().mode` ∈ {`SITTING`, `SEAT_PENDING`} → `releaseSeatOnUnload(env, roomId, playerId)`.
- Cleanup effect (keluar galeri/unmount): jika mode `SITTING`/`SEAT_PENDING` → `port.release(seatId)`; `port.dispose()`; `useLocomotionStore.getState().reset()`.

- [ ] **Step 1: Tulis test yang gagal** — `chooseSeatPort({ online: false, … })` mengembalikan hasil `makeLocal`; `online: true` → `makeOnline`; test `pagehide while sitting releases`: render komponen kecil `SeatUnloadGuard` (ekstrak dari ExhibitionExperience, props `{ env, getRoomId, playerId, fetchFn }`) → set mode SITTING → `window.dispatchEvent(new Event('pagehide'))` → `fetchFn` dipanggil 1×; mode FREE → tidak dipanggil.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** (`SeatUnloadGuard` di `src/components/exhibition/SeatUnloadGuard.tsx`, return `null`).
- [ ] **Step 4: Jalankan** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Verifikasi dua klien (race & disconnect)** — `npm run dev`, buka `/exhibition` di Chrome biasa (A) dan jendela Incognito (B), keduanya non-VR dengan nickname berbeda:
  1. A dan B klik `Seat_Courtyard_02` hampir bersamaan dari jarak sama → tepat satu duduk; yang lain berhenti di depan kursi, marker hilang, toast `"Kursi baru saja ditempati pengunjung lain"`.
  2. B klik kursi yang sedang diduduki A → toast `"Kursi sudah ditempati pengunjung lain"` tanpa berjalan.
  3. A tutup tab saat duduk → di B, avatar A hilang; B klik kursi itu dalam < 15 s → berhasil duduk.
  4. Di Supabase: `select * from seat_locks;` hanya berisi kursi B.
- [ ] **Step 6: Commit** — `git commit -m "feat(mp): wire atomic seat port, release on pagehide and gallery exit"`

---

### Task 5: Crossfade `crossFadeFrom(prev, 0.25, true)` di `createAvatarRig`

**Files:**
- Modify: `src/lib/multiplayer/avatarMotion.ts` (`AVATAR_CROSSFADE_S = 0.25`)
- Modify: `src/components/three/RiggedAvatar.tsx` (`createAvatarRig().play`)
- Test: `tests/layout-c/p3/avatar-crossfade.test.ts`

**Interfaces:**
- Consumes: `createAvatarRig(scene, clips, warnKey?)` (ada) — signature tidak berubah.
- Perilaku `play(state)`: `next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play()`; bila ada `current` ≠ `next` → `next.crossFadeFrom(current, AVATAR_CROSSFADE_S, true)`.

- [ ] **Step 1: Tulis test yang gagal** — rig dari scene sintetis (bone `Hips` + `SkinnedMesh`) dan tiga clip track `Hips.position` bernama `Idle`, `Walk`, `Sitting`:
  - `clip names are case-sensitive`: clip `idle` (huruf kecil) tidak dipetakan; `play('idle')` tetap memakai `Idle`.
  - `half-way crossfade`: `play('walking')`, `mixer.update(0.125)` → bobot efektif `Walk` ≈ 0.5 (toleransi 0.05) dan `Idle` ≈ 0.5.
  - `crossfade completes in 0.25 s`: `mixer.update(0.3)` → bobot `Walk` = 1, `Idle` 0.
  - `isolated mixers`: dua rig dari scene yang sama; `rigA.play('sitting')` tidak mengubah bobot aksi `rigB`.
- [ ] **Step 2: Jalankan, pastikan gagal** (`AVATAR_CROSSFADE_S` masih 0.2).
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p3 tests/v2/m4 && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(avatar): crossFadeFrom 0.25s state transitions"`

---

### Task 6: Avatar remote duduk di node kursi + anchor nametag/bubble 1.92/1.48 m

**Files:**
- Modify: `src/lib/three/bubbleTexture.ts` (konstanta & fungsi anchor)
- Modify: `src/lib/multiplayer/avatarMotion.ts` (`resolveRemoteAvatarTarget`)
- Modify: `src/components/three/RiggedAvatar.tsx` (pakai target resolver; nametag dalam `<Billboard>`; posisi anchor dinamis)
- Test: `tests/layout-c/p3/remote-avatar-placement.test.ts`

**Interfaces:**
- Consumes: `SeatAnchorC` (Plan 1), `resolveSeatFacingYaw` (Plan 2), `useExhibitionStore.layoutRegistry`.
- Produces:
```ts
// bubbleTexture.ts
export const NAMETAG_ANCHOR_Y_STANDING_M = 1.92;
export const NAMETAG_ANCHOR_Y_SITTING_M = 1.48;
export const CHAT_BUBBLE_GAP_ABOVE_TAG_M = 0.4;
export function nametagAnchorY(state: AvatarState): number;
export function chatBubbleAnchorY(state: AvatarState): number; // nametagAnchorY + 0.4
// avatarMotion.ts
export function resolveRemoteAvatarTarget(
  pose: Pick<PlayerPosePayload, 'x' | 'z' | 'yaw' | 'state' | 'seatId'>,
  seats: Readonly<Record<SeatNodeId, SeatAnchorC>> | null,
  out: AvatarTransform
): AvatarTransform; // y selalu 0; yaw dalam konvensi kamera (RiggedAvatar tetap menambah Math.PI)
```
- Di `RiggedAvatar` `useFrame`: `resolveRemoteAvatarTarget(player.pose, registry?.seats ?? null, targetRef.current)` menggantikan penyalinan pose mentah; `<Billboard>` membungkus `<Text>` nametag di `y = nametagAnchorY(state)` dan grup bubble di `chatBubbleAnchorY(state)` (state dibaca dengan selector store agar re-render hanya saat state berubah).

- [ ] **Step 1: Tulis test yang gagal**
```ts
const seats = { Seat_Lounge_04: { id: 'Seat_Lounge_04', position: [-16.1, 0.45, -17.92], nodeYaw: 0 } } as Record<SeatNodeId, SeatAnchorC>;
it('sitting snaps to seat node at floor level, facing seat direction', () => {
  const t = resolveRemoteAvatarTarget({ x: 3, z: 3, yaw: 0, state: 'sitting', seatId: 'Seat_Lounge_04' }, seats, { x: 0, y: 0, z: 0, yaw: 0 });
  expect(t).toMatchObject({ x: -16.1, y: 0, z: -17.92 });
  expect(Math.abs(t.yaw)).toBeCloseTo(Math.PI); // koreksi Seat_Lounge_04
});
it('standing uses broadcast pose with y=0', () => {
  expect(resolveRemoteAvatarTarget({ x: 1, z: 2, yaw: 0.5, state: 'walking', seatId: null }, seats, { x: 0, y: 9, z: 0, yaw: 0 }))
    .toEqual({ x: 1, y: 0, z: 2, yaw: 0.5 });
});
it('sitting on unknown/missing seat falls back to pose', () => {
  expect(resolveRemoteAvatarTarget({ x: 1, z: 2, yaw: 0, state: 'sitting', seatId: null }, seats, { x: 0, y: 0, z: 0, yaw: 0 }).x).toBe(1);
  expect(resolveRemoteAvatarTarget({ x: 1, z: 2, yaw: 0, state: 'sitting', seatId: 'Seat_Lounge_01' }, null, { x: 0, y: 0, z: 0, yaw: 0 }).x).toBe(1);
});
it('nametag and bubble anchors drop 0.44 m when sitting', () => {
  expect(nametagAnchorY('idle')).toBe(1.92);
  expect(nametagAnchorY('walking')).toBe(1.92);
  expect(nametagAnchorY('sitting')).toBe(1.48);
  expect(chatBubbleAnchorY('sitting')).toBeCloseTo(1.88);
});
```
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** Tambah `Billboard` ke mock drei di test yang me-render `RiggedAvatar` (`tests/v2/m4/rigged-avatar.test.ts` bila perlu).
- [ ] **Step 4: Jalankan** `npx vitest run && npx tsc --noEmit` → semua PASS.
- [ ] **Step 5: Verifikasi visual dua klien** — A duduk di `Seat_Courtyard_04` dan `Seat_Lounge_02`; dari B: bokong avatar A menempel permukaan bangku/sofa (tidak tenggelam/melayang), telapak menapak lantai, menghadap arah sama dengan kamera A; nametag & bubble chat A (kirim pesan) turun proporsional dan tetap menghadap kamera B. A berdiri → avatar kembali `Idle` dengan transisi halus.
- [ ] **Step 6: Commit** — `git commit -m "feat(avatar): seat-anchored remote sitting and state-aware nametag/bubble anchors"`
