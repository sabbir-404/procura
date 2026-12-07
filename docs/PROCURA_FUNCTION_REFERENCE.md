# Procura — Complete Route, Service, RPC & Edge Function Reference

This document provides the complete technical reference for every active route, frontend service method, PostgreSQL RPC/helper function, and Supabase Edge Function action in Procura.

---

## 1. Application Routes & Page Permissions (`src/App.jsx`)

| Route | Component | Allowed Roles | Primary Actions & Controls |
|---|---|---|---|
| `/` | `Home` | Public | Platform overview, role/workflow highlights, Sign In, Vendor Registration |
| `/login` | `Login` | Public | Email/password authentication, password reset request |
| `/register` | `RegisterVendor` | Public | Self-service vendor & supplier onboarding (`register-vendor`), resend verification |
| `/dashboard` | `Dashboard` | `admin`, `procurement_officer`, `approver` | Live KPI summary cards, spend/status charts, live database insight cards, recent activity feed |
| `/requisitions` | `Requisitions` | `admin`, `procurement_officer`, `approver` | Search/filter requisitions, inspect line items & history, create/edit/cancel (`admin`, `procurement_officer`), delete (`admin`, blocked if PO-linked) |
| `/requisitions/create` | `CreateRequisition` | `admin`, `procurement_officer` | Multi-item requisition builder, VAT calculation, private document upload, Save Draft or Submit for Approval |
| `/requisitions/:id/edit` | `CreateRequisition` | `admin`, `procurement_officer` | Edit Draft or Changes Requested requisition and resubmit |
| `/tenders` | `Tenders` | `admin`, `procurement_officer`, `approver` | Search/filter tenders, create/publish/close (`admin`, `procurement_officer`), navigate to Anonymous Evaluation, delete un-audited tenders (`admin`) |
| `/tenders/:id/evaluation` | `AnonymousEvaluation` | `admin`, `procurement_officer`, `approver` | Blind bid comparison, download sealed attachments (redacted names), send clarifications (all internal), grade bids / disclose identity / award contract (`admin`, `approver`), view immutable `identity_audit_logs` |
| `/suppliers` | `Suppliers` | `admin`, `procurement_officer`, `approver` | Directory search/filter, view supplier profile & order-backed metrics, add/edit (`admin`, `procurement_officer`), delete (`admin`) |
| `/purchase-orders` | `PurchaseOrders` | All 4 roles (`vendor` sees own POs only) | Inspect PO details/items/timeline, issue standalone PO (`admin`, `procurement_officer`), update order/payment status (`admin`, `procurement_officer`), delete (`admin`) |
| `/approvals` | `Approvals` | `admin`, `approver` | Review pending requisitions, attachments & DOFP approval chain, Approve / Reject / Request Changes with comment |
| `/analytics` | `Analytics` | `admin`, `procurement_officer`, `approver` | Live spend by department/category, tender bid coverage, supplier order breakdown, PO status analytics |
| `/vendor/dashboard` | `VendorDashboard` | `vendor` | Vendor KPIs (open tenders, active bids, awarded contracts, PO value), quick actions, recent alerts |
| `/vendor/tenders` | `VendorTenders` | `vendor` | Browse published/closed tenders in organization, inspect specs & deadlines, launch Submit Bid |
| `/vendor/tenders/:id/submit-bid` | `SubmitBid` | `vendor` | Pricing & delivery entry, technical proposal, opaque sealed document upload, Save Draft or Submit Sealed Bid |
| `/vendor/my-bids` | `MyBids` | `vendor` | Track Draft/Submitted/Under Evaluation/Awarded/Unsuccessful/Withdrawn bids, withdraw eligible bids before deadline, reply to evaluation clarifications |
| `/notifications` | `Notifications` | All 4 roles | View role- and user-targeted alerts, filter unread, mark single or all read |
| `/help` | `HelpGuide` | All 4 roles | Interactive role-aware Help & Workflow Guide with authorized quick links, role tabs, restrictions, 8-step lifecycle, and anonymity explainer |
| `/settings` | `Settings` | All 4 roles | Profile & password management (all roles); Organization & DOFP Governance (`admin`); Full User Management directory & CRUD (`admin`) |
| `*` | `FallbackRedirect` | Any | Redirects unauthenticated → `/`, `vendor` → `/vendor/dashboard`, internal → `/dashboard` |

