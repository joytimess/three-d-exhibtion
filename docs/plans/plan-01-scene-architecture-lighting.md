# Plan 01 — Arsitektur Scene, Hybrid Lighting & Skybox Siang Cerah — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `museum_layout_c.glb` dimuat sekali, 81 node kontrak dipetakan ke registry bertipe tanpa `null`, scene diterangi hybrid lighting PRD, dan langit dikunci ke siang cerah.

**Architecture:** Kontrak nama node menjadi konstanta murni (`layoutCContract.ts`) yang diuji langsung terhadap chunk JSON file GLB asli. `buildLayoutCRegistry()` (fungsi murni atas `THREE.Object3D`) menghasilkan `LayoutCRegistry` yang disimpan di `exhibitionStore` dan menjadi satu-satunya sumber referensi node untuk Plan 2–5. Lighting & skybox dipisah dalam komponen kecil yang bisa diuji tanpa WebGL.

**Tech Stack:** Next.js 15 App Router, React 19, `@react-three/fiber` ^9.1, `@react-three/drei` ^10, `three` ^0.175, zustand 5, vitest 3 + jsdom.

**Spec:** `docs/product_requirements_document_web_3d_exhibition_layout_c_multiplayer.md` (FR-01, §2) · Handoff §3.A–B · Indeks keputusan: `docs/plans/plan-00-index-layout-c.md`

## Global Constraints

