# Procura — Complete Role-Based Functional Guide

This guide documents **every actual user role** implemented in Procura's authorization model (`public.profiles.role`, `CHECK (role IN ('admin', 'procurement_officer', 'approver', 'vendor'))`, PostgreSQL Row Level Security policies, RPC role guards, Edge Function guards, and React `ProtectedRoute` rules).

> **Note on Evaluation Responsibilities:** Procura does **not** define a separate `evaluator` database role. Blind tender evaluation (`evaluate_bid`), auditable bidder identity disclosure (`reveal_bidder_identity`), and contract awarding (`award_tender_bid`) are explicitly authorized to **`approver`** (*Evaluation Committee Lead*) and **`admin`** (*Organization Administrator*). Senior Procurement Officers (`procurement_officer`) can inspect masked sealed bids and issue anonymous clarifications, but cannot score, unmask, or award bids.

---

## Role Summary Matrix

| Database `role` | Display Label (`role_label`) | Primary Focus | Default Home Route |
|---|---|---|---|
| `admin` | Organization Administrator | Full org governance, approvals, blind evaluation & award, user/org/DOFP management | `/dashboard` |
| `procurement_officer` | Senior Procurement Officer | Requisitions, supplier onboarding, tender publishing, clarifications, PO fulfillment | `/dashboard` |
| `approver` | Evaluation Committee Lead | Multi-tier DOFP requisition approval, double-blind bid scoring, identity disclosure, contract award | `/dashboard` |
| `vendor` | Verified Vendor (Supplier) | Tender discovery, private bid drafts, sealed anonymous bidding, clarification replies, awarded POs | `/vendor/dashboard` |

---

## 1. Organization Administrator (`admin`)

### A. Role Purpose
- **Responsibility:** Overall institutional governance, financial oversight, user lifecycle administration, organization profile & DOFP rule management, and backup authority across all operational workflows.
- **Why this role exists:** Ensures an organization has an accountable authority able to provision staff and vendors, configure financial approval thresholds, resolve blocked workflows, and manage irreversible administrative actions (deletions, role changes, account suspension).
- **What the user can accomplish:** Everything within their own organization — creating/approving requisitions, publishing/evaluating/awarding tenders, onboarding/deleting suppliers, issuing/managing Purchase Orders, exporting analytics, and administering every user role via `Settings → User Management`.

### B. Dashboard (`/dashboard`)
- **Welcome Banner:** Displays greeting, verified role badge (`Organization Administrator`), and quick action buttons (`Tenders & Bids (N)` and `Create Requisition`).
- **4 Live KPI StatCards:**
  1. `Total PO Spend` — sum of `purchase_orders.total_amount` + total PO count.
  2. `Pending Approvals` — count of pending rows in `approvals` + count of high/critical priority requests.
  3. `Active Tenders & POs` — count of `Published`/`Under Evaluation` tenders and active POs + active/preferred supplier count.
  4. `Identified Bid Savings` — sum of `(tender.estimated_budget - lowest_or_awarded_bid)` across tenders with bids + average supplier on-time delivery SLA.
- **Purchase Order Spend Trajectory:** Monthly `AreaChart` aggregated live from `purchase_orders`.
- **Procurement Intelligence Panel:** Up to 3 live data-driven cards (`AiInsightCard`) linking to tenders under evaluation, pending approvals, and top contracted supplier.
- **Recent Procurement Activity & Pending Actions:** Latest 25 `activities` rows and up to 4 actionable items (pending approvals and active tenders).

