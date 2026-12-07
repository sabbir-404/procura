# Procura — Technical Architecture & System Design

**Platform:** Procura — Enterprise Procurement & Supplier Management Platform  
**Stack:** React 18 + Vite 6 + Tailwind CSS 3 + Framer Motion + Recharts (Frontend) | Supabase Auth + PostgreSQL 17 + Row Level Security (RLS) + `SECURITY DEFINER` RPCs + Deno Edge Functions + Private Supabase Storage (Backend)  
**Scope:** Strictly documents the verified implementation in the `sabbir-404/procura` codebase and live Supabase schema. No secret keys, passwords, or service-role tokens are included.

---

## 1. System Architecture Overview

Procura follows a **zero-trust, database-enforced multi-tenant SaaS architecture**. The React Single Page Application (SPA) holds only the public Supabase URL and publishable anonymous key; all authorization, multi-tenant organization scoping, double-blind bidder identity redaction, deadline validation, and audit logging are enforced server-side in PostgreSQL RLS policies, `SECURITY DEFINER` RPC functions, database triggers, and Supabase Edge Functions.

```mermaid
flowchart LR
    Browser["React SPA (Vite + Tailwind + Framer Motion)"]
    AuthCtx["AuthContext (Supabase Auth Session + Profile)"]
    AppCtx["AppContext (Role-Scoped State + Live KPIs)"]
    Services["src/services/* (10 Domain Services)"]
    SBAuth["Supabase Auth (JWT + Account Ban Enforcement)"]
    PostgREST["PostgREST API (RLS + SECURITY DEFINER RPCs)"]
    EdgeFn["Supabase Edge Functions (admin-users v7, register-vendor v6)"]
    Storage["Private Storage Bucket (procurement-documents)"]
    PG["PostgreSQL 17 (18 Public Tables, 11 Triggers, 12 Migrations)"]

    Browser --> AuthCtx
    Browser --> AppCtx
    AppCtx --> Services
    AuthCtx --> SBAuth
    Services --> PostgREST
    Services --> EdgeFn
    Services --> Storage
    PostgREST --> PG
    EdgeFn --> SBAuth
    EdgeFn --> PG
    Storage --> PG
```

---

## 2. Frontend Architecture

### 2.1 Application Entry, Routing & Error Isolation
- **`src/App.jsx`**: Wraps the entire application in:
  1. `<MotionConfig reducedMotion="user">` for OS-level reduced-motion accessibility.
  2. `<ErrorBoundary>` (`src/components/ErrorBoundary.jsx`) to catch render exceptions cleanly without a white-screen crash.
  3. `<AuthProvider>` (`src/context/AuthContext.jsx`) for session, profile hydration, and disabled-account enforcement.
  4. `<AppProvider>` (`src/context/AppContext.jsx`) for centralized, role-scoped procurement data and mutations.
  5. `<BrowserRouter>` with `React.lazy()` code-splitting for all 16 authenticated pages (while keeping `Home`, `Login`, and `RegisterVendor` eager for fast initial landing paint).
  6. `<FallbackRedirect>` on `*`: unauthenticated visitors redirect to `/`; authenticated vendors redirect to `/vendor/dashboard`; authenticated internal users redirect to `/dashboard`.
- **`src/components/ProtectedRoute.jsx`**:
  - Displays a spinner while `authLoading` is true.
  - Redirects unauthenticated or `Disabled` users to `/login` (preserving `location.pathname` in router state).
  - Enforces route-level `allowedRoles`; unauthorized authenticated users receive a styled **Access Restricted** screen with a button returning to their authorized workspace.

### 2.2 Application Shell & Navigation
- **`src/layouts/DashboardLayout.jsx`**: Renders the persistent responsive shell (`Sidebar`, `Topbar`, `<Outlet />`, and global toast notifications).
- **`src/components/Sidebar.jsx`**: Renders role-filtered navigation items for each of the four roles (`admin`, `procurement_officer`, `approver`, `vendor`) with mobile drawer support and desktop collapse toggle.
- **`src/components/Topbar.jsx`**: Displays dynamic page titles/sections, real-time unread notification badge & dropdown, Help quick-reference modal (linking to `/help`), and user profile/sign-out menu.