---

## 2. Frontend Service Layer (`src/services/`)

| Service File | Exported Methods | Backing Supabase Target |
|---|---|---|
| `activityService.js` | `getRecentActivities(limit = 20)` | `SELECT` on `activities` |
| `approvalService.js` | `getApprovals()`, `processDecision(approvalId, decision, comment)` | `SELECT` on `approvals` (+ `approval_steps`, `requisitions`), RPC `process_approval_decision` |
| `bidService.js` | `getMyVendorBids()`, `saveBidDraft(payload)`, `submitBid(payload)`, `withdrawBid(bidId)`, `getMyClarifications()`, `respondToClarification(clarificationId, responseText)` | RPCs `get_vendor_own_bids`, `save_vendor_bid_draft`, `submit_vendor_bid`, `withdraw_vendor_bid`, `respond_bid_clarification`; `SELECT` on `bid_clarifications` |
| `documentService.js` | `uploadFile(file, folderPath)`, `uploadAnonymousBidFile(file, organizationId, tenderId)`, `getSignedUrl(storagePath, expiresInSeconds = 300)`, `openDocument(doc)` | Storage bucket `procurement-documents` (`upload`, `createSignedUrl`) |
| `notificationService.js` | `getNotifications(userId)`, `markAsRead(notificationId, userId)`, `markAllAsRead(notificationIds, userId)` | `SELECT` on `notifications`, `SELECT`/`UPSERT` on `notification_reads` |
| `organizationService.js` | `getOrganization()`, `updateOrganization(id, updates)`, `listUsers(params)`, `createUser(payload)`, `createStaffAccount(payload)`, `updateUser(userId, updates)`, `updateUserRole(userId, role, extra)`, `updateUserStatus(userId, accountStatus)`, `getUserHistory(userId)`, `sendPasswordReset(userId)`, `deleteUserAccount(userId)` | `SELECT`/`UPDATE` on `organizations`; Edge Function `admin-users` (v7) |
| `purchaseOrderService.js` | `getPurchaseOrders()`, `createPO(payload)`, `updatePOStatus(poId, orderStatus, paymentStatus, note)`, `deletePO(poId)` | `SELECT`/`DELETE` on `purchase_orders`, RPCs `create_purchase_order`, `update_purchase_order_status` |
| `requisitionService.js` | `getRequisitions()`, `getRequisitionById(id)`, `saveRequisition(payload)`, `cancelRequisition(id)`, `deleteRequisition(id)` | `SELECT`/`DELETE` on `requisitions`, RPCs `submit_requisition_with_approval`, `cancel_requisition` |
| `supplierService.js` | `getSuppliers()`, `createSupplier(payload, currentUser)`, `updateSupplier(id, updates)`, `deleteSupplier(id)` | `SELECT`/`INSERT`/`UPDATE`/`DELETE` on `suppliers` |
| `tenderService.js` | `getTenders()`, `createTender(payload, currentUser)`, `updateTenderStatus(tenderId, status)`, `deleteTender(tenderId)`, `getEvaluationBids(tenderId)`, `saveBidEvaluation(bidId, updates)`, `revealBidderIdentity(tenderId, bidderToken, reason)`, `awardTenderBid(bidId, justification)`, `getAuditLogs(tenderId)`, `getClarifications(tenderId)`, `sendClarification(bidId, message)` | `SELECT`/`INSERT`/`UPDATE`/`DELETE` on `tenders`, `identity_audit_logs`, `bid_clarifications`; RPCs `get_tender_bid_counts`, `get_evaluation_bids`, `evaluate_bid`, `reveal_bidder_identity`, `award_tender_bid`, `send_bid_clarification` |