### C. Navigation (`Sidebar.jsx`)
| Menu Item | Route | Purpose | Available Actions |
|---|---|---|---|
| Overview | `/dashboard` | Executive KPIs & pipeline | Navigate to tenders, create requisition, open insights |
| Requisitions | `/requisitions` | Registry of all org requisitions | Create (`/requisitions/create`), View, Edit (`/requisitions/:id/edit`), Cancel, Delete (Admin), Export CSV |
| Tenders & Bidding | `/tenders` | Competitive tender registry | Create, Publish, Move to Under Evaluation, Open Anonymous Evaluation (`/tenders/:id/evaluation`), Delete (if un-audited/unawarded), Export CSV |
| Suppliers Directory | `/suppliers` | Verified supplier registry | Add Supplier, View Profile, Edit Supplier, Delete Supplier (Admin), Search/Filter, Export CSV |
| Purchase Orders | `/purchase-orders` | Corporate PO management | Create PO, Inspect & Update fulfillment/payment status, Print official PO, Delete PO (Admin), Export CSV |
| Approval Center | `/approvals` | Multi-tier DOFP sign-off queue | Inspect line items & attachments; Approve, Request Changes, or Reject with comments |
| Analytics | `/analytics` | Spend & savings reporting | Filter by date range/department, view 5 charts, Export CSV |
| Notifications | `/notifications` | Org role-targeted alerts | Filter unread/all, mark individual or all read |
| Help & Guide | `/help` | Role-aware in-app handbook | Inspect all 4 role guides & 8-step lifecycle |
| Settings | `/settings` | Profile, Org, DOFP, User Mgmt | Edit profile, rotate password, update org & DOFP rules, full User Management CRUD |

### D. Detailed Operations
- **User Management (`Settings → User Management`):**
  - *What it does:* Lists all organization users across all 4 roles via the `admin-users` Edge Function (`list_users`); creates new users (`create_user`), updates details/email/role/status (`update_user`), sends password reset emails (`send_password_reset`), inspects procurement history (`get_user_history`), and deletes or deactivates users (`delete_user`).
  - *Inputs:* Role, Full Name, Email, Initial Password (min 8 chars), Status, plus Vendor Legal Company Name/Category/Trade License/TIN-BIN when creating a vendor.
  - *After submission:* Auth user + profile (+ linked supplier for vendors) created atomically, activity logged in `activities`, directory & 5 summary cards refresh automatically.
  - *Failure/Safeguard handling:* Duplicate emails return HTTP 409; self-deletion/demotion/disable and last-admin removal return HTTP 400; users with procurement history are deactivated (`mode: "deactivated"`) rather than hard-deleted so bids, POs, requisitions, and audit trails remain intact.
- **Organization & DOFP Settings (`Settings → Organization Profile` & `Governance & DOFP`):**
  - *What it does:* Updates `organizations` metadata (name, TIN, BIN, address, fiscal year) and DOFP Tier 1 / Tier 2 limits + anonymous bidding toggles.
  - *Next step:* Subsequent requisition submissions (`submit_requisition_with_approval`) automatically generate approval chains matching the updated thresholds.
- **Requisition, Tender, Evaluation, Award, and PO Operations:** Same full operational flows described under `procurement_officer` and `approver` below, plus Admin-exclusive hard deletion of non-protected records.

### E. Access Restrictions
- **Blocked Actions:**
  - Cannot delete, demote, or disable own active Admin account.
  - Cannot delete or demote the last remaining active Admin in the organization.
  - Cannot view, edit, or delete users or records belonging to another organization.
  - Cannot view any user's password (passwords are never stored in plaintext or returned by any API).
  - Cannot delete an `Awarded` tender, a tender with `identity_audit_logs`, a tender with linked `purchase_orders`, or a requisition linked to a `purchase_order`.
- **Backend Enforcement:** `admin-users` Edge Function checks JWT + active `admin` role + `organization_id` match + `countActiveAdmins()`; PostgreSQL triggers `trg_prevent_audited_tender_delete` and `trg_prevent_po_linked_requisition_delete` raise SQLSTATE `23503`; RLS restricts every query to `get_my_org_id()`.

### F. Practical Example
1. Admin signs in at `/login` and opens `Settings → Governance & DOFP` to set Tier 1 Lead Limit to BDT 500,000 and Tier 2 Director Limit to BDT 5,000,000.
2. Admin opens `Settings → User Management → Create New User` to provision a `procurement_officer` and an `approver`.
3. When the officer submits a BDT 1,800,000 requisition, Admin monitors the pending approval on `/dashboard` (or approves it directly in `/approvals`).
4. After sealed vendor bids arrive on the published tender, Admin verifies the immutable audit trail in `/tenders/:id/evaluation` and exports quarterly PO analytics from `/analytics`.

---

## 2. Senior Procurement Officer (`procurement_officer`)

### A. Role Purpose
- **Responsibility:** Operational purchasing execution — preparing requisitions, managing the supplier directory, running competitive tenders, coordinating vendor clarifications, and tracking Purchase Order fulfillment.
- **Why this role exists:** Enforces **segregation of duties** between the person initiating purchases/tenders (`procurement_officer`) and the independent authority authorizing budgets and awarding contracts (`approver` / `admin`).