### 2.3 State Management (`AuthContext` & `AppContext`)
- **`src/context/AuthContext.jsx`**:
  - Hydrates session via `supabase.auth.getSession()` and subscribes to `supabase.auth.onAuthStateChange()`.
  - Fetches the caller's row from `public.profiles` and maps it into `currentUser`.
  - **Disabled Account Gate:** If `mapped.accountStatus === 'Disabled'`, `AuthContext` immediately executes `supabase.auth.signOut()`, clears state, and sets an explicit error message.
  - Exposes `signIn`, `signUpVendor`, `resendVendorVerification`, `signOut`, `resetPassword`, `updatePassword`, `updateProfile`, and `refreshProfile`.
- **`src/context/AppContext.jsx`**:
  - Automatically synchronizes live Supabase records whenever authentication completes (`refreshAll()`).
  - **Role-Differentiated Data Hydration:**
    - **Vendor (`currentRole === 'vendor'`)**: Loads `organization`, non-draft `tenders` (with bid counts), vendor's own bids via `get_vendor_own_bids`, own `purchase_orders`, own `suppliers` record, targeted `notifications`, own `bid_clarifications`, and own `activities`. Sets `requisitions`, `approvals`, and `auditLogs` to empty arrays (`[]`).
    - **Internal Roles (`admin`, `procurement_officer`, `approver`)**: Loads `organization`, `requisitions` (with active items & history), `tenders` (with bid counts), redacted/disclosed `bids` via `get_evaluation_bids`, `suppliers`, `purchase_orders`, `approvals` (with approval steps), `notifications`, `identity_audit_logs`, `bid_clarifications`, and `activities`.
  - Computes real-time `metrics` via `useMemo` strictly from live Supabase records (zero hardcoded/fallback KPI values): total PO spend, pending/high-priority approvals, active POs, active suppliers, active tenders, budget savings estimate, and average on-time delivery rate.
  - Exposes mutation wrappers (e.g., `saveRequisition`, `submitBid`, `evaluateBid`, `revealBidderIdentity`, `awardTenderBid`, `addPurchaseOrder`, `processApproval`) that invoke service modules, call `refreshAll()`, and display user feedback toasts.

### 2.4 Service Layer (`src/services/`)
Ten dedicated domain service modules isolate all Supabase PostgREST, RPC, Storage, and Edge Function calls from UI components:
1. `activityService.js` — Recent organization/user activity feed.
2. `approvalService.js` — Approval queue with steps/requisition items and `process_approval_decision`.
3. `bidService.js` — Vendor sealed bidding (`get_vendor_own_bids`, `save_vendor_bid_draft`, `submit_vendor_bid`, `withdraw_vendor_bid`, clarifications).
4. `documentService.js` — File validation (25 MB cap, extension + MIME allowlist), standard uploads, anonymous sealed bid uploads (`bids/<org_id>/<tender_id>/<uuid>.<ext>`), and short-lived 300-second signed URLs.
5. `notificationService.js` — Role/recipient notifications merged with per-user `notification_reads` state.
6. `organizationService.js` — Organization governance settings and all 8 `admin-users` Edge Function actions.
7. `purchaseOrderService.js` — PO listing, `create_purchase_order`, `update_purchase_order_status`, and Admin delete.
8. `requisitionService.js` — Requisition listing/detail, `submit_requisition_with_approval`, `cancel_requisition`, and Admin delete.
9. `supplierService.js` — Supplier CRUD and live performance metric mapping (only displays rating/on-time/quality when `total_orders > 0`).
10. `tenderService.js` — Tender CRUD, `get_tender_bid_counts`, `get_evaluation_bids`, `evaluate_bid`, `reveal_bidder_identity`, `award_tender_bid`, `identity_audit_logs`, and `send_bid_clarification`.

### 2.5 Form Validation, Loading & Error States
- Every page enforces client-side validation (required fields, positive numeric bounds, valid email format, password minimum 8 characters, file size ≤ 25 MB, extension/MIME allowlist) **and** displays backend PostgreSQL/Edge Function errors directly in inline alerts or toast banners.
- Asynchronous actions disable submit buttons and show loading spinners to prevent duplicate submissions.

---

## 3. Backend & Database Architecture

