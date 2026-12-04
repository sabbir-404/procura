-- =============================================================================
-- Migration: hardened_org_scoped_rpcs_and_bidding
-- Updates all transactional RPCs for strict organization isolation,
-- bid_identity_mappings separation, server-side deadline enforcement,
-- sealed attachment filename redaction, bid drafts, dynamic approver lookup,
-- clean requisition cancellation, and last-admin protection.
-- =============================================================================

-- 1. get_tender_bid_counts (org-scoped, excludes Draft and Withdrawn)
CREATE OR REPLACE FUNCTION public.get_tender_bid_counts()
RETURNS TABLE(tender_id uuid, bid_count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_org_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_org_id := public.get_my_org_id();

  RETURN QUERY
  SELECT b.tender_id, count(*)::bigint
  FROM public.bids b
  WHERE b.organization_id = v_org_id
    AND b.status NOT IN ('Draft', 'Withdrawn')
  GROUP BY b.tender_id;
END;
$$;

-- 2. get_evaluation_bids (org-scoped, excludes Draft/Withdrawn, uses bid_identity_mappings, redacts attachment names until reveal)
CREATE OR REPLACE FUNCTION public.get_evaluation_bids(p_tender_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  id uuid,
  code text,
  tender_id uuid,
  tender_code text,
  tender_title text,
  bidder_token text,
  supplier_id uuid,
  vendor_company text,
  submitted_by text,
  supplier_rating numeric,
  supplier_on_time_delivery numeric,
  submission_date timestamptz,
  unit_price numeric,
  total_amount numeric,
  delivery_days integer,
  warranty text,
  payment_terms text,
  technical_proposal_text text,
  items_proposed jsonb,
  attachments jsonb,
  status text,
  technical_compliance text,
  financial_compliance text,
  evaluation_score numeric,
  score_breakdown jsonb,
  evaluator_notes text,
  identity_revealed boolean,
  reveal_justification text,
  revealed_by_name text,
  reveal_timestamp timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_org_id uuid;
BEGIN
  IF NOT public.is_internal_user() THEN
    RAISE EXCEPTION 'Forbidden: Only authorized internal procurement or evaluation staff may access evaluation bids.'
      USING ERRCODE = '42501';
  END IF;

  v_org_id := public.get_my_org_id();

  RETURN QUERY
  SELECT
    b.id,
    b.code,
    b.tender_id,
    t.code AS tender_code,
    t.title AS tender_title,
    b.bidder_token,
    CASE WHEN b.identity_revealed THEN m.supplier_id ELSE NULL END AS supplier_id,
    CASE WHEN b.identity_revealed THEN m.vendor_company_snapshot ELSE '[CONFIDENTIAL] ' || b.bidder_token END AS vendor_company,
    CASE WHEN b.identity_revealed THEN m.submitted_by_name ELSE '[PROTECTED BY ANONYMOUS PROTOCOL]' END AS submitted_by,
    CASE WHEN b.identity_revealed THEN s.rating ELSE NULL END AS supplier_rating,
    CASE WHEN b.identity_revealed THEN s.on_time_delivery ELSE NULL END AS supplier_on_time_delivery,
    b.submission_date,
    b.unit_price,
    b.total_amount,
    b.delivery_days,
    b.warranty,
    b.payment_terms,
    b.technical_proposal_text,
    b.items_proposed,
    CASE
      WHEN b.identity_revealed THEN b.attachments
      ELSE COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', 'Sealed_Document_' || elem.ord::text || COALESCE(NULLIF(substring(COALESCE(elem.val->>'name', '') from '(\.[A-Za-z0-9]{1,8})$'), ''), '.pdf'),
            'size', COALESCE(elem.val->>'size', ''),
            'type', COALESCE(elem.val->>'type', 'application/octet-stream'),
            'path', COALESCE(elem.val->>'path', '')
          )
          ORDER BY elem.ord
        )
        FROM jsonb_array_elements(COALESCE(b.attachments, '[]'::jsonb)) WITH ORDINALITY AS elem(val, ord)
      ), '[]'::jsonb)
    END AS attachments,
    b.status,
    b.technical_compliance,
    b.financial_compliance,
    b.evaluation_score,
    b.score_breakdown,
    b.evaluator_notes,
    b.identity_revealed,
    b.reveal_justification,
    b.revealed_by_name,
    b.reveal_timestamp
  FROM public.bids b
  JOIN public.tenders t ON t.id = b.tender_id
  JOIN public.bid_identity_mappings m ON m.bid_id = b.id
  JOIN public.suppliers s ON s.id = m.supplier_id
  WHERE b.organization_id = v_org_id
    AND t.organization_id = v_org_id
    AND (p_tender_id IS NULL OR b.tender_id = p_tender_id)
    AND b.status NOT IN ('Draft', 'Withdrawn')
  ORDER BY b.evaluation_score DESC, b.total_amount ASC;
END;
$$;