---

## 3. PostgreSQL RPC & Helper Function Reference

All RPC functions are `SECURITY DEFINER` with locked `search_path`, revoked from `PUBLIC` and `anon`, and granted only to `authenticated`.

### 3.1 Auth & RLS Helper Functions
| Function | Signature | Returns | Purpose |
|---|---|---|---|
| `get_my_org_id` | `()` | `uuid` | Returns `organization_id` of `auth.uid()` from `public.profiles`. |
| `default_org_id` | `()` | `uuid` | Returns caller's `organization_id`, falling back to the primary organization for table defaults. |
| `get_my_role` | `()` | `text` | Returns `role` of `auth.uid()` from `public.profiles`. |
| `get_my_supplier_id` | `()` | `uuid` | Returns `supplier_id` of `auth.uid()` from `public.profiles`. |
| `is_internal_user` | `()` | `boolean` | Returns `true` when `get_my_role() IN ('admin', 'procurement_officer', 'approver')`. |

### 3.2 Requisition & Approval RPCs
| Function | Allowed Callers | Parameters | Operations & Return Value | Key Errors |
|---|---|---|---|---|
| `submit_requisition_with_approval` | `admin`, `procurement_officer` | `p_requisition_id uuid`, `p_title text`, `p_department text`, `p_required_date date`, `p_priority text`, `p_justification text`, `p_preferred_supplier_id uuid`, `p_preferred_supplier_name text`, `p_delivery_location text`, `p_tax_rate numeric`, `p_status text`, `p_items jsonb`, `p_attachments jsonb DEFAULT '[]'` | Validates items (`qty > 0`, `unit_price >= 0`), computes subtotal/VAT/total, creates or updates `requisitions` & `requisition_items`, logs `requisition_history` & `activities`. When `p_status <> 'Draft'`, creates/resets `approvals` and dynamic `approval_steps` (adding Tier 2 Executive step if `total > organizations.dofp_lead_limit`) and notifies `admin`/`approver`. Returns `{ id, code, estimated_amount, status }`. | `42501` unauthorized role; `22023` invalid title/items; `P0002` requisition not in org |
| `cancel_requisition` | `admin`, `procurement_officer` | `p_requisition_id uuid` | Marks requisition `Cancelled`, closes pending linked approval as `Rejected`, appends `requisition_history` and `activities`. Returns `boolean`. | `42501` forbidden; `P0002` not found; `22023` status not in `Draft`/`Pending`/`Changes Requested` |
| `process_approval_decision` | `admin`, `approver` | `p_approval_id uuid`, `p_decision text`, `p_comment text DEFAULT ''` | Applies `Approved`, `Rejected`, or `Changes Requested` to the next pending `approval_steps` row (Admin approval can clear remaining pending steps as executive sign-off), updates `approvals` and `requisitions` status, logs `requisition_history`, `notifications`, and `activities`. Returns `{ success, approval_status, requisition_status }`. | `42501` forbidden; `22023` invalid decision or already finalized; `P0002` not found |

