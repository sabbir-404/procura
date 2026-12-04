-- Procura Core Relational Schema
-- Safe, non-destructive creation with proper FKs, constraints, sequences, and indexes

CREATE SEQUENCE IF NOT EXISTS public.seq_supplier_code START WITH 100;
CREATE SEQUENCE IF NOT EXISTS public.seq_requisition_code START WITH 900;
CREATE SEQUENCE IF NOT EXISTS public.seq_approval_code START WITH 100;
CREATE SEQUENCE IF NOT EXISTS public.seq_tender_code START WITH 100;
CREATE SEQUENCE IF NOT EXISTS public.seq_po_code START WITH 110;
CREATE SEQUENCE IF NOT EXISTS public.seq_audit_code START WITH 1010;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  tin text,
  bin text,
  address text,
  currency text NOT NULL DEFAULT 'BDT (৳)',
  fiscal_year text NOT NULL DEFAULT 'July 1 – June 30',
  dofp_lead_limit numeric(14,2) NOT NULL DEFAULT 500000 CHECK (dofp_lead_limit >= 0),
  dofp_director_limit numeric(14,2) NOT NULL DEFAULT 5000000 CHECK (dofp_director_limit >= 0),
  enforce_anonymous_bidding boolean NOT NULL DEFAULT true,
  require_quorum_min_bids integer NOT NULL DEFAULT 3 CHECK (require_quorum_min_bids >= 1),
  auto_audit_identity_disclosure boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('SUP-' || lpad(nextval('public.seq_supplier_code')::text, 3, '0')),
  name text NOT NULL,
  category text NOT NULL,
  contact_person text NOT NULL,
  email text NOT NULL,
  phone text,
  location text,
  division text DEFAULT 'Dhaka',
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Preferred', 'Active', 'Under Evaluation', 'Inactive')),
  rating numeric(3,2) NOT NULL DEFAULT 4.50 CHECK (rating >= 0 AND rating <= 5),
  on_time_delivery numeric(5,2) NOT NULL DEFAULT 95.00 CHECK (on_time_delivery >= 0 AND on_time_delivery <= 100),
  quality_score numeric(5,2) NOT NULL DEFAULT 96.00 CHECK (quality_score >= 0 AND quality_score <= 100),
  total_orders integer NOT NULL DEFAULT 0 CHECK (total_orders >= 0),
  total_spend numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_spend >= 0),
  contract_expires date,
  tags text[] NOT NULL DEFAULT '{}',
  ai_summary text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_status ON public.suppliers(status);
CREATE INDEX IF NOT EXISTS idx_suppliers_category ON public.suppliers(category);
CREATE INDEX IF NOT EXISTS idx_suppliers_created_by ON public.suppliers(created_by);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'vendor' CHECK (role IN ('admin', 'procurement_officer', 'approver', 'vendor')),
  role_label text NOT NULL DEFAULT 'Verified Vendor (Supplier)',
  department text,
  title text,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  organization_name text NOT NULL DEFAULT 'Apex Enterprise Ltd.',
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  location text,
  phone text,
  avatar_url text,
  spend_authority numeric(14,2) DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_org_id ON public.profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_profiles_supplier_id ON public.profiles(supplier_id);

CREATE TABLE IF NOT EXISTS public.requisitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('REQ-2026-' || lpad(nextval('public.seq_requisition_code')::text, 4, '0')),
  title text NOT NULL,
  department text NOT NULL,
  requested_by_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_by_name text NOT NULL,
  request_date date NOT NULL DEFAULT current_date,
  required_date date,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Draft', 'Pending', 'Under Review', 'Changes Requested', 'Approved', 'Rejected', 'Completed', 'Cancelled')),
  justification text NOT NULL DEFAULT '',
  preferred_supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  preferred_supplier_name text,
  delivery_location text,
  tax_rate numeric(5,2) NOT NULL DEFAULT 7.50 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  subtotal_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  tax_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  estimated_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (estimated_amount >= 0),
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_requisitions_status ON public.requisitions(status);
CREATE INDEX IF NOT EXISTS idx_requisitions_department ON public.requisitions(department);
CREATE INDEX IF NOT EXISTS idx_requisitions_requested_by ON public.requisitions(requested_by_id);
CREATE INDEX IF NOT EXISTS idx_requisitions_pref_supplier ON public.requisitions(preferred_supplier_id);

