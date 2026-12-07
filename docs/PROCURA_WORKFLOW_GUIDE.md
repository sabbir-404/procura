# Procura — Complete Procurement Workflow Guide

This document traces the **complete end-to-end procurement lifecycle** implemented in Procura, grounded strictly in the actual React pages, Supabase RPCs, Edge Functions, RLS policies, and PostgreSQL tables.

---

## End-to-End Lifecycle Overview

```mermaid
flowchart TD
    S1["1. User Onboarding & Auth\n(Admin Create / Vendor Self-Register)"]
    S2["2. Organization & Supplier Setup\n(Org Profile, DOFP Limits, Suppliers)"]
    S3["3. Purchase Requisition\n(Draft / Submit with VAT & Docs)"]
    S4["4. Multi-Tier DOFP Approval\n(Approve / Request Changes / Reject)"]
    S5["5. Tender Creation & Publication\n(Scope, Budget, UTC Deadline)"]
    S6["6. Sealed Vendor Bidding\n(Draft / Submit + Opaque Uploads)"]
    S7["7. Double-Blind Evaluation\n(Masked Tokens, Clarifications, Grading)"]
    S8["8. Audited Identity Disclosure\n(Written Reason -> identity_audit_logs)"]
    S9["9. Contract Award & Atomic PO\n(award_tender_bid -> PO + Supplier Stats)"]
    S10["10. PO Fulfillment & Analytics\n(Milestones, Payments, Live Reports)"]

    S1 --> S2 --> S3 --> S4
    S4 -->|"Changes Requested"| S3
    S4 -->|"Approved"| S5
    S5 --> S6 --> S7 --> S8 --> S9 --> S10
    S4 -->|"Approved (Direct PO)"| S10
```

---

## Stage 1 — User Registration & Authentication

- **Initiated by:** Organization Administrator (`Settings → User Management`) OR external Vendor (`/register`).
- **Next Actor:** The newly created user signing in at `/login`.
- **Inputs:**
  - *Admin-created user (`admin-users` `create_user`):* Role (`admin` | `procurement_officer` | `approver` | `vendor`), Full Name, Email, Password (8–128 chars), Account Status (`Active` | `Disabled`), Department/Title/Phone/Spend Authority, plus Legal Company Name & Category for vendors.
  - *Vendor self-registration (`register-vendor`):* Full Name, Legal Company Name, Supplier Category, Email, Password (8–128 chars), optional Phone, Location, Trade License, TIN/BIN.
- **System Operations:**
  - `register-vendor` validates inputs, enforces per-IP burst rate limiting (15 requests / 10 min), calls `auth.admin.createUser`, triggers `handle_new_user()` (creating `public.profiles` with `role = 'vendor'` + linked `public.suppliers` row in the default organization), verifies linkage (rolling back on failure), and optionally dispatches a verification email if `REQUIRE_VENDOR_EMAIL_VERIFICATION=true`.
  - `admin-users` (`create_user`) creates the Auth user, creates/links the supplier record for vendors, configures `profiles` within the caller's `organization_id`, sets `ban_duration = "876000h"` if created as `Disabled`, and logs an activity entry.
- **Database Changes:** Rows inserted in `auth.users`, `public.profiles`, optionally `public.suppliers`, and `public.activities`.
- **Account Status & Email Verification:**
  - `Active`: Immediate sign-in enabled.
  - `Pending Verification`: Active only when custom SMTP is configured and `REQUIRE_VENDOR_EMAIL_VERIFICATION=true`; login blocked until email confirmation link is clicked (`/login?verified=1`).
  - `Disabled`: Blocked at both Supabase Auth (`ban_duration`) and frontend (`AuthContext.jsx` immediately signs out any session whose `profiles.account_status === 'Disabled'`; `ProtectedRoute.jsx` redirects to `/login`).
- **Password Reset:** Users can request a reset from `/login` (`supabase.auth.resetPasswordForEmail`), or an Admin can trigger `admin-users` (`send_password_reset`) for any active organization user. Authenticated users can rotate their own password in `Settings → My Profile`.
- **Resulting Status & Next Stage:** Authenticated session established; internal roles route to `/dashboard`, vendors route to `/vendor/dashboard`.

---

## Stage 2 — Organization & Supplier Management