- Tone mapping `THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.05`.
- IBL: `PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)`, `scene.environmentIntensity = 0.65`.
- `<hemisphereLight args={[0xfff8ec, 0x6e5643, 0.75]} />` dan tepat satu `<directionalLight color={0xfff4e0} intensity={1.1} position={[10, 22, 8]} />`.
- Dilarang `pointLight`, `spotLight`, `ambientLight` di scene museum (`src/components/three/**` kecuali `Inspect3DCanvas.tsx`, canvas terpisah).
- `hero_joseph_plateau.glb` tidak boleh dimuat di scene museum (keputusan indeks #8).
- Siang cerah permanen: tidak ada prop/state/UI mode malam.
- Path aset mengikuti keputusan indeks #1.
- Setiap task: `npx tsc --noEmit` 0 error sebelum commit.

## Review Focus

1. **GLTFLoader mengganti nama node duplikat** (mis. `Seat_Lounge_01_1`) → registry harus melaporkan node kontrak hilang (pencocokan eksak), bukan menerima nama bersufiks. Test: Task 2 `rejects suffixed duplicates`.
2. **Kontrak tidak lengkap** → scene tetap tampil (tidak throw), error dicatat sekali dengan daftar nama hilang. Test: Task 3 `renders and records missing nodes`.
3. **Collider/hero collider harus tetap kena raycast walau tak terlihat** — jangan pakai `visible = false` (Raycaster tetap bekerja, tapi konvensi codebase memakai `colorWrite = false`). Test: Task 3 `keeps helper meshes raycastable`.
4. **Unmount/remount scene (pindah route)** → registry di store direset ke `null`, env map PMREM di-dispose. Test: Task 3 dan Task 4 `disposes on unmount`.
5. **`MAT_Directory_Map` bisa berada dalam array material** → pencarian harus menelusuri array. Test: Task 2 `finds directory material inside material arrays`.

---

### Task 1: Salin aset baru + konstanta kontrak + test kontrak GLB asli

**Files:**
- Create: `public/models/props/footprint_marker.glb`, `public/textures/kiosk/kiosk_map_frame_a.png`, `public/textures/kiosk/kiosk_map_frame_b.png`, `public/textures/kiosk/kiosk_map_emissive.png` (salinan biner dari `export/`)
- Create: `src/lib/three/layoutCContract.ts`
- Modify: `src/lib/constants/exhibition.ts` (tambah URL)
- Create: `tests/layout-c/helpers/glb.ts`
- Test: `tests/layout-c/p1/glb-contract.test.ts`

**Interfaces:**
- Produces (`layoutCContract.ts`):
  - `SEAT_NODE_IDS: readonly ['Seat_Lounge_01','Seat_Lounge_02','Seat_Lounge_03','Seat_Lounge_04','Seat_Courtyard_01',…,'Seat_Courtyard_06']`
  - `type SeatNodeId = (typeof SEAT_NODE_IDS)[number]`
  - `isSeatNodeId(value: unknown): value is SeatNodeId`
  - `slotNodeName(kind: 'Model' | 'Poster', slotIndex: number): string` — `slotIndex` 0-based → `Slot_Model_01`; lempar `RangeError` di luar 0..31
  - `HERO_NODE_NAMES = { slot: 'Hero_Slot_Joseph_Plateau', statue: 'Hero_Joseph_Plateau', collider: 'Hero_Joseph_Plateau_Collider' } as const`
  - `DIRECTORY_TOTEM_NODE_NAME = 'OBJ_Lobby_Directory_Totem'`, `DIRECTORY_MAP_MATERIAL_NAME = 'MAT_Directory_Map'`
  - `LAYOUT_C_REQUIRED_NODE_NAMES: readonly string[]` — 32 model + 32 poster + 10 seat + `Nav_Floor` + `Collider_Wall` + 3 hero + totem = **81**
  - `POSTER_FRAME_SIZE_M = { width: 1.1, height: 1.55 } as const`
- Produces (`exhibition.ts`): `FOOTPRINT_MARKER_URL = '/models/props/footprint_marker.glb'`, `KIOSK_MAP_TEXTURE_URLS = { frameA: '/textures/kiosk/kiosk_map_frame_a.png', frameB: '/textures/kiosk/kiosk_map_frame_b.png', emissive: '/textures/kiosk/kiosk_map_emissive.png' } as const`
- Produces (`tests/layout-c/helpers/glb.ts`): `readGlbJson(relativePathFromRepoRoot: string): GltfJson` (parse header 12 byte + chunk JSON, sama dengan `inspectGlb` di `scripts/verify-v2-assets.mjs`)

- [ ] **Step 1: Salin aset**

```bash
SRC="../tugas-assets-3d-web-exhibition/export"
mkdir -p public/models/props public/textures/kiosk
cp "$SRC/footprint_marker.glb" public/models/props/
cp "$SRC/kiosk_map_frame_a.png" "$SRC/kiosk_map_frame_b.png" "$SRC/kiosk_map_emissive.png" public/textures/kiosk/
```
Expected: `ls public/models/props public/textures/kiosk` menampilkan 4 file; ukuran 44.4 KB, 268.9 KB, 264.3 KB, 149.2 KB.

- [ ] **Step 2: Tulis test yang gagal**

```ts
// tests/layout-c/p1/glb-contract.test.ts
describe('Layout C GLB contract (file asli)', () => {
  const museum = readGlbJson('public/models/architecture/museum_layout_c.glb');
  const names = museum.nodes.map((n) => n.name);

  it('memuat 81 node kontrak masing-masing tepat sekali', () => {
    expect(LAYOUT_C_REQUIRED_NODE_NAMES).toHaveLength(81);
    for (const n of LAYOUT_C_REQUIRED_NODE_NAMES) {
      expect(names.filter((x) => x === n), n).toHaveLength(1);
    }
  });
  it('tidak membawa lampu live', () => {
    expect(museum.extensionsUsed ?? []).not.toContain('KHR_lights_punctual');
  });
  it('menempatkan kursi di y=0.45, slot model y=1.0, slot poster y=2.025', () => {
    const t = (n: string) => museum.nodes.find((x) => x.name === n)!.translation!;
    for (const id of SEAT_NODE_IDS) expect(t(id)[1]).toBeCloseTo(0.45, 3);
    expect(t('Slot_Model_01')[1]).toBeCloseTo(1.0, 3);
    expect(t('Slot_Poster_32')[1]).toBeCloseTo(2.025, 3);
  });
  it('punya MAT_Directory_Map dengan emissiveTexture', () => {
    const m = museum.materials.find((x) => x.name === 'MAT_Directory_Map');
    expect(m?.emissiveTexture).toBeDefined();
  });
  it.each(['avatar_01_terracotta', 'avatar_02_sage', 'avatar_03_charcoal'])(
    '%s punya clip Idle/Walk/Sitting (case-sensitive) dan skin',
    (id) => {
      const g = readGlbJson(`public/models/avatars/${id}.glb`);
      expect(g.animations.map((a) => a.name).sort()).toEqual(['Idle', 'Sitting', 'Walk']);
      expect(g.skins?.length ?? 0).toBeGreaterThanOrEqual(1);
    }
  );
  it('footprint marker: node OBJ_Footprint_Marker, material BLEND', () => {
    const g = readGlbJson('public/models/props/footprint_marker.glb');
    expect(g.nodes.map((n) => n.name)).toContain('OBJ_Footprint_Marker');
    expect(g.materials.find((m) => m.name === 'MAT_Footprint_Marker')?.alphaMode).toBe('BLEND');
  });
  it('slotNodeName memformat dua digit dan menolak indeks di luar 0..31', () => {
    expect(slotNodeName('Poster', 4)).toBe('Slot_Poster_05');
    expect(() => slotNodeName('Model', 32)).toThrow(RangeError);
  });
});
```

- [ ] **Step 3: Jalankan, pastikan gagal**
Run: `npx vitest run tests/layout-c/p1/glb-contract.test.ts`
Expected: FAIL — `Cannot find module '@/lib/three/layoutCContract'`.

- [ ] **Step 4: Implementasi** `layoutCContract.ts`, helper `glb.ts`, konstanta URL di `exhibition.ts`. `LAYOUT_C_REQUIRED_NODE_NAMES` dibangun dari `slotNodeName` + `SEAT_NODE_IDS` + `BLENDER_NODE_NAMES.navFloor/colliderWall` + `HERO_NODE_NAMES` + totem.

- [ ] **Step 5: Jalankan test + typecheck**
Run: `npx vitest run tests/layout-c/p1/glb-contract.test.ts && npx tsc --noEmit`
Expected: PASS (semua), 0 error.

- [ ] **Step 6: Commit**
```bash
git add public/models/props public/textures/kiosk src/lib/three/layoutCContract.ts src/lib/constants/exhibition.ts tests/layout-c
git commit -m "feat(layout-c): add contract constants, footprint/kiosk assets and GLB contract test"
```

---

### Task 2: `buildLayoutCRegistry()` — pemetaan 81 node ke registry bertipe

**Files:**
- Create: `src/lib/three/layoutCRegistry.ts`
- Create: `tests/layout-c/helpers/layoutFixture.ts`
- Test: `tests/layout-c/p1/layout-registry.test.ts`

**Interfaces:**
- Consumes: semua ekspor Task 1.
- Produces:
```ts
export interface SeatAnchorC {
  id: SeatNodeId;
  position: [number, number, number]; // world
  nodeYaw: number;                     // radian, Euler 'YXZ' dari world quaternion
}
export interface LayoutCRegistry {
  slotModels: THREE.Object3D[];        // panjang 32, index = slotIndex 0-based
  slotPosters: THREE.Mesh[];           // panjang 32
  seats: Record<SeatNodeId, SeatAnchorC>;
  navFloor: THREE.Mesh;
  colliderWall: THREE.Mesh;
  hero: { slot: THREE.Object3D; statue: THREE.Object3D; collider: THREE.Mesh };
  directoryTotem: THREE.Object3D;
  directoryMapMaterial: THREE.MeshStandardMaterial;
}
export type RegistryBuildResult =
  | { ok: true; registry: LayoutCRegistry }
  | { ok: false; missing: string[] };    // nama eksak yang hilang, urut sesuai LAYOUT_C_REQUIRED_NODE_NAMES, + 'MAT_Directory_Map' bila material tak ditemukan
export function buildLayoutCRegistry(root: THREE.Object3D): RegistryBuildResult;
```
- Produces (helper test): `makeLayoutCFixture(opts?: { omit?: string[]; rename?: Record<string, string>; directoryMaterialAsArray?: boolean }): THREE.Group` — semua 81 node; `Slot_Poster_*`, `Nav_Floor`, `Collider_Wall`, hero collider sebagai `Mesh`; kursi `Object3D` di `y = 0.45` dengan yaw dari data GLB (`Seat_Lounge_01..03 = -π/2`, `Seat_Lounge_04 = 0`); totem berisi mesh bermaterial `MeshStandardMaterial({ name: 'MAT_Directory_Map' })`.

- [ ] **Step 1: Tulis test yang gagal** — nama test & assertion:
  - `maps all 81 nodes`: `ok === true`; `registry.slotModels[4].name === 'Slot_Model_05'`; `registry.slotPosters.length === 32`; `Object.keys(registry.seats).length === 10`; `registry.seats.Seat_Lounge_01.position[1]` ≈ `0.45`; `registry.seats.Seat_Lounge_01.nodeYaw` ≈ `-Math.PI / 2`.
  - `reports exact missing names`: fixture `omit: ['Slot_Poster_07', 'Collider_Wall']` → `{ ok: false, missing: ['Slot_Poster_07', 'Collider_Wall'] }`.
  - `rejects suffixed duplicates`: `rename: { Seat_Lounge_01: 'Seat_Lounge_01_1' }` → `missing` berisi `'Seat_Lounge_01'`.
  - `finds directory material inside material arrays`: `directoryMaterialAsArray: true` → `ok === true` dan `registry.directoryMapMaterial.name === 'MAT_Directory_Map'`.
  - `reports missing directory material`: totem tanpa material bernama → `missing` berisi `'MAT_Directory_Map'`.
  - `uses world transforms`: bungkus fixture dalam group dengan `position.x = 5` → `seats.Seat_Courtyard_02.position[0]` bertambah 5.

- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run tests/layout-c/p1/layout-registry.test.ts` → FAIL (module not found).

- [ ] **Step 3: Implementasi `buildLayoutCRegistry`** — satu `root.updateMatrixWorld(true)` lalu satu `traverse` yang mengisi `Map<string, Object3D>` hanya untuk nama yang ada di `LAYOUT_C_REQUIRED_NODE_NAMES` (pencocokan eksak, kemunculan pertama). Material dicari dengan menelusuri mesh di bawah totem (`Array.isArray(material) ? material : [material]`). Gunakan vektor scratch di level modul seperti `layoutC.ts`.

- [ ] **Step 4: Jalankan test + typecheck** → PASS, 0 error.

- [ ] **Step 5: Commit** — `git commit -m "feat(layout-c): typed node registry for museum_layout_c contract"`

---

### Task 3: Sambungkan registry ke `LayoutCArchitecture` + `exhibitionStore`

**Files:**
- Modify: `src/stores/exhibitionStore.ts`
- Modify: `src/components/three/LayoutCArchitecture.tsx`
- Create: `src/lib/three/helperMesh.ts`
- Test: `tests/layout-c/p1/layout-architecture.test.tsx`

**Interfaces:**
- Consumes: `buildLayoutCRegistry`, `LayoutCRegistry` (Task 2).
- Produces (`exhibitionStore`): field `layoutRegistry: LayoutCRegistry | null` (awal `null`), `layoutContractMissing: string[]` (awal `[]`), aksi `setLayoutRegistry(registry: LayoutCRegistry | null): void`, `setLayoutContractMissing(missing: string[]): void`.
- Produces (`helperMesh.ts`): `makeInvisibleRaycastable(mesh: THREE.Mesh): void` — untuk setiap material: `transparent = true`, `opacity = 0`, `depthWrite = false`, `colorWrite = false`; `mesh.visible` tetap `true`. Pindahkan logika yang sekarang inline di `LayoutCArchitecture` ke sini.

- [ ] **Step 1: Tulis test yang gagal** (mock drei `useGLTF` → `{ scene: makeLayoutCFixture() }`):
  - `loads only museum_layout_c`: `useGLTFMock` dipanggil hanya dengan `MUSEUM_LAYOUT_URL`; tidak pernah dengan `HERO_MODEL_URL`.
  - `publishes registry`: setelah render, `useExhibitionStore.getState().layoutRegistry?.slotModels).toHaveLength(32)`.
  - `keeps helper meshes raycastable`: `Collider_Wall`, `Nav_Floor`, `Hero_Joseph_Plateau_Collider` → `visible === true` dan `material.colorWrite === false`.
  - `tags hero collider`: `registry.hero.collider.userData.interactable === 'hero'`.
  - `renders and records missing nodes`: fixture `omit: ['Nav_Floor']` → render tidak throw; `layoutContractMissing` = `['Nav_Floor']`; `layoutRegistry === null`; `console.error` dipanggil tepat 1× walau di-rerender.
  - `disposes on unmount`: `unmount()` → `layoutRegistry === null`; `useGLTF.clear` dipanggil dengan `MUSEUM_LAYOUT_URL`.

- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run tests/layout-c/p1/layout-architecture.test.tsx` → FAIL.

