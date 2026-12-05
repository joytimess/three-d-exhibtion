# Web 3D Metaverse Exhibition v2.0.0 — UI Overhaul, Unified Admin Dashboard, Categories & 3D Curtain Onboarding — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Every task follows superpowers:test-driven-development (RED → GREEN → commit) and superpowers:verification-before-completion (run the command, read the output, then claim).

**Goal:** Ship v2.0.0: Editorial Light Gallery 60–30–10 UI, Admin-only unified `/dashboard`, normalized pre-cinema `categories`, `draft | published` publication model, Pre-Tour Asset Loading Progress Bar, rigged `.glb` avatars, and a first-visit Three.js 3D Curtain + Z-axis zoom-in onboarding.

**Architecture:** Supabase schema is migrated in place (new migrations `0003`/`0004`; `0001`/`0002` stay untouched). All admin writes go through Next.js Route Handlers (`/api/booths`, `/api/booths/[id]`) that re-validate with the same pure validator the client uses (`src/lib/validation/booth.ts`), using the admin's cookie session (RLS `is_admin()`); the service-role key is used **only** by the CLI seeder under `scripts/` and never imported from `src/`. The 3D gallery swaps the auto-expand modular corridor for the fixed 32-slot `museum_layout_c.glb` whose `Slot_Model_01..32` anchors drive booth placement; a Zustand pre-tour store aggregates in-canvas asset probes (sharing drei's `useGLTF` cache) into a weighted `0–100%` bar.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind CSS v4 (`@theme` tokens), `next/font/google`, Three.js r175 + `@react-three/fiber` 9 + `@react-three/drei` 10 (`useGLTF`, `SkeletonUtils`), Zustand 5, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Vitest 3 + Testing Library + jsdom, `tsx` (new devDependency, CLI only).

**Spec:** `docs/gemini-code-1796446607194.md` (PRD v2.0.0, 2026-12-05). The task prompt names `docs/prd-v2-ui-dashboard-onboarding.md`; that file does not exist in the repo, so the Gemini PRD plus the exact values in the task prompt (HEX tokens, fonts, category names, milestone scopes) are treated as the approved spec. Asset contract: `../tugas-assets-3d-web-exhibition/prd_00_master_3d_production_layout_c.md` and `../tugas-assets-3d-web-exhibition/docs/prd_interior_museum_dan_karakter_lowpoly.md`. Repo rules: `AGENTS.md`, `docs/MASTER_CONTEXT.md`.

**Branch:** create `feat/v2-ui-dashboard-onboarding` from `feat/phase-5-blender-polish` (Phase 5 is not merged to `main` yet and v2 builds on it).

---

## Codebase Inspection Findings (inputs to this plan)

| Finding | Location | Consequence for v2 |
| :--- | :--- | :--- |
| `user_role` = `('exhibitor','admin')`, `booth_status` = `('pending_review','approved','rejected','archived')`, `booths.category text`, `rejection_reason`, partial unique slot index `WHERE status='approved'`, RPCs `approve_booth`/`reject_booth`, trigger `handle_new_user` inserting `'exhibitor'` | `supabase/migrations/0001_initial_schema.sql` | Rewritten by new migration `0003` (Postgres cannot drop enum values → recreate types). |
| RLS lets owners insert `pending_review`, storage lets users write `models/<uid>/…` | `supabase/migrations/0002_rls_and_storage.sql` | Replaced by admin-only policies in `0004`. |
| `/admin/curation` + `CurationQueue` + `approveBooth`/`rejectBooth`/`fetchPendingBooths` | `src/app/admin/curation/page.tsx`, `src/components/admin/CurationQueue.tsx`, `src/lib/supabase/booths.ts` | **Deleted.** They cannot compile against the M1 types, so deletion happens in **M1 Task 3** (not M2); M2 adds the redirect. |
| Login has sign-up mode, "Supabase" copy, no password toggle, redirects to `/exhibition` | `src/app/login/page.tsx` | Rebuilt in M2. |
| Upload form (634 lines) inserts directly from the browser via `submitBooth` | `src/components/dashboard/UploadBoothForm.tsx` | Replaced in M3 by `UploadWorkForm` + `/api/booths`. |
| Capsule avatars (`CapsuleGeometry` torso, sphere/octahedron/box heads) + presets `cyan-explorer`/`amber-curator`/`violet-maker` | `src/components/three/LowPolyAvatar.tsx`, `src/lib/multiplayer/avatarPresets.ts` | **Deleted/replaced** in M4 by `RiggedAvatar` + presets `terracotta`/`sage`/`charcoal`. `stepAvatarTransform` (lerp) is kept by moving it. |
| HUD: 4 buttons top-right incl. `Upload Karya`, `Kurasi Admin`; bottom hint pill at `bottom-4` overlapping chat | `src/components/exhibition/ExhibitionExperience.tsx:646-729`, `ChatHud2D.tsx` | Rebuilt in M4 (`ExhibitionHud`, `MobileMenuSheet`, `HintToast`). |
| Dark theme: `body { background:#0b0f17 }`, Canvas `<color args={['#0b0f17']}>`, cyan/indigo/slate classes everywhere | `src/app/globals.css`, `SceneCanvas.tsx`, all components | Purged in M2 Task 1. |
| Home renders `<SceneLoader/>` in an `h-64` black box | `src/app/page.tsx` | Rebuilt as Editorial Split in M5. |
| Architecture = 3 modular GLBs (`start_lobby`, `gallery_segment`, `end_cap`), slot math `calculateBoothTransform`, walk clamp to corridor `x ∈ [-2.6, 2.6]`, segment-based load zones | `src/lib/three/blenderContract.ts:35`, `layout.ts`, `navigation.ts` | Gallery switches to `museum_layout_c.glb` (32 fixed slots) in M4 Task 2. |
| `museum_layout_c.glb` (3.9 MB, Draco, nodes `Slot_Model_01..32`, `Slot_Poster_01..32`, `Seat_Lounge_01..04`, `Seat_Courtyard_01..06`, `Nav_Floor`, `Collider_Wall`, `Hero_Slot_Joseph_Plateau`, **no `Waypoint_*`**) and `avatar_01_terracotta.glb` / `avatar_02_sage.glb` / `avatar_03_charcoal.glb` (1 skin, clips `Idle`,`Walk`,`Sitting`) | `../tugas-assets-3d-web-exhibition/export/` | Copied into `public/models/…` in M4 Task 1. VR gaze teleport needs `Waypoint_*` → generated runtime waypoints in front of each slot (M4 Task 2) so `GazeReticle`/`parseVrGazeTarget` stay unchanged (PRD non-goal). |
| No ESLint config exists (`next lint` would prompt interactively) | repo root | M6 Task 1 adds `eslint.config.mjs`. |
| No `graphify-out/` | repo root | `graphify update .` step is skipped unless the graph exists. |

## Global Constraints

- **Colors (exact, no others in UI):** `#FFFAE7` canvas · `#FFFFFF` surface · `#EFEDEA` muted · `#DEDBC8` line · `#18171F` ink · `#2F2F32` ink-soft · `#DAED39` accent · `#EDFA39` accent-hover · `#2498EF` info · `#FF2875` danger/error · `#FEAD38` warning/draft · `#8CBA4D` success/published. Ratio 60 (canvas/surface/muted/line) – 30 (ink) – 10 (accent).
- **Fonts:** display `Barlow Condensed` (headings) + `Anton` (poster numerals/wordmark only), body `Plus Jakarta Sans`, mono `Space Mono` (labels, counters, slot codes).
- **Forbidden after M2:** `#0B0F17` (any case), Tailwind `cyan-*`, `purple-*`, `violet-*`, `indigo-*`, `fuchsia-*`, `slate-9xx` classes, and the word "Supabase" in any user-visible copy.
- **Roles:** only anonymous Guest Visitor and `admin`. No `exhibitor` anywhere (SQL enum, TS types, copy). No sign-up UI.
- **Booth status:** exactly `draft | published`; UI labels `Draft` / `Tayang`. Visitors (anon) see only `published`.
- **Categories (exact names, this order):** `Thaumatrope`, `Zoetrope`, `Flipbook / Kineograph`, `Praxinoscope`, `Zoopraxiscope`, `Phenakistoscope`; slugs `thaumatrope`, `zoetrope`, `flipbook-kineograph`, `praxinoscope`, `zoopraxiscope`, `phenakistoscope`.
- **Capacity:** 32 slots (`MAX_EXHIBITION_SLOTS = 32`), stored `slot_index` 0..31 ↔ node `Slot_Model_{01..32}`; UI shows `Slot 01..32`.
- **Upload limits:** `.glb` ≤ 8 MB and ≤ 80,000 triangles; poster ≤ 3 MB (WebP/PNG/JPG by magic bytes). Storage bucket `exhibition-assets`.
- **Validation:** `required all` on client **and** server; server failures return `400` (malformed JSON), `401` (no session), `403` (not admin), `409` (slot taken), `422` (field errors `{ errors: Record<field, message> }`) and remove the uploaded Storage objects.
- **Onboarding:** `localStorage` key `exhibition_onboarding_v1`, value `'completed'`, every access wrapped in `try/catch`; `100dvh`; stage thresholds 0–24% / 24–50% / 50–76% / 76–100%; Stage 02 `selectedMode: null`, scroll locked until a mode is chosen; skip via `Lewati` button or `Esc`; replay from Home; bypass for `/exhibition?booth=…`, `/login`, `/dashboard`; full `dispose()` on unmount.
- **Curtain:** pleated, color `#18171F` with `#DAED39` trim.
- **Pre-tour loader:** stages (a) published booths + categories metadata, (b) `museum_layout_c.glb`, (c) `avatar_01..03.glb`, (d) initial-area published models + posters; min `300ms` display at 100% before fade; error state uses `#FF2875` with `Coba Lagi` / `Kembali`.
- **Avatars:** `avatar_01_terracotta.glb` (`Terracotta`), `avatar_02_sage.glb` (`Sage`), `avatar_03_charcoal.glb` (`Charcoal`); clips `Idle`/`Walk`/`Sitting`; seat height `0.45 m`; per-instance `SkeletonUtils.clone`.
- **HUD:** single-row top bar; mobile (< 640 px) secondary actions in a bottom sheet; chat collapsed by default; control hint is a 4 s toast.
- **Repo rules (AGENTS.md):** every `<Canvas>` component is `'use client'` and loaded with `next/dynamic(…, { ssr: false })`; no allocations or `setState` inside `useFrame`; clamp `delta ≤ 0.1`; dispose geometries/materials/textures on unmount; never expose service-role keys to client code; RLS on every table/bucket.
- **Copy language:** Indonesian UI copy (existing convention).

## Review Focus

1. **`localStorage` throws (Safari private mode, blocked storage)** → onboarding still shows, can be completed/skipped, navigation still happens; nothing crashes. *Test pinned in M5 Task 1 (`storage helpers swallow SecurityError`).*
2. **One initial-area booth `.glb` 404s or times out** → loader must not hang at <100% or go to fatal error; that booth is counted as a bad booth, the bar completes, and the `#FEAD38` banner reports it. Only building/avatar/metadata failures are fatal. *Test pinned in M4 Task 3 (`booth failure is non-fatal`).*
3. **Two admins submit the same slot concurrently** → second request gets `409` with `errors.slot_index`, its Storage objects are removed, first stays intact. *Test pinned in M3 Task 2 (`maps 23505 to 409 and rolls back`).*
4. **Scroll-lock bypass at Stage 02 via keyboard (`PageDown`, `Space`, `End`), touch fling, or scrollbar drag** → progress never exceeds the lock point while `selectedMode === null`. *Test pinned in M5 Task 1 (`clampProgress` cases) and M5 Task 3 (`End key does not pass lock`).*
5. **WebGL2 unavailable or `prefers-reduced-motion: reduce` on first visit** → onboarding falls back to the 2D stage cards (no Canvas) and still enforces mode selection before `Mulai Tur Pameran`. *Test pinned in M5 Task 3 (`2D fallback enforces mode`).*

## File Map

**Create**

| Path | Responsibility |
| :--- | :--- |
| `supabase/migrations/0003_v2_admin_categories_schema.sql` | Enums, `categories` + seed, `booths` reshaping, drop RPCs/trigger |
| `supabase/migrations/0004_v2_rls_storage.sql` | Admin-only RLS for `booths`/`categories`/`profiles`/storage |
| `scripts/lib/seedSuperadmin.ts`, `scripts/seed-superadmin.ts` | Idempotent superadmin provisioning (logic + CLI entry) |
| `scripts/verify-v2-assets.mjs` | Node-contract check for Layout C + avatar GLBs |
| `scripts/verify-rls-draft-isolation.mjs` | Anon-key live check: no `draft` rows, 6 categories |
| `scripts/check-service-role-leak.mjs` | Scans `.next/static/` for service-role key/marker |
| `src/lib/constants/categories.ts` | `PRE_CINEMA_CATEGORIES` |
| `src/lib/supabase/categories.ts` | `fetchCategories` |
| `src/lib/auth/admin.ts` | `getAdminSession` |
| `src/lib/dashboard/workspace.ts` | Counters + filters (pure) |
| `src/lib/validation/booth.ts` | Shared required-all validator |
| `src/lib/supabase/storagePaths.ts` | `storagePathFromPublicUrl` (public URL → bucket path) |
| `src/lib/constants/theme.ts` | `THEME_HEX` for Three.js / canvas textures |
| `src/lib/api/boothsHandler.ts` | Testable core of `POST /api/booths` + `PATCH/DELETE /api/booths/[id]` |
| `src/app/api/booths/route.ts`, `src/app/api/booths/[id]/route.ts`, `src/app/api/categories/route.ts` | Route Handlers (thin) |
| `src/app/dashboard/page.tsx` | Admin workspace page |
| `src/components/ui/*` (`Button.tsx`, `Badge.tsx`, `Banner.tsx`, `Switch.tsx`) | Token-based primitives |
| `src/components/dashboard/DashboardWorkspace.tsx`, `CounterStrip.tsx`, `WorkFilters.tsx`, `WorksTable.tsx`, `WorkDetailDrawer.tsx` | Dashboard UI |
| `src/components/dashboard/upload/UploadWorkForm.tsx`, `DropZone.tsx` | Upload UI |
| `src/lib/three/layoutC.ts` | Slot anchors, runtime waypoints, walk bounds, distance load zones |
| `src/components/three/LayoutCArchitecture.tsx` | Renders Layout C, publishes anchors to store |
| `src/lib/loading/preTour.ts`, `src/stores/preTourStore.ts` | Manifest + weighted progress |
| `src/components/exhibition/PreTourLoader.tsx`, `src/components/three/AssetProbe.tsx` | Overlay + in-canvas probes |
| `src/lib/multiplayer/avatarMotion.ts` | `stepAvatarTransform` (moved) + clip mapping |
| `src/components/three/RiggedAvatar.tsx` | Rigged GLB avatars layer |
| `src/components/exhibition/ExhibitionHud.tsx`, `MobileMenuSheet.tsx`, `HintToast.tsx`, `ReadinessPill.tsx`, `CategoryBadge.tsx` | Responsive HUD |
| `src/lib/vr/enterExperience.ts` | Shared Non-VR/VR entry (gesture-safe) |
| `src/lib/onboarding/storage.ts`, `src/lib/onboarding/stages.ts` | Persistence + scroll math (pure) |
| `src/components/onboarding/CurtainOnboarding.tsx`, `OnboardingStageCards.tsx`, `three/CurtainScene.tsx` | Onboarding |
| `src/components/home/HomeGate.tsx` | First-visit gate + replay |
| `eslint.config.mjs` | Flat ESLint config |
| `tests/v2/m1..m6/*.test.ts(x)` | v2 tests |