- **Initiated by:** `admin` (Organization Profile & DOFP rules) and `admin` / `procurement_officer` (Suppliers).
- **Next Actor:** `procurement_officer` / `admin` using suppliers in requisitions, tenders, and POs; linked `vendor` users bidding on tenders.
- **Inputs:**
  - Organization settings (`Settings → Organization Profile` / `Governance & DOFP`): Name, TIN, BIN, Address, Fiscal Year, `dofp_lead_limit`, `dofp_director_limit`, `enforce_anonymous_bidding`, `auto_audit_identity_disclosure`.
  - Supplier creation/update (`/suppliers`): Company Name, Category, Contact Person, Email, Phone, Location, Division, Status (`Active` | `Preferred` | `Under Evaluation` | `Suspended`), Trade License, TIN/BIN, Contract Expiry.
- **System Operations:** Direct RLS-guarded updates to `public.organizations` (Admin-only) and INSERT/UPDATE/DELETE on `public.suppliers` (org-scoped).
- **Database Changes:** Updated `organizations` or inserted/updated `suppliers` (`code` auto-generated as `SUP-XXX` via sequence). Vendor profiles link via `profiles.supplier_id → suppliers.id`.
- **Resulting Status & Next Stage:** Active organization governance parameters and verified suppliers ready for requisitions and POs.

---

## Stage 3 — Requisition Management

- **Initiated by:** `procurement_officer` or `admin` (`/requisitions/create`).
- **Next Actor:** `approver` or `admin` (if submitted as `Pending`); same initiator (if saved as `Draft` or returned as `Changes Requested`).
- **Inputs:** Title, Department, Required Date, Priority (`Low` | `Medium` | `High` | `Critical`), Delivery Location, Justification, Tax Rate (%), optional Preferred Supplier, itemized lines (`name`, `description`, `quantity`, `unit`, `unit_price`), and optional file attachments uploaded to private bucket `procurement-documents`.
- **System Operations:** Calls `submit_requisition_with_approval(...)` RPC (`SECURITY DEFINER`). Calculates `subtotal_amount`, `tax_amount`, and `estimated_amount` server-side from line items.
- **Database Changes:**
  - Inserts or updates `requisitions` (`code` auto-generated as `REQ-YYYY-XXXX`), replaces active `requisition_items`, inserts a `requisition_history` entry.
  - If `p_status = 'Pending'`: creates an `approvals` record (`APR-XXXX`) and tiered `approval_steps` based on `organizations.dofp_lead_limit` and `dofp_director_limit`, inserts an `activities` row, and notifies `admin` and `approver` in `notifications`.
- **Revision & Cancellation:**
  - Requisitions in `Draft`, `Pending`, or `Changes Requested` can be edited (`/requisitions/:id/edit`) or cancelled via `cancel_requisition(p_requisition_id)` RPC (sets status to `Cancelled` and marks pending approval as `Cancelled`).
  - Only `admin` can permanently delete a requisition, and `trg_prevent_po_linked_requisition_delete` blocks deletion if any `purchase_orders` reference it.
- **Resulting Status & Next Stage:** `Draft` (editable) → `Pending` → Stage 4 (Approval Workflow).

---

## Stage 4 — Multi-Tier DOFP Approval Workflow

```mermaid
flowchart LR
    P["Pending\n(Tier 1 Active)"] -->|"Approve (More Tiers)"| T2["Pending\n(Next Tier Active)"]
    P -->|"Approve (Final Tier)"| A["Approved"]
    T2 -->|"Approve (Final Tier)"| A
    P -->|"Request Changes"| CR["Changes Requested"]
    T2 -->|"Request Changes"| CR
    CR -->|"Officer Edits & Resubmits"| P
    P -->|"Reject"| R["Rejected"]
    T2 -->|"Reject"| R
```

- **Initiated by:** Automatically created when a requisition is submitted (`Pending`).
- **Next Actor:** `approver` or `admin` in `/approvals`.
- **Inputs:** Decision (`Approved`, `Changes Requested`, or `Rejected`) and written Comment.
- **System Operations:** Calls `process_approval_decision(p_approval_id, p_decision, p_comment)` RPC. Enforces `role IN ('admin', 'approver')` and matching `organization_id` (prevents unauthorized approval with SQLSTATE `42501`).
- **Database Changes:**
  - Updates the current pending `approval_steps` row with `status`, `comment`, `acted_by`, and `acted_at`.
  - On final approval: updates `approvals.status = 'Approved'` and `requisitions.status = 'Approved'`.
  - On `Changes Requested` or `Rejected`: immediately updates both `approvals` and `requisitions` to that status.
  - Appends to `requisition_history`, inserts into `activities`, and creates a notification for internal staff (`admin`, `procurement_officer`).