- [ ] **Step 3: Implementasi** — di `useMemo([scene])`: panggil `buildLayoutCRegistry(scene)`; bila `ok`, terapkan `makeInvisibleRaycastable` pada `colliderWall`, `navFloor`, `hero.collider` dan set `hero.collider.userData.interactable = 'hero'`. Publikasi ke store di `useEffect`; reset `setLayoutRegistry(null)` di cleanup. Pertahankan `extractLayoutCAnchors` + `setLayoutAnchors` + waypoint yang ada (masih dipakai `BoothSlot` & VR teleport). Log error memakai ref agar hanya sekali per `scene`.

- [ ] **Step 4: Jalankan test task + suite phase lama yang menyentuh file ini**
Run: `npx vitest run tests/layout-c/p1 tests/phase5 && npx tsc --noEmit`
Expected: PASS, 0 error.

- [ ] **Step 5: Verifikasi browser** — `npm run dev`, buka `http://localhost:3000/exhibition`, masuk mode non-VR: museum tampil utuh dan DevTools console tidak berisi error kontrak Layout C. (Verifikasi kuantitatif `contractMissing = []` ada di Task 6.)

- [ ] **Step 6: Commit** — `git commit -m "feat(layout-c): publish node registry from LayoutCArchitecture"`

---

### Task 4: Hybrid lighting di `SceneCanvas`

