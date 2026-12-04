-- Create private storage bucket for procurement documents (requisitions, tenders, sealed bids)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'procurement-documents',
  'procurement-documents',
  false,
  26214400,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg',
    'application/zip',
    'text/csv',
    'text/plain'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies on storage.objects
-- 1. Requisitions folder: internal staff only
CREATE POLICY "Internal read requisition docs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'requisitions'
    AND public.is_internal_user()
  );

CREATE POLICY "Admins and officers upload requisition docs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'requisitions'
    AND public.get_my_role() IN ('admin', 'procurement_officer')
  );

-- 2. Bids folder: bids/<supplier_id>/<tender_id>/<filename>
-- Vendors can ONLY upload and read their own supplier folder; internal evaluators can read for review
CREATE POLICY "Vendors upload own bid docs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'bids'
    AND public.get_my_role() = 'vendor'
    AND (storage.foldername(name))[2] = public.get_my_supplier_id()::text
  );

CREATE POLICY "Internal or owning vendor read bid docs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'bids'
    AND (
      public.is_internal_user()
      OR (
        public.get_my_role() = 'vendor'
        AND (storage.foldername(name))[2] = public.get_my_supplier_id()::text
      )
    )
  );

-- 3. Tenders folder: internal upload, all authenticated read
CREATE POLICY "Admins and officers upload tender docs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'tenders'
    AND public.get_my_role() IN ('admin', 'procurement_officer')
  );

CREATE POLICY "Authenticated read tender docs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'tenders'
  );
