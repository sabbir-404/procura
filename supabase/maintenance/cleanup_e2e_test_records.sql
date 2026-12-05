-- Surgical cleanup of the 4 confirmed automated E2E test-only records.
-- STRICTLY PRESERVES:
--   * Organization: Procura Enterprise (83b5a35c-f85c-4b45-8ad5-96c01b566ee5)
--   * All genuine user accounts & linked suppliers:
--       - admin@procura.com (fa7c9b95-b416-4fe3-85a5-391a6ad8af42)
--       - t@c.c (213678f4-6d6e-436f-b8bc-6ffea4f471ba) + SUP-113 (fb3c2ba1-9504-411c-a776-bebce776bac1)
--       - sabbirislam7088@gmail.com (a07606ad-0cc5-4d9e-80b6-58632c3373b1) + SUP-117 (cfa6674d-dd76-4309-a600-eba1bca91a75)
--   * All RLS policies and triggers (including trg_prevent_audited_tender_delete) remain enabled and unmodified.

BEGIN;

-- 1. Remove the 2 test-only identity disclosure audit logs for E2E test tender TND-2026-101
DELETE FROM public.identity_audit_logs
WHERE tender_id = 'a8777d54-0720-4363-a2d0-aab421c319a4'
  AND id IN (
    '771a70af-2f82-4c1f-bba5-8fe2e4d81556',
    'd20730bd-1b83-43be-ae7c-4cdffc9d8221'
  );

-- 2. Move E2E test tender TND-2026-101 out of Awarded status and remove it
--    (cascades its 2 test bids, 2 bid_identity_mappings, and 1 bid_clarification)
UPDATE public.tenders
SET status = 'Closed', awarded_bid_id = NULL
WHERE id = 'a8777d54-0720-4363-a2d0-aab421c319a4'
  AND title LIKE 'E2E_%';

DELETE FROM public.tenders
WHERE id = 'a8777d54-0720-4363-a2d0-aab421c319a4'
  AND title LIKE 'E2E_%';

-- 3. Remove the 2 unlinked E2E test-only suppliers (SUP-114 & SUP-115)
DELETE FROM public.suppliers
WHERE id IN (
  'a05149e8-84d0-488b-a3b2-fcd6d31ca0d0',
  '3a748692-0313-4a0f-8669-45ca14f53856'
)
AND name LIKE 'E2E_%';

-- 4. Remove the empty E2E isolation test organization (Org B)
DELETE FROM public.organizations
WHERE id = '7d70227d-9341-4a0a-b782-f2b23e5b13dd'
  AND name = 'E2E Isolation Test Org B';

COMMIT;
