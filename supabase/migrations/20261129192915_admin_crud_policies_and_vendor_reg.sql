-- Add Admin-only DELETE RLS policies across core business entities + enrich vendor registration metadata

ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS trade_license text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS tin_bin text;

-- Enhance handle_new_user so public vendor registration captures trade_license & tin_bin and ALWAYS enforces role = 'vendor'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_supplier_id uuid;
  v_full_name text;
  v_org_name text;
  v_category text;
BEGIN
  SELECT id INTO v_org_id FROM public.organizations ORDER BY created_at ASC LIMIT 1;

  v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1));
  v_org_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'organization_name'), ''), v_full_name || ' Enterprises');
  v_category := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'supplier_category'), ''), 'IT Hardware & Cloud');

  IF NEW.raw_user_meta_data->>'skip_auto_supplier' IS DISTINCT FROM 'true' THEN
    INSERT INTO public.suppliers (
      name, category, contact_person, email, phone, location, division,
      trade_license, tin_bin, status, ai_summary, created_by
    ) VALUES (
      v_org_name,
      v_category,
      v_full_name,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'phone', ''),
      COALESCE(NEW.raw_user_meta_data->>'location', 'Dhaka, Bangladesh'),
      'Dhaka',
      NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'trade_license', '')), ''),
      NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'tin_bin', '')), ''),
      'Active',
      'Registered vendor portal partner.',
      NEW.id
    )
    RETURNING id INTO v_supplier_id;
  END IF;

  -- Strictly force vendor role on all public self-signups (ignores any client-supplied role claim)
  INSERT INTO public.profiles (
    id, email, full_name, role, role_label, department, title,
    organization_id, organization_name, supplier_id, phone, location
  ) VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    'vendor',
    'Verified Vendor (Supplier)',
    'Vendor Bidding & Accounts',
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'title'), ''), 'Authorized Vendor Representative'),
    v_org_id,
    v_org_name,
    v_supplier_id,
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'location', 'Dhaka, Bangladesh')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Admin full DELETE RLS policies
CREATE POLICY "Admins delete suppliers"
  ON public.suppliers FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY "Admins delete requisitions"
  ON public.requisitions FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY "Admins delete tenders"
  ON public.tenders FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY "Admins delete purchase orders"
  ON public.purchase_orders FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY "Admins delete approvals"
  ON public.approvals FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

-- Allow Admins to update organizations & also create if none exists
CREATE POLICY "Admins insert organization"
  ON public.organizations FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'admin');

-- Keep trigger function non-executable by public/anon/authenticated
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