### 3.3 Tender, Anonymous Bidding & Evaluation RPCs
| Function | Allowed Callers | Parameters | Operations & Return Value | Key Errors |
|---|---|---|---|---|
| `get_tender_bid_counts` | Any authenticated user | `()` | Counts active org-scoped bids per tender (`status NOT IN ('Draft', 'Withdrawn')`). Returns `TABLE(tender_id uuid, bid_count bigint)`. | `42501` unauthenticated |
| `save_vendor_bid_draft` | `vendor` | `p_tender_id uuid`, `p_unit_price numeric`, `p_delivery_days integer`, `p_warranty text`, `p_payment_terms text`, `p_technical_proposal text`, `p_attachments jsonb DEFAULT '[]'` | Creates or updates a private `Draft` bid (hidden from evaluators) + `bid_identity_mappings` row. Checks org, `status = 'Published'`, UTC deadline, positive price/days, and no existing active bid. Returns `{ id, code, bidder_token, total_amount, status }`. | `42501` non-vendor; `P0002` tender not in org; `22023` closed/expired/invalid inputs; `23505` active bid already exists |
| `submit_vendor_bid` | `vendor` | `p_tender_id uuid`, `p_unit_price numeric`, `p_delivery_days integer`, `p_warranty text`, `p_payment_terms text`, `p_technical_proposal text`, `p_attachments jsonb DEFAULT '[]'` | Enforces org scoping, `status = 'Published'`, server-side UTC deadline, duplicate prevention. Promotes existing `Draft` or inserts new `Submitted` bid with random `BIDDER-XXXXXX` token + `bid_identity_mappings`, writes anonymized notifications & activity. Returns `{ id, code, bidder_token, total_amount, submission_date }`. | `42501` non-vendor; `P0002` tender not in org; `22023` deadline passed/closed/invalid; `23505` duplicate active bid |
| `withdraw_vendor_bid` | `vendor` | `p_bid_id uuid` | Marks vendor's own `Draft` or `Submitted` bid as `Withdrawn` while tender is still `Published` and before UTC deadline. Returns `boolean`. | `42501` non-vendor or not owner; `22023` evaluation started or tender closed |
| `get_vendor_own_bids` | `vendor` | `()` | Returns all bids belonging to caller's `supplier_id` & `organization_id` joined with tender metadata. Never returns `evaluation_score`, `score_breakdown`, or `evaluator_notes`. | `42501` non-vendor |
| `get_evaluation_bids` | `admin`, `procurement_officer`, `approver` | `p_tender_id uuid DEFAULT NULL` | Returns non-draft, non-withdrawn org bids ordered by `evaluation_score DESC, total_amount ASC`. Masks `supplier_id`, `vendor_company`, `submitted_by`, supplier ratings, and attachment display names (`Sealed_Document_N.ext`) while `identity_revealed = false`. | `42501` non-internal caller |
| `evaluate_bid` | `admin`, `approver` | `p_bid_id uuid`, `p_score numeric`, `p_technical_compliance text`, `p_notes text`, `p_score_breakdown jsonb DEFAULT NULL` | Validates `0 <= p_score <= 100`, rejects `Draft`/`Withdrawn`, saves score/compliance/notes/breakdown, moves bid to `Under Evaluation` and tender to `Under Evaluation` if `Published`, logs `activities`. Returns `boolean`. | `42501` forbidden; `22023` score out of range or Draft/Withdrawn; `P0002` not found |
| `send_bid_clarification` | `admin`, `procurement_officer`, `approver` | `p_bid_id uuid`, `p_message text` | Inserts clarification question on `bid_clarifications` and notifies submitting vendor without revealing vendor identity to evaluators. Returns clarification `uuid`. | `42501` non-internal; `P0002` bid not in org |
| `respond_bid_clarification` | `vendor` | `p_clarification_id uuid`, `p_response text` | Verifies clarification belongs to a bid owned by caller's `supplier_id` & org, saves `response` + `responded_at`, notifies internal roles using only `bidder_token`. Returns `boolean`. | `42501` non-vendor or not owner |
| `reveal_bidder_identity` | `admin`, `approver` | `p_tender_id uuid`, `p_bidder_token text`, `p_reason text` | Requires `length(trim(p_reason)) >= 10`. Sets `identity_revealed = true`, looks up `bid_identity_mappings`, inserts immutable `identity_audit_logs` row (`AUD-XXXX`), notifies `admin`/`approver`, logs `activities`. Idempotent if already revealed. Returns `{ success, bidder_token, vendor_company, audit_code }`. | `42501` forbidden; `22023` reason < 10 chars or Draft/Withdrawn; `P0002` token not found |
| `award_tender_bid` | `admin`, `approver` | `p_bid_id uuid`, `p_justification text` | Atomic contract award: requires `length >= 5`, auto-reveals winner if sealed, marks winning bid `Awarded` & competing active bids `Unsuccessful`, updates tender to `Awarded`, creates `purchase_orders` + `purchase_order_items`, updates `suppliers` totals, notifies internal staff & winning vendor, logs `activities`. Returns `{ success, po_id, po_code, supplier_name, tender_code }`. | `42501` forbidden; `22023` missing justification, Draft/Withdrawn, or tender already awarded; `P0002` not found |

