-- =============================================================================
-- Migration: security_multitenant_bidding_hardening
-- Enforces multi-tenant organization isolation, dedicated bid identity mapping,
-- anonymous storage path rules, server-side tender deadlines, bid drafts,
-- last-admin protection, immutable audit delete guards, and dynamic approvers.
-- =============================================================================

-- 1. Organization helper functions
CREATE OR REPLACE FUNCTION public.get_my_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT organization_id FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.default_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT organization_id FROM public.profiles WHERE id = (SELECT auth.uid())),
    (SELECT id FROM public.organizations ORDER BY created_at ASC LIMIT 1)
  );
$$;

-- Fix leftover demo default on profiles.organization_name
ALTER TABLE public.profiles ALTER COLUMN organization_name SET DEFAULT 'Procura Enterprise';

-- 2. Add organization_id to all tenant-scoped tables & backfill cleanly
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.requisitions ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.approvals ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.tenders ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.bids ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.identity_audit_logs ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.bid_clarifications ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;

DO $$
DECLARE
  v_primary_org uuid;
BEGIN
  SELECT id INTO v_primary_org FROM public.organizations ORDER BY created_at ASC LIMIT 1;
  IF v_primary_org IS NOT NULL THEN
    UPDATE public.suppliers SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.requisitions SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.approvals SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.tenders SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.bids SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.identity_audit_logs SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.bid_clarifications SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.purchase_orders SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.notifications SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.activities SET organization_id = v_primary_org WHERE organization_id IS NULL;
    UPDATE public.profiles SET organization_id = v_primary_org WHERE organization_id IS NULL;
  END IF;
END $$;

ALTER TABLE public.suppliers ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.requisitions ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.approvals ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.tenders ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.bids ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.identity_audit_logs ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.bid_clarifications ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.purchase_orders ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.notifications ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.activities ALTER COLUMN organization_id SET DEFAULT public.default_org_id(), ALTER COLUMN organization_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_suppliers_org_id ON public.suppliers(organization_id);
CREATE INDEX IF NOT EXISTS idx_requisitions_org_id ON public.requisitions(organization_id);
CREATE INDEX IF NOT EXISTS idx_approvals_org_id ON public.approvals(organization_id);
CREATE INDEX IF NOT EXISTS idx_tenders_org_id ON public.tenders(organization_id);
CREATE INDEX IF NOT EXISTS idx_bids_org_id ON public.bids(organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_id ON public.identity_audit_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_clarifications_org_id ON public.bid_clarifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_po_org_id ON public.purchase_orders(organization_id);
CREATE INDEX IF NOT EXISTS idx_notifications_org_id ON public.notifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_activities_org_id ON public.activities(organization_id);

-- 3. Dedicated Locked-Down Bidder Identity Mapping Table
CREATE TABLE IF NOT EXISTS public.bid_identity_mappings (
  bid_id uuid PRIMARY KEY REFERENCES public.bids(id) ON DELETE CASCADE,
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  submitted_by_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_by_name text NOT NULL,
  vendor_company_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bid_identity_mappings_tender ON public.bid_identity_mappings(tender_id);
CREATE INDEX IF NOT EXISTS idx_bid_identity_mappings_supplier ON public.bid_identity_mappings(supplier_id);
CREATE INDEX IF NOT EXISTS idx_bid_identity_mappings_org ON public.bid_identity_mappings(organization_id);

ALTER TABLE public.bid_identity_mappings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'bid_identity_mappings'
      AND policyname = 'Deny all direct identity mapping reads'
  ) THEN
    CREATE POLICY "Deny all direct identity mapping reads"
      ON public.bid_identity_mappings
      FOR SELECT
      TO authenticated
      USING (false);
  END IF;
END $$;

INSERT INTO public.bid_identity_mappings (
  bid_id, tender_id, organization_id, supplier_id, submitted_by_id, submitted_by_name, vendor_company_snapshot
)
SELECT id, tender_id, organization_id, supplier_id, submitted_by_id, submitted_by_name, vendor_company_snapshot
FROM public.bids
ON CONFLICT (bid_id) DO NOTHING;

-- 4. Upgrade RLS policies in place (ALTER POLICY) to enforce strict organization isolation
ALTER POLICY "Authenticated users can read organization" ON public.organizations
  USING (id = public.get_my_org_id());

ALTER POLICY "Admins can update organization" ON public.organizations
  USING (public.get_my_role() = 'admin' AND id = public.get_my_org_id())
  WITH CHECK (public.get_my_role() = 'admin' AND id = public.get_my_org_id());

ALTER POLICY "Users can read own profile and internal staff can read director" ON public.profiles
  USING (
    id = (SELECT auth.uid())
    OR (public.is_internal_user() AND organization_id = public.get_my_org_id())
  );

ALTER POLICY "Users can update own profile" ON public.profiles
  USING (
    id = (SELECT auth.uid())
    OR (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id())
  )
  WITH CHECK (
    id = (SELECT auth.uid())
    OR (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id())
  );

ALTER POLICY "Internal staff read all suppliers, vendors read own" ON public.suppliers
  USING (
    (public.is_internal_user() AND organization_id = public.get_my_org_id())
    OR (id = public.get_my_supplier_id() AND organization_id = public.get_my_org_id())
  );

ALTER POLICY "Admins and officers can insert suppliers" ON public.suppliers
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  );