### 3.1 Supabase Components
- **Supabase Auth (`auth.users`)**: Manages password hashing, JWT issuance, email verification state (`email_confirmed_at`), password recovery flows, and server-side account banning (`ban_duration: '876000h'` for Disabled accounts, `'none'` on reactivation).
- **PostgreSQL 17 (`public` schema)**: 18 normalized relational tables with strict `CHECK` constraints, foreign keys, automated sequential code generators, and 12 versioned SQL migrations in `supabase/migrations/`.
- **Row Level Security (RLS)**: Enabled on **all 18 public tables** plus `storage.objects`. Every tenant-scoped table enforces `organization_id = public.get_my_org_id()`.
- **Database Functions & RPCs**: 22 `SECURITY DEFINER` PostgreSQL functions with locked `SET search_path` and `REVOKE ALL ... FROM PUBLIC, anon; GRANT EXECUTE ... TO authenticated`.
- **Database Triggers**: 12 active triggers (1 on `auth.users` + 11 on `public` tables):
  - `on_auth_user_created` → `handle_new_user()` (provisions `profiles` row strictly as `vendor`, and optionally creates linked `suppliers` row when `skip_auto_supplier` is not `'true'`).
  - `trg_profiles_prevent_escalation` → `prevent_role_escalation()` (blocks non-admins from mutating `role`, `role_label`, `supplier_id`, `spend_authority`, `organization_id`, `organization_name`, or `account_status`).
  - `trg_prevent_audited_tender_delete` → `prevent_audited_tender_delete()` (blocks deleting any tender that is `Awarded`, has `identity_audit_logs`, or has linked `purchase_orders`).
  - `trg_prevent_po_linked_requisition_delete` → `prevent_po_linked_requisition_delete()` (blocks deleting any requisition referenced by a `purchase_orders` row).
  - `set_updated_at` triggers across 8 mutable tables (`organizations`, `profiles`, `suppliers`, `requisitions`, `approvals`, `tenders`, `bids`, `purchase_orders`).
- **Supabase Edge Functions (Deno)**:
  - `admin-users` (v7, `verify_jwt: true`): Privileged server-side user management via `SUPABASE_SERVICE_ROLE_KEY`, strictly gated to active `admin` callers within their own `organization_id`.
  - `register-vendor` (v6, `verify_jwt: false`): Public vendor self-registration and verification resend endpoint with per-IP rate limiting (15 requests per 10 minutes), rollback on partial provisioning failure, and optional `REQUIRE_VENDOR_EMAIL_VERIFICATION` toggle.
- **Private Storage Bucket (`procurement-documents`)**:
  - `public: false`, 25 MB size cap, strict MIME allowlist (`pdf`, `doc`, `docx`, `xlsx`, `png`, `jpeg`, `zip`, `csv`, `txt`).
  - Folder structure enforced by `storage.objects` RLS:
    - `requisitions/<org_id>/<user_id>/<timestamp>_<filename>`
    - `tenders/<org_id>/<tender_id>/<timestamp>_<filename>`
    - `bids/<org_id>/<tender_id>/<opaque_uuid>.<ext>` (never contains `supplier_id`, `user_id`, or original vendor filename).

### 3.2 Database Schema — Entity Relationship Diagram (All 18 Tables)

```mermaid
erDiagram
    organizations ||--o{ profiles : "has members"
    organizations ||--o{ suppliers : "registers"
    organizations ||--o{ requisitions : "owns"
    organizations ||--o{ approvals : "tracks"
    organizations ||--o{ tenders : "publishes"
    organizations ||--o{ bids : "receives"
    organizations ||--o{ bid_identity_mappings : "seals"
    organizations ||--o{ bid_clarifications : "records"
    organizations ||--o{ identity_audit_logs : "audits"
    organizations ||--o{ purchase_orders : "issues"
    organizations ||--o{ notifications : "sends"
    organizations ||--o{ activities : "logs"

    suppliers ||--o{ profiles : "linked vendor user"
    suppliers ||--o{ requisitions : "preferred supplier"
    suppliers ||--o{ bids : "submits"
    suppliers ||--o{ bid_identity_mappings : "mapped identity"
    suppliers ||--o{ purchase_orders : "fulfills"

    requisitions ||--o{ requisition_items : "contains"
    requisitions ||--o{ requisition_history : "audit trail"
    requisitions ||--o{ approvals : "routes to"
    requisitions ||--o{ tenders : "sourced via"
    requisitions ||--o{ purchase_orders : "converted to"

    approvals ||--o{ approval_steps : "tiered steps"

    tenders ||--o{ bids : "receives"
    tenders ||--o{ bid_identity_mappings : "scoped to"
    tenders ||--o{ bid_clarifications : "scoped to"
    tenders ||--o{ identity_audit_logs : "disclosure log"
    tenders ||--o{ purchase_orders : "awarded as"

    bids ||--|| bid_identity_mappings : "1-to-1 sealed map"
    bids ||--o{ bid_clarifications : "clarification thread"
    bids ||--o{ identity_audit_logs : "reveal audit"
    bids ||--o{ purchase_orders : "awarded PO"

    purchase_orders ||--o{ purchase_order_items : "line items"

    notifications ||--o{ notification_reads : "per-user read"
```