-- 3. get_vendor_own_bids (org-scoped, supplier-scoped, never exposes internal scores/notes)
CREATE OR REPLACE FUNCTION public.get_vendor_own_bids()
RETURNS TABLE(
  id uuid,
  code text,
  tender_id uuid,
  tender_code text,
  tender_title text,
  tender_status text,
  tender_deadline date,
  bidder_token text,
  supplier_id uuid,
  vendor_company text,
  submission_date timestamptz,
  unit_price numeric,
  total_amount numeric,
  delivery_days integer,
  warranty text,
  payment_terms text,
  technical_proposal_text text,
  items_proposed jsonb,
  attachments jsonb,
  status text,
  financial_compliance text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_supplier_id uuid;
  v_org_id uuid;
BEGIN
  IF public.get_my_role() <> 'vendor' THEN
    RAISE EXCEPTION 'Forbidden: Vendor portal access only.' USING ERRCODE = '42501';
  END IF;

  v_supplier_id := public.get_my_supplier_id();
  v_org_id := public.get_my_org_id();
  IF v_supplier_id IS NULL OR v_org_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    b.id,
    b.code,
    b.tender_id,
    t.code AS tender_code,
    t.title AS tender_title,
    t.status AS tender_status,
    t.submission_deadline AS tender_deadline,
    b.bidder_token,
    m.supplier_id,
    m.vendor_company_snapshot AS vendor_company,
    b.submission_date,
    b.unit_price,
    b.total_amount,
    b.delivery_days,
    b.warranty,
    b.payment_terms,
    b.technical_proposal_text,
    b.items_proposed,
    b.attachments,
    b.status,
    b.financial_compliance
  FROM public.bids b
  JOIN public.tenders t ON t.id = b.tender_id
  JOIN public.bid_identity_mappings m ON m.bid_id = b.id
  WHERE m.supplier_id = v_supplier_id
    AND b.organization_id = v_org_id
  ORDER BY b.submission_date DESC;
END;
$$;

-- 4. save_vendor_bid_draft (server-side draft persistence, invisible to evaluators, deadline-checked)
CREATE OR REPLACE FUNCTION public.save_vendor_bid_draft(
  p_tender_id uuid,
  p_unit_price numeric,
  p_delivery_days integer,
  p_warranty text,
  p_payment_terms text,
  p_technical_proposal text,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_supplier public.suppliers%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
  v_existing public.bids%ROWTYPE;
  v_token text;
  v_code text;
  v_total numeric(14,2);
  v_bid_id uuid;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.id IS NULL OR v_profile.role <> 'vendor' THEN
    RAISE EXCEPTION 'Forbidden: Only authenticated vendors can save bid drafts.' USING ERRCODE = '42501';
  END IF;

  IF v_profile.supplier_id IS NULL THEN
    RAISE EXCEPTION 'Your account is not linked to a registered supplier profile.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_supplier FROM public.suppliers WHERE id = v_profile.supplier_id AND organization_id = v_profile.organization_id;
  SELECT * INTO v_tender FROM public.tenders WHERE id = p_tender_id AND organization_id = v_profile.organization_id;

  IF v_tender.id IS NULL THEN
    RAISE EXCEPTION 'Tender not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_tender.status <> 'Published' THEN
    RAISE EXCEPTION 'Tender % is not open for bidding (status: %).', v_tender.code, v_tender.status USING ERRCODE = '22023';
  END IF;

  IF v_tender.submission_deadline < (now() AT TIME ZONE 'UTC')::date THEN
    RAISE EXCEPTION 'Submission deadline (%) for % has passed.', v_tender.submission_deadline, v_tender.code USING ERRCODE = '22023';
  END IF;

  IF p_unit_price IS NULL OR p_unit_price <= 0 THEN
    RAISE EXCEPTION 'Unit price must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  IF p_delivery_days IS NULL OR p_delivery_days <= 0 THEN
    RAISE EXCEPTION 'Delivery timeline must be at least 1 business day.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bids
    WHERE tender_id = p_tender_id AND supplier_id = v_supplier.id AND status NOT IN ('Draft', 'Withdrawn')
  ) THEN
    RAISE EXCEPTION 'Cannot save draft: Your organization already submitted a final sealed bid for %.', v_tender.code USING ERRCODE = '23505';
  END IF;

  v_total := round(p_unit_price * v_tender.quantity, 2);

  SELECT * INTO v_existing FROM public.bids
  WHERE tender_id = p_tender_id AND supplier_id = v_supplier.id AND status = 'Draft'
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.bids
    SET
      unit_price = p_unit_price,
      total_amount = v_total,
      delivery_days = p_delivery_days,
      warranty = COALESCE(trim(p_warranty), ''),
      payment_terms = COALESCE(trim(p_payment_terms), 'Net 30 Days'),
      technical_proposal_text = COALESCE(trim(p_technical_proposal), ''),
      attachments = COALESCE(p_attachments, '[]'::jsonb),
      items_proposed = jsonb_build_array(
        jsonb_build_object(
          'name', v_tender.title,
          'specs', v_tender.technical_specs,
          'quantity', v_tender.quantity,
          'unitPrice', p_unit_price,
          'totalPrice', v_total
        )
      )
    WHERE id = v_existing.id;

    RETURN jsonb_build_object('id', v_existing.id, 'code', v_existing.code, 'bidder_token', v_existing.bidder_token, 'total_amount', v_total, 'status', 'Draft');
  END IF;

  v_token := 'BIDDER-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 6));
  WHILE EXISTS (SELECT 1 FROM public.bids WHERE bidder_token = v_token) LOOP
    v_token := 'BIDDER-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 6));
  END LOOP;

  v_code := 'BID-' || replace(v_tender.code, 'TND-2026-', '') || '-' || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 4));
  WHILE EXISTS (SELECT 1 FROM public.bids WHERE code = v_code) LOOP
    v_code := 'BID-' || replace(v_tender.code, 'TND-2026-', '') || '-' || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 4));
  END LOOP;

  INSERT INTO public.bids (
    organization_id, code, tender_id, bidder_token, supplier_id, submitted_by_id, submitted_by_name,
    vendor_company_snapshot, unit_price, total_amount, delivery_days, warranty,
    payment_terms, technical_proposal_text, items_proposed, attachments,
    status, technical_compliance, financial_compliance
  ) VALUES (
    v_profile.organization_id, v_code, v_tender.id, v_token, v_supplier.id, v_profile.id, v_profile.full_name,
    v_supplier.name, p_unit_price, v_total, p_delivery_days, COALESCE(trim(p_warranty), ''),
    COALESCE(trim(p_payment_terms), 'Net 30 Days'), COALESCE(trim(p_technical_proposal), ''),
    jsonb_build_array(
      jsonb_build_object(
        'name', v_tender.title,
        'specs', v_tender.technical_specs,
        'quantity', v_tender.quantity,
        'unitPrice', p_unit_price,
        'totalPrice', v_total
      )
    ),
    COALESCE(p_attachments, '[]'::jsonb),
    'Draft', 'Draft (Not Submitted)', 'Draft'
  )
  RETURNING id INTO v_bid_id;

  INSERT INTO public.bid_identity_mappings (
    bid_id, tender_id, organization_id, supplier_id, submitted_by_id, submitted_by_name, vendor_company_snapshot
  ) VALUES (
    v_bid_id, v_tender.id, v_profile.organization_id, v_supplier.id, v_profile.id, v_profile.full_name, v_supplier.name
  ) ON CONFLICT (bid_id) DO NOTHING;

  RETURN jsonb_build_object('id', v_bid_id, 'code', v_code, 'bidder_token', v_token, 'total_amount', v_total, 'status', 'Draft');
END;
$$;