### 3.4 Purchase Order & Admin Role RPCs
| Function | Allowed Callers | Parameters | Operations & Return Value | Key Errors |
|---|---|---|---|---|
| `create_purchase_order` | `admin`, `procurement_officer` | `p_supplier_id uuid`, `p_department text`, `p_delivery_date date`, `p_delivery_location text`, `p_requisition_id uuid DEFAULT NULL`, `p_notes text DEFAULT ''`, `p_items jsonb DEFAULT '[]'` | Validates supplier in org & items non-empty, inserts `purchase_orders` (`Issued`, `Unpaid`) & `purchase_order_items`, increments supplier totals, marks linked requisition `Completed` if provided, inserts notification & activity. Returns `{ id, code, total_amount }`. | `42501` forbidden; `P0002` supplier not in org; `22023` no items |
| `update_purchase_order_status` | `admin`, `procurement_officer` | `p_po_id uuid`, `p_order_status text`, `p_payment_status text DEFAULT NULL`, `p_note text DEFAULT ''` | Updates PO order/payment status, appends timestamped step to `timeline` JSONB, logs `activities`. Returns `boolean`. | `42501` forbidden; `P0002` PO not in org |
| `admin_update_user_role` | Active `admin` | `p_user_id uuid`, `p_role text`, `p_supplier_id uuid DEFAULT NULL` | Database-level role update helper enforcing valid role allowlist, org boundary, no self-demotion, and no demoting the last active Admin. Returns `boolean`. | `42501` non-admin/inactive; `22023` invalid role / self / last admin; `P0002` target not in org |

### 3.5 Database Trigger Functions
| Trigger Function | Attached Table & Timing | Behavior |
|---|---|---|
| `handle_new_user()` | `auth.users` `AFTER INSERT` | Creates `profiles` row strictly with `role = 'vendor'`; creates linked `suppliers` row unless `skip_auto_supplier = 'true'`. |
| `prevent_role_escalation()` | `public.profiles` `BEFORE UPDATE` | Blocks non-admins from changing `role`, `role_label`, `supplier_id`, `spend_authority`, `organization_id`, `organization_name`, or `account_status`. |
| `prevent_audited_tender_delete()` | `public.tenders` `BEFORE DELETE` | Blocks deletion if `status = 'Awarded'`, `identity_audit_logs` exist, or `purchase_orders` reference the tender (`SQLSTATE 23503`). |
| `prevent_po_linked_requisition_delete()` | `public.requisitions` `BEFORE DELETE` | Blocks deletion if `purchase_orders` reference the requisition (`SQLSTATE 23503`). |
| `set_updated_at()` | 8 mutable tables `BEFORE UPDATE` | Stamps `updated_at = now()`. |

---

## 4. Supabase Edge Function Reference

### 4.1 `admin-users` (Deployed v7, `verify_jwt: true`)
**Endpoint:** `POST /functions/v1/admin-users`  
**Authorization:** Valid Bearer JWT + caller `profiles.role === 'admin'` + `profiles.account_status === 'Active'` + valid `organization_id`. All operations are strictly scoped to `callerProfile.organization_id`.