### B. Dashboard (`/dashboard`)
- Displays the same 4 live KPI StatCards (`Total PO Spend`, `Pending Approvals`, `Active Tenders & POs`, `Identified Bid Savings`), monthly PO spend chart, Procurement Intelligence panel (with approval cards routing to `/requisitions` rather than `/approvals`), Recent Procurement Activity, and quick buttons (`Tenders & Bids`, `Create Requisition`).

### C. Navigation (`Sidebar.jsx`)
| Menu Item | Route | Purpose | Available Actions |
|---|---|---|---|
| Overview | `/dashboard` | Operational pipeline & spend | Navigate to tenders, create requisition |
| Requisitions | `/requisitions` | Internal purchasing requests | Create (`/requisitions/create`), Save Draft, Submit, Edit/Resubmit (`Draft`/`Pending`/`Changes Requested`), Cancel, Export CSV |
| Tenders & Bidding | `/tenders` | Competitive solicitation management | Create Tender (`Draft`/`Published`), Publish Draft, Move to `Under Evaluation`, Inspect Masked Bids (`/tenders/:id/evaluation`), Send Anonymous Clarifications, Export CSV |
| Suppliers Directory | `/suppliers` | Vendor registry management | Add Supplier, View Supplier Profile, Edit Supplier, Search/Filter, Export CSV |
| Purchase Orders | `/purchase-orders` | Fulfillment & payment tracking | Create direct/requisition-linked PO, Update Order/Payment Status, Print PO, Export CSV |
| Analytics | `/analytics` | Spend & vendor reporting | Filter by timeframe/department, Export CSV |
| Notifications | `/notifications` | Operational alerts | Read / mark read |
| Help & Guide | `/help` | Role & workflow guide | Review guidelines |
| Settings | `/settings` | Personal preferences | Edit own profile & rotate own password (`My Profile` tab only) |

### D. Detailed Operations
1. **Create & Submit Requisition (`/requisitions/create`):**
   - *Inputs:* Title, Department, Required Date, Priority, Delivery Location, Tax Rate (%), Justification, optional Preferred Supplier, one or more Line Items (name, description, qty, unit, unit price), optional file attachments (`procurement-documents` Storage bucket).
   - *Save Draft vs Submit:* Saving as `Draft` stores the requisition without creating an approval chain; submitting (`Pending`) invokes `submit_requisition_with_approval`, calculates subtotal/VAT/grand total server-side, creates an `approvals` record + DOFP `approval_steps`, notifies `admin` and `approver`, and logs `requisition_history` + `activities`.
   - *If Changes Requested / Rejected:* Requisition returns to `Changes Requested` (editable via `/requisitions/:id/edit` and re-submittable) or `Rejected` (closed).
2. **Create & Manage Tender (`/tenders`):**
   - *Inputs:* Title, Category, Department, Budget Ceiling, Quantity, Unit, Submission Deadline, Delivery Timeline/Location, Scope Description, Technical Specs, Eligibility & Evaluation Criteria, Required Documents.
   - *After submission:* When `Published`, vendors in the same organization immediately see the tender on `/vendor/tenders`. When ready to evaluate, the officer transitions status from `Published` → `Under Evaluation`.
3. **Inspect Sealed Bids & Send Clarifications (`/tenders/:id/evaluation`):**
   - *What it does:* Views server-redacted bids (`BIDDER-XXXXXX`) via `get_evaluation_bids` and sends blind clarification questions (`send_bid_clarification`) to vendors without learning their identity.
   - *Next step:* Vendors answer via `/vendor/my-bids`; Approvers/Admins grade, disclose, and award.
4. **Supplier Onboarding & PO Fulfillment (`/suppliers`, `/purchase-orders`):**
   - Creates/updates suppliers (`suppliers` table), creates POs (`create_purchase_order` RPC), and updates PO status (`update_purchase_order_status` RPC: `Issued → Processing → Shipped → Delivered → Completed`, plus payment status `Unpaid → Partial / Net 30 Pending → Paid`).