- **Resulting Status & Next Stage:** `Approved` → Stage 5 (Tender Creation) or Stage 9 (Direct Purchase Order).

---

## Stage 5 — Tender Management

- **Initiated by:** `procurement_officer` or `admin` (`/tenders` → **Create Tender**).
- **Next Actor:** External `vendor` users (once `Published`), then `procurement_officer` / `approver` / `admin`.
- **Inputs:** Title, Category, Department, Estimated Budget Ceiling, Quantity, Unit, Submission Deadline (date), Delivery Timeline & Location, Scope Description, Technical Specifications, Eligibility Criteria, Evaluation Criteria, Required Documents, initial status (`Draft` or `Published`).
- **System Operations:** Inserts into `public.tenders` (`code` auto-generated as `TND-YYYY-XXX`, `is_anonymous = true`). Status transitions (`Draft → Published → Under Evaluation → Closed`) update `tenders.status`.
- **Vendor Visibility:** RLS on `public.tenders` allows `vendor` users to `SELECT` only tenders in their organization whose status is `Published` (or tenders where the vendor already has a bid).
- **Resulting Status & Next Stage:** `Draft` → `Published` → Stage 6 (Vendor Bidding) → `Under Evaluation` → Stage 7.

---

## Stage 6 — Vendor Bidding & Quotation Submission

- **Initiated by:** `vendor` (`/vendor/tenders` → **Submit Bid** at `/vendor/tenders/:id/submit-bid`).
- **Next Actor:** `procurement_officer`, `approver`, and `admin` once submitted.
- **Inputs:** Unit Price (`> 0`), Delivery Lead Time in business days (`> 0`), Warranty Terms, Payment Terms, Technical Proposal Text, optional file attachments (max 25MB, validated MIME & extension whitelist).
- **System Operations:**
  - **Opaque Anonymous Uploads:** `documentService.uploadAnonymousBidFile` uploads attachments to private bucket `procurement-documents` at path `bids/<org_id>/<tender_id>/<uuid>.<ext>` — zero supplier IDs, user IDs, or original vendor filenames appear in the storage path.
  - **Save Draft (`save_vendor_bid_draft`):** Creates or updates a `Draft` bid in `public.bids` (strictly excluded from `get_evaluation_bids` so evaluators never see drafts).
  - **Submit Sealed Bid (`submit_vendor_bid`):** Enforces `role = 'vendor'`, valid `supplier_id`, same `organization_id`, tender status `'Published'`, server-side UTC deadline (`current_date <= submission_deadline`), and duplicate-bid protection (blocks second active bid per supplier per tender). Generates a randomized token (`BIDDER-XXXXXX`) and writes separate rows in `public.bids` and `public.bid_identity_mappings`.
  - **Bid Modification / Withdrawal:** Drafts can be edited and resubmitted before deadline. Once submitted, bids cannot be edited directly; vendors may withdraw (`withdraw_vendor_bid`) only before the submission deadline while the tender is still `Published`.
- **Resulting Status & Next Stage:** Bid `Submitted` (token issued, sealed) → Stage 7 (Anonymous Bidding & Evaluation).

---

## Stage 7 — Double-Blind Anonymous Bidding & Evaluation

```mermaid
sequenceDiagram
    participant V as Vendor (Portal)
    participant DB as PostgreSQL (RLS + RPCs)
    participant E as Approver / Admin (Evaluation)

    V->>DB: uploadAnonymousBidFile -> bids/org/tender/uuid.ext
    V->>DB: RPC submit_vendor_bid()
    DB-->>DB: Store bid in bids + real identity in bid_identity_mappings (token BIDDER-XXXXXX)
    DB-->>V: Confirmation + Anonymous Token
    E->>DB: RPC get_evaluation_bids(tender_id)
    DB-->>E: Masked rows (BIDDER-XXXXXX, vendor_company=NULL, Sealed_Document_N.ext)
    E->>DB: RPC send_bid_clarification(bid_id, question)
    V->>DB: RPC respond_bid_clarification(clar_id, answer)
    E->>DB: RPC evaluate_bid(bid_id, score, compliance, notes)
    E->>DB: RPC reveal_bidder_identity(tender_id, token, justification>=10 chars)
    DB-->>DB: identity_revealed=true + immutable INSERT into identity_audit_logs
    DB-->>E: Disclosed company name + audit code AUD-XXXX
```