**Files:**
- Create: `src/lib/three/lightingConfig.ts`
- Create: `src/lib/three/roomEnvironment.ts`
- Create: `src/components/three/HybridLighting.tsx`
- Modify: `src/components/three/SceneCanvas.tsx`
- Test: `tests/layout-c/p1/hybrid-lighting.test.tsx`, `tests/layout-c/p1/no-realtime-lights.test.ts`

**Interfaces:**
- Produces (`lightingConfig.ts`):
```ts
export const HYBRID_LIGHTING = {
  toneMappingExposure: 1.05,
  environmentIntensity: 0.65,
  roomEnvironmentSigma: 0.04,
  hemisphere: { sky: 0xfff8ec, ground: 0x6e5643, intensity: 0.75 },
  sun: { color: 0xfff4e0, intensity: 1.1, position: [10, 22, 8] as const },
} as const;
export function applyHybridToneMapping(gl: Pick<THREE.WebGLRenderer, 'toneMapping' | 'toneMappingExposure'>): void;
```
- Produces (`src/lib/three/roomEnvironment.ts`): `createRoomEnvironmentMap(gl: THREE.WebGLRenderer): { texture: THREE.Texture; dispose(): void }` — `PMREMGenerator(gl).fromScene(new RoomEnvironment(), HYBRID_LIGHTING.roomEnvironmentSigma)`; `dispose()` men-dispose render target, PMREM generator, dan `RoomEnvironment`. Dipisah agar test cukup me-`vi.mock` modul ini (jsdom tidak punya WebGL).
- Produces (`HybridLighting.tsx`): `HybridLighting(): JSX.Element` — render hemisphere + directional; `useEffect` memanggil `createRoomEnvironmentMap(gl)`, set `scene.environment = texture` & `scene.environmentIntensity = 0.65`; cleanup: `scene.environment = null` lalu `dispose()`.