-- 5. submit_vendor_bid (org-scoped, server-side UTC deadline check, promotes Draft or inserts Submitted, populates bid_identity_mappings)
CREATE OR REPLACE FUNCTION public.submit_vendor_bid(
  p_tender_id uuid,
  p_unit_price numeric,
  p_delivery_days integer,
  p_warranty text,
  p_payment_terms text,
  p_technical_proposal text,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_supplier public.suppliers%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
  v_draft public.bids%ROWTYPE;
  v_token text;
  v_code text;
  v_total numeric(14,2);
  v_bid_id uuid;
  v_fin_status text;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.id IS NULL OR v_profile.role <> 'vendor' THEN
    RAISE EXCEPTION 'Forbidden: Only authenticated vendors can submit bids.' USING ERRCODE = '42501';
  END IF;

  IF v_profile.supplier_id IS NULL THEN
    RAISE EXCEPTION 'Your account is not linked to a registered supplier profile.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_supplier FROM public.suppliers WHERE id = v_profile.supplier_id AND organization_id = v_profile.organization_id;
  SELECT * INTO v_tender FROM public.tenders WHERE id = p_tender_id AND organization_id = v_profile.organization_id;

  IF v_tender.id IS NULL THEN
    RAISE EXCEPTION 'Tender not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_tender.status <> 'Published' THEN
    RAISE EXCEPTION 'Tender % is not open for new bid submissions (current status: %).', v_tender.code, v_tender.status USING ERRCODE = '22023';
  END IF;

  -- Server-side deadline check using trusted database UTC clock
  IF v_tender.submission_deadline < (now() AT TIME ZONE 'UTC')::date THEN
    RAISE EXCEPTION 'Submission deadline (%) for tender % has passed. Late bids are rejected.', v_tender.submission_deadline, v_tender.code USING ERRCODE = '22023';
  END IF;

  IF p_unit_price IS NULL OR p_unit_price <= 0 THEN
    RAISE EXCEPTION 'Unit price must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  IF p_delivery_days IS NULL OR p_delivery_days <= 0 THEN
    RAISE EXCEPTION 'Delivery timeline must be at least 1 business day.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bids
    WHERE tender_id = p_tender_id AND supplier_id = v_supplier.id AND status NOT IN ('Draft', 'Withdrawn')
  ) THEN
    RAISE EXCEPTION 'Duplicate bid prevented: Your organization already has an active sealed bid for %.', v_tender.code USING ERRCODE = '23505';
  END IF;

  v_total := round(p_unit_price * v_tender.quantity, 2);
  v_fin_status := CASE
    WHEN v_total <= v_tender.estimated_budget THEN 'Within Budget (Sealed & Validated)'
    ELSE 'Above Ceiling (+' || round(((v_total - v_tender.estimated_budget) / GREATEST(v_tender.estimated_budget, 1)) * 100, 1)::text || '%)'
  END;

  SELECT * INTO v_draft FROM public.bids
  WHERE tender_id = p_tender_id AND supplier_id = v_supplier.id AND status = 'Draft'
  LIMIT 1;

  IF v_draft.id IS NOT NULL THEN
    v_bid_id := v_draft.id;
    v_code := v_draft.code;
    v_token := v_draft.bidder_token;

    UPDATE public.bids
    SET
      submission_date = now(),
      unit_price = p_unit_price,
      total_amount = v_total,
      delivery_days = p_delivery_days,
      warranty = trim(p_warranty),
      payment_terms = trim(p_payment_terms),
      technical_proposal_text = trim(p_technical_proposal),
      items_proposed = jsonb_build_array(
        jsonb_build_object(
          'name', v_tender.title,
          'specs', v_tender.technical_specs,
          'quantity', v_tender.quantity,
          'unitPrice', p_unit_price,
          'totalPrice', v_total
        )
      ),
      attachments = COALESCE(p_attachments, '[]'::jsonb),
      status = 'Submitted',
      technical_compliance = 'Pending Evaluation',
      financial_compliance = v_fin_status
    WHERE id = v_bid_id;
  ELSE
    v_token := 'BIDDER-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 6));
    WHILE EXISTS (SELECT 1 FROM public.bids WHERE bidder_token = v_token) LOOP
      v_token := 'BIDDER-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 6));
    END LOOP;

    v_code := 'BID-' || replace(v_tender.code, 'TND-2026-', '') || '-' || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 4));
    WHILE EXISTS (SELECT 1 FROM public.bids WHERE code = v_code) LOOP
      v_code := 'BID-' || replace(v_tender.code, 'TND-2026-', '') || '-' || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 4));
    END LOOP;

    INSERT INTO public.bids (
      organization_id, code, tender_id, bidder_token, supplier_id, submitted_by_id, submitted_by_name,
      vendor_company_snapshot, unit_price, total_amount, delivery_days, warranty,
      payment_terms, technical_proposal_text, items_proposed, attachments,
      status, technical_compliance, financial_compliance
    ) VALUES (
      v_profile.organization_id, v_code, v_tender.id, v_token, v_supplier.id, v_profile.id, v_profile.full_name,
      v_supplier.name, p_unit_price, v_total, p_delivery_days, trim(p_warranty),
      trim(p_payment_terms), trim(p_technical_proposal),
      jsonb_build_array(
        jsonb_build_object(
          'name', v_tender.title,
          'specs', v_tender.technical_specs,
          'quantity', v_tender.quantity,
          'unitPrice', p_unit_price,
          'totalPrice', v_total
        )
      ),
      COALESCE(p_attachments, '[]'::jsonb),
      'Submitted', 'Pending Evaluation', v_fin_status
    )
    RETURNING id INTO v_bid_id;
  END IF;

  INSERT INTO public.bid_identity_mappings (
    bid_id, tender_id, organization_id, supplier_id, submitted_by_id, submitted_by_name, vendor_company_snapshot
  ) VALUES (
    v_bid_id, v_tender.id, v_profile.organization_id, v_supplier.id, v_profile.id, v_profile.full_name, v_supplier.name
  ) ON CONFLICT (bid_id) DO NOTHING;

  INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_profile.organization_id,
    ARRAY['admin', 'procurement_officer', 'approver'],
    'Tenders',
    'New Anonymous Bid Received: ' || v_token,
    'Sealed bid submitted for ' || v_tender.code || ' (' || v_tender.title || '). Assigned Token ' || v_token || '.',
    '/tenders/' || v_tender.id::text || '/evaluation',
    'medium'
  );

  INSERT INTO public.notifications (organization_id, recipient_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_profile.organization_id,
    v_profile.id,
    ARRAY['vendor'],
    'Vendor',
    'Sealed Bid Registered: ' || v_code,
    'Your bid for ' || v_tender.code || ' was sealed and assigned anonymous token ' || v_token || '.',
    '/vendor/my-bids',
    'normal'
  );

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'bid', v_bid_id, v_token,
    'Sealed Bid ' || v_token || ' received for ' || v_tender.code,
    NULL, 'Anonymous Bidder (' || v_token || ')', v_tender.department, v_total, 'Submitted'
  );

  RETURN jsonb_build_object(
    'id', v_bid_id,
    'code', v_code,
    'bidder_token', v_token,
    'total_amount', v_total,
    'submission_date', now()
  );
END;
$$;

