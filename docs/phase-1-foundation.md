# Phase 1 — Pondasi Data, Storage & Inisialisasi Next.js + R3F Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Wajib baca [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md) sebelum mulai.

**Goal:** Menyiapkan skema SQL Supabase (`profiles`, `booths`, partial unique index `slot_index`, RPC kurasi atomik), bucket Storage `exhibition-assets` + kebijakan RLS penuh, serta inisialisasi proyek Next.js App Router + TypeScript + Tailwind + R3F (`'use client'` & `ssr: false`) dengan autentikasi Supabase Auth yang teruji.

**Architecture:** Database & Storage dikelola secara deklaratif melalui file migrasi SQL (`supabase/migrations/`) yang dapat direplay di proyek Supabase mana pun. Frontend menggunakan Next.js App Router dengan pemisahan ketat antara Server Components, Supabase SSR/Browser clients, dan isolasi WebGL `<Canvas>` di dalam dynamic client component (`ssr: false`) agar SSR Next.js tidak pernah menyentuh API browser/WebGL.

**Tech Stack:** Next.js (App Router), React, TypeScript (strict), Tailwind CSS, Three.js, `@react-three/fiber`, `@react-three/drei`, `@supabase/supabase-js`, `@supabase/ssr`, Zustand, Vitest, `@testing-library/react`, `jsdom`.