- [ ] **Step 1: Tulis test yang gagal**
  - `applyHybridToneMapping sets ACES 1.05`: objek `{ toneMapping: THREE.NoToneMapping, toneMappingExposure: 1 }` → `THREE.ACESFilmicToneMapping`, `1.05`.
  - `HybridLighting renders exactly one hemisphere + one directional with PRD values`: render dengan fiber mock (`useThree` → `{ gl: {}, scene: new THREE.Scene() }`) dan `vi.mock('@/lib/three/roomEnvironment')` yang mengembalikan `{ texture: new THREE.Texture(), dispose: disposeSpy }`; `container.querySelectorAll('hemispherelight')` panjang 1, `directionallight` panjang 1, `pointlight|spotlight|ambientlight` 0; `scene.environment` = tekstur mock; `scene.environmentIntensity === 0.65`.
  - `disposes PMREM env on unmount`: setelah `unmount()`, `scene.environment === null` dan `disposeSpy` terpanggil 1×.
  - `no-realtime-lights.test.ts`: baca semua `*.tsx` di `src/components/three/` kecuali `Inspect3DCanvas.tsx`; regex `/<(pointLight|spotLight|ambientLight)\b/` tidak cocok di file mana pun; regex `/<directionalLight\b/` muncul total tepat 1×.

