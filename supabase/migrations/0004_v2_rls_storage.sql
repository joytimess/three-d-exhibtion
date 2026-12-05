-- v2.0.0 M1.2: Admin-only RLS for booths, categories, profiles, and exhibition-assets storage
-- Spec: docs/plans/plan-v2-ui-dashboard-onboarding.md (M1.2)

BEGIN;

-- 1. Enable RLS on categories (profiles and booths already enabled in 0002)
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

-- 2. Categories policies
DROP POLICY IF EXISTS "categories_select_all" ON public.categories;
CREATE POLICY "categories_select_all"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "categories_write_admin" ON public.categories;
CREATE POLICY "categories_write_admin"
  ON public.categories
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. Booths policies (anon sees published only; writes are admin-only)
DROP POLICY IF EXISTS "booths_select_published_or_admin" ON public.booths;
CREATE POLICY "booths_select_published_or_admin"
  ON public.booths
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "booths_insert_admin" ON public.booths;
CREATE POLICY "booths_insert_admin"
  ON public.booths
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "booths_update_admin" ON public.booths;
CREATE POLICY "booths_update_admin"
  ON public.booths
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "booths_delete_admin" ON public.booths;
CREATE POLICY "booths_delete_admin"
  ON public.booths
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. Profiles policies (no anon reads; self or admin only)
DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5. Storage policies for exhibition-assets (public read stays from 0002; writes admin-only under models/ or posters/)
DROP POLICY IF EXISTS "exhibition_assets_admin_insert" ON storage.objects;
CREATE POLICY "exhibition_assets_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'exhibition-assets'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('models', 'posters')
  );

DROP POLICY IF EXISTS "exhibition_assets_admin_update" ON storage.objects;
CREATE POLICY "exhibition_assets_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'exhibition-assets'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('models', 'posters')
  )
  WITH CHECK (
    bucket_id = 'exhibition-assets'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('models', 'posters')
  );

DROP POLICY IF EXISTS "exhibition_assets_admin_delete" ON storage.objects;
CREATE POLICY "exhibition_assets_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'exhibition-assets'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('models', 'posters')
  );

COMMIT;