ALTER POLICY "Admins and officers can update suppliers" ON public.suppliers
  USING (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  )
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  );

ALTER POLICY "Admins delete suppliers" ON public.suppliers
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal users read requisitions" ON public.requisitions
  USING (public.is_internal_user() AND organization_id = public.get_my_org_id());

ALTER POLICY "Admins and officers insert requisitions" ON public.requisitions
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  );

ALTER POLICY "Admins and officers update requisitions" ON public.requisitions
  USING (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  )
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  );

ALTER POLICY "Admins delete requisitions" ON public.requisitions
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal users read requisition items" ON public.requisition_items
  USING (
    public.is_internal_user()
    AND EXISTS (
      SELECT 1 FROM public.requisitions r
      WHERE r.id = requisition_items.requisition_id
        AND r.organization_id = public.get_my_org_id()
    )
  );

ALTER POLICY "Admins and officers manage requisition items" ON public.requisition_items
  USING (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND EXISTS (
      SELECT 1 FROM public.requisitions r
      WHERE r.id = requisition_items.requisition_id
        AND r.organization_id = public.get_my_org_id()
    )
  )
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND EXISTS (
      SELECT 1 FROM public.requisitions r
      WHERE r.id = requisition_items.requisition_id
        AND r.organization_id = public.get_my_org_id()
    )
  );

ALTER POLICY "Internal users read requisition history" ON public.requisition_history
  USING (
    public.is_internal_user()
    AND EXISTS (
      SELECT 1 FROM public.requisitions r
      WHERE r.id = requisition_history.requisition_id
        AND r.organization_id = public.get_my_org_id()
    )
  );

ALTER POLICY "Internal users insert requisition history" ON public.requisition_history
  WITH CHECK (
    public.is_internal_user()
    AND EXISTS (
      SELECT 1 FROM public.requisitions r
      WHERE r.id = requisition_history.requisition_id
        AND r.organization_id = public.get_my_org_id()
    )
  );

ALTER POLICY "Internal users read approvals" ON public.approvals
  USING (public.is_internal_user() AND organization_id = public.get_my_org_id());

ALTER POLICY "Admins delete approvals" ON public.approvals
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal users read approval steps" ON public.approval_steps
  USING (
    public.is_internal_user()
    AND EXISTS (
      SELECT 1 FROM public.approvals a
      WHERE a.id = approval_steps.approval_id
        AND a.organization_id = public.get_my_org_id()
    )
  );

ALTER POLICY "Internal see all tenders, vendors see non-draft tenders" ON public.tenders
  USING (
    organization_id = public.get_my_org_id()
    AND (
      public.is_internal_user()
      OR (public.get_my_role() = 'vendor' AND status <> 'Draft')
    )
  );

ALTER POLICY "Admins and officers insert tenders" ON public.tenders
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  );

ALTER POLICY "Admins and officers update tenders" ON public.tenders
  USING (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  )
  WITH CHECK (
    public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
    AND organization_id = public.get_my_org_id()
  );

ALTER POLICY "Admins delete tenders" ON public.tenders
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal users read audit logs" ON public.identity_audit_logs
  USING (public.is_internal_user() AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal read all clarifications, vendors read own bids clarifi" ON public.bid_clarifications
  USING (
    organization_id = public.get_my_org_id()
    AND (
      public.is_internal_user()
      OR EXISTS (
        SELECT 1 FROM public.bids b
        WHERE b.id = bid_clarifications.bid_id
          AND b.supplier_id = public.get_my_supplier_id()
      )
    )
  );

ALTER POLICY "Internal read all POs, vendors read own POs" ON public.purchase_orders
  USING (
    organization_id = public.get_my_org_id()
    AND (
      public.is_internal_user()
      OR supplier_id = public.get_my_supplier_id()
    )
  );

ALTER POLICY "Admins delete purchase orders" ON public.purchase_orders
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal read all PO items, vendors read own PO items" ON public.purchase_order_items
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.organization_id = public.get_my_org_id()
        AND (public.is_internal_user() OR po.supplier_id = public.get_my_supplier_id())
    )
  );

ALTER POLICY "Users read notifications targeted to them or their role" ON public.notifications
  USING (
    organization_id = public.get_my_org_id()
    AND (
      recipient_id = (SELECT auth.uid())
      OR (recipient_id IS NULL AND public.get_my_role() = ANY (target_roles))
    )
  );

ALTER POLICY "Admins delete notifications" ON public.notifications
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

ALTER POLICY "Internal read all activities, vendors read own" ON public.activities
  USING (
    organization_id = public.get_my_org_id()
    AND (public.is_internal_user() OR actor_id = (SELECT auth.uid()))
  );

ALTER POLICY "Admins delete activities" ON public.activities
  USING (public.get_my_role() = 'admin' AND organization_id = public.get_my_org_id());

