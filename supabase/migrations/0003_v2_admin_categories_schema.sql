-- v2.0.0 M1.1: Admin-only roles, draft/published booth status, normalized pre-cinema categories, 32-slot capacity
-- Spec: docs/plans/plan-v2-ui-dashboard-onboarding.md (M1.1)

BEGIN;

-- 1. Drop legacy RLS policies that reference legacy enum values or owner-folder writes (0004 recreates v2 policies)
DROP POLICY IF EXISTS "booths_select_approved_own_or_admin" ON public.booths;
DROP POLICY IF EXISTS "booths_insert_own_pending" ON public.booths;
DROP POLICY IF EXISTS "booths_update_own_editable" ON public.booths;
DROP POLICY IF EXISTS "booths_update_admin" ON public.booths;
DROP POLICY IF EXISTS "booths_delete_own_or_admin" ON public.booths;
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own_non_role" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
DROP POLICY IF EXISTS "exhibition_assets_auth_insert_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "exhibition_assets_auth_update_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "exhibition_assets_auth_delete_own_folder" ON storage.objects;

-- 2. Drop legacy curation RPCs, signup trigger, and partial slot index/constraint
DROP FUNCTION IF EXISTS public.approve_booth(uuid, integer);
DROP FUNCTION IF EXISTS public.reject_booth(uuid, text);
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP INDEX IF EXISTS public.booths_approved_slot_index_uidx;
ALTER TABLE public.booths DROP CONSTRAINT IF EXISTS booths_approved_slot_not_null;

-- 3. Create normalized pre-cinema categories table & idempotent seed
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text UNIQUE NOT NULL,
  sort_order smallint UNIQUE NOT NULL CHECK (sort_order BETWEEN 1 AND 6),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.categories (slug, name, sort_order)
VALUES
  ('thaumatrope', 'Thaumatrope', 1),
  ('zoetrope', 'Zoetrope', 2),
  ('flipbook-kineograph', 'Flipbook / Kineograph', 3),
  ('praxinoscope', 'Praxinoscope', 4),
  ('zoopraxiscope', 'Zoopraxiscope', 5),
  ('phenakistoscope', 'Phenakistoscope', 6)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  sort_order = EXCLUDED.sort_order;

-- 4. Recreate booth_status enum as ('draft', 'published')
ALTER TYPE public.booth_status RENAME TO booth_status_legacy;
CREATE TYPE public.booth_status AS ENUM ('draft', 'published');

ALTER TABLE public.booths
  ALTER COLUMN status DROP DEFAULT,
  ALTER COLUMN status TYPE public.booth_status
    USING (CASE WHEN status::text = 'approved' THEN 'published' ELSE 'draft' END)::public.booth_status,
  ALTER COLUMN status SET DEFAULT 'draft';

DROP TYPE public.booth_status_legacy;

-- 5. Add category_id FK, backfill from legacy text category, drop legacy columns
ALTER TABLE public.booths
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT;

UPDATE public.booths b
SET category_id = c.id
FROM public.categories c
WHERE b.category_id IS NULL
  AND lower(btrim(COALESCE(b.category, ''))) IN (c.slug, lower(c.name));

DO $$
DECLARE
  v_fallback_category_id uuid;
  v_fallback_count integer;
BEGIN
  SELECT id INTO v_fallback_category_id
  FROM public.categories
  WHERE sort_order = 1
  LIMIT 1;

  UPDATE public.booths
  SET
    category_id = v_fallback_category_id,
    status = 'draft'
  WHERE category_id IS NULL;

  GET DIAGNOSTICS v_fallback_count = ROW_COUNT;
  IF v_fallback_count > 0 THEN
    RAISE NOTICE 'v2 migration: % booths had unmatched category and were assigned sort_order=1 with status=draft', v_fallback_count;
  END IF;
END;
$$;

ALTER TABLE public.booths
  ALTER COLUMN category_id SET NOT NULL;

CREATE INDEX booths_category_id_idx ON public.booths (category_id);

ALTER TABLE public.booths
  DROP COLUMN IF EXISTS category,
  DROP COLUMN IF EXISTS rejection_reason;

-- 6. Enforce 32 unique slots (0..31) across all statuses
DO $$
DECLARE
  v_total integer;
  v_booth record;
  v_free_slot integer;
BEGIN
  SELECT count(*) INTO v_total FROM public.booths;
  IF v_total > 32 THEN
    RAISE EXCEPTION 'v2 migration: % booths exceed 32 slots; delete extras first', v_total;
  END IF;

  -- Null out invalid or duplicate slots (keep earliest created_at per slot)
  WITH ranked AS (
    SELECT
      id,
      slot_index,
      row_number() OVER (PARTITION BY slot_index ORDER BY created_at ASC, id ASC) AS rn
    FROM public.booths
  )
  UPDATE public.booths b
  SET slot_index = NULL
  FROM ranked r
  WHERE b.id = r.id
    AND (r.slot_index IS NULL OR r.slot_index < 0 OR r.slot_index > 31 OR r.rn > 1);

  -- Assign lowest free slot in 0..31 in created_at order
  FOR v_booth IN
    SELECT id FROM public.booths WHERE slot_index IS NULL ORDER BY created_at ASC, id ASC
  LOOP
    SELECT gs INTO v_free_slot
    FROM generate_series(0, 31) AS gs
    WHERE NOT EXISTS (
      SELECT 1 FROM public.booths b WHERE b.slot_index = gs
    )
    ORDER BY gs ASC
    LIMIT 1;

    UPDATE public.booths SET slot_index = v_free_slot WHERE id = v_booth.id;
  END LOOP;
END;
$$;

ALTER TABLE public.booths DROP CONSTRAINT IF EXISTS booths_slot_index_check;
ALTER TABLE public.booths
  ALTER COLUMN slot_index SET NOT NULL,
  ADD CONSTRAINT booths_slot_index_range_check CHECK (slot_index BETWEEN 0 AND 31);

CREATE UNIQUE INDEX booths_slot_index_uidx ON public.booths (slot_index);

-- 7. Make booths.owner_id nullable with ON DELETE SET NULL
ALTER TABLE public.booths
  ALTER COLUMN owner_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS booths_owner_id_fkey,
  ADD CONSTRAINT booths_owner_id_fkey
    FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 8. Remove non-admin profiles and recreate user_role enum as ('admin')
DELETE FROM public.profiles WHERE role::text = 'exhibitor';

ALTER TYPE public.user_role RENAME TO user_role_legacy;
CREATE TYPE public.user_role AS ENUM ('admin');

ALTER TABLE public.profiles
  ALTER COLUMN role DROP DEFAULT,
  ALTER COLUMN role TYPE public.user_role USING 'admin'::public.user_role;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

DROP TYPE public.user_role_legacy;

COMMIT;