-- 6. withdraw_vendor_bid (org-scoped, deadline-checked, blocks withdrawing evaluated/awarded bids)
CREATE OR REPLACE FUNCTION public.withdraw_vendor_bid(p_bid_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_supplier_id uuid;
  v_org_id uuid;
  v_bid public.bids%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
BEGIN
  IF public.get_my_role() <> 'vendor' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  v_supplier_id := public.get_my_supplier_id();
  v_org_id := public.get_my_org_id();

  SELECT * INTO v_bid FROM public.bids
  WHERE id = p_bid_id AND supplier_id = v_supplier_id AND organization_id = v_org_id;
  IF v_bid.id IS NULL THEN
    RAISE EXCEPTION 'Bid not found or not owned by your organization.' USING ERRCODE = '42501';
  END IF;

  IF v_bid.status NOT IN ('Draft', 'Submitted') THEN
    RAISE EXCEPTION 'Cannot withdraw bid once evaluation or award has begun (status: %).', v_bid.status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tender FROM public.tenders WHERE id = v_bid.tender_id;
  IF v_tender.status <> 'Published' OR v_tender.submission_deadline < (now() AT TIME ZONE 'UTC')::date THEN
    RAISE EXCEPTION 'Cannot withdraw bid after tender bidding has closed.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.bids SET status = 'Withdrawn' WHERE id = p_bid_id;
  RETURN true;
END;
$$;

-- 7. evaluate_bid (org-scoped, rejects Draft/Withdrawn)
CREATE OR REPLACE FUNCTION public.evaluate_bid(
  p_bid_id uuid,
  p_score numeric,
  p_technical_compliance text,
  p_notes text,
  p_score_breakdown jsonb DEFAULT NULL::jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_bid public.bids%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'approver') THEN
    RAISE EXCEPTION 'Forbidden: Only Evaluators (Approvers) and Administrators can grade bids.' USING ERRCODE = '42501';
  END IF;

  IF p_score < 0 OR p_score > 100 THEN
    RAISE EXCEPTION 'Evaluation score must be between 0 and 100.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_bid FROM public.bids WHERE id = p_bid_id AND organization_id = v_profile.organization_id;
  IF v_bid.id IS NULL THEN
    RAISE EXCEPTION 'Bid not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_bid.status IN ('Draft', 'Withdrawn') THEN
    RAISE EXCEPTION 'Cannot evaluate a Draft or Withdrawn bid.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tender FROM public.tenders WHERE id = v_bid.tender_id;

  UPDATE public.bids
  SET
    evaluation_score = p_score,
    technical_compliance = COALESCE(NULLIF(trim(p_technical_compliance), ''), technical_compliance),
    evaluator_notes = COALESCE(trim(p_notes), ''),
    score_breakdown = COALESCE(p_score_breakdown, score_breakdown),
    status = CASE WHEN status = 'Submitted' THEN 'Under Evaluation' ELSE status END
  WHERE id = p_bid_id;

  IF v_tender.status = 'Published' THEN
    UPDATE public.tenders SET status = 'Under Evaluation' WHERE id = v_tender.id;
  END IF;

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'evaluation', v_bid.id, v_bid.bidder_token,
    'Evaluated ' || v_bid.bidder_token || ' (' || p_score::text || '/100) on ' || v_tender.code,
    v_profile.id, v_profile.full_name, v_tender.department, v_bid.total_amount, 'Under Evaluation'
  );

  RETURN true;
END;
$$;

-- 8. reveal_bidder_identity (org-scoped, reads bid_identity_mappings, logs immutable audit entry)
CREATE OR REPLACE FUNCTION public.reveal_bidder_identity(
  p_tender_id uuid,
  p_bidder_token text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_bid public.bids%ROWTYPE;
  v_map public.bid_identity_mappings%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
  v_audit_id uuid;
  v_audit_code text;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'approver') THEN
    RAISE EXCEPTION 'Forbidden: Only authorized Committee Approvers or Administrators may disclose anonymous bidder identities.'
      USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) < 10 THEN
    RAISE EXCEPTION 'A documented business justification (minimum 10 characters) is mandatory for identity disclosure.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_bid FROM public.bids
  WHERE tender_id = p_tender_id AND bidder_token = p_bidder_token AND organization_id = v_profile.organization_id;
  IF v_bid.id IS NULL THEN
    RAISE EXCEPTION 'Bid token % not found for this tender in your organization.', p_bidder_token USING ERRCODE = 'P0002';
  END IF;

  IF v_bid.status IN ('Draft', 'Withdrawn') THEN
    RAISE EXCEPTION 'Cannot disclose identity of a Draft or Withdrawn bid.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_map FROM public.bid_identity_mappings WHERE bid_id = v_bid.id;

  IF v_bid.identity_revealed THEN
    RETURN jsonb_build_object(
      'already_revealed', true,
      'bidder_token', v_bid.bidder_token,
      'vendor_company', COALESCE(v_map.vendor_company_snapshot, v_bid.vendor_company_snapshot)
    );
  END IF;

  SELECT * INTO v_tender FROM public.tenders WHERE id = p_tender_id;

  UPDATE public.bids
  SET
    identity_revealed = true,
    reveal_justification = trim(p_reason),
    revealed_by_id = v_profile.id,
    revealed_by_name = v_profile.full_name,
    reveal_timestamp = now()
  WHERE id = v_bid.id;

  INSERT INTO public.identity_audit_logs (
    organization_id, tender_id, bid_id, action, bidder_token, revealed_company,
    performed_by_id, performed_by_name, reason
  ) VALUES (
    v_profile.organization_id, p_tender_id, v_bid.id, 'BIDDER_IDENTITY_REVEALED', v_bid.bidder_token,
    COALESCE(v_map.vendor_company_snapshot, v_bid.vendor_company_snapshot), v_profile.id, v_profile.full_name, trim(p_reason)
  )
  RETURNING id, code INTO v_audit_id, v_audit_code;

  INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_profile.organization_id,
    ARRAY['admin', 'approver'],
    'Tenders',
    'Identity Disclosed: ' || v_bid.bidder_token,
    v_profile.full_name || ' disclosed ' || v_bid.bidder_token || ' (' || COALESCE(v_map.vendor_company_snapshot, v_bid.vendor_company_snapshot) || ') on ' || v_tender.code || '. Audit ' || v_audit_code || ' logged.',
    '/tenders/' || p_tender_id::text || '/evaluation',
    'high'
  );

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'audit', v_audit_id, v_audit_code,
    'Identity Disclosed for ' || v_bid.bidder_token || ' on ' || v_tender.code,
    v_profile.id, v_profile.full_name, v_tender.department, v_bid.total_amount, 'Approved'
  );

  RETURN jsonb_build_object(
    'success', true,
    'bidder_token', v_bid.bidder_token,
    'vendor_company', COALESCE(v_map.vendor_company_snapshot, v_bid.vendor_company_snapshot),
    'audit_code', v_audit_code
  );
END;
$$;

