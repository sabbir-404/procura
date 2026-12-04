-- Complete Admin lifecycle management policies for notifications, activities, and storage objects
CREATE POLICY "Admins delete notifications"
  ON public.notifications FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY "Admins delete activities"
  ON public.activities FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY "Admins delete procurement documents"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'procurement-documents'
    AND public.get_my_role() = 'admin'
  );
