-- Procura Role Helpers, Profile Trigger & Strict Row Level Security Policies

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.get_my_supplier_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT supplier_id FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_internal_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role IN ('admin', 'procurement_officer', 'approver') FROM public.profiles WHERE id = (SELECT auth.uid())), false);
$$;

CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();

  IF v_caller_role IS DISTINCT FROM 'admin' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.role_label IS DISTINCT FROM OLD.role_label
       OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
       OR NEW.spend_authority IS DISTINCT FROM OLD.spend_authority THEN
      RAISE EXCEPTION 'Forbidden: Only an Organization Administrator can modify roles, supplier links, or spend authority.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_profiles_prevent_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_escalation();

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
      name, category, contact_person, email, phone, location, division, status, ai_summary, created_by
    ) VALUES (
      v_org_name,
      v_category,
      v_full_name,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'phone', '+880 1700-000000'),
      COALESCE(NEW.raw_user_meta_data->>'location', 'Dhaka, Bangladesh'),
      'Dhaka',
      'Under Evaluation',
      'Self-registered vendor portal account. Awaiting commercial onboarding verification.',
      NEW.id
    )
    RETURNING id INTO v_supplier_id;
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, role, role_label, department, title,
    organization_id, organization_name, supplier_id, phone, location
  ) VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    'vendor',
    'Verified Vendor (Supplier)',
    'Enterprise Bidding & Client Accounts',
    COALESCE(NEW.raw_user_meta_data->>'title', 'Authorized Vendor Representative'),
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

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requisition_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requisition_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identity_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bid_clarifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read organization"
  ON public.organizations FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admins can update organization"
  ON public.organizations FOR UPDATE TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "Users can read own profile and internal staff can read directory"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_internal_user());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR public.get_my_role() = 'admin')
  WITH CHECK (id = (SELECT auth.uid()) OR public.get_my_role() = 'admin');

CREATE POLICY "Internal staff read all suppliers, vendors read own"
  ON public.suppliers FOR SELECT TO authenticated
  USING (public.is_internal_user() OR id = public.get_my_supplier_id());

CREATE POLICY "Admins and officers can insert suppliers"
  ON public.suppliers FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Admins and officers can update suppliers"
  ON public.suppliers FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('admin', 'procurement_officer'))
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Internal users read requisitions"
  ON public.requisitions FOR SELECT TO authenticated
  USING (public.is_internal_user());

CREATE POLICY "Admins and officers insert requisitions"
  ON public.requisitions FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Admins and officers update requisitions"
  ON public.requisitions FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('admin', 'procurement_officer'))
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Internal users read requisition items"
  ON public.requisition_items FOR SELECT TO authenticated
  USING (public.is_internal_user());

CREATE POLICY "Admins and officers manage requisition items"
  ON public.requisition_items FOR ALL TO authenticated
  USING (public.get_my_role() IN ('admin', 'procurement_officer'))
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Internal users read requisition history"
  ON public.requisition_history FOR SELECT TO authenticated
  USING (public.is_internal_user());

CREATE POLICY "Internal users insert requisition history"
  ON public.requisition_history FOR INSERT TO authenticated
  WITH CHECK (public.is_internal_user());

CREATE POLICY "Internal users read approvals"
  ON public.approvals FOR SELECT TO authenticated
  USING (public.is_internal_user());

CREATE POLICY "Internal users read approval steps"
  ON public.approval_steps FOR SELECT TO authenticated
  USING (public.is_internal_user());

CREATE POLICY "Internal see all tenders, vendors see non-draft tenders"
  ON public.tenders FOR SELECT TO authenticated
  USING (
    public.is_internal_user()
    OR (public.get_my_role() = 'vendor' AND status <> 'Draft')
  );

CREATE POLICY "Admins and officers insert tenders"
  ON public.tenders FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Admins and officers update tenders"
  ON public.tenders FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('admin', 'procurement_officer'))
  WITH CHECK (public.get_my_role() IN ('admin', 'procurement_officer'));

CREATE POLICY "Deny direct bid reads - use security RPCs"
  ON public.bids FOR SELECT TO authenticated
  USING (false);

CREATE POLICY "Internal users read audit logs"
  ON public.identity_audit_logs FOR SELECT TO authenticated
  USING (public.is_internal_user());

CREATE POLICY "Internal read all clarifications, vendors read own bids clarifications"
  ON public.bid_clarifications FOR SELECT TO authenticated
  USING (
    public.is_internal_user()
    OR EXISTS (
      SELECT 1 FROM public.bids b
      WHERE b.id = bid_clarifications.bid_id
        AND b.supplier_id = public.get_my_supplier_id()
    )
  );

CREATE POLICY "Internal read all POs, vendors read own POs"
  ON public.purchase_orders FOR SELECT TO authenticated
  USING (
    public.is_internal_user()
    OR supplier_id = public.get_my_supplier_id()
  );

CREATE POLICY "Internal read all PO items, vendors read own PO items"
  ON public.purchase_order_items FOR SELECT TO authenticated
  USING (
    public.is_internal_user()
    OR EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.supplier_id = public.get_my_supplier_id()
    )
  );

CREATE POLICY "Users read notifications targeted to them or their role"
  ON public.notifications FOR SELECT TO authenticated
  USING (
    recipient_id = (SELECT auth.uid())
    OR (recipient_id IS NULL AND public.get_my_role() = ANY(target_roles))
  );

CREATE POLICY "Users read own notification reads"
  ON public.notification_reads FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users insert own notification reads"
  ON public.notification_reads FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Internal read all activities, vendors read own"
  ON public.activities FOR SELECT TO authenticated
  USING (
    public.is_internal_user()
    OR actor_id = (SELECT auth.uid())
  );

GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_supplier_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_internal_user() TO authenticated;
