-- Surgical cleanup for the single interrupted E2E run (timestamp 1796566790199)
-- Strictly targets ONLY the verified test-only records created during that aborted run.
-- STRICTLY PRESERVES:
--   * admin@procura.com (fa7c9b95-b416-4fe3-85a5-391a6ad8af42)
--   * t@c.c (213678f4-6d6e-436f-b8bc-6ffea4f471ba) + SUP-113 (fb3c2ba1-9504-411c-a776-bebce776bac1)
--   * sabbirislam7088@gmail.com (a07606ad-0cc5-4d9e-80b6-58632c3373b1) + SUP-117 (cfa6674d-dd76-4309-a600-eba1bca91a75)

BEGIN;

-- 1. Remove the test requisition & its activity log
DELETE FROM public.activities
WHERE id = 'b90b2fb5-7b74-4462-89dc-8ee23b347c23'
  AND title LIKE '%1796566790199%';

DELETE FROM public.requisitions
WHERE id = '9a4d40cb-4b77-4eec-a622-f941b20fce53'
  AND title = 'E2E History Guard Req 1796566790199';

-- 2. Remove the 5 test-only auth users (cascades public.profiles via FK)
DELETE FROM auth.users
WHERE id IN (
  '28a25a76-0683-42b2-a378-530868525ac9',
  '7200e7d7-c233-45a6-b540-44af38b1b57a',
  '424634ea-3d77-4512-89c4-5a93cc28f28f',
  'e936af8a-c492-400c-8f43-03b607f6cf5b',
  'e9184804-574b-4b39-a25e-0b716b8ff69b'
)
AND email LIKE 'e2e.um.%.1796566790199@procura-test.local';

-- 3. Remove the unlinked test-only supplier SUP-118
DELETE FROM public.suppliers
WHERE id = 'c39007b6-9e5c-46e0-8088-42e7903c69a3'
  AND name = 'E2E UserMgmt Supplies 1796566790199';

-- 4. Optional: remove leftover legacy TND-2026-101 E2E disclosure notification if still present
DELETE FROM public.notifications
WHERE id = '859a3118-6a61-4e0f-a99e-ec8dbdda51a7'
  AND message LIKE '%TND-2026-101%';

COMMIT;