-- 9. award_tender_bid (org-scoped, rejects Draft/Withdrawn, uses bid_identity_mappings)
CREATE OR REPLACE FUNCTION public.award_tender_bid(p_bid_id uuid, p_justification text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_bid public.bids%ROWTYPE;
  v_map public.bid_identity_mappings%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
  v_po_id uuid;
  v_po_code text;
  v_delivery_date date;
  v_item jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'approver') THEN
    RAISE EXCEPTION 'Forbidden: Only Administrators or Approvers can award contracts.' USING ERRCODE = '42501';
  END IF;

  IF p_justification IS NULL OR length(trim(p_justification)) < 5 THEN
    RAISE EXCEPTION 'Award justification is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_bid FROM public.bids WHERE id = p_bid_id AND organization_id = v_profile.organization_id;
  IF v_bid.id IS NULL THEN
    RAISE EXCEPTION 'Bid not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_bid.status IN ('Draft', 'Withdrawn') THEN
    RAISE EXCEPTION 'Cannot award a Draft or Withdrawn bid.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_map FROM public.bid_identity_mappings WHERE bid_id = v_bid.id;
  SELECT * INTO v_tender FROM public.tenders WHERE id = v_bid.tender_id AND organization_id = v_profile.organization_id;

  IF v_tender.status = 'Awarded' THEN
    RAISE EXCEPTION 'Tender % has already been awarded.', v_tender.code USING ERRCODE = '22023';
  END IF;

  IF NOT v_bid.identity_revealed THEN
    PERFORM public.reveal_bidder_identity(
      v_tender.id,
      v_bid.bidder_token,
      'Formal Contract Award Disclosure: ' || trim(p_justification)
    );
  END IF;

  UPDATE public.bids SET status = 'Awarded' WHERE id = v_bid.id;
  UPDATE public.bids
  SET status = 'Unsuccessful'
  WHERE tender_id = v_tender.id AND id <> v_bid.id AND status NOT IN ('Draft', 'Withdrawn');

  UPDATE public.tenders
  SET status = 'Awarded', awarded_bid_id = v_bid.id
  WHERE id = v_tender.id;

  v_delivery_date := current_date + GREATEST(v_bid.delivery_days, 1);

  INSERT INTO public.purchase_orders (
    organization_id, requisition_id, tender_id, bid_id, supplier_id, supplier_name,
    department, order_date, delivery_date, delivery_location,
    total_amount, payment_status, order_status, tracking_number, notes, timeline, created_by
  ) VALUES (
    v_profile.organization_id,
    v_tender.requisition_id,
    v_tender.id,
    v_bid.id,
    v_map.supplier_id,
    v_map.vendor_company_snapshot,
    v_tender.department,
    current_date,
    v_delivery_date,
    COALESCE(v_tender.delivery_location, 'Dhaka Corporate HQ'),
    v_bid.total_amount,
    'Unpaid',
    'Issued',
    'EXP-TRK-' || lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'),
    trim(p_justification),
    jsonb_build_array(
      jsonb_build_object('status', 'Awarded from ' || v_tender.code, 'date', to_char(now(), 'YYYY-MM-DD HH24:MI'), 'completed', true),
      jsonb_build_object('status', 'PO Issued to Vendor', 'date', to_char(now(), 'YYYY-MM-DD HH24:MI'), 'completed', true),
      jsonb_build_object('status', 'In Production / Processing', 'date', 'Pending', 'completed', false),
      jsonb_build_object('status', 'Delivered & Verified', 'date', 'Est. ' || to_char(v_delivery_date, 'YYYY-MM-DD'), 'completed', false)
    ),
    v_profile.id
  )
  RETURNING id, code INTO v_po_id, v_po_code;

  IF jsonb_array_length(v_bid.items_proposed) > 0 THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_bid.items_proposed)
    LOOP
      INSERT INTO public.purchase_order_items (
        purchase_order_id, name, description, quantity, unit, unit_price
      ) VALUES (
        v_po_id,
        COALESCE(v_item->>'name', v_tender.title),
        COALESCE(v_item->>'specs', ''),
        COALESCE((v_item->>'quantity')::numeric, v_tender.quantity),
        v_tender.unit,
        COALESCE((v_item->>'unitPrice')::numeric, v_bid.unit_price)
      );
    END LOOP;
  ELSE
    INSERT INTO public.purchase_order_items (purchase_order_id, name, quantity, unit, unit_price)
    VALUES (v_po_id, v_tender.title, v_tender.quantity, v_tender.unit, v_bid.unit_price);
  END IF;

  UPDATE public.suppliers
  SET total_orders = total_orders + 1, total_spend = total_spend + v_bid.total_amount
  WHERE id = v_map.supplier_id;

  INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_profile.organization_id,
    ARRAY['admin', 'procurement_officer', 'approver'],
    'Purchase Orders',
    'Contract Awarded & ' || v_po_code || ' Generated',
    v_tender.code || ' awarded to ' || v_map.vendor_company_snapshot || ' for BDT ' || to_char(v_bid.total_amount, 'FM999,999,999') || '.',
    '/purchase-orders',
    'high'
  );

  IF v_map.submitted_by_id IS NOT NULL THEN
    INSERT INTO public.notifications (organization_id, recipient_id, target_roles, category, title, message, link, priority)
    VALUES (
      v_profile.organization_id,
      v_map.submitted_by_id,
      ARRAY['vendor'],
      'Vendor',
      'Congratulations! Bid ' || v_bid.code || ' Awarded',
      'Your bid for ' || v_tender.code || ' was awarded. Purchase Order ' || v_po_code || ' has been issued.',
      '/vendor/my-bids',
      'high'
    );
  END IF;

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'purchase_order', v_po_id, v_po_code,
    'Awarded ' || v_tender.code || ' & Issued ' || v_po_code || ' to ' || v_map.vendor_company_snapshot,
    v_profile.id, v_profile.full_name, v_tender.department, v_bid.total_amount, 'Issued'
  );

  RETURN jsonb_build_object(
    'success', true,
    'po_id', v_po_id,
    'po_code', v_po_code,
    'supplier_name', v_map.vendor_company_snapshot,
    'tender_code', v_tender.code
  );
END;
$$;

