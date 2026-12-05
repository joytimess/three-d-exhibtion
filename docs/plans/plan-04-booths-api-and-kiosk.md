# Plan 04 — 32 Booth dari JSON API, Auto-Normalize, Poster & Kiosk Victorian — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Karya berstatus Tayang dipetakan deterministik ke `Slot_Model_01..32`, model `.glb` dipaskan ke volume aman di atas pedestal (`y = 1.000 m`), poster dipasang langsung pada mesh `Slot_Poster_*`, klik karya/poster/Hero membuka inspeksi, dan peta kiosk berkedip tiap 700 ms tanpa menambah tekstur GPU.

**Architecture:** `GET /api/booths` membungkus `fetchPublishedBooths` yang juga dipakai SSR halaman `/exhibition`. `mapBoothsToSlots()` (murni) menentukan slot. `BoothSlot` hanya untuk Layout C: model di-parent ke transform `Slot_Model_NN` dari registry, poster ditulis ke material hasil clone mesh `Slot_Poster_NN`. Semua klik lewat `onInspectIntent` dari `NonVrControls` (keputusan indeks #6). Kedip kiosk = jam akumulator murni + komponen kecil yang menukar referensi `material.map`.

**Tech Stack:** Next.js 15 route handlers, Supabase server client, three `Box3`/`TextureLoader`, R3F `useFrame`, vitest.

**Spec:** PRD FR-05, FR-06, NFR-02, NFR-04 · Handoff §3.C · Indeks keputusan #4, #6, #8

## Global Constraints

- "Tayang" = `status === 'published'` (keputusan indeks #4).
- Volume aman model: maksimal `0.65 (x) × 0.85 (y) × 0.65 (z) m`, skala seragam, pivot bawah-tengah di `(0,0,0)` lokal slot; slot berada di `y = 1.000 m`.
- Poster: `colorSpace = THREE.SRGBColorSpace`, `flipY = false` (UV glTF), bingkai `1.10 × 1.55 m`, tidak boleh keluar bingkai atau tergencet.
- Kiosk: `flipY = false`, `colorSpace = SRGBColorSpace` untuk ketiga tekstur; `emissive = #ffffff`, `emissiveIntensity = 0.7`; interval swap `0.70 s`; `material.needsUpdate = true` hanya sekali saat inisialisasi.
- Model hanya dimuat di zona `active`; poster dimuat di `active` dan `placeholder`; `unloaded` → tidak ada aset, poster kembali ke kanvas default.
- Setiap slot dibungkus `BoothErrorBoundary`; resource di-unmount lewat `src/lib/three/dispose.ts`.
- Modal inspeksi terbuka → navigasi pause (`enabled = false`), koneksi realtime tidak diputus.
- Setiap task: `npx tsc --noEmit` 0 error sebelum commit.

## Review Focus

1. **Rasio poster ≠ 1.10 : 1.55** (mis. 16:9 lanskap) → di-crop "cover" di tengah, tidak tergencet, tidak keluar bingkai. Test: Task 4 `cover crop for landscape/portrait`.
2. **`MAT_Poster_Canvas` dipakai bersama 32 mesh** → memasang poster di satu slot tidak boleh mengubah slot lain. Test: Task 4 `does not leak into sibling posters`.
3. **Model dengan bounding box kosong/nol atau raksasa** → `fitGlbToSlotVolume` throw untuk kosong (ditangkap `BoothErrorBoundary`), raksasa tetap masuk volume. Test: Task 2.
4. **Dua karya dengan `slot_index` sama, `slot_index` di luar 0..31, atau > 32 karya** → pemetaan deterministik, kelebihan dilaporkan, bukan crash. Test: Task 1.
5. **Gambar poster gagal dimuat (404/CORS)** → material kanvas asli tetap, tidak ada clone yang bocor. Test: Task 4 `load failure keeps canvas`.

---

### Task 1: `GET /api/booths` + `mapBoothsToSlots()`

**Files:**
- Create: `src/lib/exhibition/slotMapping.ts`
- Modify: `src/app/api/booths/route.ts` (tambah `GET`, `POST` tidak berubah)
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (pakai `mapBoothsToSlots`; bila `initialBooths.length === 0` → `fetch('/api/booths')` sekali, lalu `setBooths`)
- Test: `tests/layout-c/p4/slot-mapping.test.ts`, `tests/layout-c/p4/booths-get-route.test.ts`

**Interfaces:**
- Consumes: `fetchPublishedBooths(client)` (`src/lib/supabase/booths.ts`), `createServerSupabaseClient` (`src/lib/supabase/server.ts`), `MAX_EXHIBITION_SLOTS` (32).
- Produces:
```ts
export interface SlotMappingResult {
  slots: Array<BoothWithCategory | null>; // panjang slotCount, index = slotIndex 0-based
  overflowIds: string[];                  // karya Tayang yang tidak kebagian slot
}
export function mapBoothsToSlots(booths: readonly BoothWithCategory[], slotCount?: number): SlotMappingResult;
// route.ts
export async function GET(): Promise<Response>; // 200 { booths: BoothWithCategory[] } + 'Cache-Control: no-store'; error → 500 { error: 'Gagal memuat karya' }
```
**Aturan pemetaan:** abaikan `status !== 'published'`; urutkan stabil berdasarkan `created_at` naik lalu `id`; pass 1: `slot_index` integer 0..slotCount-1 yang belum terisi → slot itu; pass 2: sisanya (konflik/di luar rentang) → slot kosong terkecil; tidak ada slot → `overflowIds`.

- [ ] **Step 1: Tulis test yang gagal**
  - `drops non-published`: booth `status:'draft'` tidak muncul di `slots`.
  - `honours valid slot_index`: booth `slot_index: 5` → `slots[5]`.
  - `resolves conflicts by created_at`: dua booth `slot_index: 2`, yang lebih tua di slot 2, yang lebih baru di slot kosong terkecil (0).
  - `relocates out-of-range`: `slot_index: 40` → slot kosong terkecil.
  - `reports overflow`: 33 booth valid → `slots` penuh 32, `overflowIds.length === 1` (yang paling baru).
  - `empty input`: `slots` = 32 × `null`, `overflowIds` = `[]`.
  - Route: mock `@/lib/supabase/server` & `@/lib/supabase/booths`; `GET()` → status 200, `res.headers.get('Cache-Control') === 'no-store'`, body `{ booths: [...] }`; `fetchPublishedBooths` reject → 500 `{ error: 'Gagal memuat karya' }`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** Di `ExhibitionExperience`, ganti `booths.map(<BoothSlot …>)` + `anchorBySlot` dengan iterasi `slots` hasil `mapBoothsToSlots` (render hanya slot non-null; props baru lihat Task 3 — sementara teruskan `anchor` lama agar build tetap hijau).
- [ ] **Step 4: Jalankan** test task + `tests/v2` + `tsc` → PASS.
- [ ] **Step 5: Verifikasi** — `npm run dev`; `curl -s http://localhost:3000/api/booths | head -c 300` → JSON `{"booths":[…]}` hanya berstatus `published`.
- [ ] **Step 6: Commit** — `git commit -m "feat(booths): public GET /api/booths and deterministic slot mapping"`

---

### Task 2: `fitGlbToSlotVolume()` di `normalize.ts`

**Files:**
- Modify: `src/lib/three/normalize.ts` (tambah fungsi; `normalizeGlbToPedestal` dipertahankan untuk `Inspect3DCanvas` & `VrWorldPanels`)
- Test: `tests/layout-c/p4/fit-slot-volume.test.ts`

**Interfaces:**
- Produces:
```ts
export const SLOT_SAFE_VOLUME_M = { x: 0.65, y: 0.85, z: 0.65 } as const;
export interface SlotFitResult { scale: number; size: { x: number; y: number; z: number } }
export function fitGlbToSlotVolume(root: THREE.Object3D, volume?: { x: number; y: number; z: number }): SlotFitResult;
// skala seragam = min(vol.x/size.x, vol.y/size.y, vol.z/size.z) (dimensi ~0 diabaikan dalam min);
// lalu geser agar bbox.min.y = 0 dan pusat x/z = 0. Throw Error('Cannot normalize empty 3D object') bila bbox kosong atau semua dimensi <= 1e-6.
```

- [ ] **Step 1: Tulis test yang gagal**
  - `tall model limited by height`: box `0.2 × 3 × 0.2` → `size.y` ≈ 0.85, `size.x` ≈ 0.0567.
  - `wide model limited by x/z`: box `4 × 1 × 1` → `size.x` ≈ 0.65, `size.y` ≈ 0.1625.
  - `bottom-center pivot`: box offset `(5, 2, -3)` → setelah fit `Box3.setFromObject(root).min.y` ≈ 0, pusat x/z ≈ 0.
  - `huge model fits`: box `1000 × 1000 × 1000` → semua dimensi ≤ volume + 1e-6.
  - `flat poster-like model`: box `1 × 1 × 0` (z nol) → tidak throw, `size.x` ≈ 0.65.
  - `empty throws`: `new THREE.Group()` → throw `'Cannot normalize empty 3D object'`.
  - `idempotent`: memanggil dua kali menghasilkan skala & posisi yang sama.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** (reset `position`/`scale` di awal seperti fungsi lama).
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p4 tests/phase2/normalize-dispose.test.ts && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(booths): fit models into 0.65x0.85x0.65 pedestal safe volume"`

---

### Task 3: `BoothSlot` khusus Layout C — model di `Slot_Model_NN`

**Files:**
- Modify (tulis ulang): `src/components/three/BoothSlot.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (props baru)
- Modify: `tests/phase2/booth-slot.test.tsx` (hapus kasus jalur legacy `calculateBoothTransform` / `onSelect*`; pertahankan kasus error boundary & `useGLTF.clear`)
- Test: `tests/layout-c/p4/booth-slot.test.tsx`

**Interfaces:**
- Consumes: `fitGlbToSlotVolume` (Task 2), `SlotAnchor` (`layoutC.ts`), `layoutRegistry.slotPosters` (Plan 1), `cloneObjectWithOwnedResources`/`disposeObject3D` (`dispose.ts`), `BoothErrorBoundary`.
- Produces:
```ts
export interface BoothSlotProps {
  booth: BoothWithCategory;
  slotIndex: number;              // 0..31
  anchor: SlotAnchor;             // posisi Slot_Model_NN (y = 1.0) + yaw
  posterMesh: THREE.Mesh | null;  // registry.slotPosters[slotIndex]
  zone: DistanceLoadZone;
}
export function BoothSlot(props: BoothSlotProps): JSX.Element | null;
```
- Grup model: `name = slotNodeName('Model', slotIndex)`, `position = anchor.position`, `rotation = [0, anchor.yaw, 0]`, `userData = { interactable: 'model', boothId }`; isi = clone hasil `fitGlbToSlotVolume` (volume default). Tidak ada `onClick`, tidak ada `BoothPlaceholder` (pedestal GLB sudah terlihat), tidak ada plakat `Text`.
- Poster ditangani Task 4 (sementara: tidak dirender).
- `useGLTF.clear(model_url)` saat zona berganti ke `unloaded` setelah pernah `active` dan saat unmount (perilaku lama dipertahankan).

- [ ] **Step 1: Tulis test yang gagal** (mock drei `useGLTF` → scene berisi box `2 × 2 × 2`):
  - `mounts model on slot anchor`: anchor `{ position: [-20.08, 1.0, -4.4], yaw: -Math.PI/2 }` → grup bernama `Slot_Model_01` di posisi itu; bbox dunia model `min.y` ≈ 1.0 dan tinggi ≤ 0.85.
  - `tags model for pointer intent`: `userData.interactable === 'model'`, `userData.boothId === booth.id`.
  - `placeholder zone loads no model`: zone `placeholder` → `useGLTF` tidak dipanggil.
  - `unloaded renders nothing`: zone `unloaded` → container kosong.
  - `failing model is isolated`: `useGLTF` throw → fallback `BoothErrorBoundary` tampil; slot lain di render yang sama tetap ada.
  - `disposes clone on unmount`: spy `disposeObject3D` dipanggil saat `unmount`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi** + perbarui `ExhibitionExperience`: `anchor = slotAnchors[slotIndex]`, `posterMesh = layoutRegistry?.slotPosters[slotIndex] ?? null`; slot tanpa anchor (registry belum siap) tidak dirender.
- [ ] **Step 4: Jalankan** `npx vitest run tests/layout-c/p4 tests/phase2 && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(booths): Layout C booth slot mounts normalized model on Slot_Model anchor"`

---

### Task 4: Poster langsung pada mesh `Slot_Poster_NN`

**Files:**
- Create: `src/lib/three/posterMaterial.ts`
- Modify: `src/components/three/BoothSlot.tsx` (komponen internal `SlotPoster`)
- Test: `tests/layout-c/p4/poster-material.test.ts`

**Interfaces:**
- Consumes: `POSTER_FRAME_SIZE_M` (Plan 1), `disposeTexture`, `disposeMaterial` (`dispose.ts`).
- Produces:
```ts
export function computeCoverUvTransform(imageAspect: number, frameAspect: number):
  { repeat: [number, number]; offset: [number, number] }; // cover, terpusat; aspect = width/height
export function configurePosterTexture(tex: THREE.Texture, imageAspect: number): void;
// colorSpace SRGB, flipY false, wrap Clamp, repeat/offset dari computeCoverUvTransform(imageAspect, 1.10/1.55), needsUpdate true
export function applyPosterTexture(mesh: THREE.Mesh, tex: THREE.Texture, boothId: string): () => void;
// clone material asli (tipe dipertahankan, mis. MeshStandardMaterial), set clone.map = tex dan clone.color = #ffffff, mesh.material = clone;
// mesh.userData = { ...mesh.userData, interactable: 'poster', boothId };
// return restore(): kembalikan material asli, hapus interactable/boothId, disposeMaterial(clone) tanpa men-dispose map (map dimiliki pemanggil)
```
- `SlotPoster({ mesh, url, boothId })` di `BoothSlot.tsx`: `TextureLoader` + `setCrossOrigin('anonymous')`; onLoad → `configurePosterTexture(tex, img.width/img.height)` lalu `applyPosterTexture`; cleanup → `restore()` + `disposeTexture(tex)`; onError → tidak mengubah mesh, satu `console.warn` per URL.

- [ ] **Step 1: Tulis test yang gagal**
  - `cover crop for landscape/portrait`: `computeCoverUvTransform(16/9, 1.1/1.55)` → `repeat[1] === 1`, `repeat[0]` ≈ `(1.1/1.55)/(16/9)` ≈ 0.399, `offset[0]` ≈ `(1 - repeat[0]) / 2`; portrait tinggi `computeCoverUvTransform(0.5, 1.1/1.55)` → `repeat[0] === 1`, `repeat[1]` ≈ `0.5/(1.1/1.55)`.
  - `exact aspect no crop`: `computeCoverUvTransform(1.1/1.55, 1.1/1.55)` → repeat `[1,1]`, offset `[0,0]`.
  - `texture config`: setelah `configurePosterTexture`, `colorSpace === THREE.SRGBColorSpace`, `flipY === false`.
  - `does not leak into sibling posters`: dua mesh berbagi satu `MeshStandardMaterial({ name: 'MAT_Poster_Canvas' })`; `applyPosterTexture(meshA, tex, 'b1')` → `meshA.material !== meshB.material`, `meshB.material.map === null`.
  - `restore returns canvas material and disposes clone`: spy `dispose` pada clone terpanggil; `meshA.material` kembali ke material bersama; `meshA.userData.interactable` undefined; `tex.dispose` tidak dipanggil oleh `restore`.
  - `load failure keeps canvas`: render `SlotPoster` dengan `TextureLoader.prototype.load` di-mock memanggil onError → `mesh.material` tetap material bersama.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** `SlotPoster` dirender di zona `active` & `placeholder`.
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Verifikasi visual** — `/exhibition`: poster karya tampil tegak (tidak terbalik/tercermin) mengisi penuh bingkai `OBJ_Booth_Frame_*`; poster lanskap ter-crop rapi di tengah. Jika gambar terbalik vertikal, artinya UV plane tidak mengikuti konvensi glTF — ubah `flipY` menjadi `true` hanya di `configurePosterTexture` dan perbarui test `texture config`.
- [ ] **Step 6: Commit** — `git commit -m "feat(booths): mount posters on GLB Slot_Poster meshes with cover fit"`

---

### Task 5: Inspeksi karya & Hero lewat `onInspectIntent`

**Files:**
- Create: `src/lib/exhibition/heroExhibit.ts`
- Modify: `src/stores/exhibitionStore.ts` (`openHeroInspect`)
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (`onInspectIntent` ke `NonVrControls`; resolver booth/hero untuk modal)
- Test: `tests/layout-c/p4/inspect-intents.test.ts`

**Interfaces:**
- Consumes: `InspectIntent` (Plan 2 Task 6), `openPoster`, `openInspect3D`, `CameraPose` (`exhibitionStore`), `HERO_MODEL_URL`.
- Produces:
```ts
export const HERO_EXHIBIT_ID = 'hero-joseph-plateau';
export const HERO_EXHIBIT_BOOTH: BoothWithCategory; // id HERO_EXHIBIT_ID, title 'Joseph Plateau (1801–1883)',
// description 'Fisikawan Belgia, penemu phenakistoscope (1832) — perangkat animasi awal yang memanfaatkan persistensi penglihatan.',
// model_url HERO_MODEL_URL, poster_url '', interaction_type 'static', spin_axis null, default_rpm 0, max_rpm 0,
// status 'published', slot_index -1, category null, owner_id null, category_id '', created_at/updated_at '1970-01-01T00:00:00.000Z'
export function resolveInspectableBooth(id: string | null, booths: readonly BoothWithCategory[]): BoothWithCategory | null; // hero dulu, lalu booths
export function routeInspectIntent(intent: InspectIntent, pose: CameraPose, store: Pick<ExhibitionState, 'openPoster' | 'openInspect3D' | 'openHeroInspect'>): void;
// booth/poster → openPoster; booth/model → openInspect3D; hero → openHeroInspect
```
- `openHeroInspect(returnPose: CameraPose)`: `activeModal = 'inspect3d'`, `selectedBoothId = HERO_EXHIBIT_ID`, `cameraReturnPose = returnPose`.
- Modal (`Inspect3DModal`/`PosterInspectModal`) mencari booth lewat `resolveInspectableBooth` menggantikan pencarian langsung di array `booths`. `hero_joseph_plateau.glb` hanya dimuat di `Inspect3DCanvas` (keputusan indeks #8).

- [ ] **Step 1: Tulis test yang gagal**
  - `routes poster/model/hero`: spy store; `{kind:'booth', boothId:'b1', target:'poster'}` → `openPoster('b1', pose)`; `target:'model'` → `openInspect3D('b1', pose)`; `{kind:'hero'}` → `openHeroInspect(pose)`.
  - `resolves hero before booths`: `resolveInspectableBooth(HERO_EXHIBIT_ID, [])?.title === 'Joseph Plateau (1801–1883)'`; id tak dikenal → `null`.
  - `openHeroInspect sets modal`: state `activeModal === 'inspect3d'`, `selectedBoothId === HERO_EXHIBIT_ID`.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Verifikasi** — klik model, poster, dan patung Joseph Plateau di Hall Utama → modal yang sesuai terbuka; W/A/S/D tidak menggerakkan kamera selama modal terbuka; di jendela kedua (Plan 3) avatar pemain ini tetap terlihat (koneksi tidak putus); tutup modal → kamera kembali ke pose semula.
- [ ] **Step 6: Commit** — `git commit -m "feat(inspect): route booth/poster/hero clicks through pointer intents"`

---

### Task 6: Kedip peta kiosk `MAT_Directory_Map` tiap 700 ms

**Files:**
- Create: `src/lib/three/kioskBlink.ts`
- Create: `src/components/three/KioskMapBlink.tsx`
- Modify: `src/components/three/LayoutCArchitecture.tsx` (render `<KioskMapBlink material={registry.directoryMapMaterial} />` bila registry ok)
- Test: `tests/layout-c/p4/kiosk-blink.test.tsx`

**Interfaces:**
- Consumes: `KIOSK_MAP_TEXTURE_URLS` (Plan 1), `clampFrameDelta` (`rpm.ts`), `disposeTexture`.
- Produces:
```ts
export const KIOSK_BLINK_INTERVAL_S = 0.7;
export const KIOSK_EMISSIVE_INTENSITY = 0.7;
export interface BlinkClock { frame: 0 | 1; advance(deltaSeconds: number): boolean } // true bila frame berganti
export function createBlinkClock(intervalS?: number): BlinkClock; // delta di-clamp clampFrameDelta; akumulator dengan pengurangan berulang
export function configureKioskTexture(tex: THREE.Texture): void; // flipY false, SRGB, needsUpdate true
export function KioskMapBlink(props: { material: THREE.MeshStandardMaterial }): null;
```
- Inisialisasi (setelah ketiga tekstur termuat via `TextureLoader`): simpan nilai asli (`map`, `emissiveMap`, `emissive`, `emissiveIntensity`); set `map = frameA`, `emissiveMap = emissive`, `emissive.set(0xffffff)`, `emissiveIntensity = 0.7`, `needsUpdate = true` (sekali). `useFrame`: `if (clock.advance(dt)) material.map = clock.frame === 0 ? frameA : frameB` — tanpa `needsUpdate`. Unmount: pulihkan nilai asli + dispose 3 tekstur. Sebelum ketiganya siap, tidak ada perubahan.

- [ ] **Step 1: Tulis test yang gagal**
  - `blink clock` (ingat delta di-clamp ke 0.1 oleh `clampFrameDelta`; bandingkan akumulator dengan `acc >= interval - 1e-9`): `advance(0.1)` ×6 → semuanya false (frame 0); `advance(0.1)` ke-7 → true (frame 1); 7× lagi → frame 0; `advance(NaN)` dan `advance(-1)` → false tanpa mengubah akumulator.
  - `initialises material once`: mock `TextureLoader.prototype.load` memanggil onLoad sinkron dengan `new THREE.Texture()` per URL; render → `material.map` = tekstur frame A, `material.emissiveMap` = tekstur emissive, `emissiveIntensity === 0.7`, `emissive.getHex() === 0xffffff`, `material.version` naik tepat 1.
  - `swaps without re-upload`: `frameCb(_, 0.1)` ×7 → `material.map` = frame B; `material.version` tidak berubah; ketiga tekstur `flipY === false`, `colorSpace === SRGBColorSpace`.
  - `restores and disposes on unmount`: `unmount()` → `material.map` = map asli; spy `dispose` ketiga tekstur terpanggil.
  - `no changes until all three loaded`: satu URL belum memanggil onLoad → `material.map` tetap asli.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.**
- [ ] **Step 4: Jalankan** `npx vitest run && npx tsc --noEmit` → semua PASS.
- [ ] **Step 5: Verifikasi browser** — `/exhibition?diag=1`, berdiri di depan totem lobi `(-3.15, -11.2)`: cincin merah/emas "ANDA DI SINI" berkedip stabil ±0.7 s; catat `__EXHIBITION_DIAG__.textures`, tunggu 30 s, catat lagi → nilai sama (tidak naik).
- [ ] **Step 6: Commit** — `git commit -m "feat(kiosk): 700ms directory map blink via texture reference swap"`