**Delete**

`src/app/admin/curation/page.tsx`, `src/components/admin/CurationQueue.tsx`, `tests/phase2/curation-queue.test.tsx` (M1 T3) · `tests/phase1/auth-login.test.tsx` (M2 T3, replaced) · `src/components/dashboard/UploadBoothForm.tsx` (M3 T3) · `src/components/three/LowPolyAvatar.tsx`, `tests/phase3/low-poly-avatar.test.ts` (M4 T5) · `src/components/three/ModularArchitecture.tsx` usage in `/exhibition` (file kept only if still imported by tests; M4 T2 decides by `grep`).

**Modify (main)**

`src/types/database.ts`, `src/lib/supabase/booths.ts`, `src/lib/supabase/redirect.ts`, `src/lib/constants/exhibition.ts`, `src/lib/exhibition/directory.ts`, `src/lib/multiplayer/avatarPresets.ts`, `src/stores/exhibitionStore.ts`, `src/stores/multiplayerStore.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/exhibition/page.tsx`, `src/app/dashboard/upload/page.tsx`, `src/components/exhibition/*`, `src/components/three/{SceneCanvas,BoothSlot,NonVrControls,SofaInteraction}.tsx`, `src/lib/three/navigation.ts`, `next.config.ts`, `package.json`, `.env.local.example`.

---

# M1 — Database Schema, `categories`, RLS & Superadmin CLI Seeder

### Task M1.1: Schema migration `0003` (enums, categories, booths reshape, drop curation)

**Files:**
- Create: `supabase/migrations/0003_v2_admin_categories_schema.sql`
- Test: `tests/v2/m1/migration-0003-sql.test.ts`

**Interfaces:**
- Produces (DB): `public.user_role = ('admin')`; `public.booth_status = ('draft','published')`; table `public.categories(id uuid pk default gen_random_uuid(), slug text unique not null, name text unique not null, sort_order smallint unique not null check (sort_order between 1 and 6), created_at timestamptz not null default now())`; `public.booths.category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT`, index `booths_category_id_idx`; `booths.slot_index integer NOT NULL CHECK (slot_index BETWEEN 0 AND 31)` with unique index `booths_slot_index_uidx` (all statuses — a draft reserves its slot); `booths.owner_id` nullable, `ON DELETE SET NULL`; columns `category` (text) and `rejection_reason` dropped; functions `approve_booth`, `reject_booth`, `handle_new_user` and trigger `on_auth_user_created` dropped; `set_updated_at` and `is_admin` kept.

- [ ] **Step 1: Write the failing test** (string assertions over the SQL file, same style as `tests/phase1/schema-sql.test.ts`)

```ts
const sql = readFileSync('supabase/migrations/0003_v2_admin_categories_schema.sql', 'utf8');
const norm = sql.replace(/\s+/g, ' ');
it('recreates booth_status as draft|published', () => {
  expect(norm).toMatch(/CREATE TYPE public\.booth_status AS ENUM \('draft', 'published'\)/);
});
it('recreates user_role without exhibitor', () => {
  expect(norm).toMatch(/CREATE TYPE public\.user_role AS ENUM \('admin'\)/);
  expect(norm.match(/'exhibitor'/g)?.length ?? 0).toBeLessThanOrEqual(1); // only in the DELETE of legacy rows
});
it.each([
  ['thaumatrope', 'Thaumatrope', 1], ['zoetrope', 'Zoetrope', 2],
  ['flipbook-kineograph', 'Flipbook / Kineograph', 3], ['praxinoscope', 'Praxinoscope', 4],
  ['zoopraxiscope', 'Zoopraxiscope', 5], ['phenakistoscope', 'Phenakistoscope', 6],
])('seeds %s idempotently', (slug, name, order) => {
  expect(norm).toContain(`('${slug}', '${name}', ${order})`);
});
it('seed is idempotent', () => expect(norm).toMatch(/ON CONFLICT \(slug\) DO UPDATE/));
it('adds NOT NULL indexed category FK', () => {
  expect(norm).toMatch(/ALTER COLUMN category_id SET NOT NULL/);
  expect(norm).toMatch(/CREATE INDEX booths_category_id_idx ON public\.booths \(category_id\)/);
});
it('enforces 32 unique slots', () => {
  expect(norm).toMatch(/CHECK \(slot_index BETWEEN 0 AND 31\)/);
  expect(norm).toMatch(/CREATE UNIQUE INDEX booths_slot_index_uidx ON public\.booths \(slot_index\)/);
});
it('drops curation RPCs and exhibitor trigger', () => {
  expect(norm).toContain('DROP FUNCTION IF EXISTS public.approve_booth(uuid, integer)');
  expect(norm).toContain('DROP FUNCTION IF EXISTS public.reject_booth(uuid, text)');
  expect(norm).toContain('DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users');
  expect(norm).toContain('DROP FUNCTION IF EXISTS public.handle_new_user()');
});
it('runs in one transaction', () => { expect(norm).toMatch(/^.*BEGIN;/); expect(norm.trim()).toMatch(/COMMIT;$/); });
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m1/migration-0003-sql.test.ts` → FAIL (`ENOENT`).

- [ ] **Step 3: Write the migration.** Order inside `BEGIN; … COMMIT;` (the order is the decision; policies referencing the old enum must go first):
  1. Drop every `booths`/`profiles` policy from `0002` (`booths_select_approved_own_or_admin`, `booths_insert_own_pending`, `booths_update_own_editable`, `booths_update_admin`, `booths_delete_own_or_admin`, `profiles_select_public`, `profiles_update_own_non_role`, `profiles_update_admin`) and the storage policies `exhibition_assets_auth_*_own_folder` — `0004` recreates them.
  2. Drop RPCs, trigger, `handle_new_user()`, index `booths_approved_slot_index_uidx`, constraint `booths_approved_slot_not_null`.
  3. `CREATE TABLE public.categories …`; `INSERT … VALUES (slug, name, sort_order) … ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order;`
  4. Status: `ALTER TYPE public.booth_status RENAME TO booth_status_legacy; CREATE TYPE public.booth_status AS ENUM ('draft','published');` then `ALTER TABLE public.booths ALTER COLUMN status DROP DEFAULT, ALTER COLUMN status TYPE public.booth_status USING (CASE WHEN status::text = 'approved' THEN 'published' ELSE 'draft' END)::public.booth_status, ALTER COLUMN status SET DEFAULT 'draft';` `DROP TYPE public.booth_status_legacy;`
  5. Category backfill: `ADD COLUMN category_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT`; `UPDATE … SET category_id = c.id FROM categories c WHERE lower(btrim(b.category)) IN (c.slug, lower(c.name))`; rows still NULL → `category_id = (SELECT id FROM categories WHERE sort_order = 1)` **and** `status = 'draft'` (admin must re-check before re-publishing) with `RAISE NOTICE` of the count; then `SET NOT NULL`, create index, `DROP COLUMN category, DROP COLUMN rejection_reason`.
  6. Slots: in a `DO $$ … $$` block, if `count(*) > 32` `RAISE EXCEPTION 'v2 migration: % booths exceed 32 slots; delete extras first'`; null/out-of-range/duplicate `slot_index` rows (keep the earliest `created_at` per slot) are reassigned to the lowest free slot in `created_at` order; then `SET NOT NULL`, add `CHECK`, create unique index.
  7. Owner: `ALTER COLUMN owner_id DROP NOT NULL`, swap FK `booths_owner_id_fkey` to `ON DELETE SET NULL`.
  8. Role: `DELETE FROM public.profiles WHERE role::text = 'exhibitor';` (booths survive via step 7); rename `user_role` → `user_role_legacy`, create `('admin')`, `ALTER COLUMN role DROP DEFAULT, TYPE … USING 'admin'::public.user_role`, no default; drop legacy type.

- [ ] **Step 4: Run** the test → PASS. Then apply to the Supabase project (SQL Editor, paste file) and run, expecting exactly the shown results:

```sql
select slug, name, sort_order from public.categories order by sort_order;          -- 6 rows, exact names
select enum_range(null::public.booth_status), enum_range(null::public.user_role);  -- {draft,published} | {admin}
select proname from pg_proc where proname in ('approve_booth','reject_booth','handle_new_user'); -- 0 rows
```

- [ ] **Step 5: Commit** `git add supabase/migrations/0003_v2_admin_categories_schema.sql tests/v2/m1/migration-0003-sql.test.ts && git commit -m "feat(v2-m1): migrate schema to admin-only roles, draft/published status and categories"`

### Task M1.2: RLS & storage migration `0004`

**Files:**
- Create: `supabase/migrations/0004_v2_rls_storage.sql`
- Test: `tests/v2/m1/migration-0004-rls.test.ts`

**Interfaces:**
- Produces (policies): `categories_select_all` (SELECT, `anon, authenticated`, `true`); `categories_write_admin` (ALL, `authenticated`, `is_admin()`); `booths_select_published_or_admin` (SELECT, `anon, authenticated`, `status = 'published' OR public.is_admin()`); `booths_insert_admin`, `booths_update_admin`, `booths_delete_admin` (`authenticated`, `is_admin()` in USING/WITH CHECK); `profiles_select_self_or_admin` (`authenticated`, `auth.uid() = id OR is_admin()`); `profiles_update_admin`; storage `exhibition_assets_admin_insert|update|delete` (`bucket_id = 'exhibition-assets' AND public.is_admin() AND (storage.foldername(name))[1] IN ('models','posters')`); `exhibition_assets_public_read` unchanged.

- [ ] **Step 1: Write the failing test**

```ts
it('anon can only read published booths', () => {
  expect(norm).toMatch(/CREATE POLICY "booths_select_published_or_admin" ON public\.booths FOR SELECT TO anon, authenticated USING \( ?status = 'published' OR public\.is_admin\(\) ?\)/);
});
it('categories are public-read', () => expect(norm).toMatch(/"categories_select_all" ON public\.categories FOR SELECT TO anon, authenticated USING \(true\)/));
it('enables RLS on categories', () => expect(norm).toContain('ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY'));
it.each(['INSERT', 'UPDATE', 'DELETE'])('booths %s is admin-only', (op) => {
  expect(norm).toMatch(new RegExp(`ON public\\.booths FOR ${op} TO authenticated[^;]*public\\.is_admin\\(\\)`));
});
it('no owner-folder storage writes remain', () => expect(norm).not.toMatch(/auth\.uid\(\)::text/));
it('no anon profile reads', () => expect(norm).not.toMatch(/ON public\.profiles FOR SELECT TO anon/));
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m1/migration-0004-rls.test.ts` → FAIL.
- [ ] **Step 3: Write `0004`** with the policies above, wrapped in `BEGIN; … COMMIT;`, using `DROP POLICY IF EXISTS` before each `CREATE POLICY` (re-runnable).
- [ ] **Step 4: Run** the test → PASS. Apply in SQL Editor; verify with the anon role:

```sql
set local role anon; select count(*) from public.booths where status = 'draft';  -- 0
select count(*) from public.categories;                                          -- 6
```

- [ ] **Step 5: Commit** `git commit -m "feat(v2-m1): admin-only RLS for booths, categories, profiles and storage"`

### Task M1.3: TypeScript types, category constants, data access, legacy curation removal

**Files:**
- Modify: `src/types/database.ts`, `src/lib/constants/exhibition.ts`, `src/lib/supabase/booths.ts`, `src/lib/exhibition/directory.ts`, `src/app/exhibition/page.tsx`, `src/components/dashboard/UploadBoothForm.tsx` (compile-only patch; replaced in M3)
- Create: `src/lib/constants/categories.ts`, `src/lib/supabase/categories.ts`
- Delete: `src/app/admin/curation/page.tsx`, `src/components/admin/CurationQueue.tsx`, `tests/phase2/curation-queue.test.tsx`
- Test: `tests/v2/m1/database-types.test.ts`, `tests/v2/m1/data-access.test.ts`; update fixtures in `tests/phase1/database-types.test.ts`, `tests/phase2/*`, `tests/phase5/directory-deeplink.test.tsx`, `tests/phase5/review-fixes.test.tsx`

**Interfaces:**
- Produces:
  - `type UserRole = 'admin'`; `type BoothStatus = 'draft' | 'published'`; `type CategorySlug = 'thaumatrope' | 'zoetrope' | 'flipbook-kineograph' | 'praxinoscope' | 'zoopraxiscope' | 'phenakistoscope'`
  - `type Category = { id: string; slug: CategorySlug; name: string; sort_order: number; created_at: string }`
  - `type Booth = { id; owner_id: string | null; title: string; description: string; category_id: string; model_url; poster_url; interaction_type; spin_axis: SpinAxis | null; default_rpm; max_rpm; status: BoothStatus; slot_index: number; created_at; updated_at }` (description becomes non-null in the TS row type because v2 requires it; DB column stays nullable for legacy rows — data access coalesces `?? ''`)
  - `type CategoryRef = Pick<Category, 'id' | 'slug' | 'name'>`; `type BoothWithCategory = Booth & { category: CategoryRef | null }`
  - `Database.public.Tables.categories`; `Functions` contains only `is_admin`; `Enums` updated.
  - `PRE_CINEMA_CATEGORIES: readonly { slug: CategorySlug; name: string; sort_order: number }[]` (6, spec order)
  - `MAX_EXHIBITION_SLOTS = 32 as const` in `src/lib/constants/exhibition.ts`
  - `BOOTH_SELECT_WITH_CATEGORY = '*, category:categories(id, slug, name)'`
  - `fetchPublishedBooths(client?): Promise<BoothWithCategory[]>` (replaces `fetchApprovedBooths`; ordered by `slot_index`)
  - `fetchAllBoothsForAdmin(client): Promise<BoothWithCategory[]>` (ordered `updated_at desc`)
  - `fetchCategories(client?): Promise<Category[]>` (ordered `sort_order`)
  - Removed: `approveBooth`, `rejectBooth`, `fetchPendingBooths`, `fetchMyBooths`, `submitBooth`.
  - `resolveDeepLinkSpawnPose` matches `status === 'published'`.