-- 10. send_bid_clarification & respond_bid_clarification (org-scoped)
CREATE OR REPLACE FUNCTION public.send_bid_clarification(p_bid_id uuid, p_message text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_bid public.bids%ROWTYPE;
  v_tender public.tenders%ROWTYPE;
  v_clar_id uuid;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT public.is_internal_user() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_bid FROM public.bids WHERE id = p_bid_id AND organization_id = v_profile.organization_id;
  IF v_bid.id IS NULL THEN
    RAISE EXCEPTION 'Bid not found in your organization.' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_tender FROM public.tenders WHERE id = v_bid.tender_id;

  INSERT INTO public.bid_clarifications (organization_id, tender_id, bid_id, sender_id, sender_name, sender_role, message)
  VALUES (v_profile.organization_id, v_bid.tender_id, v_bid.id, v_profile.id, v_profile.full_name, v_profile.role, trim(p_message))
  RETURNING id INTO v_clar_id;

  IF v_bid.submitted_by_id IS NOT NULL THEN
    INSERT INTO public.notifications (organization_id, recipient_id, target_roles, category, title, message, link, priority)
    VALUES (
      v_profile.organization_id,
      v_bid.submitted_by_id,
      ARRAY['vendor'],
      'Vendor',
      'Clarification Requested on ' || v_bid.code,
      'Evaluation committee requested clarification on ' || v_tender.code || ': ' || left(trim(p_message), 120),
      '/vendor/my-bids',
      'high'
    );
  END IF;

  RETURN v_clar_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_bid_clarification(p_clarification_id uuid, p_response text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_clar public.bid_clarifications%ROWTYPE;
  v_bid public.bids%ROWTYPE;
  v_org_id uuid;
BEGIN
  IF public.get_my_role() <> 'vendor' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  v_org_id := public.get_my_org_id();

  SELECT * INTO v_clar FROM public.bid_clarifications WHERE id = p_clarification_id AND organization_id = v_org_id;
  SELECT * INTO v_bid FROM public.bids WHERE id = v_clar.bid_id AND supplier_id = public.get_my_supplier_id() AND organization_id = v_org_id;
  IF v_bid.id IS NULL THEN
    RAISE EXCEPTION 'Forbidden: Clarification does not belong to your organization.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.bid_clarifications
  SET response = trim(p_response), responded_at = now()
  WHERE id = p_clarification_id;

  INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_org_id,
    ARRAY['admin', 'procurement_officer', 'approver'],
    'Tenders',
    'Clarification Response from ' || v_bid.bidder_token,
    v_bid.bidder_token || ' responded to a clarification request.',
    '/tenders/' || v_bid.tender_id::text || '/evaluation',
    'medium'
  );

  RETURN true;
END;
$$;

-- 11. submit_requisition_with_approval (org-scoped + dynamic real approver/admin lookup — ZERO hardcoded demo names!)
CREATE OR REPLACE FUNCTION public.submit_requisition_with_approval(
  p_requisition_id uuid,
  p_title text,
  p_department text,
  p_required_date date,
  p_priority text,
  p_justification text,
  p_preferred_supplier_id uuid,
  p_preferred_supplier_name text,
  p_delivery_location text,
  p_tax_rate numeric,
  p_status text,
  p_items jsonb,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_org public.organizations%ROWTYPE;
  v_req_id uuid;
  v_req_code text;
  v_app_id uuid;
  v_subtotal numeric(14,2) := 0;
  v_tax numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_item jsonb;
  v_idx integer := 0;
  v_target_status text;
  v_approver_name text;
  v_exec_name text;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'procurement_officer') THEN
    RAISE EXCEPTION 'Forbidden: Only Administrators and Procurement Officers can create or edit requisitions.'
      USING ERRCODE = '42501';
  END IF;

  IF p_title IS NULL OR length(trim(p_title)) < 2 THEN
    RAISE EXCEPTION 'Requisition title is required.' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one line item is required.' USING ERRCODE = '22023';
  END IF;

  v_target_status := CASE WHEN p_status = 'Draft' THEN 'Draft' ELSE 'Pending' END;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    IF COALESCE((v_item->>'quantity')::numeric, 0) <= 0 OR COALESCE((v_item->>'unit_price')::numeric, -1) < 0 THEN
      RAISE EXCEPTION 'Invalid item quantity or unit price.' USING ERRCODE = '22023';
    END IF;
    v_subtotal := v_subtotal + ((v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric);
  END LOOP;

  v_tax := round(v_subtotal * COALESCE(p_tax_rate, 7.5) / 100.0, 2);
  v_total := round(v_subtotal + v_tax, 2);

  SELECT * INTO v_org FROM public.organizations WHERE id = v_profile.organization_id;

  -- Dynamic real assignee lookup within organization
  SELECT full_name INTO v_approver_name
  FROM public.profiles
  WHERE organization_id = v_profile.organization_id AND role = 'approver'
  ORDER BY created_at ASC LIMIT 1;
  v_approver_name := COALESCE(v_approver_name, 'Assigned Approver');

  SELECT full_name INTO v_exec_name
  FROM public.profiles
  WHERE organization_id = v_profile.organization_id AND role = 'admin'
  ORDER BY created_at ASC LIMIT 1;
  v_exec_name := COALESCE(v_exec_name, 'Organization Administrator');

  IF p_requisition_id IS NULL THEN
    INSERT INTO public.requisitions (
      organization_id, title, department, requested_by_id, requested_by_name, required_date,
      priority, status, justification, preferred_supplier_id, preferred_supplier_name,
      delivery_location, tax_rate, subtotal_amount, tax_amount, estimated_amount, attachments
    ) VALUES (
      v_profile.organization_id, trim(p_title), p_department, v_profile.id, v_profile.full_name, p_required_date,
      p_priority, v_target_status, COALESCE(trim(p_justification), ''), p_preferred_supplier_id,
      p_preferred_supplier_name, p_delivery_location, COALESCE(p_tax_rate, 7.5),
      v_subtotal, v_tax, v_total, COALESCE(p_attachments, '[]'::jsonb)
    )
    RETURNING id, code INTO v_req_id, v_req_code;
  ELSE
    UPDATE public.requisitions
    SET
      title = trim(p_title),
      department = p_department,
      required_date = p_required_date,
      priority = p_priority,
      status = v_target_status,
      justification = COALESCE(trim(p_justification), ''),
      preferred_supplier_id = p_preferred_supplier_id,
      preferred_supplier_name = p_preferred_supplier_name,
      delivery_location = p_delivery_location,
      tax_rate = COALESCE(p_tax_rate, 7.5),
      subtotal_amount = v_subtotal,
      tax_amount = v_tax,
      estimated_amount = v_total,
      attachments = COALESCE(p_attachments, '[]'::jsonb)
    WHERE id = p_requisition_id AND organization_id = v_profile.organization_id
    RETURNING id, code INTO v_req_id, v_req_code;

    IF v_req_id IS NULL THEN
      RAISE EXCEPTION 'Requisition not found in your organization.' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.requisition_items SET is_active = false WHERE requisition_id = v_req_id AND is_active = true;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_idx := v_idx + 1;
    INSERT INTO public.requisition_items (
      requisition_id, name, description, quantity, unit, unit_price, sort_order, is_active
    ) VALUES (
      v_req_id,
      trim(v_item->>'name'),
      COALESCE(trim(v_item->>'description'), ''),
      (v_item->>'quantity')::numeric,
      COALESCE(NULLIF(trim(v_item->>'unit'), ''), 'Units'),
      (v_item->>'unit_price')::numeric,
      v_idx,
      true
    );
  END LOOP;

  INSERT INTO public.requisition_history (requisition_id, step, actor_id, actor_name, status, note)
  VALUES (
    v_req_id,
    CASE WHEN v_target_status = 'Draft' THEN 'Draft Saved' ELSE 'Requisition Submitted for Approval' END,
    v_profile.id,
    v_profile.full_name,
    'completed',
    CASE WHEN p_requisition_id IS NOT NULL THEN 'Updated & resubmitted' ELSE NULL END
  );

  IF v_target_status = 'Pending' THEN
    SELECT id INTO v_app_id FROM public.approvals WHERE requisition_id = v_req_id LIMIT 1;

    IF v_app_id IS NULL THEN
      INSERT INTO public.approvals (
        organization_id, requisition_id, description, requested_by_id, requested_by_name,
        department, amount, priority, status, justification, attachments
      ) VALUES (
        v_profile.organization_id, v_req_id, trim(p_title), v_profile.id, v_profile.full_name,
        p_department, v_total, p_priority, 'Pending',
        COALESCE(trim(p_justification), ''), COALESCE(p_attachments, '[]'::jsonb)
      )
      RETURNING id INTO v_app_id;

      INSERT INTO public.approval_steps (approval_id, step_order, role_title, assignee_name, actor_id, status, comment, acted_at)
      VALUES (v_app_id, 1, 'Requester Certification', v_profile.full_name, v_profile.id, 'Approved', 'Submitted within departmental scope.', now());

      INSERT INTO public.approval_steps (approval_id, step_order, role_title, assignee_name, status)
      VALUES (v_app_id, 2, 'Evaluation Committee / Approver', v_approver_name, 'Pending');

      IF v_total > COALESCE(v_org.dofp_lead_limit, 500000) THEN
        INSERT INTO public.approval_steps (approval_id, step_order, role_title, assignee_name, status)
        VALUES (v_app_id, 3, 'Executive Sign-off (DOFP Tier 2)', v_exec_name, 'Pending');
      END IF;
    ELSE
      UPDATE public.approvals
      SET description = trim(p_title), amount = v_total, priority = p_priority,
          status = 'Pending', justification = COALESCE(trim(p_justification), ''),
          attachments = COALESCE(p_attachments, '[]'::jsonb)
      WHERE id = v_app_id;

      UPDATE public.approval_steps
      SET status = 'Pending', comment = 'Resubmitted by requester for re-review', acted_at = NULL
      WHERE approval_id = v_app_id AND status = 'Changes Requested';
    END IF;

    INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
    VALUES (
      v_profile.organization_id,
      ARRAY['admin', 'approver'],
      'Approvals',
      'Requisition ' || v_req_code || ' Awaiting Approval',
      trim(p_title) || ' (' || p_department || ') — BDT ' || to_char(v_total, 'FM999,999,999') || ' submitted by ' || v_profile.full_name || '.',
      '/approvals',
      CASE WHEN p_priority IN ('High', 'Critical') THEN 'high' ELSE 'medium' END
    );
  END IF;

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'requisition', v_req_id, v_req_code,
    v_req_code || ': ' || trim(p_title),
    v_profile.id, v_profile.full_name, p_department, v_total, v_target_status
  );

  RETURN jsonb_build_object('id', v_req_id, 'code', v_req_code, 'estimated_amount', v_total, 'status', v_target_status);
END;
$$;

-- 12. cancel_requisition (atomically closes linked pending approval & logs history)
CREATE OR REPLACE FUNCTION public.cancel_requisition(p_requisition_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_req public.requisitions%ROWTYPE;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'procurement_officer') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.requisitions
  WHERE id = p_requisition_id AND organization_id = v_profile.organization_id;
  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Requisition not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_req.status NOT IN ('Draft', 'Pending', 'Changes Requested') THEN
    RAISE EXCEPTION 'Only Draft, Pending, or Changes Requested requisitions can be cancelled.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.requisitions SET status = 'Cancelled' WHERE id = v_req.id;
  UPDATE public.approvals SET status = 'Rejected' WHERE requisition_id = v_req.id AND status IN ('Pending', 'Changes Requested');

  INSERT INTO public.requisition_history (requisition_id, step, actor_id, actor_name, status, note)
  VALUES (v_req.id, 'Requisition Cancelled', v_profile.id, v_profile.full_name, 'rejected', 'Cancelled prior to final approval');

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (v_profile.organization_id, 'requisition', v_req.id, v_req.code, v_req.code || ' cancelled', v_profile.id, v_profile.full_name, v_req.department, v_req.estimated_amount, 'Cancelled');

  RETURN true;
END;
$$;

-- 13. process_approval_decision (org-scoped)
CREATE OR REPLACE FUNCTION public.process_approval_decision(p_approval_id uuid, p_decision text, p_comment text DEFAULT ''::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_app public.approvals%ROWTYPE;
  v_next_step public.approval_steps%ROWTYPE;
  v_remaining_pending integer;
  v_final_app_status text;
  v_final_req_status text;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'approver') THEN
    RAISE EXCEPTION 'Forbidden: Only Approvers and Administrators can authorize requests.' USING ERRCODE = '42501';
  END IF;

  IF p_decision NOT IN ('Approved', 'Rejected', 'Changes Requested') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_app FROM public.approvals WHERE id = p_approval_id AND organization_id = v_profile.organization_id;
  IF v_app.id IS NULL THEN
    RAISE EXCEPTION 'Approval request not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_app.status IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'This request has already been finalized (%).', v_app.status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_next_step
  FROM public.approval_steps
  WHERE approval_id = p_approval_id AND status IN ('Pending', 'Changes Requested')
  ORDER BY step_order ASC
  LIMIT 1;

  IF v_next_step.id IS NOT NULL THEN
    UPDATE public.approval_steps
    SET
      status = p_decision,
      actor_id = v_profile.id,
      assignee_name = v_profile.full_name,
      comment = COALESCE(NULLIF(trim(p_comment), ''), p_decision || ' by ' || v_profile.full_name),
      acted_at = now()
    WHERE id = v_next_step.id;
  END IF;

  IF p_decision = 'Approved' THEN
    IF v_profile.role = 'admin' THEN
      UPDATE public.approval_steps
      SET status = 'Approved', actor_id = v_profile.id, acted_at = now(),
          comment = COALESCE(NULLIF(trim(p_comment), ''), 'Final Executive Approval by ' || v_profile.full_name)
      WHERE approval_id = p_approval_id AND status = 'Pending';
    END IF;

    SELECT count(*) INTO v_remaining_pending
    FROM public.approval_steps
    WHERE approval_id = p_approval_id AND status = 'Pending';

    IF v_remaining_pending = 0 THEN
      v_final_app_status := 'Approved';
      v_final_req_status := 'Approved';
    ELSE
      v_final_app_status := 'Pending';
      v_final_req_status := 'Under Review';
    END IF;
  ELSIF p_decision = 'Rejected' THEN
    v_final_app_status := 'Rejected';
    v_final_req_status := 'Rejected';
  ELSE
    v_final_app_status := 'Changes Requested';
    v_final_req_status := 'Changes Requested';
  END IF;

  UPDATE public.approvals SET status = v_final_app_status WHERE id = p_approval_id;
  UPDATE public.requisitions SET status = v_final_req_status WHERE id = v_app.requisition_id;

  INSERT INTO public.requisition_history (requisition_id, step, actor_id, actor_name, status, note)
  VALUES (
    v_app.requisition_id,
    CASE
      WHEN p_decision = 'Approved' AND v_final_app_status = 'Pending' THEN 'Tier 1 Approved — Escalated to Executive Sign-off'
      WHEN p_decision = 'Approved' THEN 'Final Approval Granted'
      WHEN p_decision = 'Rejected' THEN 'Requisition Rejected'
      ELSE 'Changes Requested by Approver'
    END,
    v_profile.id,
    v_profile.full_name,
    CASE WHEN p_decision = 'Rejected' THEN 'rejected' WHEN p_decision = 'Changes Requested' THEN 'current' ELSE 'completed' END,
    NULLIF(trim(p_comment), '')
  );

  INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_profile.organization_id,
    ARRAY['admin', 'procurement_officer'],
    'Approvals',
    v_app.code || ' ' || p_decision,
    v_profile.full_name || ' marked ' || v_app.description || ' as ' || v_final_app_status || '.',
    '/requisitions',
    CASE WHEN p_decision = 'Rejected' THEN 'high' ELSE 'normal' END
  );

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'approval', v_app.id, v_app.code,
    v_app.code || ' (' || v_app.description || ') — ' || v_final_app_status,
    v_profile.id, v_profile.full_name, v_app.department, v_app.amount, v_final_app_status
  );

  RETURN jsonb_build_object(
    'success', true,
    'approval_status', v_final_app_status,
    'requisition_status', v_final_req_status
  );