---

## 4. End-to-End Execution Flows

Every user action travels through a consistent, auditable execution path:

> **UI Event → React Page → `AppContext` / `AuthContext` → Domain Service (`src/services/`) → Supabase Client (JWT) → PostgREST / RPC / Edge Function → Auth + RLS + Trigger Checks → PostgreSQL / Storage Commit → Activity & Notification Writes → `refreshAll()` → Updated UI + Toast**

### Flow 1 — Requisition Creation & Tiered DOFP Approval Routing
```mermaid
sequenceDiagram
    actor Officer as Procurement Officer / Admin
    participant UI as CreateRequisition.jsx
    participant Svc as requisitionService / documentService
    participant Storage as Storage (procurement-documents)
    participant RPC as RPC: submit_requisition_with_approval
    participant DB as PostgreSQL (requisitions, approvals, approval_steps)

    Officer->>UI: Fill items, tax, justification & upload PDF
    UI->>Svc: uploadFile(file, "requisitions/<org_id>/<user_id>")
    Svc->>Storage: Upload private object (RLS verifies org + role)
    UI->>Svc: saveRequisition(payload)
    Svc->>RPC: Call SECURITY DEFINER RPC with caller JWT
    RPC->>DB: Verify role in (admin, procurement_officer) & items > 0
    RPC->>DB: Compute subtotal, tax, total; upsert requisition & items
    RPC->>DB: Dynamically look up org approver & admin profiles
    RPC->>DB: Create approval + Step 1 (Approved), Step 2 (Approver), and Step 3 (Admin if total > dofp_lead_limit)
    RPC->>DB: Insert requisition_history, notifications (admin/approver), activities
    RPC-->>UI: Return { id, code, estimated_amount, status }
```

### Flow 2 — Anonymous Sealed Bid Submission & Opaque Document Storage
1. Vendor navigates to `/vendor/tenders/:id/submit-bid` (`SubmitBid.jsx`).
2. Attached files upload via `documentService.uploadAnonymousBidFile(file, orgId, tenderId)` to `bids/<org_id>/<tender_id>/<random_uuid>.<ext>`. Storage RLS verifies `get_my_role() = 'vendor'` and matching `org_id`.
3. Submitting calls `bidService.submitBid` → RPC `submit_vendor_bid`.
4. PostgreSQL verifies: caller is `vendor` with valid `supplier_id`, tender belongs to caller's `organization_id`, `status = 'Published'`, `submission_deadline >= (now() AT TIME ZONE 'UTC')::date`, positive price/delivery, and no existing active non-draft bid.
5. RPC generates a random cryptographic token (`BIDDER-XXXXXX`) via `extensions.gen_random_bytes`, promotes any existing `Draft` or inserts a new `bids` row, inserts the isolated `bid_identity_mappings` row, notifies internal staff using **only the anonymous token**, notifies the vendor with their receipt, and writes an anonymized `activities` record (`actor_id = NULL`, `actor_name = 'Anonymous Bidder (BIDDER-XXXXXX)'`).

### Flow 3 — Blind Evaluation, Clarification & Audited Identity Disclosure
1. Internal user opens `/tenders/:id/evaluation` (`AnonymousEvaluation.jsx`).
2. `tenderService.getEvaluationBids()` invokes `get_evaluation_bids(p_tender_id)`.
3. For every bid where `identity_revealed = false`, PostgreSQL masks `supplier_id = NULL`, `vendor_company = '[CONFIDENTIAL] BIDDER-XXXXXX'`, `submitted_by = '[PROTECTED BY ANONYMOUS PROTOCOL]'`, hides supplier ratings, and rewrites attachment display names to `Sealed_Document_<n>.<ext>`.
4. Approver/Admin grades the bid (`evaluate_bid` RPC) and optionally sends a clarification (`send_bid_clarification` RPC); vendor replies via `respond_bid_clarification` RPC without breaking anonymity.
5. When ready to disclose, Approver/Admin submits a mandatory ≥10-character justification via `reveal_bidder_identity(p_tender_id, p_bidder_token, p_reason)`.
6. PostgreSQL sets `identity_revealed = true`, records `revealed_by_id`, `revealed_by_name`, `reveal_timestamp`, and inserts an immutable row into `identity_audit_logs` (with `AUD-XXXX` code), plus notifications and an `activities` entry.