### E. Access Restrictions
- **Cannot access `/approvals`** (`ProtectedRoute` restricts to `['admin', 'approver']`; `process_approval_decision` RPC rejects `procurement_officer` with SQLSTATE `42501`).
- **Cannot grade bids, reveal bidder identities, or award tender contracts** (`evaluate_bid`, `reveal_bidder_identity`, and `award_tender_bid` RPCs enforce `role IN ('admin', 'approver')`).
- **Cannot delete records permanently** (DELETE RLS policies on `requisitions`, `tenders`, `suppliers`, `purchase_orders` require `admin`).
- **Cannot access Organization Settings, DOFP Rules, or Admin User Management** (`admin-users` Edge Function returns HTTP `403`; `Settings.jsx` hides admin tabs; `trg_profiles_prevent_escalation` blocks self-promotion).

### F. Practical Example
1. Officer creates requisition `REQ-2026-001` for 10 Enterprise Workstations (BDT 1,500,000), attaches technical specs PDF, and submits for approval.
2. Approver requests a minor spec clarification (`Changes Requested`); Officer edits `REQ-2026-001` and re-submits (`Pending`).
3. Once approved, Officer publishes tender `TND-2026-001` with a 14-day deadline, moves it to `Under Evaluation` after bids arrive, and sends an anonymous clarification on warranty terms to `BIDDER-482190`.
4. After the Approver awards `TND-2026-001` (auto-creating `PO-2026-001`), Officer updates `PO-2026-001` as items ship and arrive (`Processing → Shipped → Delivered → Completed`, `Paid`).

---

## 3. Evaluation Committee Lead / Approver (`approver`)

### A. Role Purpose
- **Responsibility:** Independent financial authorization and impartial double-blind evaluation committee leadership.
- **Why this role exists:** Ensures budgets are verified before spend commitments and vendor proposals are scored strictly on technical and commercial merit without vendor bias.

### B. Dashboard (`/dashboard`)
- Shows role-tailored subtitle (*"Live authorization queue, multi-tier sign-offs, and double-blind anonymous tender evaluations synced with Supabase"*), the 4 live KPI StatCards, monthly PO spend chart, Procurement Intelligence panel (linking directly to `/approvals` and `/tenders/:id/evaluation`), Recent Activity, and Pending Actions. Does **not** display the `Create Requisition` CTA button.

### C. Navigation (`Sidebar.jsx`)
| Menu Item | Route | Purpose | Available Actions |
|---|---|---|---|
| Overview | `/dashboard` | Sign-off & evaluation overview | Jump to pending approvals & active evaluations |
| Approval Center | `/approvals` | Requisition authorization queue | Filter by status (`Pending`, `Changes Requested`, `Approved`, `Rejected`, `All`), inspect items/attachments, **Approve**, **Request Changes**, **Reject** |
| Requisitions | `/requisitions` | Read-only requisition registry | View full dossier, history, attachments, Export CSV |
| Tenders & Evaluation | `/tenders` (`Blind` badge) | Double-blind tender evaluation | Inspect dossiers, open `/tenders/:id/evaluation` to **Grade**, **Clarify**, **Reveal Identity**, **Award Contract**, inspect **Audit Trail** |
| Suppliers Directory | `/suppliers` | Read-only vendor directory | View profiles, ratings, PO history, Export CSV |
| Purchase Orders | `/purchase-orders` | Read-only PO registry | Inspect POs, Print official PO, Export CSV |
| Procurement Analytics | `/analytics` | Spend & savings reports | Filter & Export CSV |
| Notifications | `/notifications` | Approval & tender alerts | Mark read / mark all read |
| Help & Guide | `/help` | Role & workflow guide | Review guidelines |
| Settings | `/settings` | Personal profile | Edit own profile & rotate password (`My Profile` only) |

### D. Detailed Operations
1. **Process Requisition Approvals (`/approvals`):**
   - *Inputs:* Decision (`Approved`, `Changes Requested`, or `Rejected`) + written comment.
   - *Backend Operation:* Calls `process_approval_decision(p_approval_id, p_decision, p_comment)` RPC.
   - *Result:* Updates the active `approval_steps` row. If multi-tier steps remain and decision is `Approved`, advances to the next tier; when the final tier approves, marks both `approvals` and `requisitions` as `Approved`. `Changes Requested` or `Rejected` updates both immediately, logs `requisition_history` + `activities`, and notifies staff.