| Action | Key Input Parameters | Server-Side Logic & Safeguards | Response |
|---|---|---|---|
| `list_users` | `role`, `status`, `search`, `sortDir`, `paginate`, `page`, `pageSize` | Fetches all org `profiles`, org `suppliers`, org metadata, and safe Auth metadata (`email_confirmed_at`, `banned_until`, `last_sign_in_at`). Computes effective `account_status`, live 8-key `summary` counts, and filtered/paged user rows. | `200 { users, totalFiltered, summary, organization, requireEmailVerification }` |
| `create_user` (alias `create_staff`) | `email`, `password`, `fullName`, `role`, `department`, `title`, `phone`, `location`, `spendAuthority`, `accountStatus`, plus vendor fields (`companyName`, `supplierCategory`, `tradeLicense`, `tinBin`, `supplierId`) | Validates inputs across all 4 roles, creates `auth.users` entry, creates/links org `suppliers` row for `vendor`, bans auth user if created as `Disabled`, updates `profiles`, rolls back auth + supplier on failure, optionally sends verification email, logs `activities`. | `201 { success, user, supplier, requiresEmailVerification }` (or `409` duplicate email) |
| `update_user` / `update_user_role` / `update_user_status` | `userId`, plus any of `fullName`, `email`, `role`, `accountStatus`, `department`, `title`, `phone`, `location`, `spendAuthority`, `supplierId`, `companyName`, `supplierCategory` | Enforces same-org check, blocks self-demotion/self-disable and last-active-admin demotion/disable, updates email via Auth Admin API (`409` on conflict), bans/unbans via `ban_duration` (`876000h` / `none`), manages supplier linking without deleting supplier history, logs `activities`. | `200 { success, user }` |
| `delete_user` | `userId` | Blocks self-delete, cross-org delete, and last-active-admin delete. Runs `checkUserProcurementHistory()` across 6 tables. If history exists → soft-deactivates (`ban_duration: '876000h'` + `account_status: 'Disabled'`) returning `mode: "deactivated"`. If zero history → permanently deletes Auth user and cleans up unreferenced orphan supplier, returning `mode: "deleted"`. | `200 { success, mode, historyCounts?, message }` |
| `get_user_history` | `userId` | Enforces same-org check; returns procurement record counts across 6 tables (`bids`, `purchaseOrders`, `requisitions`, `tenders`, `auditLogs`, `approvals`) and the 8 most recent related `activities`. | `200 { success, hasHistory, totalHistory, historyCounts, recentActivities }` |
| `send_password_reset` | `userId` | Enforces same-org check and rejects `Disabled` accounts; triggers Supabase Auth `resetPasswordForEmail` redirecting to `<origin>/login?recovery=1` (never reads or exposes passwords), logs `activities`. | `200 { success, message }` |

### 4.2 `register-vendor` (Deployed v6, `verify_jwt: false`)
**Endpoint:** `POST /functions/v1/register-vendor`  
**Security:** In-memory per-IP rate limit (**15 requests / 10 minutes** → `429`), strict email/password/category validation, forced `vendor` role via `handle_new_user()`, rollback if profile/supplier verification fails.

| Action | Key Input Parameters | Behavior | Response |
|---|---|---|---|
| `register` (default) | `email`, `password`, `fullName`, `organizationName`, `supplierCategory`, `phone`, `location`, `tradeLicense`, `tinBin` | Creates `auth.users` account triggering `handle_new_user()` (provisions `profiles` as `vendor` + `suppliers` record). Verifies both rows exist or rolls back. If `REQUIRE_VENDOR_EMAIL_VERIFICATION=true`, dispatches signup confirmation email and requires verification before login; otherwise confirms email for immediate onboarding. | `201 { user, requiresEmailVerification, message? }` (`409` duplicate email, `429` rate limit) |
| `resend_verification` | `action: "resend_verification"`, `email` | Available when `REQUIRE_VENDOR_EMAIL_VERIFICATION=true`; triggers `auth.resend({ type: 'signup', email })` with `emailRedirectTo: <origin>/login?verified=1`. | `200 { success, message }` |