- [ ] **Step 1: Write failing tests**

```ts
// database-types.test.ts — compile-time + runtime
it('category constants match spec order', () => {
  expect(PRE_CINEMA_CATEGORIES.map((c) => c.name)).toEqual(
    ['Thaumatrope', 'Zoetrope', 'Flipbook / Kineograph', 'Praxinoscope', 'Zoopraxiscope', 'Phenakistoscope']);
  expect(MAX_EXHIBITION_SLOTS).toBe(32);
});
it('status union is draft|published', () => {
  const s: BoothStatus[] = ['draft', 'published'];
  // @ts-expect-error legacy status removed
  const bad: BoothStatus = 'approved';
  expect(s).toHaveLength(2); void bad;
});
// data-access.test.ts — fake client records the query chain
it('fetchPublishedBooths filters published and joins category', async () => {
  const calls = recordQuery({ data: [], error: null });
  await fetchPublishedBooths(calls.client);
  expect(calls.select).toBe('*, category:categories(id, slug, name)');
  expect(calls.eq).toEqual(['status', 'published']);
  expect(calls.order).toEqual(['slot_index', { ascending: true }]);
});
it('fetchCategories orders by sort_order', ...);
it('throws Indonesian error on failure', async () => {
  await expect(fetchCategories(fakeError('boom'))).rejects.toThrow('Gagal memuat kategori');
});
```

`recordQuery` is a small helper in `tests/v2/helpers/fakeSupabase.ts` returning a chainable `from().select().eq().order()` stub that records arguments and resolves `{ data, error }`; later tasks reuse it (export `recordQuery`, `fakeError`).

- [ ] **Step 2: Run** `npx vitest run tests/v2/m1` → FAIL (missing exports).
- [ ] **Step 3: Implement** the types/constants/data-access above; delete the three curation files; in `UploadBoothForm.tsx` change `STATUS_BADGE` to `{ draft, published }` and stop calling removed functions (temporarily disable submit with `disabled` + comment `// replaced in M3`); in `exhibition/page.tsx` call `fetchPublishedBooths`. Update legacy test fixtures mechanically: `status: 'approved'` → `'published'`, `category: …` → `category_id: 'cat-1'`, `rejection_reason` removed, `slot_index: null` → a number.
- [ ] **Step 4: Verify**
  - `npx vitest run` → all pass (curation test deleted).
  - `npm run typecheck` → 0 errors.
  - `rg -n "approve_booth|reject_booth|pending_review|exhibitor|fetchApprovedBooths" src tests` → no matches.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m1): v2 database types, categories data access, remove curation flow"`

### Task M1.4: Idempotent `npm run seed:superadmin`

**Files:**
- Create: `scripts/lib/seedSuperadmin.ts`, `scripts/seed-superadmin.ts`
- Modify: `package.json` (script + devDependency `tsx`), `.env.local.example`
- Test: `tests/v2/m1/seed-superadmin.test.ts`

**Interfaces:**
- Produces:
  - `interface SeedConfig { url: string; serviceRoleKey: string; email: string; password: string; displayName: string }`
  - `readSeedConfig(env: NodeJS.ProcessEnv): SeedConfig` — throws listing **all** missing vars among `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`; email must match `/^[^@\s]+@[^@\s]+\.[^@\s]+$/`; password length ≥ 8; `displayName` from optional `SUPERADMIN_DISPLAY_NAME`, default `'Admin Kurator'`.
  - `type SeedOutcome = 'created' | 'promoted' | 'unchanged'`
  - `seedSuperadmin(admin: SupabaseClient<Database>, cfg: Pick<SeedConfig,'email'|'password'|'displayName'>): Promise<{ userId: string; outcome: SeedOutcome }>` — finds user by email (paginate `auth.admin.listUsers({ page, perPage: 200 })`, case-insensitive), creates with `email_confirm: true` if absent (`'created'`), **never changes an existing password**; upserts `profiles { id, display_name, role: 'admin' }` `onConflict: 'id'`; `'promoted'` if the profile was missing, `'unchanged'` if it already was admin.
- `package.json`: `"seed:superadmin": "node --env-file=.env.local --import tsx scripts/seed-superadmin.ts"`.
- `.env.local.example` adds (with comment `# server/CLI only — never prefix with NEXT_PUBLIC_`): `SUPABASE_SERVICE_ROLE_KEY=`, `SUPERADMIN_EMAIL=`, `SUPERADMIN_PASSWORD=`, `SUPERADMIN_DISPLAY_NAME=`.

- [ ] **Step 1: Write failing tests** (fake admin client with in-memory users/profiles)

```ts
it('creates user and admin profile on first run', async () => {
  const fake = fakeAdmin({ users: [], profiles: [] });
  const r = await seedSuperadmin(fake.client, cfg);
  expect(r.outcome).toBe('created');
  expect(fake.createUser).toHaveBeenCalledWith(expect.objectContaining({ email: cfg.email, email_confirm: true }));
  expect(fake.profiles[0]).toMatchObject({ id: r.userId, role: 'admin' });
});
it('is idempotent on second run', async () => {
  const fake = fakeAdmin({ users: [], profiles: [] });
  await seedSuperadmin(fake.client, cfg);
  const r2 = await seedSuperadmin(fake.client, cfg);
  expect(r2.outcome).toBe('unchanged');
  expect(fake.createUser).toHaveBeenCalledTimes(1);
  expect(fake.updateUserById).not.toHaveBeenCalled();
});
it('finds existing user case-insensitively on page 2', ...);   // 250 users, target on page 2 as ADMIN@X.ID
it('promotes existing auth user without profile', ...);        // outcome 'promoted'
it('readSeedConfig lists every missing var', () => {
  expect(() => readSeedConfig({})).toThrow(/SUPABASE_SERVICE_ROLE_KEY.*SUPERADMIN_EMAIL.*SUPERADMIN_PASSWORD/s);
});
it('rejects short password', () => expect(() => readSeedConfig({ ...env, SUPERADMIN_PASSWORD: 'short' })).toThrow('minimal 8'));
it('src never references the service role key', () => {
  expect(grepTree('src', /SERVICE_ROLE/)).toEqual([]);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m1/seed-superadmin.test.ts` → FAIL.
- [ ] **Step 3: Implement** both files. The CLI entry creates `createClient<Database>(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })`, prints `Superadmin <email>: <outcome>` (never the password or key), exits `1` with the error message on failure. `npm i -D tsx`.
- [ ] **Step 4: Verify**
  - `npx vitest run tests/v2/m1` → PASS; `npm run typecheck` → 0 errors.
  - With a real `.env.local`: `npm run seed:superadmin` twice → first `created`, second `unchanged`.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m1): idempotent superadmin CLI seeder"`

### 🛑 STOP — M1 checkpoint
Report to the user: test output of `npx vitest run`, `npm run typecheck`, the three SQL verification results from M1.1/M1.2 run against the real project, and both seeder runs. **Wait for approval before M2.**

---

# M2 — Editorial Light Gallery Design System, Admin-Only `/login` & Unified `/dashboard`