END;
$$;

-- 14. create_purchase_order & update_purchase_order_status (org-scoped)
CREATE OR REPLACE FUNCTION public.create_purchase_order(
  p_supplier_id uuid,
  p_department text,
  p_delivery_date date,
  p_delivery_location text,
  p_requisition_id uuid DEFAULT NULL::uuid,
  p_notes text DEFAULT ''::text,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_supplier public.suppliers%ROWTYPE;
  v_po_id uuid;
  v_po_code text;
  v_total numeric(14,2) := 0;
  v_item jsonb;
  v_idx integer := 0;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'procurement_officer') THEN
    RAISE EXCEPTION 'Forbidden: Only Administrators and Procurement Officers can issue Purchase Orders.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_supplier FROM public.suppliers WHERE id = p_supplier_id AND organization_id = v_profile.organization_id;
  IF v_supplier.id IS NULL THEN
    RAISE EXCEPTION 'Supplier not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one PO line item is required.' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_total := v_total + ((v_item->>'quantity')::numeric * (v_item->>'unit_price')::numeric);
  END LOOP;

  INSERT INTO public.purchase_orders (
    organization_id, requisition_id, supplier_id, supplier_name, department, order_date,
    delivery_date, delivery_location, total_amount, payment_status,
    order_status, tracking_number, notes, timeline, created_by
  ) VALUES (
    v_profile.organization_id,
    p_requisition_id,
    v_supplier.id,
    v_supplier.name,
    p_department,
    current_date,
    p_delivery_date,
    COALESCE(NULLIF(trim(p_delivery_location), ''), 'Dhaka Corporate Hub'),
    round(v_total, 2),
    'Unpaid',
    'Issued',
    'EXP-TRK-' || lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'),
    COALESCE(trim(p_notes), ''),
    jsonb_build_array(
      jsonb_build_object('status', 'Draft Created', 'date', to_char(now(), 'YYYY-MM-DD HH24:MI'), 'completed', true),
      jsonb_build_object('status', 'Approved & Issued', 'date', to_char(now(), 'YYYY-MM-DD HH24:MI'), 'completed', true),
      jsonb_build_object('status', 'In Production / Processing', 'date', 'Pending', 'completed', false),
      jsonb_build_object('status', 'Delivered & Verified', 'date', COALESCE('Est. ' || to_char(p_delivery_date, 'YYYY-MM-DD'), 'TBD'), 'completed', false)
    ),
    v_profile.id
  )
  RETURNING id, code INTO v_po_id, v_po_code;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_idx := v_idx + 1;
    INSERT INTO public.purchase_order_items (
      purchase_order_id, name, description, quantity, unit, unit_price, sort_order
    ) VALUES (
      v_po_id,
      trim(v_item->>'name'),
      COALESCE(trim(v_item->>'description'), ''),
      (v_item->>'quantity')::numeric,
      COALESCE(NULLIF(trim(v_item->>'unit'), ''), 'Units'),
      (v_item->>'unit_price')::numeric,
      v_idx
    );
  END LOOP;

  UPDATE public.suppliers
  SET total_orders = total_orders + 1, total_spend = total_spend + round(v_total, 2)
  WHERE id = v_supplier.id;

  IF p_requisition_id IS NOT NULL THEN
    UPDATE public.requisitions SET status = 'Completed' WHERE id = p_requisition_id AND organization_id = v_profile.organization_id;
  END IF;

  INSERT INTO public.notifications (organization_id, target_roles, category, title, message, link, priority)
  VALUES (
    v_profile.organization_id,
    ARRAY['admin', 'procurement_officer'],
    'Purchase Orders',
    'Purchase Order ' || v_po_code || ' Issued',
    'PO issued to ' || v_supplier.name || ' for BDT ' || to_char(v_total, 'FM999,999,999') || '.',
    '/purchase-orders',
    'normal'
  );

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'purchase_order', v_po_id, v_po_code,
    v_po_code || ' issued to ' || v_supplier.name,
    v_profile.id, v_profile.full_name, p_department, round(v_total, 2), 'Issued'
  );

  RETURN jsonb_build_object('id', v_po_id, 'code', v_po_code, 'total_amount', round(v_total, 2));
