-- Phase 1: Initial Database Schema, Partial Unique Index, and Atomic Curation RPCs
-- Spec: docs/prd_web_3d_metaverse_exhibition.md (§9.1, §10) & docs/MASTER_CONTEXT.md

-- 1. ENUM Types
CREATE TYPE public.user_role AS ENUM ('exhibitor', 'admin');
CREATE TYPE public.interaction_type AS ENUM ('static', 'axis_spin', 'animation_clip');
CREATE TYPE public.spin_axis AS ENUM ('x', 'y', 'z');
CREATE TYPE public.booth_status AS ENUM ('pending_review', 'approved', 'rejected', 'archived');

-- 2. Tables
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  role public.user_role NOT NULL DEFAULT 'exhibitor',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.booths (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  category text,
  model_url text NOT NULL,
  poster_url text NOT NULL,
  interaction_type public.interaction_type NOT NULL DEFAULT 'static',
  spin_axis public.spin_axis,
  default_rpm integer NOT NULL DEFAULT 0 CHECK (default_rpm >= 0),
  max_rpm integer NOT NULL DEFAULT 120 CHECK (max_rpm >= 0),
  status public.booth_status NOT NULL DEFAULT 'pending_review',
  rejection_reason text,
  slot_index integer CHECK (slot_index IS NULL OR slot_index >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booths_rpm_range_check CHECK (default_rpm <= max_rpm),
  CONSTRAINT booths_approved_slot_not_null CHECK (status <> 'approved' OR slot_index IS NOT NULL)
);

-- 3. Indexes
CREATE UNIQUE INDEX booths_approved_slot_index_uidx
  ON public.booths (slot_index)
  WHERE status = 'approved';

CREATE INDEX booths_owner_id_idx ON public.booths (owner_id);
CREATE INDEX booths_status_idx ON public.booths (status);

-- 4. Triggers
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER booths_set_updated_at
  BEFORE UPDATE ON public.booths
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_display_name text;
BEGIN
  v_display_name := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'display_name', '')), '');
  IF v_display_name IS NULL THEN
    v_display_name := COALESCE(NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'Exhibitor');
  END IF;

  INSERT INTO public.profiles (id, display_name, role)
  VALUES (NEW.id, v_display_name, 'exhibitor')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5. Atomic Curation RPCs
CREATE OR REPLACE FUNCTION public.approve_booth(
  p_booth_id uuid,
  p_requested_slot integer DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_admin boolean;
  v_current_status public.booth_status;
  v_current_slot integer;
  v_slot integer;
  v_max_slot integer;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden: admin role required' USING ERRCODE = '42501';
  END IF;

  IF p_requested_slot IS NOT NULL AND p_requested_slot < 0 THEN
    RAISE EXCEPTION 'Invalid slot_index: must be >= 0' USING ERRCODE = '22023';
  END IF;

  -- Serialize concurrent approvals so two admins never allocate the same slot_index
  PERFORM pg_advisory_xact_lock(hashtext('booths_slot_allocation'));

  SELECT status, slot_index
  INTO v_current_status, v_current_slot
  FROM public.booths
  WHERE id = p_booth_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booth not found: %', p_booth_id USING ERRCODE = 'P0002';
  END IF;

  IF v_current_status = 'approved' AND p_requested_slot IS NULL AND v_current_slot IS NOT NULL THEN
    RETURN v_current_slot;
  END IF;

  IF p_requested_slot IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.booths
      WHERE status = 'approved'
        AND slot_index = p_requested_slot
        AND id <> p_booth_id
    ) THEN
      RAISE EXCEPTION 'Requested slot_index % is already occupied', p_requested_slot USING ERRCODE = '23505';
    END IF;
    v_slot := p_requested_slot;
  ELSE
    SELECT COALESCE(MAX(slot_index) + 1, 0)
    INTO v_max_slot
    FROM public.booths
    WHERE status = 'approved'
      AND id <> p_booth_id;

    SELECT gs
    INTO v_slot
    FROM generate_series(0, v_max_slot) AS gs
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.booths b
      WHERE b.status = 'approved'
        AND b.slot_index = gs
        AND b.id <> p_booth_id
    )
    ORDER BY gs ASC
    LIMIT 1;
  END IF;

  UPDATE public.booths
  SET
    status = 'approved',
    slot_index = v_slot,
    rejection_reason = NULL
  WHERE id = p_booth_id;

  RETURN v_slot;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_booth(
  p_booth_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden: admin role required' USING ERRCODE = '42501';
  END IF;

  IF btrim(COALESCE(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'Rejection reason is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.booths
  SET
    status = 'rejected',
    slot_index = NULL,
    rejection_reason = btrim(p_reason)
  WHERE id = p_booth_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booth not found: %', p_booth_id USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_booth(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_booth(uuid, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.reject_booth(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_booth(uuid, text) TO authenticated;
