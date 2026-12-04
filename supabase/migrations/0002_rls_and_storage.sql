-- Phase 1: Row Level Security (RLS) Policies & exhibition-assets Storage Bucket
-- Spec: docs/prd_web_3d_metaverse_exhibition.md (§9.2, NFR-005) & docs/MASTER_CONTEXT.md

-- 1. Enable RLS on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booths ENABLE ROW LEVEL SECURITY;

-- 2. Admin role helper (SECURITY DEFINER avoids recursive RLS evaluation)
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

-- 3. RLS Policies: public.profiles
CREATE POLICY "profiles_select_public"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "profiles_update_own_non_role"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "profiles_update_admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. RLS Policies: public.booths
CREATE POLICY "booths_select_approved_own_or_admin"
  ON public.booths
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'approved'
    OR auth.uid() = owner_id
    OR public.is_admin()
  );

CREATE POLICY "booths_insert_own_pending"
  ON public.booths
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = owner_id
    AND status = 'pending_review'
    AND slot_index IS NULL
    AND rejection_reason IS NULL
  );

CREATE POLICY "booths_update_own_editable"
  ON public.booths
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = owner_id
    AND status IN ('pending_review', 'rejected')
  )
  WITH CHECK (
    auth.uid() = owner_id
    AND status = 'pending_review'
    AND slot_index IS NULL
    AND rejection_reason IS NULL
  );

CREATE POLICY "booths_update_admin"
  ON public.booths
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "booths_delete_own_or_admin"
  ON public.booths
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = owner_id
    OR public.is_admin()
  );

-- 5. Storage Bucket: exhibition-assets (Public Read, 8 MB ceiling matching FR-005)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exhibition-assets',
  'exhibition-assets',
  true,
  8388608,
  ARRAY[
    'model/gltf-binary',
    'application/octet-stream',
    'image/webp',
    'image/png',
    'image/jpeg'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 6. Storage RLS Policies: storage.objects
CREATE POLICY "exhibition_assets_public_read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'exhibition-assets');

CREATE POLICY "exhibition_assets_auth_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'exhibition-assets'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] IN ('models', 'posters')
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

CREATE POLICY "exhibition_assets_auth_update_own_folder"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'exhibition-assets'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] IN ('models', 'posters')
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  )
  WITH CHECK (
    bucket_id = 'exhibition-assets'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] IN ('models', 'posters')
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

CREATE POLICY "exhibition_assets_auth_delete_own_folder"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'exhibition-assets'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] IN ('models', 'posters')
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );
