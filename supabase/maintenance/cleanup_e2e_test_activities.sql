-- Surgical cleanup of the 5 test-generated activity records from E2E run 1796571388950
-- (plus 1 optional legacy test activity row from TND-2026-101 / AUD-1011).
-- Preserves all genuine user accounts, suppliers, and procurement audit history.

BEGIN;

DELETE FROM public.activities
WHERE id IN (
  '96aa7c9e-ffe2-4100-86e1-d268d9c23e2f',
  '767bc2f1-0e49-4f04-9245-681f14edb6fc',
  'bbf7b63a-c436-4a5e-8d19-9e29c3a67d99',
  '79b3c334-bca7-4049-9277-23b8204be2fc',
  '91a46f86-ac46-4578-bd0d-cdd0109a5f1f'
)
AND entity_code = 'USER-MGMT'
AND title LIKE '%1796571388950%';

-- Optional: remove legacy E2E disclosure activity row for already-deleted test tender TND-2026-101
DELETE FROM public.activities
WHERE id = '886797ca-6ab1-40ef-85cf-b7965daed405'
  AND entity_code = 'AUD-1011'
  AND title LIKE '%TND-2026-101%';

COMMIT;
