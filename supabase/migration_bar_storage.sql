-- Bucket public pour les logos et photos des articles de la buvette
INSERT INTO storage.buckets (id, name, public)
VALUES ('bar-images', 'bar-images', true)
ON CONFLICT (id) DO NOTHING;

-- Lecture publique des visuels buvette
DROP POLICY IF EXISTS "Public read bar-images" ON storage.objects;
CREATE POLICY "Public read bar-images"
ON storage.objects FOR SELECT
USING (bucket_id = 'bar-images');

-- Upload / modification / suppression réservés aux admins ou référents buvette
DROP POLICY IF EXISTS "Admin or bar referent insert bar-images" ON storage.objects;
CREATE POLICY "Admin or bar referent insert bar-images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'bar-images'
  AND (
    public.is_sbc_admin()
    OR EXISTS (
      SELECT 1 FROM public.sbc_members
      WHERE id = auth.uid()
        AND role = 'referent'
        AND COALESCE((referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
  )
);

DROP POLICY IF EXISTS "Admin or bar referent update bar-images" ON storage.objects;
CREATE POLICY "Admin or bar referent update bar-images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'bar-images'
  AND (
    public.is_sbc_admin()
    OR EXISTS (
      SELECT 1 FROM public.sbc_members
      WHERE id = auth.uid()
        AND role = 'referent'
        AND COALESCE((referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
  )
);

DROP POLICY IF EXISTS "Admin or bar referent delete bar-images" ON storage.objects;
CREATE POLICY "Admin or bar referent delete bar-images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'bar-images'
  AND (
    public.is_sbc_admin()
    OR EXISTS (
      SELECT 1 FROM public.sbc_members
      WHERE id = auth.uid()
        AND role = 'referent'
        AND COALESCE((referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
  )
);