- [ ] **Step 2: Jalankan, pastikan gagal** — FAIL (`SceneCanvas.tsx` masih punya `<ambientLight>`; module belum ada).

- [ ] **Step 3: Implementasi** — `SceneCanvas`: hapus `<ambientLight>` & `<hemisphereLight>` lama dan `<color attach="background">`; tambah `onCreated={({ gl }) => applyHybridToneMapping(gl)}` dan render `<HybridLighting />` sebelum `children`.

- [ ] **Step 4: Jalankan test + typecheck** — `npx vitest run tests/layout-c/p1 tests/phase1/scene-loader.test.tsx && npx tsc --noEmit` → PASS.

- [ ] **Step 5: Verifikasi visual** — `npm run dev` → `/exhibition` non-VR, berdiri di Lobby menghadap lantai kayu: tekstur papan `plank_flooring_04` terlihat, tidak ada area putih silau; kuningan pelat pedestal memantulkan IBL. Bandingkan dengan `../tugas-assets-3d-web-exhibition/render/fase_a_wood_floor_lobby.png`.

- [ ] **Step 6: Commit** — `git commit -m "feat(scene): hybrid lighting ACES + RoomEnvironment IBL + hemi + single sun"`

---

### Task 5: `WindowSkybox` siang cerah permanen (prosedural)

**Files:**
- Modify: `src/components/three/WindowSkybox.tsx`
- Create: `src/lib/three/clearDaySky.ts`
- Modify: `tests/phase5/window-skybox.test.tsx` (ganti assertion pemuatan tekstur dengan perilaku baru)
- Test: `tests/layout-c/p1/clear-day-sky.test.ts`

**Interfaces:**
- Produces (`clearDaySky.ts`):
```ts
export const CLEAR_DAY_SKY_COLORS = {
  zenith: '#3d7cc9', upper: '#7fb2e5', horizon: '#f3dcb8', ground: '#d8c6a5',
} as const;
export const CLEAR_DAY_SKY_RADIUS_M = 120;
export function skyColorAtElevation(normalizedY: number, out: THREE.Color): THREE.Color;
// normalizedY ∈ [-1,1]: y<=0 → lerp ground→horizon (y=-1 ground, y=0 horizon); 0..0.25 → horizon→upper; 0.25..1 → upper→zenith. Interpolasi di ruang warna linear.
export function buildClearDaySkyGeometry(radius?: number): THREE.SphereGeometry; // 32×20 segmen, atribut 'color' terisi skyColorAtElevation(vertex.y / radius)
```
- `WindowSkybox(): JSX.Element` tanpa props; mesh `Window_Skybox_ClearDay` dengan `MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false, toneMapped: false, fog: false })`, `raycast` no-op, `frustumCulled = false`, `renderOrder = -10`, mengikuti posisi kamera di `useFrame` (pertahankan perilaku sekarang). Geometri & material di-dispose saat unmount. `DEFAULT_SKYBOX_URL` dihapus.

- [ ] **Step 1: Tulis test yang gagal**
  - `zenith/horizon/ground anchors`: `skyColorAtElevation(1)` ≈ `zenith` (toleransi 1e-3 per kanal), `(0)` ≈ `horizon`, `(-1)` ≈ `ground`; `(0.25)` ≈ `upper`.
  - `monotonic blue toward zenith`: kanal biru `skyColorAtElevation(0.6).b > skyColorAtElevation(0.1).b`.
  - `geometry carries vertex colors`: `buildClearDaySkyGeometry().getAttribute('color').count === position.count`.
  - (rewrite `window-skybox.test.tsx`) `renders without props, no texture loader, no night mode`: `THREE.TextureLoader.prototype.load` spy tidak dipanggil; material `vertexColors === true` & `toneMapped === false`; sumber file `WindowSkybox.tsx` tidak mengandung `/night|malam/i`.

