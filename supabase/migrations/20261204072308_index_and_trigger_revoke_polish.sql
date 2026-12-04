CREATE INDEX IF NOT EXISTS idx_bid_identity_mappings_submitted_by
  ON public.bid_identity_mappings(submitted_by_id);

REVOKE EXECUTE ON FUNCTION public.prevent_audited_tender_delete() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_po_linked_requisition_delete() FROM authenticated;