2. **Grade Sealed Anonymous Bids (`/tenders/:id/evaluation`):**
   - *Inputs:* Technical Compliance grade (`Compliant (100% Meets Specs)`, `Compliant with Minor Deviation`, `Non-Compliant (Missing Requirements)`), numeric Score (`0–100`), Committee Notes & Rationale.
   - *Backend Operation:* Calls `evaluate_bid(...)` RPC. Updates `bids.evaluation_score`, `technical_compliance`, `evaluator_notes`, sets bid status to `Under Review` (if currently `Submitted`), and logs an activity entry.
3. **Authorized Identity Disclosure (`/tenders/:id/evaluation`):**
   - *Inputs:* Documented justification (minimum 10 characters).
   - *Backend Operation:* Calls `reveal_bidder_identity(p_tender_id, p_bidder_token, p_reason)` RPC.
   - *Result:* Marks `bid_identity_mappings.identity_revealed = true`, records `revealed_by` + timestamp + justification, inserts a permanent record into `identity_audit_logs`, sends an organization notification, and unlocks `vendor_company` in subsequent `get_evaluation_bids` calls.
4. **Award Contract & Auto-Generate Purchase Order (`/tenders/:id/evaluation`):**
   - *Inputs:* Award minutes / justification (min 5 chars).
   - *Backend Operation:* Calls `award_tender_bid(p_bid_id, p_justification)` RPC.
   - *Result:* Atomically discloses the winning bidder (logging an audit entry if still sealed), sets winning bid to `Awarded`, marks competing submitted bids `Not Selected`, sets tender to `Awarded`, creates a new `purchase_orders` record + `purchase_order_items`, increments supplier `total_orders`/`total_spend`, logs `activities`, and notifies staff & the winning vendor.

### E. Access Restrictions
- **Cannot create, edit, cancel, or delete** requisitions, tenders, suppliers, or direct Purchase Orders (blocked in UI and by PostgreSQL RLS INSERT/UPDATE/DELETE policies).
- **Cannot access unmasked vendor identities** prior to audited disclosure (`get_evaluation_bids` redacts `supplier_id`, `vendor_company`, `submitted_by`, and original filenames server-side; direct `SELECT` on `bids` and `bid_identity_mappings` is denied by RLS).
- **Cannot access Admin User Management or Organization/DOFP settings** (`admin-users` returns HTTP `403`).

### F. Practical Example
1. Approver opens `/approvals`, reviews `REQ-2026-001` line items and attached PDF specs, and clicks **Approve** with budget verification notes.
2. Weeks later, Approver opens `/tenders`, clicks **Evaluate** on `TND-2026-001`, and sees two anonymous bids: `BIDDER-482190` and `BIDDER-913044` with `[Identity Sealed]` and `Sealed_Document_1.pdf`.
3. Approver grades both objectively (`94/100` vs `81/100`), then clicks **Reveal** on `BIDDER-482190` with written committee quorum justification (permanently logged as `AUD-XXXX`).
4. Approver clicks **Award** on `BIDDER-482190`; Procura atomically awards `TND-2026-001` and generates `PO-2026-001`.

---

## 4. Verified Vendor / Supplier (`vendor`)

### A. Role Purpose
- **Responsibility:** External supplier representative participating in competitive tenders and tracking contracts awarded to their company.
- **Why this role exists:** Gives external vendors a strictly isolated self-service portal (`/vendor/*`) to discover published tenders, submit sealed bids, answer anonymous clarifications, and print awarded Purchase Orders without ever seeing internal organizational data or competitor bids.

### B. Dashboard (`/vendor/dashboard`)
- Displays welcome banner (company name, supplier code, role badge), 4 vendor-specific KPIs (`Available Tenders`, `My Submitted Bids`, `Pending Clarifications`, `Awarded Orders`), quick links to browse tenders or inspect bids, and recent awarded orders / active tender cards.