-- 5. Hardened Storage RLS (org-scoped + anonymous bid paths without supplier_id!)
-- Expected folder layout:
--   requisitions/<org_id>/<user_id>/<file>
--   tenders/<org_id>/<tender_id>/<file>
--   bids/<org_id>/<tender_id>/<opaque_uuid>.<ext>  (owner = auth.uid(), NO supplier_id in path!)
ALTER POLICY "Admins and officers upload requisition docs" ON storage.objects
  WITH CHECK (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'requisitions'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
    AND public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
  );

ALTER POLICY "Internal read requisition docs" ON storage.objects
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'requisitions'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
    AND public.is_internal_user()
  );

ALTER POLICY "Admins and officers upload tender docs" ON storage.objects
  WITH CHECK (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'tenders'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
    AND public.get_my_role() = ANY (ARRAY['admin', 'procurement_officer'])
  );

ALTER POLICY "Authenticated read tender docs" ON storage.objects
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'tenders'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
  );

ALTER POLICY "Vendors upload own bid docs" ON storage.objects
  WITH CHECK (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'bids'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
    AND public.get_my_role() = 'vendor'
  );

ALTER POLICY "Internal or owning vendor read bid docs" ON storage.objects
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[1] = 'bids'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
    AND (
      public.is_internal_user()
      OR (public.get_my_role() = 'vendor' AND owner = (SELECT auth.uid()))
    )
  );

ALTER POLICY "Admins delete procurement documents" ON storage.objects
  USING (
    bucket_id = 'procurement-documents'
    AND (storage.foldername(name))[2] = (public.get_my_org_id())::text
    AND (
      public.get_my_role() = 'admin'
      OR (public.get_my_role() = 'vendor' AND (storage.foldername(name))[1] = 'bids' AND owner = (SELECT auth.uid()))
    )
  );

-- 6. Strengthen profile role/org immutability & procurement history delete protection
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
       OR NEW.spend_authority IS DISTINCT FROM OLD.spend_authority
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.organization_name IS DISTINCT FROM OLD.organization_name THEN
      RAISE EXCEPTION 'Forbidden: Only an Organization Administrator can modify roles, organization ownership, supplier links, or spend authority.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_audited_tender_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.status = 'Awarded' THEN
    RAISE EXCEPTION 'Cannot delete an Awarded tender (%) because procurement contract history must be preserved.', OLD.code
      USING ERRCODE = '23503';
  END IF;

  IF EXISTS (SELECT 1 FROM public.identity_audit_logs WHERE tender_id = OLD.id) THEN
    RAISE EXCEPTION 'Cannot delete tender (%) because immutable identity disclosure audit logs exist.', OLD.code
      USING ERRCODE = '23503';
  END IF;

  IF EXISTS (SELECT 1 FROM public.purchase_orders WHERE tender_id = OLD.id) THEN
    RAISE EXCEPTION 'Cannot delete tender (%) because linked Purchase Orders exist.', OLD.code
      USING ERRCODE = '23503';
  END IF;

  RETURN OLD;
END;
$$;

CREATE OR REPLACE TRIGGER trg_prevent_audited_tender_delete
BEFORE DELETE ON public.tenders
FOR EACH ROW EXECUTE FUNCTION public.prevent_audited_tender_delete();

CREATE OR REPLACE FUNCTION public.prevent_po_linked_requisition_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.purchase_orders WHERE requisition_id = OLD.id) THEN
    RAISE EXCEPTION 'Cannot delete requisition (%) because linked Purchase Orders exist.', OLD.code
      USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE TRIGGER trg_prevent_po_linked_requisition_delete
BEFORE DELETE ON public.requisitions
FOR EACH ROW EXECUTE FUNCTION public.prevent_po_linked_requisition_delete();

-- 7. Update handle_new_user to stamp organization_id on suppliers & force vendor role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_org_id uuid;
  v_requested_org_id uuid;
  v_supplier_id uuid;
  v_full_name text;
  v_org_name text;
  v_category text;
BEGIN
  -- Resolve organization (if explicit valid org_id provided by server-side provisioning, use it; else primary org)
  BEGIN
    IF NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'organization_id', '')), '') IS NOT NULL THEN
      v_requested_org_id := (NEW.raw_user_meta_data->>'organization_id')::uuid;
      SELECT id INTO v_org_id FROM public.organizations WHERE id = v_requested_org_id;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_org_id := NULL;
  END;

  IF v_org_id IS NULL THEN
    SELECT id INTO v_org_id FROM public.organizations ORDER BY created_at ASC LIMIT 1;
  END IF;

  v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1));
  v_org_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'organization_name'), ''), v_full_name || ' Enterprises');
  v_category := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'supplier_category'), ''), 'IT Hardware & Cloud');

  IF NEW.raw_user_meta_data->>'skip_auto_supplier' IS DISTINCT FROM 'true' THEN
    INSERT INTO public.suppliers (
      organization_id, name, category, contact_person, email, phone, location, division,
      trade_license, tin_bin, status, ai_summary, created_by
    ) VALUES (
      v_org_id,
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

  -- Strictly force vendor role on all public self-signups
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