- **Database Separation:** Direct `SELECT` on `public.bids` and `public.bid_identity_mappings` is denied by RLS. All internal evaluators read bids exclusively through `public.get_evaluation_bids(p_tender_id)`.
- **What Evaluators CAN See (Before Disclosure):** Anonymous token (`BIDDER-XXXXXX`), unit price, total amount, delivery days, warranty, payment terms, technical proposal text, redacted attachment labels (`Sealed_Document_1.pdf`), signed document download URLs, clarification thread, and evaluation scores/notes.
- **What Evaluators CANNOT See (Before Disclosure):** `supplier_id` (`NULL`), `vendor_company` (`NULL`), `submitted_by` (`NULL`), supplier ratings/SLA history (`NULL`), and original uploaded filenames.
- **Clarifications:** Any internal role (`admin`, `procurement_officer`, `approver`) can send a blind inquiry via `send_bid_clarification(p_bid_id, p_message)`; the linked vendor answers via `respond_bid_clarification(p_clarification_id, p_response)`.
- **Evaluation Grading:** Only `approver` and `admin` can invoke `evaluate_bid(p_bid_id, p_score, p_technical_compliance, p_notes, p_score_breakdown)` to persist scores (`0–100`), technical compliance, and committee rationale.
- **Authorized Identity Disclosure:** Only `approver` and `admin` can invoke `reveal_bidder_identity(p_tender_id, p_bidder_token, p_reason)` with a justification of at least 10 characters. Writes an immutable entry to `public.identity_audit_logs` (`AUD-XXXX`) recording actor, role, timestamp, token, disclosed company, and justification.

---

## Stage 8 — Tender Decision & Contract Award

- **Initiated by:** `approver` or `admin` (`/tenders/:id/evaluation` → **Award**).
- **Inputs:** Written contract award minutes / justification (min 5 chars).
- **System Operations:** Calls `award_tender_bid(p_bid_id, p_justification)` RPC.
- **Database Changes (Single Atomic Transaction):**
  1. Verifies caller is `admin` or `approver` in the same organization and tender is not already `Awarded`.
  2. If the winning bid is still masked, automatically discloses its identity and logs an immutable `identity_audit_logs` entry.
  3. Sets winning bid `status = 'Awarded'` and all other submitted/under-review bids on that tender to `status = 'Not Selected'`.
  4. Sets `tenders.status = 'Awarded'` and `tenders.awarded_bid_id = p_bid_id`.
  5. Inserts a binding `purchase_orders` row (`PO-YYYY-XXX`, `order_status = 'Issued'`, `payment_status = 'Unpaid'`) and corresponding `purchase_order_items` row.
  6. Increments the winning supplier's `total_orders` and `total_spend`.
  7. Logs `activities` and inserts `notifications` for internal staff and the winning vendor.
- **Resulting Status & Next Stage:** Tender `Awarded`, Winning Bid `Awarded`, Competing Bids `Not Selected`, PO `Issued` → Stage 9.

---

## Stage 9 — Purchase Order Management

- **Initiated by:** Automatically via `award_tender_bid`, OR manually by `admin` / `procurement_officer` (`/purchase-orders` → **Create Purchase Order** via `create_purchase_order` RPC).
- **Contains:** `code` (`PO-YYYY-XXX`), `supplier_id`/`supplier_name`, optional `requisition_id`/`tender_id`/`bid_id`, `department`, `order_date`, `delivery_date`, `delivery_location`, `total_amount`, `payment_status` (`Unpaid` | `Partial` | `Net 30 Pending` | `Paid`), `order_status` (`Draft` | `Awaiting Approval` | `Issued` | `Processing` | `Shipped` | `Delivered` | `Completed` | `Cancelled`), `tracking_number`, `timeline` JSONB, and `purchase_order_items`.
- **Actions by Role:**
  - `admin`: Create, Inspect, Update Fulfillment/Payment (`update_purchase_order_status`), Print Official PO, Export CSV, Delete PO.
  - `procurement_officer`: Create, Inspect, Update Fulfillment/Payment, Print Official PO, Export CSV.
  - `approver`: Inspect, Print Official PO, Export CSV (read-only).
  - `vendor`: Inspect & Print only POs awarded to their linked `supplier_id`, Export CSV (read-only).