### C. Navigation (`Sidebar.jsx` — *Vendor Portal*)
| Menu Item | Route | Purpose | Available Actions |
|---|---|---|---|
| Vendor Dashboard | `/vendor/dashboard` | Vendor summary & quick status | Jump to open tenders, bids, or awarded POs |
| Available Tenders | `/vendor/tenders` | Published tenders open for bidding | Search/filter tenders, view specs & deadlines, click **Submit Bid** (`/vendor/tenders/:id/submit-bid`) |
| My Submitted Bids | `/vendor/my-bids` | Own drafts, sealed bids & clarifications | Resume Draft, view Anonymous Token (`BIDDER-XXXXXX`), reply to anonymous clarifications, Withdraw bid before deadline |
| Awarded Orders | `/purchase-orders` | POs awarded to this vendor's supplier | Inspect PO details, Print official PO, Export CSV |
| Notifications | `/notifications` | Vendor-targeted alerts | View & mark read |
| Help & Guide | `/help` | Vendor handbook & lifecycle | Review vendor instructions |
| Settings & Profile | `/settings` | Personal profile | Update own contact details & rotate password (`My Profile` only) |

### D. Detailed Operations
1. **Self-Registration (`/register`) or Admin Provisioning:**
   - Vendors can self-register via `register-vendor` Edge Function (automatically creating a linked `suppliers` row and `profiles.role = 'vendor'`), or be created by an Admin in `Settings → User Management`.
2. **Save Bid Draft or Submit Sealed Bid (`/vendor/tenders/:id/submit-bid`):**
   - *Inputs:* Unit Price (total auto-calculated as `unitPrice × tender.quantity`), Delivery Lead Time (business days), Warranty Terms, Payment Terms, Technical Proposal Text, Supporting Document Uploads (PDF/DOC/DOCX/XLSX/PNG/JPG/ZIP/CSV/TXT, max 25MB — stored under opaque path `bids/<org_id>/<tender_id>/<uuid>.<ext>`), and Terms Declaration checkbox.
   - *Save Draft (`save_vendor_bid_draft`):* Stores a private `Draft` bid (hidden from evaluators; can be resumed and updated before deadline).
   - *Submit Sealed Bid (`submit_vendor_bid`):* Validates tender is `Published`, UTC deadline has not passed, and vendor has not already submitted a non-withdrawn bid; creates/finalizes the bid + `bid_identity_mappings` with a unique `BIDDER-XXXXXX` token and returns the confirmation modal.
3. **Respond to Clarifications & Withdraw Bids (`/vendor/my-bids`):**
   - *Clarifications (`respond_bid_clarification`):* Vendor sees questions sent by evaluators on their bid and submits a written answer without exposing their company identity.
   - *Withdrawal (`withdraw_vendor_bid`):* Permitted only before the tender submission deadline and while the tender is still `Published`.
4. **View & Print Awarded Purchase Orders (`/purchase-orders`):**
   - RLS filters `purchase_orders` strictly to `supplier_id = get_my_supplier_id()`. Vendors can inspect line items, fulfillment/payment status, and print official PO documents.

### E. Access Restrictions
- **Blocked Routes:** Cannot access `/dashboard`, `/requisitions`, `/tenders`, `/suppliers`, `/approvals`, `/analytics`, or Admin Settings tabs (`ProtectedRoute` redirects/displays Access Restricted).
- **Database Isolation:**
  - Cannot view `Draft`, `Closed`, or other-organization tenders (`tenders` RLS).
  - Cannot view any other vendor's bids, pricing, documents, or internal evaluation scores/notes (`get_vendor_own_bids` returns only own bids without `evaluation_score` or `evaluator_notes`).
  - Cannot view other suppliers' Purchase Orders (`purchase_orders` RLS scopes vendors to `supplier_id = get_my_supplier_id()`).
  - Cannot call internal RPCs (`submit_requisition_with_approval`, `process_approval_decision`, `evaluate_bid`, `reveal_bidder_identity`, `award_tender_bid`, `create_purchase_order`) or `admin-users` Edge Function (all return `42501` / `403`).

### F. Practical Example
1. Vendor registers at `/register` with company details (creating supplier `SUP-118`) and signs in to `/vendor/dashboard`.
2. Vendor opens `/vendor/tenders`, clicks **Submit Bid** on `TND-2026-001`, uploads their technical brochure PDF (saved under an opaque UUID path), saves a draft, reviews pricing, and clicks **Submit Sealed Bid**, receiving token `BIDDER-482190`.
3. When an evaluator asks a warranty clarification question, Vendor opens `/vendor/my-bids` and submits their answer.
4. Once awarded, Vendor receives a notification and opens `/purchase-orders` to inspect and print `PO-2026-001`.