- [ ] **Step 2: Jalankan, pastikan gagal** — FAIL.

- [ ] **Step 3: Implementasi** `clearDaySky.ts` + rewrite `WindowSkybox.tsx`. Cari pemakai `DEFAULT_SKYBOX_URL`/`textureUrl` (`git grep -n "DEFAULT_SKYBOX_URL\|textureUrl=" src`) dan hapus. File `public/textures/skybox-360.webp` dibiarkan (tidak dirujuk lagi) — hapus di commit yang sama bila `git grep skybox-360` kosong.

- [ ] **Step 4: Jalankan test + typecheck** — `npx vitest run tests/layout-c/p1 tests/phase5/window-skybox.test.tsx && npx tsc --noEmit` → PASS.

- [ ] **Step 5: Verifikasi visual** — `/exhibition`: lihat ke atas melalui oculus Courtyard (sekitar `(0, -1.5)`) dan skylight Hall Utama: langit biru cerah, horizon hangat terlihat lewat jendela kaca; tidak ada tombol/teks mode malam di HUD.

- [ ] **Step 6: Commit** — `git commit -m "feat(scene): lock WindowSkybox to procedural clear-day sky"`

---

### Task 6: `SceneDiagnostics` (`?diag=1`) — alat ukur untuk verifikasi plan 1–5

**Files:**
- Create: `src/lib/three/diagnostics.ts`
- Create: `src/components/three/SceneDiagnostics.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (mount di dalam `<SceneLoader>`)
- Test: `tests/layout-c/p1/diagnostics.test.ts`

**Interfaces:**
- Produces (`diagnostics.ts`):
```ts
export interface SceneDiagSnapshot {
  fps: number;              // rata-rata bergerak 60 frame terakhir
  textures: number;         // gl.info.memory.textures
  geometries: number;       // gl.info.memory.geometries
  drawCalls: number;        // gl.info.render.calls
  contractMissing: string[];// dari exhibitionStore.layoutContractMissing
  remoteAvatars: number;    // jumlah remotePlayerIds
}
export function isDiagEnabled(search: string): boolean; // true hanya bila query diag=1
export function createFpsMeter(windowSize?: number): { push(deltaSeconds: number): number }; // default 60; abaikan delta <= 0 / non-finite
```
- `SceneDiagnostics(): null` — hanya aktif jika `isDiagEnabled(window.location.search)`; tiap 500 ms menulis `window.__EXHIBITION_DIAG__: SceneDiagSnapshot`. Deklarasikan tipe global di `src/types/diagnostics.d.ts`.

- [ ] **Step 1: Tulis test yang gagal** — `isDiagEnabled('?diag=1') === true`, `('?diag=0')`, `('')`, `('?x=diag=1')` → `false`; `createFpsMeter(4)` setelah push `1/60` ×4 → `≈60`; push `0`, `NaN` tidak mengubah hasil.
- [ ] **Step 2: Jalankan, pastikan gagal.**
- [ ] **Step 3: Implementasi.** Komponen membaca `useThree().gl.info`; tidak merender apa pun; tidak aktif di produksi tanpa query.
- [ ] **Step 4: Jalankan test + typecheck** → PASS.
- [ ] **Step 5: Verifikasi browser (penutup Plan 1)** — `/exhibition?diag=1` non-VR, tunggu tur siap, console:
  `__EXHIBITION_DIAG__.contractMissing` → `[]` (0 node null); `__EXHIBITION_DIAG__.fps` ≥ 60 di desktop; catat `textures` sebagai baseline untuk Plan 4 Task 6.
- [ ] **Step 6: Full suite + commit**
Run: `npx vitest run && npx tsc --noEmit` → semua PASS.
`git commit -m "feat(scene): opt-in scene diagnostics overlay data (?diag=1)"`