---

## Stage 10 — Notifications & Activity Tracking

- **Notifications (`public.notifications` + `public.notification_reads`):**
  - Triggered by RPCs (`submit_requisition_with_approval`, `process_approval_decision`, `submit_vendor_bid`, `send_bid_clarification`, `respond_bid_clarification`, `reveal_bidder_identity`, `award_tender_bid`, `create_purchase_order`).
  - Scoped by `organization_id` and `target_roles` array (plus `target_supplier_id` for vendor-specific alerts).
  - Read status is tracked per user in `public.notification_reads`.
- **Activity Feed (`public.activities`):** Records chronological operational and user-management events displayed on `/dashboard` and in `Settings → User Management → View User Details`.
- **Immutable Audit Logs (`public.identity_audit_logs`):** Append-only disclosure ledger (no UPDATE or DELETE RLS policies for any client role); `trg_prevent_audited_tender_delete` protects any tender with audit logs from deletion.

---

## Stage 11 — Admin User Management

- **Initiated by:** Active `admin` via `Settings → User Management` (`admin-users` Edge Function v7).
- **Operations:** `list_users`, `create_user` (all 4 roles, atomic vendor+supplier creation), `update_user` (profile + Auth email + role + status), `update_user_role`, `update_user_status` (disable bans Auth login + forces frontend sign-out), `get_user_history` (6 historical counts + recent activities), `send_password_reset` (never reveals passwords), and `delete_user` (history-preserving deactivation vs safe permanent deletion + orphan supplier cleanup).
- **Safeguards:** Same-organization isolation, self-delete/demote/disable prevention, and last-active-administrator protection.

---

## Stage 12 — Analytics & Reporting

- **Access:** Internal roles (`admin`, `procurement_officer`, `approver`) at `/analytics` (blocked for `vendor`).
- **Implemented Metrics & Live Data Sources:**
  1. *Filtered PO Spend* — sum of `purchase_orders.total_amount` filtered by date window (`All Time`, `Last 30/90/180 Days`) and department.
  2. *Monthly Spend Trajectory (`AreaChart`)* — `purchase_orders` grouped by `order_date` month.
  3. *Spend by Department (`PieChart`)* — `purchase_orders.total_amount` grouped by `department` with percentage share.
  4. *Top Suppliers by Spend (`BarChart`)* — top 6 suppliers ranked by filtered `purchase_orders.total_amount`.
  5. *Requisition Status Breakdown (`BarChart`)* — counts of `requisitions` grouped by `status`.
  6. *Tender Budget vs Best Bid Savings (`BarChart`)* — compares `tenders.estimated_budget` vs lowest received bid in `get_evaluation_bids`.
  7. *CSV Export* — exports filtered Purchase Orders (`procura-analytics-report-YYYY-MM-DD.csv`).

---

## Explicitly Unimplemented / Future Capabilities (Not Claimed as Existing)

- **No AI Quotation Checker / Automated AI Scoring Engine:** Removed completely in this release. All bid scoring is human-authored via `evaluate_bid`.
- **No Three-Way Invoice Matching / ERP Payment Gateway:** Purchase Orders track payment status manually (`Unpaid`, `Partial`, `Net 30 Pending`, `Paid`); there is no live banking or ERP payment integration.
- **No Multi-Organization Super-Admin Role:** Administration is strictly single-tenant per organization (`Organization Administrator`).
- **Mandatory Vendor Email Verification Pending Custom SMTP:** Supported in `register-vendor` v6 and `admin-users` v7 via `REQUIRE_VENDOR_EMAIL_VERIFICATION=true`, but intentionally inactive until a custom SMTP provider is configured in Supabase Dashboard.
- **No Built-In PDF Invoice / Contract e-Signature Generation:** Printable POs use browser print stylesheets (`printDocument`); electronic signature workflows are not implemented.