### Task M2.1: Tailwind v4 tokens, fonts, UI primitives, global legacy-color purge

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/three/SceneCanvas.tsx`, `src/components/three/SceneLoader.tsx`, and every `src/**/*.tsx` matched by the purge regex (currently: `src/components/exhibition/*`, `src/components/three/{VrWorldPanels,BoothErrorBoundary,ChatBubble3D}.tsx`, `src/app/dashboard/upload/page.tsx`, `src/components/dashboard/UploadBoothForm.tsx`)
- Create: `src/components/ui/Button.tsx`, `Badge.tsx`, `Banner.tsx`, `Switch.tsx`
- Test: `tests/v2/m2/design-tokens.test.ts`, `tests/v2/m2/ui-primitives.test.tsx`

**Interfaces:**
- Produces CSS tokens in `@theme`: `--color-canvas:#FFFAE7; --color-surface:#FFFFFF; --color-muted:#EFEDEA; --color-line:#DEDBC8; --color-ink:#18171F; --color-ink-soft:#2F2F32; --color-accent:#DAED39; --color-accent-hover:#EDFA39; --color-info:#2498EF; --color-danger:#FF2875; --color-warning:#FEAD38; --color-success:#8CBA4D; --font-display: var(--font-barlow-condensed); --font-poster: var(--font-anton); --font-sans: var(--font-plus-jakarta); --font-mono: var(--font-space-mono);` → utilities `bg-canvas`, `text-ink`, `border-line`, `bg-accent`, `font-display`, etc.
- `layout.tsx`: `next/font/google` `Barlow_Condensed({ weight: ['500','600','700'], variable: '--font-barlow-condensed' })`, `Anton({ weight: '400', variable: '--font-anton' })`, `Plus_Jakarta_Sans({ variable: '--font-plus-jakarta' })`, `Space_Mono({ weight: ['400','700'], variable: '--font-space-mono' })`, all `subsets: ['latin'], display: 'swap'`; `<body className="… bg-canvas text-ink font-sans">`; `color-scheme: light`.
- `export const THEME_HEX = { canvas: '#FFFAE7', …all 12 }` in `src/lib/constants/theme.ts` for Three.js/canvas-texture code (3D cannot read CSS vars).
- `Button({ variant: 'primary' | 'secondary' | 'ghost' | 'danger', size?: 'sm' | 'md', …ButtonHTMLAttributes })` — primary = `bg-ink text-canvas`, accent ring focus `focus-visible:ring-accent`.
- `Badge({ tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent', children })`.
- `Banner({ tone: 'info' | 'warning' | 'danger' | 'success', title?: string, children, onDismiss?: () => void })` — `role="alert"` for `danger`/`warning`, `role="status"` otherwise.
- `Switch({ checked: boolean, onChange(next: boolean), labelOff: string, labelOn: string, id: string })` — `role="switch"`, `aria-checked`.

- [ ] **Step 1: Write failing tests**

```ts
it.each(Object.entries(THEME_HEX))('globals.css defines %s', (name, hex) => {
  expect(css).toMatch(new RegExp(`--color-${kebab(name)}:\\s*${hex}`, 'i'));
});
it('layout loads the four font families', () => {
  for (const f of ['Barlow_Condensed', 'Anton', 'Plus_Jakarta_Sans', 'Space_Mono']) expect(layout).toContain(f);
});
it('no legacy dark/neon styles remain in src', () => {
  expect(grepTree('src', /#0b0f17|\b(?:bg|text|border|from|to|via|ring|shadow|fill|stroke|accent|outline|divide|placeholder|decoration)-(?:cyan|purple|violet|indigo|fuchsia)-\d|slate-9\d\d/i)).toEqual([]);
});
// ui-primitives.test.tsx
it('Switch toggles and exposes aria-checked', ...);   // click → onChange(true), role=switch
it('Banner danger uses role=alert', ...);
```

`grepTree(dir, re): string[]` (returns `file:line` hits) lives in `tests/v2/helpers/grepTree.ts`.

- [ ] **Step 2: Run** `npx vitest run tests/v2/m2` → FAIL.
- [ ] **Step 3: Implement** tokens, fonts, primitives, `THEME_HEX`; then sweep every file the purge test lists, mapping: dark surfaces → `bg-surface`/`bg-canvas`, `slate-100/200/300` text → `text-ink`/`text-ink-soft`, cyan accents → `accent`/`ink`, amber → `warning`, rose → `danger`, emerald → `success`; Canvas background `THEME_HEX.muted`; `VrWorldPanels` canvas-texture hexes → `THEME_HEX`. Layout changes beyond color are **not** in this task (HUD/pages are rebuilt later).
- [ ] **Step 4: Verify** `npx vitest run` → all pass; `npm run typecheck` → 0; `npm run build` → success.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m2): editorial light gallery tokens, fonts, primitives and legacy color purge"`

### Task M2.2: Admin session helper, safe redirect fallback, `/admin/curation` redirect

**Files:**
- Create: `src/lib/auth/admin.ts`
- Modify: `src/lib/supabase/redirect.ts`, `next.config.ts`
- Test: `tests/v2/m2/admin-session.test.ts`, `tests/v2/m2/redirects.test.ts`

**Interfaces:**
- Produces:
  - `type AdminSession = { status: 'anonymous' } | { status: 'forbidden'; userId: string } | { status: 'admin'; userId: string; displayName: string }`
  - `getAdminSession(client: SupabaseClient<Database>): Promise<AdminSession>` — `auth.getUser()`; no user → anonymous; profile query `select('role, display_name').eq('id', user.id).maybeSingle()`; `role === 'admin'` → admin; anything else (missing profile, error) → forbidden.
  - `getSafeRedirectPath(rawNext: string | null, fallback: string = '/exhibition'): string`
  - `next.config.ts` `async redirects() { return [{ source: '/admin/curation', destination: '/dashboard', permanent: false }, { source: '/admin/:path*', destination: '/dashboard', permanent: false }] }`

- [ ] **Step 1: Write failing tests** — three `getAdminSession` cases (no user; user without profile → forbidden; admin → `{status:'admin', displayName}`); `getSafeRedirectPath(null, '/dashboard') === '/dashboard'`, `getSafeRedirectPath('//evil.com', '/dashboard') === '/dashboard'`; `(await nextConfig.redirects!())` contains `{ source: '/admin/curation', destination: '/dashboard', permanent: false }`.
- [ ] **Step 2: Run** `npx vitest run tests/v2/m2/admin-session.test.ts tests/v2/m2/redirects.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; `npx vitest run tests/phase1/auth-callback.test.ts` still PASS (default fallback unchanged).
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m2): admin session helper and /admin/curation redirect"`

### Task M2.3: Admin-only `/login`

**Files:**
- Modify: `src/app/login/page.tsx`
- Delete: `tests/phase1/auth-login.test.tsx`
- Test: `tests/v2/m2/admin-login.test.tsx`

**Interfaces:**
- Consumes: `getSafeRedirectPath(next, '/dashboard')`, `createBrowserSupabaseClient`, `Banner`, `Button`.
- Produces exact copy: heading `Masuk Admin Pameran`; subtitle `Khusus kurator dan pengelola pameran.`; labels `Email`, `Kata Sandi`; toggle button `aria-label` `Tampilkan kata sandi` / `Sembunyikan kata sandi`; submit `Masuk` / `Memproses...`; link `Kembali ke Beranda`.
- Banner messages (top of card, above the form):
  - `?reason=auth_required` → info: `Masuk sebagai Admin untuk membuka Dashboard.`
  - `?error=auth_callback_failed` → danger: `Tautan verifikasi tidak valid atau sudah kedaluwarsa. Silakan masuk kembali.`
  - sign-in error `Invalid login credentials` → danger: `Email atau kata sandi salah.`; any other auth error → `Gagal masuk. Periksa koneksi Anda lalu coba lagi.` (raw provider messages are never rendered)
  - signed in but `getAdminSession` → forbidden: call `auth.signOut()`, danger: `Akun ini tidak memiliki akses Admin.`
- Success → `router.replace(getSafeRedirectPath(next, '/dashboard'))` + `router.refresh()`.
- `/dashboard` and `/dashboard/upload` redirect anonymous users to `/login?next=<path>&reason=auth_required` (implemented in M2.5 / M3.3 pages).

- [ ] **Step 1: Write failing tests** (mock `next/navigation` + client)

```ts
it('has no signup affordance and no Supabase copy', () => {
  render(<LoginPage />);
  expect(screen.queryByText(/daftar/i)).toBeNull();
  expect(screen.queryByText(/supabase/i)).toBeNull();
});
it('toggles password visibility', async () => {
  const input = screen.getByLabelText('Kata Sandi');
  expect(input).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
  expect(input).toHaveAttribute('type', 'text');
});
it('maps invalid credentials to Indonesian banner at top', ...);   // role=alert text 'Email atau kata sandi salah.'
it('signs out non-admin and shows forbidden banner', ...);         // signOut called once
it('redirects admin to /dashboard by default', ...);               // router.replace('/dashboard')
it('honors safe next param', ...);                                 // ?next=/dashboard/upload
it('shows auth_required context banner', ...);
it('no user-visible "Supabase" copy anywhere in src/app or src/components', () => {
  expect(grepTree('src/app', />[^<]*Supabase[^<]*</)).toEqual([]);
  expect(grepTree('src/components', />[^<]*Supabase[^<]*</)).toEqual([]);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m2/admin-login.test.tsx` → FAIL.
- [ ] **Step 3: Implement** (keep `Suspense` wrapper for `useSearchParams`; delete old test file).
- [ ] **Step 4: Run** → PASS; `npm run typecheck` → 0.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m2): admin-only login with password toggle and contextual banners"`

### Task M2.4: Dashboard pure logic (counters + filters)

**Files:**
- Create: `src/lib/dashboard/workspace.ts`
- Test: `tests/v2/m2/dashboard-workspace.test.ts`

**Interfaces:**
- Produces:
  - `interface DashboardCounters { total: number; published: number; draft: number; slotsUsed: number; slotCapacity: 32 }` — `slotsUsed` = count of distinct `slot_index` (every booth holds one slot).
  - `computeDashboardCounters(booths: readonly Booth[]): DashboardCounters`
  - `type StatusFilter = 'all' | BoothStatus`; `interface DashboardFilter { status: StatusFilter; categoryId: 'all' | string; query: string }`
  - `filterDashboardBooths(booths: readonly BoothWithCategory[], f: DashboardFilter): BoothWithCategory[]` — query matches title, description, category name, and `Slot NN` (1-based, 2-digit), case-insensitive, trimmed.
  - `formatSlotLabel(slotIndex: number): string` → `Slot 01`..`Slot 32`
  - `getFreeSlots(booths: readonly Booth[], exceptBoothId?: string): number[]` → ascending 0..31 not taken (used by M3).

- [ ] **Step 1: Write failing tests** — counters for `[draft, published, published]` → `{ total: 3, published: 2, draft: 1, slotsUsed: 3, slotCapacity: 32 }`; empty list → zeros; filter by `status:'draft'`; by category id; query `'slot 07'` finds `slot_index 6`; query `'  ZOE '` finds category name `Zoetrope`; `formatSlotLabel(0) === 'Slot 01'`, `formatSlotLabel(31) === 'Slot 32'`; `getFreeSlots` with slots `{0,2}` taken starts `[1,3,4…]`, length 30; `exceptBoothId` frees that booth's slot.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m2): dashboard counters, filters and slot helpers"`

### Task M2.5: `/dashboard` workspace page, detail drawer, status toggle & delete API

**Files:**
- Create: `src/app/dashboard/page.tsx`, `src/components/dashboard/DashboardWorkspace.tsx`, `CounterStrip.tsx`, `WorkFilters.tsx`, `WorksTable.tsx`, `WorkDetailDrawer.tsx`, `src/lib/api/boothsHandler.ts` (PATCH status + DELETE parts), `src/app/api/booths/[id]/route.ts`
- Test: `tests/v2/m2/dashboard-ui.test.tsx`, `tests/v2/m2/booths-id-handler.test.ts`

**Interfaces:**
- Consumes: `getAdminSession`, `fetchAllBoothsForAdmin`, `fetchCategories`, `computeDashboardCounters`, `filterDashboardBooths`, `formatSlotLabel`, `Badge`, `Button`, `Switch`, `Banner`.
- Produces:
  - Page: `export const dynamic = 'force-dynamic'`; anonymous → `redirect('/login?next=/dashboard&reason=auth_required')`; forbidden → in-page `Banner tone="danger"` `Akun ini tidak memiliki akses Admin.` + sign-out link; admin → `<DashboardWorkspace initialBooths categories adminName />`.
  - `DashboardWorkspace` state: `booths`, `filter`, `selectedId`; counters are `computeDashboardCounters(booths)` (recomputed on every local mutation → "live"); after each successful mutation also `router.refresh()`.
  - `CounterStrip` labels exactly `Total Karya`, `Tayang`, `Draft`, `Slot Terpakai` (value rendered `N / 32`), numerals in `font-poster`.
  - `WorkFilters`: status segmented control `Semua` / `Tayang` / `Draft`; category select `Semua Kategori` + 6 names; search input `Cari judul, kategori, atau slot`.
  - `WorksTable`: row = poster thumb, title, `CategoryBadge`-style `Badge tone="neutral"`, slot label (mono), status badge (`Tayang` success / `Draft` warning), updated date; whole row is a `button` opening the drawer; empty state `Belum ada karya. Mulai dengan Unggah Karya.` + link `/dashboard/upload`.
  - `WorkDetailDrawer({ booth, categories, onClose, onStatusChange(next: BoothStatus), onDelete() })`: poster, title, description, category, slot, interaction/RPM, `Switch` (`Draft`/`Tayang`), buttons `Edit` (link `/dashboard/upload?edit=<id>`), `Hapus` (confirm dialog text `Hapus karya "<title>"? Berkas model dan poster ikut dihapus.`), `Lihat di 3D` (link `/exhibition?booth=<id>`, rendered only when `published`). `Esc` closes; focus returns to the row.
  - Handler core (route file only adapts `Request`/`NextResponse`):
    - `type HandlerResult = { status: number; body: unknown }`
    - `patchBoothStatus(client, id: string, body: unknown): Promise<HandlerResult>` — M2 accepts only `{ status: 'draft' | 'published' }` (anything else → `422 { errors: { status: 'Status tidak valid.' } }`); auth: anonymous → `401 { error: 'Sesi berakhir. Silakan masuk kembali.' }`, forbidden → `403 { error: 'Akses khusus Admin.' }`; not found → `404`; success `200 { booth }`. (M3 extends PATCH to full edits.)
    - `deleteBooth(client, id): Promise<HandlerResult>` — reads row, deletes row, then removes Storage objects derived from `model_url`/`poster_url` via `storagePathFromPublicUrl(url): string | null` (only paths under `models/` or `posters/`); storage removal failure still returns `200 { deleted: true, storageCleanup: 'partial' }`.
  - `storagePathFromPublicUrl` exported from `src/lib/supabase/storagePaths.ts` (also used by M3).

- [ ] **Step 1: Write failing tests**

```ts
// booths-id-handler.test.ts
it('401 for anonymous', async () => expect((await patchBoothStatus(anonClient, 'b1', { status: 'published' })).status).toBe(401));
it('403 for non-admin', ...);
it('422 for invalid status', async () => {
  expect(await patchBoothStatus(adminClient, 'b1', { status: 'approved' })).toEqual({ status: 422, body: { errors: { status: 'Status tidak valid.' } } });
});
it('deletes row then both storage objects', async () => {
  const r = await deleteBooth(adminClient, 'b1');
  expect(r.status).toBe(200);
  expect(adminClient.storageRemove).toHaveBeenCalledWith(['models/x/a.glb', 'posters/x/a.webp']);
});
it('storagePathFromPublicUrl ignores foreign urls', () => expect(storagePathFromPublicUrl('https://evil.com/a.glb')).toBeNull());
// dashboard-ui.test.tsx
it('renders 4 counters with slot capacity', () => {
  render(<DashboardWorkspace initialBooths={[draftA, pubB]} categories={cats} adminName="Kurator" />);
  expect(screen.getByText('Slot Terpakai').closest('div')).toHaveTextContent('2 / 32');
});
it('toggle Draft→Tayang updates counters immediately', async () => {
  mockFetchOk({ booth: { ...draftA, status: 'published' } });
  await openRow('Karya A'); await user.click(screen.getByRole('switch'));
  expect(fetch).toHaveBeenCalledWith('/api/booths/a', expect.objectContaining({ method: 'PATCH' }));
  expect(counter('Tayang')).toHaveTextContent('2');
});
it('failed toggle reverts and shows danger banner', ...);
it('filters by category select', ...);
it('Lihat di 3D only for published', ...);
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m2` → FAIL.
- [ ] **Step 3: Implement** (optimistic toggle with revert on non-2xx; banner text from response `error`, falling back to `Gagal menyimpan perubahan.`).
- [ ] **Step 4: Verify** `npx vitest run` → all pass; `npm run typecheck` → 0; `npm run build` → success; manual: `npm run dev`, log in with seeded admin → `/dashboard` shows real counts; `/admin/curation` → 307 to `/dashboard`.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m2): unified admin dashboard with live counters, filters and detail drawer"`

### 🛑 STOP — M2 checkpoint
Report: full `npx vitest run`, `npm run typecheck`, `npm run build` output; screenshots of `/login` (error banner + password toggle) and `/dashboard` (counters, filters, open drawer) at 1440×900 and 375×812 saved under `evidance/v2/m2/`. **Wait for approval before M3.**

---

# M3 — Enhanced `/dashboard/upload` & Two-Layer Validation

### Task M3.1: Shared `required all` validator

**Files:**
- Create: `src/lib/validation/booth.ts`
- Test: `tests/v2/m3/booth-validation.test.ts`

**Interfaces:**
- Consumes: `sanitizePlainText`, `MAX_EXHIBITION_SLOTS`, types.
- Produces:
  - `type BoothField = 'title' | 'description' | 'category_id' | 'slot_index' | 'interaction_type' | 'spin_axis' | 'default_rpm' | 'max_rpm' | 'status' | 'model_path' | 'poster_path'`
  - `interface BoothPayload { title: string; description: string; category_id: string; slot_index: number; interaction_type: InteractionType; spin_axis: SpinAxis | null; default_rpm: number; max_rpm: number; status: BoothStatus; model_path: string; poster_path: string }`
  - `type BoothValidation = { ok: true; value: BoothPayload } | { ok: false; errors: Partial<Record<BoothField, string>> }`
  - `validateBoothPayload(input: unknown, ctx: { categoryIds: ReadonlySet<string>; mode: 'create' | 'edit' }): BoothValidation`
- Rules (all messages exact):
  - `title`: sanitized, 3–120 chars → `Judul wajib diisi (3–120 karakter).`
  - `description`: sanitized, 20–1500 chars → `Deskripsi wajib diisi (20–1500 karakter).`
  - `category_id`: in `ctx.categoryIds` → `Pilih kategori yang valid.`
  - `slot_index`: integer 0..31 → `Pilih slot 01–32.`
  - `interaction_type` ∈ enum → `Pilih tipe interaksi.`
  - `spin_axis`: required ∈ `x|y|z` when `axis_spin`, forced `null` otherwise → `Pilih sumbu putar.`
  - `default_rpm`, `max_rpm`: integers ≥ 0, `default_rpm ≤ max_rpm`; for `static` forced to `0`/`120` → `RPM awal tidak boleh melebihi RPM maksimum.`
  - `status` ∈ `draft|published` → `Status tidak valid.`
  - `model_path`: `/^models\/[A-Za-z0-9-]+\/[A-Za-z0-9-]+\.glb$/` → `Model .glb wajib diunggah.`; `poster_path`: `/^posters\/[A-Za-z0-9-]+\/[A-Za-z0-9-]+\.(webp|png|jpg)$/` → `Poster wajib diunggah.` In `edit` mode both paths may be omitted (keep existing assets) but if present must match.
  - Non-object input → `{ ok: false, errors: { title: 'Data formulir tidak valid.' } }`.

- [ ] **Step 1: Write failing tests** — a valid create payload passes and returns sanitized `title` (`'<b>Zoe</b>trope Study'` → `'Zoetrope Study'`); one `it.each` row per rule above asserting the exact message; empty object returns errors for **all 11** fields in create mode (`Object.keys(errors).length === 11` minus `spin_axis` when interaction missing → assert the exact key set); `static` coerces rpm to 0/120 and `spin_axis` to null; edit mode without paths passes; path traversal `models/../x.glb` rejected.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m3): shared required-all booth validator"`

### Task M3.2: `POST /api/booths`, full `PATCH /api/booths/[id]`, `GET /api/categories` with Storage rollback

**Files:**
- Modify: `src/lib/api/boothsHandler.ts`, `src/app/api/booths/[id]/route.ts`
- Create: `src/app/api/booths/route.ts`, `src/app/api/categories/route.ts`
- Test: `tests/v2/m3/booths-handler.test.ts`, `tests/v2/m3/categories-route.test.ts`

**Interfaces:**
- Consumes: `getAdminSession`, `validateBoothPayload`, `fetchCategories`, `storagePathFromPublicUrl`, `MAX_MODEL_BYTES`, `MAX_POSTER_BYTES`, `STORAGE_BUCKET`.
- Produces:
  - `createBooth(client, rawBody: string): Promise<HandlerResult>` — order: parse JSON (fail → `400 { error: 'Format permintaan tidak valid.' }`, **no rollback possible**, nothing known) → auth (`401`/`403`, then rollback paths found in the parsed body) → `validateBoothPayload` (`422 { errors }` + rollback) → `verifyStoredAsset(client, path, maxBytes)` for both paths via `storage.from(bucket).list(folder, { search: file })`; missing → `422 { errors: { model_path: 'Berkas model tidak ditemukan di penyimpanan.' } }`, oversize → `422` with the size message from `validateGlbConstraints`/`validatePosterConstraints` + rollback → insert `{ ...payload minus paths, model_url, poster_url, owner_id: admin.userId }` → Postgres `23505` → `409 { errors: { slot_index: 'Slot ini sudah dipakai karya lain.' } }` + rollback; `23503` → `422 { errors: { category_id: 'Pilih kategori yang valid.' } }` + rollback; other DB error → `500 { error: 'Gagal menyimpan karya.' }` + rollback → success `201 { booth: BoothWithCategory }`.
  - `rollbackUploads(client, paths: string[]): Promise<void>` — removes only paths matching the M3.1 regexes; swallows errors.
  - `updateBooth(client, id, rawBody): Promise<HandlerResult>` — body `{ status }` alone keeps M2 behaviour; otherwise full `validateBoothPayload(..., mode: 'edit')`; when new paths are supplied, old assets are removed **after** a successful update; on failure the **new** paths are rolled back; `409`/`422` as above.
  - `GET /api/categories` → `200 { categories: Category[] }`, `Cache-Control: public, max-age=300`; DB error → `500 { error: 'Gagal memuat kategori.' }`.

- [ ] **Step 1: Write failing tests**

```ts
it('400 on malformed JSON', async () => expect((await createBooth(admin, '{oops')).status).toBe(400));
it('401 rolls back uploaded files', async () => {
  const r = await createBooth(anon, JSON.stringify(validBody));
  expect(r.status).toBe(401);
  expect(anon.storageRemove).toHaveBeenCalledWith([validBody.model_path, validBody.poster_path]);
});
it('422 lists field errors and rolls back', async () => {
  const r = await createBooth(admin, JSON.stringify({ ...validBody, title: '' }));
  expect(r).toMatchObject({ status: 422, body: { errors: { title: 'Judul wajib diisi (3–120 karakter).' } } });
  expect(admin.storageRemove).toHaveBeenCalledTimes(1);
});
it('422 when stored model exceeds 8 MB', ...);           // list() returns metadata.size 9 * 1024 * 1024
it('maps 23505 to 409 and rolls back', async () => {     // Review Focus #3
  admin.insertError = { code: '23505', message: 'duplicate key' };
  const r = await createBooth(admin, JSON.stringify(validBody));
  expect(r).toEqual({ status: 409, body: { errors: { slot_index: 'Slot ini sudah dipakai karya lain.' } } });
  expect(admin.storageRemove).toHaveBeenCalledWith([validBody.model_path, validBody.poster_path]);
});
it('maps 23503 to category 422', ...);
it('201 inserts with owner_id and public urls', ...);
it('rollback never deletes paths outside models/ or posters/', ...); // body.model_path = 'other/secret.glb'
it('PATCH with new assets removes old ones only after success', ...);
it('GET /api/categories returns 6 categories', ...);
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m3` → FAIL.
- [ ] **Step 3: Implement** handlers; route files: `export async function POST(req: Request) { const client = await createServerSupabaseClient(); const r = await createBooth(client, await req.text()); return NextResponse.json(r.body, { status: r.status }); }` (same shape for PATCH/DELETE/GET).
- [ ] **Step 4: Run** → PASS; `npm run typecheck` → 0.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m3): validated booth API with storage rollback and categories endpoint"`

### Task M3.3: Upload workspace (dual drag-and-drop, category, slot, Draft/Tayang switch, inline errors)

**Files:**
- Create: `src/components/dashboard/upload/UploadWorkForm.tsx`, `src/components/dashboard/upload/DropZone.tsx`
- Modify: `src/app/dashboard/upload/page.tsx`, `src/lib/supabase/booths.ts` (`uploadBoothAssets`)
- Delete: `src/components/dashboard/UploadBoothForm.tsx`
- Test: `tests/v2/m3/drop-zone.test.tsx`, `tests/v2/m3/upload-work-form.test.tsx`

**Interfaces:**
- Consumes: `validateBoothPayload`, `validateGlbConstraints`, `validatePosterConstraints`, `countObjectTriangles`, `createConfiguredGltfLoader`, `disposeObject3D`, `getFreeSlots`, `formatSlotLabel`, `Switch`, `Banner`, `getAdminSession`, `fetchAllBoothsForAdmin`, `fetchCategories`.
- Produces:
  - `uploadBoothAssets(adminId, modelFile, posterFile, client?): Promise<{ modelPath: string; posterPath: string; modelUrl: string; posterUrl: string }>` (adds paths to the return; paths `models/<adminId>/<uuid>.glb`, `posters/<adminId>/<uuid>.<ext>`).
  - `DropZone({ id: string; label: string; accept: string; hint: string; file: File | null; error?: string; preview?: React.ReactNode; onFile(file: File): void; onClear(): void })` — accepts drop, click (hidden `<input type="file">`), `Enter`/`Space` on the focusable zone; multiple files → takes the first and shows hint `Hanya 1 berkas yang dipakai.`; `aria-invalid` + error text in `text-danger` when `error`; drag-over state `border-accent bg-accent/10`.
  - Hints exact: model `Tarik & lepas .glb (maks 8 MB, 80.000 tris)`; poster `Tarik & lepas poster WebP/PNG/JPG (maks 3 MB)`.
  - `UploadWorkForm({ adminId, categories, booths, editBooth?: BoothWithCategory })`:
    - Fields: Judul, Deskripsi, Kategori (select, placeholder `Pilih kategori`, no default), Slot (select of `getFreeSlots(booths, editBooth?.id)` labelled `formatSlotLabel`, default lowest free; when none free: `Banner tone="warning"` `Semua 32 slot terpakai. Hapus atau pindahkan karya terlebih dahulu.` and submit disabled), Tipe Interaksi, Sumbu (only for `axis_spin`), RPM Awal/Maks (only for non-static), `Switch` `Draft`/`Tayang` (default `Draft`), two `DropZone`s.
    - Instant preview: poster via `URL.createObjectURL` `<img>` (revoked on change/unmount); model via existing `Inspect3DCanvas` (dynamic, ssr:false) after parse; triangle count shown in mono `NN.NNN tris`.
    - Submit sequence: client `validateBoothPayload` with placeholder paths (`models/pending/x.glb`) + file checks → on errors render each message under its field, focus the first invalid field, show nothing uploaded → `uploadBoothAssets` → `fetch('/api/booths', { method: 'POST' })` (or `PATCH /api/booths/<id>` in edit) → on non-2xx render `body.errors` inline / `body.error` in top `Banner tone="danger"`; if the request itself throws (network), call `rollbackClientUploads(paths)` (client-side `storage.remove`) → on `201` navigate `router.push('/dashboard?created=<id>')` + `router.refresh()`.
    - Submit button label `Simpan sebagai Draft` / `Simpan & Tayangkan` following the switch; `Menyimpan...` while pending (double-submit blocked).
    - Edit mode: assets optional (keeps existing; shows current poster), title `Edit Karya`.
  - Page: anonymous → `redirect('/login?next=/dashboard/upload&reason=auth_required')`; forbidden → danger banner; `?edit=<id>` loads that booth (unknown id → `notFound()`).

- [ ] **Step 1: Write failing tests**

```ts
// drop-zone.test.tsx
it('accepts a dropped file', async () => {
  const onFile = vi.fn(); render(<DropZone id="m" label="Model" accept=".glb" hint="h" file={null} onFile={onFile} onClear={vi.fn()} />);
  fireEvent.drop(screen.getByRole('button', { name: /Model/ }), { dataTransfer: { files: [glbFile] } });
  expect(onFile).toHaveBeenCalledWith(glbFile);
});
it('keyboard Enter opens the picker', ...);
it('shows only-first-file hint for multi drop', ...);
// upload-work-form.test.tsx (uploadBoothAssets + fetch mocked; GLTF parse mocked to 1200 tris)
it('empty submit shows all required errors and uploads nothing', async () => {
  await user.click(screen.getByRole('button', { name: 'Simpan sebagai Draft' }));
  expect(screen.getByText('Judul wajib diisi (3–120 karakter).')).toBeInTheDocument();
  expect(screen.getByText('Pilih kategori yang valid.')).toBeInTheDocument();
  expect(screen.getByText('Model .glb wajib diunggah.')).toBeInTheDocument();
  expect(screen.getByText('Poster wajib diunggah.')).toBeInTheDocument();
  expect(uploadBoothAssets).not.toHaveBeenCalled();
});
it('rejects 9 MB .glb inline before upload', ...);       // 'Ukuran file .glb melebihi batas maksimal 8 MB'
it('switch changes submit label and payload status', ...); // 'Simpan & Tayangkan' → body.status 'published'
it('renders 409 slot error under Slot field', ...);
it('rolls back client uploads when fetch throws', ...);
it('disables submit when 32 slots are used', ...);
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m3` → FAIL.
- [ ] **Step 3: Implement**; delete `UploadBoothForm.tsx`; dispose parsed preview scene with `disposeObject3D` on file change/unmount.
- [ ] **Step 4: Verify** `npx vitest run` → all pass; `npm run typecheck` → 0; `npm run build` → success. Manual (dev, seeded admin): upload a valid pair as Draft → appears in `/dashboard` with `Draft`; submit same slot from a second tab → `409` inline, Storage browser shows no orphan files for the failed attempt.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m3): drag-and-drop upload workspace with draft/tayang switch and two-layer validation"`

### 🛑 STOP — M3 checkpoint
Report: test + typecheck + build output; screenshots of upload form with inline errors, previews and the 409 case (desktop + mobile) in `evidance/v2/m3/`; Storage listing proving rollback. **Wait for approval before M4.**

---

# M4 — Pre-Tour Loading Bar, Layout C, Responsive HUD & Rigged Avatars

### Task M4.1: Bring Layout C + avatar assets into `public/` and verify their node contract

**Files:**
- Create: `public/models/architecture/museum_layout_c.glb`, `public/models/avatars/avatar_01_terracotta.glb`, `public/models/avatars/avatar_02_sage.glb`, `public/models/avatars/avatar_03_charcoal.glb` (copied from `../tugas-assets-3d-web-exhibition/export/`), `scripts/verify-v2-assets.mjs`
- Modify: `package.json` (`"verify:v2-assets": "node scripts/verify-v2-assets.mjs"`), `src/lib/constants/exhibition.ts`
- Test: `tests/v2/m4/v2-assets.test.ts`

**Interfaces:**
- Produces constants: `MUSEUM_LAYOUT_URL = '/models/architecture/museum_layout_c.glb'`; `AVATAR_MODEL_URLS = { terracotta: '/models/avatars/avatar_01_terracotta.glb', sage: '/models/avatars/avatar_02_sage.glb', charcoal: '/models/avatars/avatar_03_charcoal.glb' } as const`; `AVATAR_CLIPS = ['Idle', 'Walk', 'Sitting'] as const`; `AVATAR_SEAT_HEIGHT_M = 0.45`; `LAYOUT_C_SPAWN = { position: [0, 1.6, -18] as const, yaw: Math.PI }` (spawn `(0, 0, -18)` facing `+Z`; camera default faces `-Z`, so yaw `π`).
- `scripts/verify-v2-assets.mjs` exports `inspectGlb(buffer): { nodeNames: string[]; animationNames: string[]; skinCount: number; extensions: string[] }` and, when run, exits `1` listing any missing: `Slot_Model_01..32`, `Slot_Poster_01..32`, `Nav_Floor`, `Collider_Wall`, ≥1 `Seat_*` in Layout C; for each avatar: `skinCount ≥ 1` and all `AVATAR_CLIPS`; Layout C size ≤ 15 MB, avatars ≤ 2 MB each.

- [ ] **Step 1: Write failing test** — reads the four files from `public/`, `inspectGlb` asserts the contract above (e.g. `expect(layout.nodeNames.filter((n) => /^Slot_Model_\d{2}$/.test(n))).toHaveLength(32)`; `expect(avatar.animationNames).toEqual(expect.arrayContaining(['Idle', 'Walk', 'Sitting']))`).
- [ ] **Step 2: Run** `npx vitest run tests/v2/m4/v2-assets.test.ts` → FAIL (`ENOENT`).
- [ ] **Step 3: Copy** the files (`cp ../tugas-assets-3d-web-exhibition/export/{museum_layout_c,avatar_01_terracotta,avatar_02_sage,avatar_03_charcoal}.glb` into the two folders), write the script and constants.
- [ ] **Step 4: Verify** test → PASS; `npm run verify:v2-assets` → exit 0, prints `OK` per file.
- [ ] **Step 5: Commit** `git add public/models scripts/verify-v2-assets.mjs … && git commit -m "feat(v2-m4): add Layout C and rigged avatar assets with contract check"`

### Task M4.2: Layout C gallery (slot anchors, runtime waypoints, walk bounds, distance load zones)

**Files:**
- Create: `src/lib/three/layoutC.ts`, `src/components/three/LayoutCArchitecture.tsx`
- Modify: `src/stores/exhibitionStore.ts`, `src/components/three/BoothSlot.tsx`, `src/lib/exhibition/directory.ts`, `src/lib/three/navigation.ts`, `src/lib/three/sofa.ts`, `src/components/three/NonVrControls.tsx`, `src/components/exhibition/ExhibitionExperience.tsx` (swap `ModularArchitecture` → `LayoutCArchitecture`, initial pose `LAYOUT_C_SPAWN`)
- Test: `tests/v2/m4/layout-c.test.ts`, update `tests/phase5/directory-deeplink.test.tsx`, `tests/phase2/booth-slot.test.tsx`, `tests/phase2/navigation.test.ts`

**Interfaces:**
- Produces:
  - `interface SlotAnchor { slotIndex: number; position: [number, number, number]; yaw: number; posterPosition: [number, number, number]; posterYaw: number }`
  - `extractLayoutCAnchors(root: THREE.Object3D): { slots: SlotAnchor[]; walkBounds: WalkBounds }` — `Slot_Model_NN` → `slotIndex = NN - 1`; world position/yaw via `getWorldPosition`/`getWorldQuaternion` (module-level scratch objects, no per-call allocation in hot paths); `walkBounds` = `Box3` of `Nav_Floor` inset by `0.3 m`.
  - `interface WalkBounds { minX: number; maxX: number; minZ: number; maxZ: number }`
  - `clampWalkBounds(x, z, bounds: WalkBounds): { x: number; z: number }` (signature change; segment version removed; callers in `navigation.ts`, `sofa.ts`, `NonVrControls.tsx` read `useExhibitionStore.getState().walkBounds`)
  - `computeFrontOfSlotPose(anchor: SlotAnchor): { position: [number, number, number]; yaw: number }` — point `1.8 m` in front of the slot along its facing, `y = STANDING_EYE_HEIGHT`, yaw facing the slot.
  - `buildRuntimeWaypoints(slots: SlotAnchor[]): { name: string; position: [number, number, number] }[]` — one per slot, named `Waypoint_Slot_01..32`, at the front-of-slot floor position (`y = 0.02`); rendered by `LayoutCArchitecture` as invisible `0.6 m` discs named exactly so `parseVrGazeTarget` (`startsWith('Waypoint_')`) and `GazeReticle` work unchanged.
  - `type BoothLoadZone = 'active' | 'placeholder' | 'unloaded'` (existing) and `getBoothLoadZoneByDistance(distanceM: number): BoothLoadZone` with `BOOTH_ACTIVE_RADIUS_M = 14`, `BOOTH_PLACEHOLDER_RADIUS_M = 22` (≤14 active, ≤22 placeholder, else unloaded + dispose + `useGLTF.clear`), evaluated against the camera position at most every 250 ms (outside `useFrame` setState rules: store update only when the zone changes).
  - Store additions: `slotAnchors: SlotAnchor[]`, `walkBounds: WalkBounds | null`, `setLayoutAnchors(slots, bounds)`; `segmentCount`/`cameraSegment` remain only for multiplayer culling (unchanged).
  - `resolveDeepLinkSpawnPose(boothId, booths, slots: SlotAnchor[])` uses `computeFrontOfSlotPose`.
  - `BoothSlot` takes `anchor: SlotAnchor | undefined` and `zone: BoothLoadZone`; a booth whose `slot_index` has no anchor renders nothing and is reported as a bad booth (M5.5 banner).
- Decision note: `ModularArchitecture.tsx`/`GreyboxArchitecture.tsx` stay as files only if `rg -l "ModularArchitecture|GreyboxArchitecture" src` still finds imports after the swap; otherwise delete them together with `tests/phase5/modular-architecture.test.tsx` and `tests/phase2/greybox-architecture.test.ts`.

- [ ] **Step 1: Write failing tests** — build a synthetic `THREE.Group` with `Slot_Model_01` at `(4,1,-3)` rotated `-π/2`, `Slot_Model_32`, `Nav_Floor` plane 20×40: `extractLayoutCAnchors` returns slot indexes `[0, 31]` with matching positions; `walkBounds` inset by 0.3; `clampWalkBounds(100, 0, b).x === b.maxX`; `computeFrontOfSlotPose` is 1.8 m away at y 1.6; `buildRuntimeWaypoints` names `Waypoint_Slot_01` and `parseVrGazeTarget('Waypoint_Slot_01')` → `{ type: 'waypoint' }`; `getBoothLoadZoneByDistance(14) === 'active'`, `(14.01) === 'placeholder'`, `(22.01) === 'unloaded'`; deep link to a slot without anchor → `null`.
- [ ] **Step 2: Run** `npx vitest run tests/v2/m4/layout-c.test.ts` → FAIL.
- [ ] **Step 3: Implement**; `LayoutCArchitecture` = `useGLTF(MUSEUM_LAYOUT_URL)`, renders `primitive` of the cached scene, hides `Collider_Wall` material (`visible=false` but raycastable), calls `setLayoutAnchors` once in `useEffect`, renders runtime waypoints; on unmount `useGLTF.clear(MUSEUM_LAYOUT_URL)` + `disposeObject3D`.
- [ ] **Step 4: Verify** `npx vitest run` → all pass; `npm run typecheck` → 0; manual dev: spawn in Layout C at `(0, 1.6, -18)` facing north, click floor walks, cannot leave `Nav_Floor`, sofa `Seat_Lounge_*` sit works, directory teleport stands in front of the correct pedestal.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m4): render museum Layout C with slot anchors, walk bounds and distance-based booth loading"`

### Task M4.3: Pre-tour manifest + weighted progress store

**Files:**
- Create: `src/lib/loading/preTour.ts`, `src/stores/preTourStore.ts`
- Test: `tests/v2/m4/pre-tour.test.ts`

**Interfaces:**
- Produces:
  - `type PreTourStage = 'metadata' | 'building' | 'avatars' | 'works'`
  - `PRE_TOUR_STAGE_WEIGHTS = { metadata: 0.1, building: 0.4, avatars: 0.2, works: 0.3 } as const`
  - `PRE_TOUR_STAGE_LABELS = { metadata: 'Menyiapkan data karya & kategori', building: 'Memuat bangunan museum', avatars: 'Memuat karakter pengunjung', works: 'Memuat karya di area awal' } as const`
  - `PRE_TOUR_MIN_VISIBLE_MS = 300`, `PRE_TOUR_TIMEOUT_MS = 45_000`
  - `interface PreTourItem { id: string; stage: PreTourStage; url: string | null; fatal: boolean }` — `metadata` item has `url: null`.
  - `buildPreTourManifest(booths: readonly BoothWithCategory[], slots: readonly SlotAnchor[], spawn: readonly [number, number, number]): PreTourItem[]` — 1 metadata, 1 building (`MUSEUM_LAYOUT_URL`), 3 avatars, and for each published booth whose anchor is within `BOOTH_ACTIVE_RADIUS_M` of `spawn`: model + poster items (`fatal: false`); IDs `metadata`, `building`, `avatar:<id>`, `model:<boothId>`, `poster:<boothId>`; empty stage (no initial works) counts as complete.
  - `computePreTourProgress(items: readonly PreTourItem[], done: ReadonlySet<string>): { percent: number; stage: PreTourStage }` — weight per stage split equally among its items; failed non-fatal items count as done; `percent` integer 0..100, `100` only when every item is done; `stage` = first incomplete stage (or `'works'`).
  - `usePreTourStore`: `{ items, done: Set<string>, failed: Record<string, string>, status: 'idle' | 'loading' | 'ready' | 'error', startedAt: number | null, begin(items), markDone(id), markFailed(id, reason), retry(), reset() }` — `markFailed` on a `fatal` item → `status: 'error'`; non-fatal → added to `done` + `failed`; `status: 'ready'` when percent reaches 100.
  - `selectBadBoothIds(state): string[]` — booth IDs from failed non-fatal items.
- Note: building anchors are only known after the building GLB loads, so the overlay calls `begin(manifest without works)` first and appends work items via `appendItems(items)` once `slotAnchors` exist; `computePreTourProgress` handles late additions (percent may not decrease: store keeps `maxPercent`).

- [ ] **Step 1: Write failing tests**

```ts
it('weights stages 10/40/20/30', () => {
  const items = buildPreTourManifest([boothNear], [anchorNear], [0, 1.6, -18]);
  expect(computePreTourProgress(items, new Set(['metadata', 'building'])).percent).toBe(50);
});
it('never reports 100 until all done', ...);
it('excludes booths beyond 14 m from initial area', ...);
it('booth failure is non-fatal', () => {                    // Review Focus #2
  s.begin(items); s.markDone('metadata'); s.markDone('building'); avatars.forEach(s.markDone);
  s.markFailed('model:b1', '404'); s.markDone('poster:b1');
  expect(s.status).toBe('ready'); expect(selectBadBoothIds(s)).toEqual(['b1']);
});
it('building failure is fatal', ...);                       // status 'error'
it('percent never decreases when items are appended', ...);
it('retry resets failed fatal items to loading', ...);
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m4): pre-tour asset manifest and weighted progress store"`

### Task M4.4: `PreTourLoader` overlay + in-canvas `AssetProbe`s

**Files:**
- Create: `src/components/exhibition/PreTourLoader.tsx`, `src/components/three/AssetProbe.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx`
- Test: `tests/v2/m4/pre-tour-loader.test.tsx`

**Interfaces:**
- Consumes: `usePreTourStore`, `buildPreTourManifest`, `PRE_TOUR_*`, `useGLTF`, `useTexture`.
- Produces:
  - `AssetProbe({ item: PreTourItem })` — inside `<Canvas>`: `<ProbeErrorBoundary onError={() => markFailed(item.id, …)}><Suspense fallback={null}><ProbeLoad item /></Suspense></ProbeErrorBoundary>`; `ProbeLoad` calls `useGLTF(url)` (`.glb`) or `useTexture(url)` (poster) — same cache the scene uses — and `markDone(item.id)` in `useEffect`. Renders nothing.
  - Timeout: `PreTourLoader` starts a `PRE_TOUR_TIMEOUT_MS` timer at `begin`; on expiry all pending fatal items → `markFailed(id, 'timeout')`, pending non-fatal → failed non-fatal.
  - `PreTourLoader({ onRetry(): void; onBack(): void })` (DOM overlay above the canvas, `fixed inset-0 z-50 bg-canvas`): wordmark, `role="progressbar"` with `aria-valuenow={percent}` `aria-valuemin=0` `aria-valuemax=100`, bar fill `bg-accent` on `bg-muted` track, mono `NN%`, current `PRE_TOUR_STAGE_LABELS[stage]`; when `status === 'ready'` it waits until `now - startedAt ≥ PRE_TOUR_MIN_VISIBLE_MS` then fades (`opacity` 300 ms) and unmounts; error state: `Banner tone="danger"` title `Ruang pameran gagal dimuat`, body `Periksa koneksi Anda lalu coba lagi.`, buttons `Coba Lagi` (`retry()` + `router.refresh()` + remount probes via a `key` bump) and `Kembali` (`router.push('/')`).
  - Metadata stage: `ExhibitionExperience` marks `metadata` done when `initialBooths` is an array and `categories` (new prop, fetched server-side with `fetchCategories`) is non-empty; server fetch failure (empty categories) → `markFailed('metadata', …)` (fatal).
  - While the overlay shows, controls, multiplayer connect and HUD are disabled (connection starts when `status === 'ready'`).
  - VR mode: overlay is DOM, so it shows **before** `VrStereoRenderer` activates; `StereoEffect` is enabled only when ready.

- [ ] **Step 1: Write failing tests** (mock `useGLTF`/`useTexture` with controllable promises; render probes inside a stub, not a real Canvas)

```ts
it('shows 0% then stage label for metadata', ...);
it('progressbar reflects store percent', ...);              // aria-valuenow '50'
it('holds 100% for at least 300ms before unmount', async () => {
  vi.useFakeTimers(); completeAll(); expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  vi.advanceTimersByTime(299); expect(screen.queryByRole('progressbar')).not.toBeNull();
  vi.advanceTimersByTime(301 + 300); expect(screen.queryByRole('progressbar')).toBeNull();
});
it('fatal error shows Coba Lagi and Kembali', ...);
it('timeout marks pending fatal items failed', ...);        // advance 45_000
it('Coba Lagi resets and remounts probes', ...);
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Verify** `npx vitest run` → pass; `npm run typecheck` → 0; manual dev with DevTools "Slow 4G": bar advances through 4 labels; block `museum_layout_c.glb` in DevTools → error state, unblock + `Coba Lagi` → recovers.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m4): pre-tour loading progress overlay with retry and anti-flicker"`

### Task M4.5: Rigged `.glb` avatars (replace capsules)

**Files:**
- Create: `src/lib/multiplayer/avatarMotion.ts`, `src/components/three/RiggedAvatar.tsx`
- Modify: `src/lib/multiplayer/avatarPresets.ts`, `src/stores/multiplayerStore.ts` (preset sanitizing), `src/components/exhibition/ExhibitionExperience.tsx` (import `RemoteAvatarsLayer` from new file), `src/components/exhibition/InspectDevicesScreen.tsx` (preset picker labels)
- Delete: `src/components/three/LowPolyAvatar.tsx`, `tests/phase3/low-poly-avatar.test.ts`
- Test: `tests/v2/m4/rigged-avatar.test.ts`, update `tests/phase5/avatar-presets.test.tsx`

**Interfaces:**
- Produces:
  - `type AvatarPresetId = 'terracotta' | 'sage' | 'charcoal'`; `interface AvatarPresetSpec { id; label: 'Terracotta' | 'Sage' | 'Charcoal'; modelUrl: string; swatch: string }` (swatch from `THEME_HEX`-compatible hexes only for the picker chip: terracotta `#FEAD38`, sage `#8CBA4D`, charcoal `#2F2F32`); `DEFAULT_AVATAR_PRESET_ID = 'terracotta'`; `resolveAvatarPreset(id)` keeps legacy aliases: `cyan-explorer`, `cyan` → `terracotta`; `amber-curator`, `amber` → `sage`; `violet-maker`, `violet`, `emerald` → `charcoal` (old clients in the same room still resolve).
  - `avatarMotion.ts`: `AvatarTransform`, `stepAvatarTransform(current, target, deltaSeconds)` (moved verbatim from `LowPolyAvatar.tsx`), `clipForState(state: AvatarState): 'Idle' | 'Walk' | 'Sitting'` (`idle→Idle`, `walking→Walk`, `sitting→Sitting`), `AVATAR_CROSSFADE_S = 0.2`, `avatarRootY(state): 0` (root always on the floor; the `Sitting` clip places hips at `AVATAR_SEAT_HEIGHT_M`).
  - `RemoteAvatarsLayer({ cameraSegment, segmentCount })` (same props as before) → one `RiggedAvatar` per visible remote player.
  - `RiggedAvatar({ playerId: string })`: `const { scene, animations } = useGLTF(preset.modelUrl)`; `const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])` (import `* as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'`); one `THREE.AnimationMixer(clone)` per instance; on state change `fadeOut` previous / `reset().fadeIn(AVATAR_CROSSFADE_S).play()` next; `useFrame` updates mixer with clamped delta and lerps from a ref (no allocations, no setState); nameplate/bubble positions unchanged; unmount → `mixer.stopAllAction()`, `mixer.uncacheRoot(clone)`; shared geometries/materials are **not** disposed (owned by the `useGLTF` cache).
  - Missing clip in a GLB → falls back to `Idle`; missing `Idle` → static pose, `console.warn` once per URL.

- [ ] **Step 1: Write failing tests** — `clipForState` table; `stepAvatarTransform` moved tests still pass (port 3 cases from the deleted file); `resolveAvatarPreset('cyan-explorer').id === 'terracotta'`, unknown → `'terracotta'`; `AVATAR_PRESETS.map((p) => p.modelUrl)` equals the three `AVATAR_MODEL_URLS`; using a synthetic skinned mesh + 3 `AnimationClip`s: `createAvatarRig(scene, clips)` (exported helper behind `RiggedAvatar`) returns two clones with **different** `Skeleton` instances (`cloneA.getObjectByProperty('type','SkinnedMesh').skeleton !== cloneB…skeleton`) and `rig.play('walking')` makes `Walk` the action with weight → 1 after `mixer.update(0.25)`; `rig.dispose()` calls `uncacheRoot`; `grepTree('src', /CapsuleGeometry|OctahedronGeometry/)` → `[]`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (`createAvatarRig(scene: THREE.Object3D, clips: THREE.AnimationClip[]): { root: THREE.Object3D; mixer: THREE.AnimationMixer; play(state: AvatarState): void; dispose(): void }` in `RiggedAvatar.tsx`, exported for tests); delete capsule files.
- [ ] **Step 4: Verify** `npx vitest run` → pass; `npm run typecheck` → 0; manual: two browser windows, each picks a different avatar, walking plays `Walk`, sitting on `Seat_Lounge_01` plays `Sitting` with hips on the cushion (no float/clip).
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m4): rigged low-poly GLB avatars with SkeletonUtils clones and Idle/Walk/Sitting"`

### Task M4.6: Responsive HUD (1-row top bar, mobile bottom sheet, collapsed chat, 4 s hint toast)

**Files:**
- Create: `src/components/exhibition/ExhibitionHud.tsx`, `MobileMenuSheet.tsx`, `HintToast.tsx`
- Modify: `src/components/exhibition/ExhibitionExperience.tsx` (replace header/hint block at lines ~646–729), `src/components/exhibition/ChatHud2D.tsx`
- Test: `tests/v2/m4/exhibition-hud.test.tsx`

**Interfaces:**
- Produces:
  - `ExhibitionHud({ worksCount: number; onToggleDirectory(): void; isDirectoryOpen: boolean; onChangeMode(): void; readiness: React.ReactNode })` — one row `h-14`, `fixed inset-x-0 top-0`, `bg-surface/90 border-b border-line`; left: wordmark link `/` (`font-display`), `NN Karya` (mono); right ≥ `sm`: `Direktori Karya` / `Tutup Direktori`, `Ganti Mode`; below `sm`: one icon button `aria-label="Buka menu"` opening `MobileMenuSheet`. No `Upload Karya` or `Kurasi Admin` (visitors never see admin links).
  - `MobileMenuSheet({ open: boolean; onClose(): void; children })` — `role="dialog" aria-modal="true"`, bottom-anchored, `max-h-[70dvh]`, safe-area padding `pb-[env(safe-area-inset-bottom)]`, closes on backdrop click / `Esc`.
  - `HintToast({ message: string; durationMs?: number })` — default `HINT_TOAST_MS = 4000`; positioned **top** under the bar (`top-16`), `role="status"`, auto-hides, never rendered again in the same session (`sessionStorage` key `exhibition_hint_seen`, try/catch). Message: `Klik lantai untuk berjalan • Klik sofa untuk duduk • Seret untuk menoleh • Klik poster/3D untuk inspeksi`.
  - `ChatHud2D` adds `defaultCollapsed?: boolean` (default `true`): collapsed = a `Chat` pill bottom-left with unread count badge; expanded panel `bottom-[max(1rem,env(safe-area-inset-bottom))]` full width on mobile; the input is never covered (hint moved to top).

- [ ] **Step 1: Write failing tests** — at width 375 (`window.innerWidth` + `matchMedia` mock): only the `Buka menu` button and wordmark render in the bar; clicking opens dialog with `Direktori Karya` and `Ganti Mode`; at 1440 those two buttons render inline; `queryByText('Upload Karya')`, `queryByText('Kurasi Admin')` → null; hint visible then gone after `vi.advanceTimersByTime(4000)`; second mount in same session → no hint; chat starts collapsed (`getByRole('button', { name: /Chat/ })`, no textbox) and expands to a textbox on click.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Verify** `npx vitest run` → pass; manual at 375×812: no clipped buttons, expanded chat input fully tappable.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m4): responsive one-row HUD, mobile sheet, collapsed chat and hint toast"`

### Task M4.7: Category badges + category filter for visitors

**Files:**
- Create: `src/components/exhibition/CategoryBadge.tsx`
- Modify: `src/lib/exhibition/directory.ts`, `src/components/exhibition/LobbyDirectoryBoard.tsx`, `PosterInspectModal.tsx`, `Inspect3DModal.tsx`, `src/components/three/VrWorldPanels.tsx` (category line on poster panel), `src/stores/exhibitionStore.ts` (`booths: BoothWithCategory[]`)
- Test: `tests/v2/m4/visitor-categories.test.tsx`

**Interfaces:**
- Produces:
  - `filterBooths(booths: BoothWithCategory[], query: string, categoryId: 'all' | string): BoothWithCategory[]` (category match by id; query also matches category name).
  - `CategoryBadge({ category: CategoryRef | null })` → `Badge tone="accent"` with category name; `null` → nothing.
  - `LobbyDirectoryBoard({ booths, categories: Category[], onTeleportToBooth, onClose })` — chip row `Semua` + 6 categories (horizontal scroll on mobile), each with count; empty result text `Belum ada karya di kategori ini.`
- [ ] **Step 1: Write failing tests** — filter by `zoetrope` id; query `'praxino'` hits by category name; directory shows 7 chips with counts; poster modal and 3D modal render the badge text; `null` category renders no badge.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run` → pass; `npm run typecheck` → 0; `npm run build` → success.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m4): pre-cinema category badges and visitor directory filter"`

### 🛑 STOP — M4 checkpoint
Report: test/typecheck/build output; `npm run verify:v2-assets`; screen recordings or screenshots of the loader (normal + error), Layout C spawn, two-window avatars (Idle/Walk/Sitting), HUD at 1440×900 and 375×812 (menu sheet open, chat expanded) in `evidance/v2/m4/`. **Wait for approval before M5.**

---

# M5 — 3D Curtain + Z-Axis Zoom-In Onboarding, Home & Pre-Entry

### Task M5.1: Onboarding storage + scroll-stage math (pure)

**Files:**
- Create: `src/lib/onboarding/storage.ts`, `src/lib/onboarding/stages.ts`
- Test: `tests/v2/m5/onboarding-logic.test.ts`

**Interfaces:**
- Produces:
  - `ONBOARDING_STORAGE_KEY = 'exhibition_onboarding_v1'`, `ONBOARDING_COMPLETED = 'completed'`
  - `hasCompletedOnboarding(storage?: Storage | null): boolean`, `markOnboardingCompleted(storage?): void`, `clearOnboarding(storage?): void` — default `window.localStorage` resolved inside `try`; any throw → `false` / no-op.
  - `shouldShowOnboarding(pathname: string, search: string, completed: boolean): boolean` — `true` only when `!completed && pathname === '/'`; `false` for `/exhibition` (with or without `?booth=`), `/login`, `/dashboard*`.
  - `type OnboardingStage = 0 | 1 | 2 | 3`; `STAGE_BOUNDS = [0, 0.24, 0.5, 0.76, 1] as const`; `MODE_LOCK_PROGRESS = 0.76`
  - `getStage(progress: number): OnboardingStage` (`[0,0.24)→0`, `[0.24,0.5)→1`, `[0.5,0.76)→2`, `[0.76,1]→3`; NaN → 0)
  - `clampProgress(progress: number, selectedMode: 'non-vr' | 'vr' | null): number` — clamps to `[0,1]`; when `selectedMode === null` max is `MODE_LOCK_PROGRESS - 0.001`.
  - `curtainOpenAmount(progress): number` = smoothstep over `[0, 0.24]` → `0..1`
  - `cameraZForProgress(progress): number` — `CAMERA_START_Z = 6` → `CAMERA_END_Z = -14`, eased (`easeInOutCubic`) across `[0, 1]`.
  - `stageCardOpacity(stage: OnboardingStage, progress): number` — 1 inside its band, linear fade 0.04 at band edges (cards "zoom into focus").

- [ ] **Step 1: Write failing tests**

```ts
it('storage helpers swallow SecurityError', () => {          // Review Focus #1
  const throwing = { getItem: () => { throw new DOMException('x', 'SecurityError'); }, setItem: () => { throw new Error(); }, removeItem: () => { throw new Error(); } } as unknown as Storage;
  expect(hasCompletedOnboarding(throwing)).toBe(false);
  expect(() => markOnboardingCompleted(throwing)).not.toThrow();
});
it('writes exactly the completed value', ...);              // setItem('exhibition_onboarding_v1', 'completed')
it.each([['/', '', false, true], ['/', '', true, false], ['/exhibition', '?booth=a', false, false], ['/login', '', false, false], ['/dashboard', '', false, false]])
  ('shouldShowOnboarding(%s%s, completed=%s) = %s', (p, s, c, e) => expect(shouldShowOnboarding(p, s, c)).toBe(e));
it.each([[0, 0], [0.2399, 0], [0.24, 1], [0.5, 2], [0.7599, 2], [0.76, 3], [1, 3]])('getStage(%f) = %i', ...);
it('locks before stage 03 while mode is null', () => {      // Review Focus #4
  expect(clampProgress(1, null)).toBeLessThan(0.76);
  expect(getStage(clampProgress(0.99, null))).toBe(2);
  expect(clampProgress(1, 'vr')).toBe(1);
});
it('curtain fully open at 24%', () => expect(curtainOpenAmount(0.24)).toBe(1));
it('camera z monotonically decreases', ...);
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m5): onboarding persistence and scroll stage math"`

### Task M5.2: `CurtainScene` (procedural pleated curtain + gallery corridor, full dispose)

**Files:**
- Create: `src/components/onboarding/three/CurtainScene.tsx`, `src/lib/onboarding/curtainGeometry.ts`
- Test: `tests/v2/m5/curtain-geometry.test.ts`

**Interfaces:**
- Consumes: `curtainOpenAmount`, `cameraZForProgress`, `THEME_HEX`, `clampFrameDelta`.
- Produces:
  - `createPleatedCurtainGeometry(opts: { width: number; height: number; pleats: number; depth: number; segmentsX: number; segmentsY: number }): THREE.BufferGeometry` — `PlaneGeometry` with vertex `z = sin(x / width * pleats * 2π) * depth`, normals recomputed. Defaults used by the scene: `{ width: 4.2, height: 6, pleats: 9, depth: 0.12, segmentsX: 96, segmentsY: 1 }` per half.
  - `createCurtainResources(): { geometry; trimGeometry; curtainMaterial; trimMaterial; corridor: THREE.Group; dispose(): void }` — curtain `MeshStandardMaterial({ color: '#18171F', roughness: 0.85 })`, trim `#DAED39` strip (`0.12 m` tall) along the bottom hem and inner edges; corridor = simple 60–30–10 gallery (canvas walls `#FFFAE7`, floor `#EFEDEA`, frame accents `#DAED39`) built from shared box geometries; `dispose()` disposes every geometry/material it created.
  - `CurtainScene({ progressRef: React.MutableRefObject<number> })` (default export, `'use client'`, loaded only via `next/dynamic(..., { ssr: false })`): own `<Canvas dpr={[1, 2]}>`; in `useFrame` reads `progressRef.current` (no setState), sets left/right curtain `position.x = ∓(halfWidth * curtainOpenAmount)` and `camera.position.z = cameraZForProgress(p)` with damping (clamped delta); `useEffect` cleanup calls `resources.dispose()` and `gl.dispose()`.
- [ ] **Step 1: Write failing tests** — geometry has `(segmentsX+1)*(segmentsY+1)` vertices and max |z| ≈ `depth` (±1e-6); `createCurtainResources()` materials have exact colors (`material.color.getHexString() === '18171f'`, trim `'daed39'`); `dispose()` calls `dispose` on every geometry/material (spy via `vi.spyOn(THREE.BufferGeometry.prototype, 'dispose')` count equals number created).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; `npm run typecheck` → 0.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m5): procedural pleated curtain scene with zoom-in corridor and dispose"`

### Task M5.3: `CurtainOnboarding` (scroll driver, Stage 00–03 cards, mode lock, avatar pick, skip, handoff)

**Files:**
- Create: `src/components/onboarding/CurtainOnboarding.tsx`, `src/components/onboarding/OnboardingStageCards.tsx`, `src/lib/vr/enterExperience.ts`
- Modify: `src/components/exhibition/InspectDevicesScreen.tsx` (use `enterExperience`)
- Test: `tests/v2/m5/curtain-onboarding.test.tsx`, `tests/v2/m5/enter-experience.test.ts`

**Interfaces:**
- Consumes: M5.1 helpers, `CurtainScene` (dynamic), `AVATAR_PRESETS`, `isWebGL2Supported`, `requestGyroscopePermission`, `requestAppFullscreen`, `useVrStore`, `useMultiplayerStore`.
- Produces:
  - `enterExperience(mode: 'non-vr' | 'vr', opts: { nickname: string; avatarPreset: AvatarPresetId }): Promise<'non-vr' | 'vr'>` — **must be called synchronously from a click handler**; calls `requestGyroscopePermission()` *before any await* when `mode === 'vr'`; granted → fullscreen + `enterVr`; denied/unavailable → `fallbackToNonVr(<existing Indonesian reasons>)`; syncs identity to the multiplayer store; returns the mode actually entered. `InspectDevicesScreen` is refactored to call it (behaviour unchanged; its existing tests must still pass).
  - `CurtainOnboarding({ onFinish(result: { mode: 'non-vr' | 'vr'; avatarPreset: AvatarPresetId }): void; onSkip(): void })`:
    - Root `fixed inset-0 z-50 h-[100dvh] overflow-y-auto overscroll-contain bg-ink` containing a `400dvh` spacer and a `sticky top-0 h-[100dvh]` stage with the Canvas (or 2D fallback) and `OnboardingStageCards`.
    - Progress = `scrollTop / (scrollHeight - clientHeight)`; on every `scroll` event: `p = clampProgress(raw, selectedMode)`; if `raw > p` set `scrollTop` back to `p`'s pixel position (covers wheel, touch fling, scrollbar drag, `PageDown`, `Space`, `End`); `progressRef.current = p`; stage changes trigger React state (not per-frame).
    - Body scroll locked while mounted (`document.body.style.overflow = 'hidden'`, restored on unmount).
    - Stage cards (exact copy):
      - 00 — eyebrow `00 · Pembukaan`, title `Gulir untuk membuka tirai`, hint `Gulir ke bawah`
      - 01 — eyebrow `01 · Selamat Datang`, title `Museum Animasi Pra-Sinema`, body `Jelajahi 8 ruang dan 32 karya alat optik animasi — dari Thaumatrope hingga Phenakistoscope — dalam denah Layout C.`
      - 02 — eyebrow `02 · Mode Jelajah`, title `Pilih cara Anda menjelajah`, two `role="radio"` options in a `role="radiogroup"` (`aria-checked=false` initially): `Mode Non-VR` (`Desktop & ponsel — klik/ketuk untuk berjalan`) and `Mode VR Cardboard` (`Pasang ponsel di Google Cardboard — arahkan pandangan untuk memilih`); while `null`: lock note `Pilih salah satu mode untuk melanjutkan` (`aria-live="polite"`).
      - 03 — eyebrow `03 · Karakter`, title `Pilih karakter Anda`, 3 radio cards `Terracotta`, `Sage`, `Charcoal` (default `Terracotta` selected), primary button `Mulai Tur Pameran`.
    - Top-right `Lewati` button (always visible) and `Esc` → `markOnboardingCompleted()` then `onSkip()`.
    - `Mulai Tur Pameran` click → `markOnboardingCompleted()` → `enterExperience(selectedMode, { nickname: 'Tamu', avatarPreset })` (sync call in handler) → `onFinish(...)`.
    - 2D fallback when `!isWebGL2Supported()` **or** `matchMedia('(prefers-reduced-motion: reduce)').matches`: no Canvas; same stage cards stacked with the same scroll lock (Review Focus #5).
    - Focus: on mount focus the scroll container; stage 02 radios reachable by `Tab`; `Mulai Tur Pameran` disabled until a mode is chosen (defensive).
    - Unmount: `CurtainScene` disposes itself; listeners removed.

- [ ] **Step 1: Write failing tests** (CurtainScene mocked to a `div data-testid="curtain-canvas"`; `isWebGL2Supported` mocked)

```ts
it('starts with neither mode selected', () => {
  render(<CurtainOnboarding onFinish={vi.fn()} onSkip={vi.fn()} />);
  scrollTo(0.6);
  for (const r of screen.getAllByRole('radio', { name: /Mode/ })) expect(r).toHaveAttribute('aria-checked', 'false');
});
it('scroll cannot pass stage 02 while mode is null', () => {
  scrollTo(0.95);
  expect(currentStage()).toBe(2);
  expect(screen.getByText('Pilih salah satu mode untuk melanjutkan')).toBeInTheDocument();
});
it('End key does not pass lock', () => { fireEvent.keyDown(container, { key: 'End' }); scrollTo(1); expect(currentStage()).toBe(2); });
it('selecting a mode unlocks stage 03', async () => {
  await user.click(screen.getByRole('radio', { name: /Mode Non-VR/ })); scrollTo(0.9); expect(currentStage()).toBe(3);
});
it('Mulai Tur Pameran persists and finishes with chosen mode and avatar', async () => {
  ...; await user.click(screen.getByRole('radio', { name: 'Sage' }));
  await user.click(screen.getByRole('button', { name: 'Mulai Tur Pameran' }));
  expect(localStorage.getItem('exhibition_onboarding_v1')).toBe('completed');
  expect(onFinish).toHaveBeenCalledWith({ mode: 'non-vr', avatarPreset: 'sage' });
});
it('Esc skips and persists', ...);                          // onSkip called, storage 'completed'
it('Lewati skips and persists', ...);
it('2D fallback enforces mode', ...);                       // isWebGL2Supported → false: no curtain-canvas, lock still applies
it('restores body overflow on unmount', ...);
// enter-experience.test.ts
it('requests gyro permission before any await for vr', ...);   // permission spy called synchronously
it('falls back to non-vr on denied with Indonesian reason', ...);
```

- [ ] **Step 2: Run** `npx vitest run tests/v2/m5` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify** `npx vitest run` → all pass (incl. `tests/phase4/inspect-devices.test.tsx`); `npm run typecheck` → 0.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m5): scroll-driven curtain onboarding with mandatory mode lock and avatar pick"`

### Task M5.4: Editorial Split Home `/` with first-visit gate and replay

**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/components/home/HomeGate.tsx`
- Test: `tests/v2/m5/home.test.tsx`

**Interfaces:**
- Consumes: `shouldShowOnboarding`, `hasCompletedOnboarding`, `clearOnboarding`, `CurtainOnboarding` (via `next/dynamic(..., { ssr: false })`), `fetchPublishedBooths` count + `fetchCategories` (server, failures → zeros).
- Produces:
  - `page.tsx` (server): Editorial Split — left column: eyebrow `Pameran Virtual · Animasi Pra-Sinema` (mono), headline `Museum Animasi Pra-Sinema` (`font-display`, uppercase), lead `Jelajahi alat optik animasi abad ke-19 dalam galeri 3D — langsung di browser, dengan Mode Non-VR atau VR Cardboard.`, primary `Masuk Ruang Pameran` (`/exhibition`), secondary `Putar Ulang Panduan`, stats row (`NN Karya Tayang`, `6 Kategori`, `32 Slot`) in `font-poster`; right column: ink (`#18171F`) poster panel listing the 6 categories with accent rule — **no 3D canvas, no empty preview box**; footer link `Masuk Admin` → `/login`. Stacks to one column below `md`.
  - `HomeGate()` (client): after mount reads `hasCompletedOnboarding()`; if `shouldShowOnboarding('/', '', completed)` renders `CurtainOnboarding` with `onFinish → router.push('/exhibition')`, `onSkip → close overlay (stay on /)`; exposes replay via `ReplayOnboardingButton` (`clearOnboarding()` then re-open). Nothing is rendered before mount (avoids hydration mismatch and flash).
- [ ] **Step 1: Write failing tests** — first visit (empty storage) shows onboarding dialog; storage `completed` → no onboarding, Home visible; `Putar Ulang Panduan` reopens onboarding; Home renders no `canvas` and the text `Museum Animasi Pra-Sinema`; `onFinish` pushes `/exhibition`; `onSkip` stays on `/`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run` → pass.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m5): editorial split home with first-visit onboarding gate and replay"`

### Task M5.5: Compact `/exhibition` pre-entry, System Readiness Pill, bad-booth/draft alert banner

**Files:**
- Create: `src/components/exhibition/ReadinessPill.tsx`
- Modify: `src/components/exhibition/InspectDevicesScreen.tsx` (compact restyle), `src/components/exhibition/ExhibitionExperience.tsx`, `src/app/exhibition/page.tsx` (pass `categories`)
- Test: `tests/v2/m5/exhibition-entry.test.tsx`

**Interfaces:**
- Consumes: `detectDeviceCapabilities`, `useMultiplayerStore.connectionStatus`, `usePreTourStore` + `selectBadBoothIds`, `Banner`.
- Produces:
  - `ReadinessPill({ webgl2: boolean | null; gyro: boolean | null; connection: ConnectionStatus; assets: 'loading' | 'ready' | 'error' })` — one pill, dot color: all OK → `success`, any loading/connecting → `info`, missing gyro only → `warning` (VR unavailable), error/no WebGL2 → `danger`; text `Sistem Siap` / `Menyiapkan…` / `VR tidak tersedia` / `Perangkat tidak didukung`; full breakdown in a `title`/popover list. Used in `InspectDevicesScreen` (pre-entry) and in `ExhibitionHud` (`readiness` slot).
  - Compact `InspectDevicesScreen`: single card `max-w-md`, readiness pill, nickname input, 3 avatar chips, two buttons `Mode Non-VR` / `Mode VR Cardboard` (no pre-selection; calls `enterExperience`), link `Lihat panduan` → `/` with onboarding replay (`?replay=1` handled by `HomeGate` → `clearOnboarding()`).
  - Visitors who arrive with a mode already set (from onboarding) skip this screen (existing `vrMode !== 'select'` logic).
  - Alert banner (`Banner tone="warning"`, `#FEAD38`) under the HUD, dismissible:
    - deep link `?booth=<id>` not found among published booths (draft, deleted, or bad id) → `Karya pada tautan belum tayang atau tidak ditemukan — Anda ditempatkan di Lobi.` (replaces the old `fallbackNotice` copy for this case)
    - `selectBadBoothIds().length + boothsWithoutAnchor.length > 0` → `N karya gagal dimuat dan disembunyikan sementara.`
- [ ] **Step 1: Write failing tests** — pill states table (5 combinations → exact label + tone class `bg-success|bg-info|bg-warning|bg-danger`); entry screen has no pre-selected mode and shows the pill; deep link to an id not in booths → warning banner text; 2 bad booths → `2 karya gagal dimuat dan disembunyikan sementara.`; `/?replay=1` clears storage and opens onboarding.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Verify** `npx vitest run` → pass; `npm run typecheck` → 0; `npm run build` → success.
- [ ] **Step 5: Commit** `git commit -m "feat(v2-m5): compact exhibition entry with readiness pill and bad-booth/draft alert"`

### 🛑 STOP — M5 checkpoint
Report: test/typecheck/build output; screen recording of first visit (curtain opens on scroll → stage 02 lock → mode → avatar → loader → gallery), skip via `Esc`, replay from Home, returning visit (no onboarding), deep link `/exhibition?booth=<draft-id>` banner; screenshots at 1440×900 and 375×812 in `evidance/v2/m5/`. **Wait for approval before M6.**

---

# M6 — Verification, TDD & Production Readiness

### Task M6.1: ESLint config + full static gates

**Files:**
- Create: `eslint.config.mjs`
- Modify: `package.json` (devDependency `@eslint/eslintrc`)

- [ ] **Step 1:** `npm i -D @eslint/eslintrc`; `eslint.config.mjs` = `FlatCompat({ baseDirectory: import.meta.dirname }).extends('next/core-web-vitals', 'next/typescript')` with `ignores: ['.next/**', 'node_modules/**', 'public/**']`.
- [ ] **Step 2: Run** `npm run lint` → expect findings on first run; fix them (no rule disables except a justified inline `eslint-disable-next-line` with reason).
- [ ] **Step 3: Run all gates and record output:**
  - `npx vitest run` → all files pass, 0 failed
  - `npm run typecheck` → exit 0
  - `npm run lint` → `✔ No ESLint warnings or errors`
  - `npm run build` → success, no type errors
- [ ] **Step 4: Commit** `git commit -m "chore(v2-m6): flat eslint config and clean lint/typecheck/build"`

### Task M6.2: Live RLS `draft` isolation check

**Files:**
- Create: `scripts/verify-rls-draft-isolation.mjs`
- Modify: `package.json` (`"verify:rls": "node --env-file=.env.local scripts/verify-rls-draft-isolation.mjs"`)
- Test: `tests/v2/m6/rls-check-script.test.ts` (unit-tests the exported `evaluateRlsChecks(results)` pure function)

**Interfaces:**
- Produces `evaluateRlsChecks(r: { draftRows: number; publishedRowsHaveOnlyPublished: boolean; categories: number; anonInsertError: string | null; profilesRows: number }): { ok: boolean; failures: string[] }`. The script uses **only** `NEXT_PUBLIC_SUPABASE_URL` + anon key: `select count where status=draft` (expect 0), select all booths (every row `published`), `categories` count (expect 6), anon insert into `booths` (expect an RLS error), anon select `profiles` (expect 0 rows). Exit 1 with the failure list.
- [ ] **Step 1:** failing unit test for `evaluateRlsChecks` (all-good → ok; `draftRows: 1` → failure `anon dapat membaca draft`). **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run test → PASS; then create one `draft` work in `/dashboard` and run `npm run verify:rls` → `RLS OK`.
- [ ] **Step 5: Commit** `git commit -m "test(v2-m6): live anon RLS draft isolation check"`

### Task M6.3: Service-role leak check on the client bundle

**Files:**
- Create: `scripts/check-service-role-leak.mjs`
- Modify: `package.json` (`"verify:no-service-role": "node --env-file-if-exists=.env.local scripts/check-service-role-leak.mjs"`)
- Test: `tests/v2/m6/leak-check.test.ts` (tests exported `findLeaks(files: { path: string; content: string }[], secret?: string): string[]`)

**Interfaces:**
- `findLeaks` flags any file containing the literal `SUPABASE_SERVICE_ROLE_KEY`, `service_role`, or (if provided) the actual key value; the script walks `.next/static/**` (`.js`, `.map`, `.json`) and exits 1 listing hits; exits 1 if `.next/static` is missing (`Jalankan npm run build terlebih dahulu.`).
- [ ] **Step 1:** failing test (fixture with `"role":"service_role"` → flagged; clean fixture → `[]`). **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npm run build && npm run verify:no-service-role` → `No service-role material in .next/static`; also `rg -n "SERVICE_ROLE" src` → no matches.
- [ ] **Step 5: Commit** `git commit -m "test(v2-m6): service-role leak check over client bundle"`

### Task M6.4: Desktop + mobile visual/responsive verification

**Files:**
- Create: `evidance/v2/m6/` screenshots + `evidance/v2/m6/CHECKLIST.md`

- [ ] **Step 1:** `npm run build && npm run start`; capture (browser automation or DevTools device mode) at **1440×900** and **375×812** each of: `/` (first visit onboarding stages 00, 01, 02-locked, 03), `/` returning, `/login` (error banner, password shown), `/dashboard` (counters, filters, drawer), `/dashboard/upload` (inline errors, previews, 409), `/exhibition` entry (readiness pill), pre-tour loader (mid-progress + error), gallery HUD (menu sheet open on mobile, chat expanded), deep-link draft banner.
- [ ] **Step 2:** Fill `CHECKLIST.md` with pass/fail per item: no horizontal overflow at 375 (`document.documentElement.scrollWidth === 375`), no clipped HUD buttons, chat input not overlapped, only the 12 palette colors visible, fonts load (no fallback flash after `display: swap`), tap targets ≥ 44 px on mobile, `Esc` closes drawer/sheet/onboarding.
- [ ] **Step 3:** Lighthouse (mobile) on `/` and `/login`: Accessibility ≥ 90; record scores in the checklist.
- [ ] **Step 4: Commit** `git commit -m "docs(v2-m6): desktop and mobile visual verification evidence"`

### Task M6.5: Final whole-branch review

- [ ] **Step 1:** If `graphify-out/graph.json` exists run `graphify update .`; otherwise skip (it does not exist at plan time).
- [ ] **Step 2:** Run the superpowers:requesting-code-review whole-branch review against `feat/phase-5-blender-polish..HEAD`; fix Important findings with RED→GREEN tests.
- [ ] **Step 3:** Re-run every gate from M6.1–M6.3 and paste the outputs.
- [ ] **Step 4: Commit** fixes `git commit -m "fix(v2-m6): address final review findings"`

### 🛑 STOP — M6 checkpoint (release gate)
Report: final outputs of `npx vitest run`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run verify:rls`, `npm run verify:no-service-role`, `npm run verify:v2-assets`, the visual checklist, and review results. **Wait for approval before merging or opening a PR.**