CREATE TABLE IF NOT EXISTS public.requisition_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requisition_id uuid NOT NULL REFERENCES public.requisitions(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text DEFAULT '',
  quantity numeric(12,2) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL DEFAULT 'Units',
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  total_price numeric(14,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_req_items_requisition_id ON public.requisition_items(requisition_id);

CREATE TABLE IF NOT EXISTS public.requisition_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requisition_id uuid NOT NULL REFERENCES public.requisitions(id) ON DELETE CASCADE,
  step text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  status text NOT NULL DEFAULT 'completed',
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_req_history_requisition_id ON public.requisition_history(requisition_id);
CREATE INDEX IF NOT EXISTS idx_req_history_actor_id ON public.requisition_history(actor_id);

CREATE TABLE IF NOT EXISTS public.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('APP-2026-' || lpad(nextval('public.seq_approval_code')::text, 3, '0')),
  requisition_id uuid NOT NULL REFERENCES public.requisitions(id) ON DELETE CASCADE,
  description text NOT NULL,
  requested_by_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_by_name text NOT NULL,
  department text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  submitted_date date NOT NULL DEFAULT current_date,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Changes Requested', 'Approved', 'Rejected')),
  justification text NOT NULL DEFAULT '',
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_approvals_requisition_id ON public.approvals(requisition_id);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON public.approvals(status);
CREATE INDEX IF NOT EXISTS idx_approvals_requested_by ON public.approvals(requested_by_id);

CREATE TABLE IF NOT EXISTS public.approval_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_id uuid NOT NULL REFERENCES public.approvals(id) ON DELETE CASCADE,
  step_order integer NOT NULL DEFAULT 1,
  role_title text NOT NULL,
  assignee_name text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Changes Requested')),
  comment text DEFAULT '',
  acted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_approval_steps_approval_id ON public.approval_steps(approval_id);
CREATE INDEX IF NOT EXISTS idx_approval_steps_actor_id ON public.approval_steps(actor_id);

CREATE TABLE IF NOT EXISTS public.tenders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('TND-2026-' || lpad(nextval('public.seq_tender_code')::text, 3, '0')),
  requisition_id uuid REFERENCES public.requisitions(id) ON DELETE SET NULL,
  title text NOT NULL,
  category text NOT NULL,
  department text NOT NULL,
  officer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  officer_name text NOT NULL,
  publication_date date NOT NULL DEFAULT current_date,
  submission_deadline date NOT NULL,
  estimated_budget numeric(14,2) NOT NULL CHECK (estimated_budget >= 0),
  quantity numeric(12,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit text NOT NULL DEFAULT 'Units',
  delivery_timeline text,
  delivery_location text,
  description text NOT NULL DEFAULT '',
  technical_specs text NOT NULL DEFAULT '',
  eligibility_criteria text DEFAULT '',
  evaluation_criteria text DEFAULT '',
  required_documents text[] NOT NULL DEFAULT '{}',
  invited_vendors_count integer NOT NULL DEFAULT 0 CHECK (invited_vendors_count >= 0),
  status text NOT NULL DEFAULT 'Published' CHECK (status IN ('Draft', 'Published', 'Under Evaluation', 'Awarded', 'Closed')),
  is_anonymous boolean NOT NULL DEFAULT true,
  awarded_bid_id uuid,
  timeline jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenders_status ON public.tenders(status);
CREATE INDEX IF NOT EXISTS idx_tenders_category ON public.tenders(category);
CREATE INDEX IF NOT EXISTS idx_tenders_requisition_id ON public.tenders(requisition_id);
CREATE INDEX IF NOT EXISTS idx_tenders_officer_id ON public.tenders(officer_id);

CREATE TABLE IF NOT EXISTS public.bids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  bidder_token text UNIQUE NOT NULL,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  submitted_by_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_by_name text NOT NULL,
  vendor_company_snapshot text NOT NULL,
  submission_date timestamptz NOT NULL DEFAULT now(),
  unit_price numeric(14,2) NOT NULL CHECK (unit_price > 0),
  total_amount numeric(14,2) NOT NULL CHECK (total_amount > 0),
  delivery_days integer NOT NULL CHECK (delivery_days > 0),
  warranty text NOT NULL DEFAULT '',
  payment_terms text NOT NULL DEFAULT 'Net 30 Days',
  technical_proposal_text text NOT NULL DEFAULT '',
  items_proposed jsonb NOT NULL DEFAULT '[]'::jsonb,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Draft', 'Submitted', 'Under Evaluation', 'Clarification Required', 'Awarded', 'Unsuccessful', 'Withdrawn')),
  technical_compliance text NOT NULL DEFAULT 'Pending Evaluation',
  financial_compliance text NOT NULL DEFAULT 'Sealed & Validated',
  evaluation_score numeric(5,2) NOT NULL DEFAULT 0 CHECK (evaluation_score >= 0 AND evaluation_score <= 100),
  score_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluator_notes text DEFAULT '',
  identity_revealed boolean NOT NULL DEFAULT false,
  reveal_justification text,
  revealed_by_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revealed_by_name text,
  reveal_timestamp timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_bids_tender_supplier_active
  ON public.bids(tender_id, supplier_id)
  WHERE status <> 'Withdrawn';

CREATE INDEX IF NOT EXISTS idx_bids_tender_id ON public.bids(tender_id);
CREATE INDEX IF NOT EXISTS idx_bids_supplier_id ON public.bids(supplier_id);
CREATE INDEX IF NOT EXISTS idx_bids_submitted_by ON public.bids(submitted_by_id);
CREATE INDEX IF NOT EXISTS idx_bids_revealed_by ON public.bids(revealed_by_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_tenders_awarded_bid'
  ) THEN
    ALTER TABLE public.tenders
      ADD CONSTRAINT fk_tenders_awarded_bid
      FOREIGN KEY (awarded_bid_id) REFERENCES public.bids(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tenders_awarded_bid_id ON public.tenders(awarded_bid_id);

CREATE TABLE IF NOT EXISTS public.identity_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('AUD-' || nextval('public.seq_audit_code')::text),
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  bid_id uuid REFERENCES public.bids(id) ON DELETE SET NULL,
  action text NOT NULL DEFAULT 'BIDDER_IDENTITY_REVEALED',
  bidder_token text NOT NULL,
  revealed_company text NOT NULL,
  performed_by_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  performed_by_name text NOT NULL,
  reason text NOT NULL CHECK (length(trim(reason)) >= 5),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tender_id ON public.identity_audit_logs(tender_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_bid_id ON public.identity_audit_logs(bid_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_performed_by ON public.identity_audit_logs(performed_by_id);

CREATE TABLE IF NOT EXISTS public.bid_clarifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  bid_id uuid NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name text NOT NULL,
  sender_role text NOT NULL,
  message text NOT NULL,
  response text,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clarifications_tender_id ON public.bid_clarifications(tender_id);
CREATE INDEX IF NOT EXISTS idx_clarifications_bid_id ON public.bid_clarifications(bid_id);
CREATE INDEX IF NOT EXISTS idx_clarifications_sender_id ON public.bid_clarifications(sender_id);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL DEFAULT ('PO-2026-' || lpad(nextval('public.seq_po_code')::text, 3, '0')),
  requisition_id uuid REFERENCES public.requisitions(id) ON DELETE SET NULL,
  tender_id uuid REFERENCES public.tenders(id) ON DELETE SET NULL,
  bid_id uuid REFERENCES public.bids(id) ON DELETE SET NULL,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  supplier_name text NOT NULL,
  department text NOT NULL,
  order_date date NOT NULL DEFAULT current_date,
  delivery_date date,
  delivery_location text,
  total_amount numeric(14,2) NOT NULL CHECK (total_amount >= 0),
  payment_status text NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Partial', 'Net 30 Pending', 'Paid')),
  order_status text NOT NULL DEFAULT 'Issued' CHECK (order_status IN ('Draft', 'Awaiting Approval', 'Issued', 'Processing', 'Shipped', 'Delivered', 'Completed', 'Cancelled')),
  tracking_number text,
  notes text,
  timeline jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_po_supplier_id ON public.purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_po_requisition_id ON public.purchase_orders(requisition_id);
CREATE INDEX IF NOT EXISTS idx_po_tender_id ON public.purchase_orders(tender_id);
CREATE INDEX IF NOT EXISTS idx_po_bid_id ON public.purchase_orders(bid_id);
CREATE INDEX IF NOT EXISTS idx_po_status ON public.purchase_orders(order_status);
CREATE INDEX IF NOT EXISTS idx_po_created_by ON public.purchase_orders(created_by);

CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text DEFAULT '',
  quantity numeric(12,2) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL DEFAULT 'Units',
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  total_price numeric(14,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_po_items_po_id ON public.purchase_order_items(purchase_order_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  target_roles text[] NOT NULL DEFAULT '{}',
  category text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  link text NOT NULL DEFAULT '/dashboard',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'medium', 'high')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_id ON public.notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_reads (
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_reads_user_id ON public.notification_reads(user_id);

CREATE TABLE IF NOT EXISTS public.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id uuid,
  entity_code text,
  title text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  department text NOT NULL DEFAULT 'Procurement',
  amount numeric(14,2),
  status text NOT NULL DEFAULT 'Completed',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activities_created_at ON public.activities(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activities_actor_id ON public.activities(actor_id);

CREATE OR REPLACE TRIGGER trg_organizations_updated BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_suppliers_updated BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_requisitions_updated BEFORE UPDATE ON public.requisitions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_approvals_updated BEFORE UPDATE ON public.approvals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_tenders_updated BEFORE UPDATE ON public.tenders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_bids_updated BEFORE UPDATE ON public.bids FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE TRIGGER trg_po_updated BEFORE UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