**Spec:** [prd_web_3d_metaverse_exhibition.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/prd_web_3d_metaverse_exhibition.md) (§3, §4, §9.1, §9.2, §10, §12 Fase 1) & [MASTER_CONTEXT.md](file:///C:/Users/itsba/OneDrive/Documents/Data%20Perkuliahan/Animasi%203d%20Pipeline/tugas-web-exhibition/docs/MASTER_CONTEXT.md).

## Global Constraints

- Semua tabel publik (`profiles`, `booths`) dan bucket `exhibition-assets` wajib mengaktifkan Row Level Security (`NFR-005`).
- `slot_index` pada `booths` wajib memiliki *partial unique index* `WHERE status = 'approved'` dan penetapannya wajib atomik untuk mencegah *race condition* kurasi admin (`FR-006`, §10).
- Struktur folder Storage wajib `/models/{user_id}/{uuid}.glb` dan `/posters/{user_id}/{uuid}.webp` (atau png/jpg) di dalam bucket `exhibition-assets` (§9.2).
- Komponen `<Canvas>` R3F wajib `'use client'` dan diimpor melalui `next/dynamic(..., { ssr: false })` (§3).
- Perangkat tanpa WebGL 2.0 wajib menampilkan pesan fallback ramah tanpa uncaught error (`FR-001`).

## Review Focus

- **Race condition approval admin simultan:** Dua admin menyetujui dua booth berbeda pada milidetik yang sama — `approve_booth` wajib mengunci alokasi (`pg_advisory_xact_lock`) dan mengandalkan *partial unique index* agar `slot_index` tidak pernah duplikat (diuji pada Task 2).
- **Escalation role oleh exhibitor:** Pengguna `exhibitor` mencoba meng-`UPDATE` kolom `role` miliknya di `profiles` menjadi `'admin'` atau mengubah `status`/`slot_index` booth miliknya menjadi `'approved'` — kebijakan RLS wajib memblokirnya (diuji pada Task 3).
- **Path traversal / lintas folder Storage:** Exhibitor mencoba mengunggah atau menghapus file pada `models/{other_user_id}/file.glb` — policy `storage.objects` wajib menolak akses di luar folder `auth.uid()::text` miliknya (diuji pada Task 3).
- **Env variable hilang saat build/runtime:** `NEXT_PUBLIC_SUPABASE_URL` atau `NEXT_PUBLIC_SUPABASE_ANON_KEY` kosong — helper `getSupabaseEnv()` wajib melempar pesan error eksplisit yang menyebut nama variabel (diuji pada Task 4).
- **SSR hydration & browser tanpa WebGL2:** Render sisi server halaman yang memuat `SceneLoader` tidak boleh mengimpor Three.js/Canvas di server, dan client tanpa dukungan `webgl2` wajib merender fallback UI yang jelas (diuji pada Task 5).

---

## File Structure

| File | Aksi | Tanggung Jawab |
| :--- | :--- | :--- |
| `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.env.local.example`, `AGENTS.md` | Create | Konfigurasi proyek Next.js App Router, Tailwind, R3F, Vitest, env template, dan panduan agent repo. |
| `src/lib/constants/exhibition.ts` | Create | Konstanta terkunci: dimensi segmen ($12\times12\times5\text{ m}$), $K=4$, normalisasi $0.9\text{ m}^3$, pedestal $1.0\text{ m}$, batas upload, dan nama node Blender. |
| `supabase/migrations/0001_initial_schema.sql` | Create | Definisi ENUM, tabel `profiles` & `booths`, trigger `auth.users` $\rightarrow$ `profiles`, *partial unique index* `slot_index`, serta RPC atomik `approve_booth` & `reject_booth`. |
| `supabase/migrations/0002_rls_and_storage.sql` | Create | Kebijakan RLS lengkap untuk `profiles`, `booths`, pembuatan bucket `exhibition-assets`, dan policy `storage.objects`. |
| `src/types/database.ts` | Create | Tipe TypeScript sinkron dengan skema PostgreSQL (`Profile`, `Booth`, `BoothInsert`, `BoothUpdate`, ENUM types). |
| `src/lib/supabase/env.ts` | Create | Validasi dan pembacaan aman env Supabase. |
| `src/lib/supabase/client.ts` | Create | Factory Supabase browser client (`createBrowserSupabaseClient`). |
| `src/lib/supabase/server.ts` | Create | Factory Supabase server client berbasis cookies (`createServerSupabaseClient`). |
| `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx` | Create | Layout root Tailwind & landing stub dengan tautan ke `/exhibition` dan `/login`. |
| `src/app/login/page.tsx`, `src/app/auth/callback/route.ts` | Create | Halaman login/registrasi Exhibitor & Admin via Supabase Auth + handler callback OAuth/email. |
| `src/components/three/SceneCanvas.tsx` | Create | Komponen `'use client'` pembungkus R3F `<Canvas>` dengan deteksi WebGL2 & fallback UI. |
| `src/components/three/SceneLoader.tsx` | Create | Wrapper `next/dynamic(() => import('./SceneCanvas'), { ssr: false })` aman untuk App Router. |
| `tests/phase1/*.test.ts(x)` | Create | Suite tes unit & kontrak untuk konstanta, migrasi SQL, RLS, env/auth, dan `SceneLoader`. |

---

## Tasks

### Task 1: Scaffolding Next.js + R3F + Vitest & Konstanta Terkunci

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.env.local.example`, `AGENTS.md`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Create: `src/lib/constants/exhibition.ts`
- Test: `tests/phase1/constants.test.ts`

**Interfaces:**
- Consumes: `docs/MASTER_CONTEXT.md` (konstanta geometri & kontrak penamaan node).
- Produces:
  - `src/lib/constants/exhibition.ts`:
    - `SEGMENT_WIDTH = 12`, `SEGMENT_LENGTH = 12`, `SEGMENT_HEIGHT = 5`, `CORRIDOR_WIDTH = 6`, `BOOTHS_PER_SEGMENT = 4`
    - `PEDESTAL_HEIGHT = 1.0`, `NORMALIZED_MODEL_SIZE = 0.9`, `STANDING_EYE_HEIGHT = 1.6`, `SITTING_EYE_HEIGHT = 1.15`
    - `MAX_MODEL_BYTES = 8 * 1024 * 1024`, `MAX_MODEL_TRIS = 80_000`, `MAX_POSTER_BYTES = 3 * 1024 * 1024`
    - `STORAGE_BUCKET = 'exhibition-assets'`
    - `BLENDER_NODE_NAMES`: `{ slotModels: ['Slot_Model_01','Slot_Model_02','Slot_Model_03','Slot_Model_04'], slotPosters: ['Slot_Poster_01','Slot_Poster_02','Slot_Poster_03','Slot_Poster_04'], seatPrefix: 'Seat_', waypointPrefix: 'Waypoint_', navFloor: 'Nav_Floor', colliderWall: 'Collider_Wall' }`

- [ ] **Step 1: Inisialisasi package Next.js App Router, TypeScript, Tailwind, R3F, Supabase & Vitest**

  Siapkan `package.json` dengan skrip `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), serta dependensi inti (`next`, `react`, `react-dom`, `three`, `@react-three/fiber`, `@react-three/drei`, `@supabase/supabase-js`, `@supabase/ssr`, `zustand`, `tailwindcss`, dan devDependencies `typescript`, `@types/three`, `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`). Buat `.env.local.example` berisi `NEXT_PUBLIC_SUPABASE_URL=` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY=`, serta `AGENTS.md` yang merujuk ke `docs/MASTER_CONTEXT.md` (dan mencatat rujukan `three-best-practices` / `r3f-best-practices` jika dipasang).

- [ ] **Step 2: Write the failing test**

  Buat `tests/phase1/constants.test.ts`:
  ```ts
  import { describe, it, expect } from 'vitest';
  import {
    SEGMENT_WIDTH,
    SEGMENT_LENGTH,
    SEGMENT_HEIGHT,
    CORRIDOR_WIDTH,
    BOOTHS_PER_SEGMENT,
    PEDESTAL_HEIGHT,
    NORMALIZED_MODEL_SIZE,
    STANDING_EYE_HEIGHT,
    SITTING_EYE_HEIGHT,
    MAX_MODEL_BYTES,
    MAX_MODEL_TRIS,
    MAX_POSTER_BYTES,
    STORAGE_BUCKET,
    BLENDER_NODE_NAMES,
  } from '@/lib/constants/exhibition';

  describe('exhibition constants contract', () => {
    it('matches MASTER_CONTEXT geometry and limits', () => {
      expect(SEGMENT_WIDTH).toBe(12);
      expect(SEGMENT_LENGTH).toBe(12);
      expect(SEGMENT_HEIGHT).toBe(5);
      expect(CORRIDOR_WIDTH).toBe(6);
      expect(BOOTHS_PER_SEGMENT).toBe(4);
      expect(PEDESTAL_HEIGHT).toBe(1.0);
      expect(NORMALIZED_MODEL_SIZE).toBe(0.9);
      expect(STANDING_EYE_HEIGHT).toBe(1.6);
      expect(SITTING_EYE_HEIGHT).toBe(1.15);
      expect(MAX_MODEL_BYTES).toBe(8 * 1024 * 1024);
      expect(MAX_MODEL_TRIS).toBe(80_000);
      expect(MAX_POSTER_BYTES).toBe(3 * 1024 * 1024);
      expect(STORAGE_BUCKET).toBe('exhibition-assets');
    });

    it('locks Blender node naming contract', () => {
      expect(BLENDER_NODE_NAMES.slotModels).toEqual([
        'Slot_Model_01',
        'Slot_Model_02',
        'Slot_Model_03',
        'Slot_Model_04',
      ]);
      expect(BLENDER_NODE_NAMES.slotPosters).toEqual([
        'Slot_Poster_01',
        'Slot_Poster_02',
        'Slot_Poster_03',
        'Slot_Poster_04',
      ]);
      expect(BLENDER_NODE_NAMES.seatPrefix).toBe('Seat_');
      expect(BLENDER_NODE_NAMES.waypointPrefix).toBe('Waypoint_');
      expect(BLENDER_NODE_NAMES.navFloor).toBe('Nav_Floor');
      expect(BLENDER_NODE_NAMES.colliderWall).toBe('Collider_Wall');
    });
  });
  ```

- [ ] **Step 3: Run test to verify it fails**

  Run: `npx vitest run tests/phase1/constants.test.ts`
  Expected: FAIL karena `@/lib/constants/exhibition` belum dibuat.

- [ ] **Step 4: Implement `src/lib/constants/exhibition.ts` dan layout dasar Next.js**

  Ekspor seluruh konstanta `as const` sesuai kontrak pada `Interfaces`, dan buat `src/app/layout.tsx`, `src/app/globals.css`, serta `src/app/page.tsx`.

- [ ] **Step 5: Run test and typecheck to verify pass**

  Run: `npx vitest run tests/phase1/constants.test.ts` dan `npm run typecheck`
  Expected: PASS (2 tests passed, 0 TS errors).

- [ ] **Step 6: Commit**

  ```powershell
  git add package.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts .env.local.example AGENTS.md src/app src/lib/constants/exhibition.ts tests/phase1/constants.test.ts
  git commit -m "chore(phase-1): scaffold Next.js R3F Vitest project and lock exhibition constants"
  ```

---

### Task 2: Skema SQL Supabase (`profiles`, `booths`, Partial Unique Index & Atomic Approval RPC)

**Files:**
- Create: `supabase/migrations/0001_initial_schema.sql`
- Test: `tests/phase1/schema-sql.test.ts`

**Interfaces:**
- Consumes: `docs/prd_web_3d_metaverse_exhibition.md` (§9.1, §10).
- Produces:
  - ENUMs: `public.user_role` (`'exhibitor'`, `'admin'`), `public.interaction_type` (`'static'`, `'axis_spin'`, `'animation_clip'`), `public.spin_axis` (`'x'`, `'y'`, `'z'`), `public.booth_status` (`'pending_review'`, `'approved'`, `'rejected'`, `'archived'`).
  - Table `public.profiles`: `id uuid PK references auth.users(id) on delete cascade`, `display_name text not null`, `role public.user_role not null default 'exhibitor'`, `created_at timestamptz not null default now()`.
  - Table `public.booths`: seluruh kolom PRD §9.1 (`id`, `owner_id`, `title`, `description`, `category`, `model_url`, `poster_url`, `interaction_type`, `spin_axis`, `default_rpm`, `max_rpm`, `status`, `rejection_reason`, `slot_index`, `created_at`, `updated_at`) dengan constraint `default_rpm >= 0`, `max_rpm >= 0`, `default_rpm <= max_rpm`, `slot_index >= 0`.
  - Partial unique index: `CREATE UNIQUE INDEX booths_approved_slot_index_uidx ON public.booths (slot_index) WHERE status = 'approved';`
  - RPC `public.approve_booth(p_booth_id uuid, p_requested_slot integer default null) returns integer` (`SECURITY DEFINER`, memverifikasi `profiles.role = 'admin'`, memanggil `pg_advisory_xact_lock`, memilih `slot_index` terkecil yang belum dipakai jika `p_requested_slot` null, dan mengembalikan `slot_index` terpilih).
  - RPC `public.reject_booth(p_booth_id uuid, p_reason text) returns void` (`SECURITY DEFINER`, memverifikasi admin, mengubah `status = 'rejected'`, mengosongkan `slot_index = null`, menyimpan `rejection_reason`).

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase1/schema-sql.test.ts` yang membaca `supabase/migrations/0001_initial_schema.sql` dan memverifikasi:
  - Semua ENUM (`user_role`, `interaction_type`, `spin_axis`, `booth_status`) beserta seluruh nilainya didefinisikan.
  - Tabel `public.profiles` dan `public.booths` memuat semua kolom wajib PRD §9.1.
  - Partial unique index `booths_approved_slot_index_uidx` dengan klausa `WHERE status = 'approved'` ada.
  - Fungsi `approve_booth` menggunakan `pg_advisory_xact_lock` untuk mencegah race condition approval simultan (Review Focus #1) dan memeriksa role `'admin'`.
  - Fungsi `reject_booth` memeriksa role `'admin'`, mensyaratkan alasan tidak kosong, dan mengosongkan `slot_index`.
  - Trigger `on_auth_user_created` otomatis membuat baris `profiles` ber-role `'exhibitor'`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase1/schema-sql.test.ts`
  Expected: FAIL karena `supabase/migrations/0001_initial_schema.sql` belum ada.

- [ ] **Step 3: Implement `supabase/migrations/0001_initial_schema.sql`**

  Tulis migrasi PostgreSQL idempoten-aman mencakup ENUM, tabel `profiles` & `booths`, trigger `handle_new_user` dan `set_updated_at`, partial unique index `booths_approved_slot_index_uidx`, serta RPC `approve_booth` (menggunakan `pg_advisory_xact_lock(hashtext('booths_slot_allocation'))` untuk mencari slot `>= 0` terkecil yang bebas melalui `generate_series` atau memakai `p_requested_slot`) dan `reject_booth`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase1/schema-sql.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add supabase/migrations/0001_initial_schema.sql tests/phase1/schema-sql.test.ts
  git commit -m "feat(phase-1): add Supabase schema migration with partial unique slot_index and atomic curation RPCs"
  ```

---

### Task 3: Kebijakan RLS & Bucket Storage `exhibition-assets`

**Files:**
- Create: `supabase/migrations/0002_rls_and_storage.sql`
- Test: `tests/phase1/rls-storage-sql.test.ts`

**Interfaces:**
- Consumes: `supabase/migrations/0001_initial_schema.sql` (`public.profiles`, `public.booths`).
- Produces:
  - Helper SQL `public.is_admin() returns boolean`.
  - RLS aktif pada `public.profiles` dan `public.booths`:
    - `profiles`: `SELECT` untuk semua (`anon`, `authenticated`), `UPDATE` hanya pemilik (`auth.uid() = id`) dengan `WITH CHECK` mencegah perubahan kolom `role` (Review Focus #2).
    - `booths`:
      - `SELECT`: `status = 'approved'` untuk `anon` & `authenticated`; pemilik (`auth.uid() = owner_id`) boleh membaca semua status miliknya; `admin` boleh membaca semuanya.
      - `INSERT`: hanya `authenticated` dengan `auth.uid() = owner_id AND status = 'pending_review' AND slot_index IS NULL`.
      - `UPDATE`: pemilik hanya boleh mengedit booth miliknya saat `status IN ('pending_review', 'rejected')` dan tidak boleh mengubah `status` ke `'approved'` atau mengisi `slot_index` (Review Focus #2); `admin` boleh memperbarui semua.
      - `DELETE`: pemilik (`auth.uid() = owner_id`) atau `admin`.
  - Bucket `exhibition-assets` (`public = true`, `file_size_limit = 8388608`).
  - Policy `storage.objects` untuk bucket `exhibition-assets`:
    - `SELECT`: `anon` & `authenticated`.
    - `INSERT` / `UPDATE` / `DELETE`: hanya `authenticated` jika `(storage.foldername(name))[1] IN ('models', 'posters')` DAN `(storage.foldername(name))[2] = auth.uid()::text` (atau `public.is_admin()`) (Review Focus #3).

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase1/rls-storage-sql.test.ts` yang memverifikasi:
  - `ENABLE ROW LEVEL SECURITY` aktif pada `public.profiles` dan `public.booths`.
  - Policy update `profiles` melarang eskalasi `role` oleh user biasa.
  - Policy insert/update `booths` memaksa `status = 'pending_review'` dan `slot_index IS NULL` untuk exhibitor biasa.
  - Bucket `exhibition-assets` dibuat sebagai public read dengan batas 8 MB (`8388608`).
  - Policy `storage.objects` membatasi write pada subfolder `models/{uid}` dan `posters/{uid}` milik `auth.uid()::text` atau `is_admin()`.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase1/rls-storage-sql.test.ts`
  Expected: FAIL karena `supabase/migrations/0002_rls_and_storage.sql` belum ada.

- [ ] **Step 3: Implement `supabase/migrations/0002_rls_and_storage.sql`**

  Tulis helper `public.is_admin()`, kebijakan RLS untuk `profiles` & `booths`, insert bucket `storage.buckets` (`ON CONFLICT (id) DO UPDATE`), serta 4 policy `storage.objects` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).

- [ ] **Step 4: Run test to verify it passes**

  Run: `npx vitest run tests/phase1/rls-storage-sql.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add supabase/migrations/0002_rls_and_storage.sql tests/phase1/rls-storage-sql.test.ts
  git commit -m "feat(phase-1): add RLS policies and exhibition-assets Storage bucket migration"
  ```

---

### Task 4: Typed Supabase Clients & Halaman Autentikasi (`/login`, `/auth/callback`)

**Files:**
- Create: `src/types/database.ts`
- Create: `src/lib/supabase/env.ts`
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`
- Create: `src/app/login/page.tsx`
- Create: `src/app/auth/callback/route.ts`
- Test: `tests/phase1/supabase-env.test.ts`
- Test: `tests/phase1/auth-login.test.tsx`

**Interfaces:**
- Consumes: Skema SQL Task 2.
- Produces:
  - `src/types/database.ts`: `UserRole`, `InteractionType`, `SpinAxis`, `BoothStatus`, `Profile`, `Booth`, `BoothInsert`, `BoothUpdate`, `Database`.
  - `src/lib/supabase/env.ts`: `getSupabaseEnv(): { url: string; anonKey: string }`.
  - `src/lib/supabase/client.ts`: `createBrowserSupabaseClient()`.
  - `src/lib/supabase/server.ts`: `createServerSupabaseClient()`.
  - `src/app/login/page.tsx`: Form login/register email+password (`signInWithPassword` / `signUp` dengan `display_name`) untuk Exhibitor & Admin.

- [ ] **Step 1: Write the failing tests**

  1. `tests/phase1/supabase-env.test.ts`:
     - Memverifikasi `getSupabaseEnv()` melempar error yang menyebut `NEXT_PUBLIC_SUPABASE_URL` saat env hilang (Review Focus #4).
     - Memverifikasi `getSupabaseEnv()` melempar error yang menyebut `NEXT_PUBLIC_SUPABASE_ANON_KEY` saat anon key hilang.
     - Memverifikasi `getSupabaseEnv()` mengembalikan `{ url, anonKey }` saat keduanya terisi.
  2. `tests/phase1/auth-login.test.tsx`:
     - Memverifikasi form `/login` memanggil `supabase.auth.signInWithPassword({ email, password })` dan menampilkan pesan error dari Supabase jika kredensial salah.
     - Memverifikasi mode toggle Daftar (Sign Up) menyertakan `display_name` pada `options.data`.

- [ ] **Step 2: Run tests to verify they fail**

  Run: `npx vitest run tests/phase1/supabase-env.test.ts tests/phase1/auth-login.test.tsx`
  Expected: FAIL karena modul belum dibuat.

- [ ] **Step 3: Implement `database.ts`, Supabase clients, `/login`, dan `/auth/callback`**

  Implementasikan tipe `Database` persis sesuai kolom SQL Task 2, validasi env di `env.ts`, client browser & server memakai `@supabase/ssr`, halaman login interaktif `'use client'`, dan route handler `GET /auth/callback` (`exchangeCodeForSession`).

- [ ] **Step 4: Run tests to verify they pass**

  Run: `npx vitest run tests/phase1/supabase-env.test.ts tests/phase1/auth-login.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/types/database.ts src/lib/supabase src/app/login src/app/auth tests/phase1/supabase-env.test.ts tests/phase1/auth-login.test.tsx
  git commit -m "feat(phase-1): add typed Supabase clients and Exhibitor/Admin login flow"
  ```

---

### Task 5: Client-Only R3F `<Canvas>` Shell (`'use client'` + `ssr: false` + WebGL2 Fallback)

> **Catatan 3D Best Practices:** Ikuti aturan Section 7 di `docs/MASTER_CONTEXT.md` (serta `r3f-best-practices` / `three-best-practices` jika tersedia di repo): pisahkan `<Canvas>` dari SSR, batasi `dpr={[1, 2]}`, dan sediakan fallback aman jika WebGL 2.0 tidak tersedia.

**Files:**
- Create: `src/components/three/SceneCanvas.tsx`
- Create: `src/components/three/SceneLoader.tsx`
- Modify: `src/app/page.tsx`
- Test: `tests/phase1/scene-loader.test.tsx`

**Interfaces:**
- Consumes: `src/lib/constants/exhibition.ts` (`STANDING_EYE_HEIGHT`).
- Produces:
  - `src/components/three/SceneCanvas.tsx`: `export function isWebGL2Supported(): boolean`, `export default function SceneCanvas(props: SceneCanvasProps)` (`'use client'`, menerima `children?: React.ReactNode`, `className?: string`).
  - `src/components/three/SceneLoader.tsx`: `export function SceneLoader(props: SceneCanvasProps)` menggunakan `next/dynamic(() => import('./SceneCanvas'), { ssr: false, loading: ... })`.

- [ ] **Step 1: Write the failing test**

  Buat `tests/phase1/scene-loader.test.tsx`:
  - Memverifikasi `SceneCanvas.tsx` diawali direktif `'use client'`.
  - Memverifikasi `SceneLoader.tsx` menggunakan `next/dynamic` dengan `ssr: false` (Review Focus #5).
  - Saat `HTMLCanvasElement.prototype.getContext` mengembalikan `null` untuk `'webgl2'`, `SceneCanvas` merender pesan fallback ramah (*"Perangkat atau browser Anda belum mendukung WebGL 2.0"*) dan tidak melempar exception.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npx vitest run tests/phase1/scene-loader.test.tsx`
  Expected: FAIL karena `SceneCanvas.tsx` & `SceneLoader.tsx` belum dibuat.

- [ ] **Step 3: Implement `SceneCanvas.tsx` & `SceneLoader.tsx`**

  Implementasikan deteksi `isWebGL2Supported()` secara aman di client, konfigurasi R3F `<Canvas dpr={[1, 2]} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: 70, near: 0.1, far: 250, position: [0, STANDING_EYE_HEIGHT, 4] }}>`, dan fallback UI saat WebGL 2.0 tidak tersedia.

- [ ] **Step 4: Run test & production build check**

  Run: `npx vitest run tests/phase1/scene-loader.test.tsx` dan `npm run build`
  Expected: PASS; `next build` sukses tanpa error SSR `window is not defined` atau error Three.js di server.

- [ ] **Step 5: Commit**

  ```powershell
  git add src/components/three/SceneCanvas.tsx src/components/three/SceneLoader.tsx src/app/page.tsx tests/phase1/scene-loader.test.tsx
  git commit -m "feat(phase-1): add client-only R3F Canvas shell with ssr:false loader and WebGL2 fallback"
  ```

---

## Verification & Definition of Done

Sebelum menandai Fase 1 selesai, jalankan alur wajib `superpowers:verification-before-completion` dan `superpowers:requesting-code-review`:

1. **Automated Tests & Typecheck:**
   - `npm run typecheck` $\rightarrow$ 0 errors.
   - `npx vitest run tests/phase1` $\rightarrow$ seluruh test PASS.
   - `npm run build` $\rightarrow$ Next.js production build sukses tanpa error SSR.
2. **Verifikasi Supabase Live (Manual Checklist):**
   - Jalankan `0001_initial_schema.sql` dan `0002_rls_and_storage.sql` di Supabase SQL Editor / CLI tanpa error.
   - Verifikasi tabel `profiles` & `booths`, partial unique index `booths_approved_slot_index_uidx`, serta bucket publik `exhibition-assets` aktif di Dashboard Supabase.
   - Uji registrasi 1 akun exhibitor di `/login`: baris `profiles` otomatis terbuat dengan `role = 'exhibitor'`; promosikan 1 akun ke `'admin'` via SQL Editor.
   - Uji RLS: exhibitor gagal mengubah `role` sendiri atau mengunggah ke folder `user_id` orang lain.
3. **Code Review Gate:**
   - Lakukan review terhadap seluruh perubahan Fase 1 (`superpowers:requesting-code-review`) memastikan tidak ada secret key (`service_role`) yang bocor ke kode frontend dan seluruh konstanta selaras dengan `docs/MASTER_CONTEXT.md`.