END;
$$;

CREATE OR REPLACE FUNCTION public.update_purchase_order_status(
  p_po_id uuid,
  p_order_status text,
  p_payment_status text DEFAULT NULL::text,
  p_note text DEFAULT ''::text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_po public.purchase_orders%ROWTYPE;
  v_new_timeline jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.role NOT IN ('admin', 'procurement_officer') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_po_id AND organization_id = v_profile.organization_id;
  IF v_po.id IS NULL THEN
    RAISE EXCEPTION 'Purchase order not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  v_new_timeline := COALESCE(v_po.timeline, '[]'::jsonb) || jsonb_build_array(
    jsonb_build_object(
      'status', COALESCE(p_order_status, v_po.order_status) || CASE WHEN NULLIF(trim(p_note), '') IS NOT NULL THEN ' — ' || trim(p_note) ELSE '' END,
      'date', to_char(now(), 'YYYY-MM-DD HH24:MI'),
      'completed', true
    )
  );

  UPDATE public.purchase_orders
  SET
    order_status = COALESCE(p_order_status, order_status),
    payment_status = COALESCE(p_payment_status, payment_status),
    timeline = v_new_timeline
  WHERE id = p_po_id;

  INSERT INTO public.activities (organization_id, entity_type, entity_id, entity_code, title, actor_id, actor_name, department, amount, status)
  VALUES (
    v_profile.organization_id,
    'purchase_order', v_po.id, v_po.code,
    v_po.code || ' updated to ' || COALESCE(p_order_status, v_po.order_status),
    v_profile.id, v_profile.full_name, v_po.department, v_po.total_amount, COALESCE(p_order_status, v_po.order_status)
  );

  RETURN true;
END;
$$;

-- 15. admin_update_user_role (org-scoped, validates role allowlist, prevents demoting last admin)
CREATE OR REPLACE FUNCTION public.admin_update_user_role(
  p_user_id uuid,
  p_role text,
  p_supplier_id uuid DEFAULT NULL::uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller public.profiles%ROWTYPE;
  v_target public.profiles%ROWTYPE;
  v_admin_count integer;
  v_label text;
BEGIN
  SELECT * INTO v_caller FROM public.profiles WHERE id = auth.uid();
  IF v_caller.role <> 'admin' THEN
    RAISE EXCEPTION 'Forbidden: Only Organization Administrators can manage user roles.' USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('admin', 'procurement_officer', 'approver', 'vendor') THEN
    RAISE EXCEPTION 'Invalid role specified: %', p_role USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id AND organization_id = v_caller.organization_id;
  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'Target user not found in your organization.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.role = 'admin' AND p_role <> 'admin' THEN
    SELECT count(*) INTO v_admin_count
    FROM public.profiles
    WHERE organization_id = v_caller.organization_id AND role = 'admin';
    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last remaining Administrator in the organization.' USING ERRCODE = '22023';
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

-- 16. Lock down function execution permissions (authenticated only, revoke PUBLIC & anon)
REVOKE ALL ON FUNCTION public.get_my_org_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.default_org_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_vendor_bid_draft(uuid, numeric, integer, text, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_requisition(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prevent_audited_tender_delete() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prevent_po_linked_requisition_delete() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_my_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.default_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_vendor_bid_draft(uuid, numeric, integer, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_requisition(uuid) TO authenticated;