### Flow 4 — Atomic Contract Award & Automatic Purchase Order Creation
1. Approver/Admin invokes `award_tender_bid(p_bid_id, p_justification)` from `AnonymousEvaluation.jsx`.
2. In a single PostgreSQL transaction:
   - Auto-discloses the winning bidder via `reveal_bidder_identity` if still sealed.
   - Marks winning bid `Awarded` and all other active bids on the tender `Unsuccessful`.
   - Updates tender to `status = 'Awarded'` and `awarded_bid_id = v_bid.id`.
   - Inserts a new `purchase_orders` row (`PO-2026-XXXX`, `order_status = 'Issued'`, `payment_status = 'Unpaid'`) and populates `purchase_order_items`.
   - Increments `suppliers.total_orders` and `suppliers.total_spend`.
   - Inserts notifications for internal staff and the winning vendor, plus an `activities` log entry.

### Flow 5 — Admin User Management (`Settings → User Management`)
1. Admin invokes any user action via `organizationService` → Edge Function `admin-users` (v7) with the caller's Bearer JWT.
2. Edge Function verifies the JWT via `supabaseAdmin.auth.getUser(token)`, loads the caller's `profiles` row, and requires `role === 'admin' && account_status === 'Active'`.
3. All queries filter strictly by `organization_id === callerProfile.organization_id`.
4. Account creation/updates synchronize `auth.users` (email, `email_confirm`, `ban_duration`), `public.profiles`, and `public.suppliers` (for vendors), with automatic rollback if any step fails.
5. Account deletion checks `checkUserProcurementHistory()` across 6 tables (`bids`, `purchase_orders`, `requisitions`, `tenders`, `identity_audit_logs`, `approvals`):
   - If history exists → soft-deactivates (`ban_duration = '876000h'` + `account_status = 'Disabled'`) while preserving all historical records.
   - If zero history exists → permanently deletes auth user (cascading profile) and removes an unreferenced orphaned supplier row.

---

## 5. Authorization & Multi-Tenant Isolation

### 5.1 Four Enforced Roles
| Role (`profiles.role`) | Display Label | Scope |
|---|---|---|
| `admin` | Organization Administrator | Full org governance, user management, approvals, blind evaluation/disclosure/award, supplier/requisition/tender/PO lifecycle, deletions (subject to audit triggers). |
| `procurement_officer` | Senior Procurement Officer | Requisitions, tenders, suppliers, purchase orders, viewing blind evaluation/clarifications, analytics. Cannot approve requisitions, grade/reveal/award bids, or manage users/org settings. |
| `approver` | Evaluation Committee Lead | Requisition approval decisions (DOFP Tier 1), blind bid grading, identity disclosure, contract award, read-only visibility into requisitions/tenders/suppliers/POs/analytics. |
| `vendor` | Verified Vendor (Supplier) | Isolated vendor portal: published tenders, sealed bid drafting/submission/withdrawal, clarification responses, own awarded POs, own notifications & profile. |

### 5.2 Defense-in-Depth Controls
- **JWT + Org Helper Functions:** `get_my_org_id()`, `get_my_role()`, `get_my_supplier_id()`, and `is_internal_user()` evaluate the authenticated `auth.uid()` inside `SECURITY DEFINER` SQL helpers used by every RLS policy.
- **No Privilege Escalation:** Trigger `trg_profiles_prevent_escalation` prevents any non-admin user from modifying `role`, `role_label`, `supplier_id`, `spend_authority`, `organization_id`, `organization_name`, or `account_status` even via direct PostgREST `PATCH /profiles`.
- **Self-Signup Hardening:** `handle_new_user()` ignores any client-supplied role metadata and unconditionally forces `role = 'vendor'`.
- **Disabled Account Blocking:** Disabling an account applies both a Supabase Auth ban (`ban_duration: '876000h'`) — rejecting token issuance/sign-in at the Auth layer — and `profiles.account_status = 'Disabled'`, which `AuthContext` and `ProtectedRoute` also reject immediately.
- **Last-Admin & Self-Protection:** Both `admin-users` and `admin_update_user_role` block self-demotion, self-disabling, self-deletion, and demoting/disabling/deleting the last active Admin in an organization.

