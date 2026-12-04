ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'Active';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_account_status_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_account_status_check
      CHECK (account_status IN ('Active', 'Pending Verification', 'Disabled'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_org_role_status
  ON public.profiles (organization_id, role, account_status);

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
       OR NEW.organization_name IS DISTINCT FROM OLD.organization_name
       OR NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Forbidden: Only an Organization Administrator can modify roles, account status, organization ownership, supplier links, or spend authority.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_user_role(
  p_user_id uuid,
  p_role text,
  p_supplier_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller public.profiles%ROWTYPE;
  v_target public.profiles%ROWTYPE;
  v_active_admin_count integer;
  v_label text;
BEGIN
  SELECT * INTO v_caller FROM public.profiles WHERE id = auth.uid();
  IF v_caller.role <> 'admin' OR v_caller.account_status <> 'Active' THEN
    RAISE EXCEPTION 'Forbidden: Only an active Organization Administrator can manage user roles.' USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('admin', 'procurement_officer', 'approver', 'vendor') THEN
    RAISE EXCEPTION 'Invalid role specified: %', p_role USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id AND organization_id = v_caller.organization_id;
  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'Target user not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.id = v_caller.id AND p_role <> 'admin' THEN
    RAISE EXCEPTION 'Cannot demote your own active Administrator account.' USING ERRCODE = '22023';
  END IF;

  IF v_target.role = 'admin' AND p_role <> 'admin' THEN
    SELECT count(*) INTO v_active_admin_count
    FROM public.profiles
    WHERE organization_id = v_caller.organization_id
      AND role = 'admin'
      AND account_status = 'Active';
    IF v_active_admin_count <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last remaining active Administrator in the organization.' USING ERRCODE = '22023';
    END IF;
  END IF;

  v_label := CASE p_role
    WHEN 'admin' THEN 'Organization Administrator'
    WHEN 'procurement_officer' THEN 'Senior Procurement Officer'
    WHEN 'approver' THEN 'Evaluation Committee Lead'
    WHEN 'vendor' THEN 'Verified Vendor (Supplier)'
  END;

  UPDATE public.profiles
  SET
    role = p_role,
    role_label = v_label,
    supplier_id = CASE WHEN p_role = 'vendor' THEN COALESCE(p_supplier_id, supplier_id) ELSE NULL END
  WHERE id = p_user_id AND organization_id = v_caller.organization_id;

  RETURN true;
END;
$$;