---

## 6. Double-Blind Anonymous Bidding Security Architecture

Procura enforces blind bidding **at the database layer**, not merely by hiding text in React:

1. **Direct Table Lockdown:**
   - `public.bids` has **no direct `SELECT` policy for internal staff or vendors** — callers cannot query `supabase.from('bids').select('*')` to leak `supplier_id` or `vendor_company_snapshot`.
   - `public.bid_identity_mappings` has an explicit `USING (false)` policy denying all direct `SELECT` access to `authenticated` users.
2. **Controlled RPC Projection:**
   - Internal staff can read bids **only** through `get_evaluation_bids()`, which conditionally redacts `supplier_id`, `vendor_company`, `submitted_by`, `supplier_rating`, `supplier_on_time_delivery`, and attachment filenames whenever `identity_revealed = false`.
   - Vendors can read **only** their own bids through `get_vendor_own_bids()`, which never returns `evaluation_score`, `score_breakdown`, or `evaluator_notes`.
   - Draft and Withdrawn bids are strictly excluded from both `get_tender_bid_counts()` and `get_evaluation_bids()`.
3. **Opaque Sealed File Storage:**
   - Vendor attachments upload to `bids/<org_id>/<tender_id>/<opaque_uuid>.<ext>`, preventing filename or path leakage in signed URLs or storage metadata.
   - Storage RLS restricts reads to internal users in the same org or the owning vendor (`owner = auth.uid()`).
4. **Immutable Audit & Anti-Tampering Triggers:**
   - `identity_audit_logs` has no `UPDATE` or `DELETE` policy for any authenticated role.
   - `trg_prevent_audited_tender_delete` raises `SQLSTATE 23503` if anyone attempts to delete a tender that is `Awarded`, has `identity_audit_logs`, or has linked `purchase_orders`.

---

## 7. Error Handling Matrix

| Failure Scenario | Enforcement Layer | Behavior / Error Returned |
|---|---|---|
| Unauthenticated request to protected route | `ProtectedRoute.jsx` | Redirects to `/login` preserving target route |
| Unauthenticated call to RPC or PostgREST | PostgreSQL `REVOKE` + RLS | `401` / `42501` (`Authentication required`) |
| Wrong role accessing restricted route | `ProtectedRoute.jsx` | Renders **Access Restricted** screen with return button |
| Wrong role calling privileged RPC / Edge Fn | RPC `IF role NOT IN (...)` / `admin-users` | `SQLSTATE 42501` / HTTP `403 Forbidden` |
| Cross-organization record access or mutation | RLS `organization_id = get_my_org_id()` + RPC checks | Empty result set or `SQLSTATE P0002` / HTTP `403` |
| Missing or invalid form fields | Page validation + RPC/Edge Fn guards | Inline alert / toast + `SQLSTATE 22023` or HTTP `400` |
| Late bid submission or post-deadline withdrawal | `submit_vendor_bid` / `save_vendor_bid_draft` / `withdraw_vendor_bid` | `SQLSTATE 22023` checked against `(now() AT TIME ZONE 'UTC')::date` |
| Duplicate active bid by same supplier | `submit_vendor_bid` / `save_vendor_bid_draft` | `SQLSTATE 23505` (`Duplicate bid prevented`) |
| Duplicate email on user creation/update/signup | Supabase Auth Admin API + Edge Functions | HTTP `409 Conflict` with user-friendly message |
| Invalid file type or >25 MB upload | `documentService.validateFile()` + Storage bucket policy | Rejects upload before network transfer + bucket enforces limit |
| Deleting audited/awarded tender or PO-linked requisition | `trg_prevent_audited_tender_delete` / `trg_prevent_po_linked_requisition_delete` | `SQLSTATE 23503` with descriptive compliance reason |
| Disabled user attempting sign-in | Supabase Auth ban + `AuthContext` check | Rejects sign-in and clears session |
| Rate-limited vendor self-registration | `register-vendor` Edge Function (15 req / 10 min / IP) | HTTP `429 Too Many Requests` |
| Unexpected React render failure | `ErrorBoundary.jsx` | Displays recovery screen with reload action |
