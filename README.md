# Procura — Enterprise Procurement & Supplier Management Platform

**Procura** is a production-ready enterprise procurement and supplier management platform built with **React 18**, **Vite 6**, **Tailwind CSS 3**, **Recharts**, and **Supabase** (PostgreSQL 17, Auth, Row Level Security, RPC transactions, and private Storage).

---

## Key Capabilities

1. **Supabase Auth & Role-Based Access Control (RBAC)**
   - Four institutional roles stored in `public.profiles` and enforced at both route level (`ProtectedRoute`) and PostgreSQL RLS/RPC level:
     - **Organization Administrator (`admin`)**: Full system governance, approvals, anonymous evaluation, identity disclosure, organization/DOFP configuration, and complete **User Management** (`Settings → User Management`) across all four roles (Administrators, Procurement Officers, Approvers, and Vendors).
     - **Senior Procurement Officer (`procurement_officer`)**: Requisitions, tender creation & publishing, supplier management, purchase orders, and analytics.
     - **Evaluation Committee Lead (`approver`)**: Multi-tier requisition approvals, double-blind bid grading, auditable identity disclosure, and contract awarding.
     - **Verified Vendor (`vendor`)**: Self-registration or pre-provisioned vendor portal (`/vendor/*`), published tender browsing, sealed bid submission with document uploads, clarification replies, and awarded PO visibility.
   - Server-side privilege escalation prevention trigger (`prevent_role_escalation`) prevents non-admin users from altering their own role or spend authority.

2. **Database-Enforced Double-Blind Anonymous Bidding & Multi-Tenant Isolation**
   - Direct `SELECT` on `public.bids` and `public.bid_identity_mappings` is blocked by RLS.
   - All tenant tables (`organizations`, `profiles`, `suppliers`, `requisitions`, `approvals`, `tenders`, `bids`, `bid_identity_mappings`, `identity_audit_logs`, `bid_clarifications`, `purchase_orders`, `notifications`, `activities`) and `procurement-documents` Storage policies enforce strict `organization_id` isolation at the database level.
   - Evaluators read bids exclusively via `public.get_evaluation_bids()`, which redacts `supplier_id`, `vendor_company`, `submitted_by`, and original attachment filenames (`Sealed_Document_N.<ext>`) inside PostgreSQL until `identity_revealed = true`.
   - Sealed bid documents are stored under opaque UUID storage paths (`bids/<org_id>/<tender_id>/<uuid>.<ext>`) with zero vendor identifiers in paths or URLs.
   - Vendors can save server-side bid drafts (`save_vendor_bid_draft`, hidden from evaluators) and submit sealed bids (`submit_vendor_bid`) with server-side UTC deadline enforcement and duplicate prevention.
   - Identity disclosure (`reveal_bidder_identity`) requires an Admin or Approver role and a written justification (min. 10 chars), writing permanently to `public.identity_audit_logs`; triggers block deletion of audited or awarded tenders.

3. **Supabase Migrations, Edge Functions & E2E Testing**
   - Version-controlled SQL migrations are stored in `supabase/migrations/` (synchronized with remote Supabase history).
   - Edge Functions live in `supabase/functions/`:
     - `register-vendor`: Public vendor-only onboarding with server-side input validation, burst rate limiting, strict `vendor` role enforcement, and atomic rollback if supplier linkage fails.
     - `admin-users`: JWT-verified Admin-only user directory & lifecycle management (`list_users`, `create_user` for all 4 roles including atomic Vendor + Supplier creation, `update_user` / role & status enable-disable, and history-safe `delete_user` that deactivates users with historical procurement records while preserving audit trails) with same-organization isolation, self-protection, and last-active-administrator safeguards.
   - Browser + RLS regression suites live in `tests/e2e/procura.regression.mjs` and `tests/e2e/admin_user_management.mjs`.

4. **Transactional End-to-End Workflows**
   - **Requisitions**: Create, save drafts, edit/resubmit, cancel, attach Supabase Storage files, server-verified VAT/totals, automatic multi-tier DOFP approval chain generation.
   - **Approval Center**: Multi-tier Approve, Reject, and Request Changes workflow synced atomically to requisitions, history, notifications, and activity logs.
   - **Tenders & Anonymous Evaluation**: Publish tenders, compare sealed anonymous bids side-by-side in `/tenders/:id/evaluation`, exchange blind clarifications, grade technical compliance, log audited identity disclosures, and atomically award contracts with automatic Purchase Order creation (`award_tender_bid`).
   - **Purchase Orders & Suppliers**: Generate direct or requisition-linked POs, update fulfillment/payment milestones, print official POs, and export CSV reports.
   - **Analytics, Notifications & In-App Guide**: Live charts aggregated from PostgreSQL records, per-user notification read receipts (`notification_reads`), global `⌘K` cross-module search, and role-aware **Help & Workflow Guide** (`/help`).

---

## Project Documentation

Comprehensive role, workflow, architecture, and function documentation is maintained in `docs/`:

- [`docs/PROCURA_QUICK_START.md`](docs/PROCURA_QUICK_START.md) — Fast onboarding instructions for every role
- [`docs/PROCURA_ROLE_GUIDE.md`](docs/PROCURA_ROLE_GUIDE.md) — Detailed responsibilities, dashboards, operations, restrictions, and walkthroughs for all 4 roles
- [`docs/PROCURA_WORKFLOW_GUIDE.md`](docs/PROCURA_WORKFLOW_GUIDE.md) — Complete 12-stage procurement lifecycle with Mermaid workflow diagrams
- [`docs/PROCURA_TECHNICAL_ARCHITECTURE.md`](docs/PROCURA_TECHNICAL_ARCHITECTURE.md) — Frontend, Supabase Auth, RLS, RPCs, Edge Functions, Storage, ER diagram, and execution flows
- [`docs/PROCURA_FUNCTION_REFERENCE.md`](docs/PROCURA_FUNCTION_REFERENCE.md) — Reference for every page, action, RPC, and Edge Function
- [`docs/PROCURA_FINAL_IMPLEMENTATION_REPORT.md`](docs/PROCURA_FINAL_IMPLEMENTATION_REPORT.md) — Complete cleanup, verification, and production readiness report

---

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env` or expose `service_role` keys):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

---

## Local Development & Build

```bash
# 1. Install dependencies
npm install

# 2. Start Vite dev server
npm run dev

# 3. Production build
npm run build

# 4. Preview production build locally
npm run preview

# 5. Run full browser + RLS regression suites (against running dev/preview server)
PROCURA_URL=http://localhost:4173 \
PROCURA_ADMIN_EMAIL=admin@your-org.com \
PROCURA_ADMIN_PASSWORD='your-admin-password' \
node tests/e2e/procura.regression.mjs

PROCURA_URL=http://localhost:4173 \
PROCURA_ADMIN_EMAIL=admin@your-org.com \
PROCURA_ADMIN_PASSWORD='your-admin-password' \
node tests/e2e/admin_user_management.mjs
```

---

## Deploying to Vercel

1. Push the repository to GitHub (`git push origin main`; `.env` is excluded via `.gitignore`).
2. Import `sabbir-404/procura` in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. Configure **only** these frontend Environment Variables in Vercel Project Settings (never add `SUPABASE_SERVICE_ROLE_KEY`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. `vercel.json` is pre-configured with SPA rewrites so direct links and browser refreshes on nested routes work seamlessly.
5. In Supabase Dashboard → **Authentication → URL Configuration**:
   - Set **Site URL** to your production Vercel URL (`https://your-app.vercel.app`).
   - Add `https://your-app.vercel.app/**` to **Redirect URLs** for email verification and password recovery callbacks.

---

## Production Security Hardening Checklist

### 1. Enabling Vendor Email Verification (Custom SMTP Required)
Supabase's default built-in mailer is rate-limited (~2 emails/hour). Until a custom SMTP provider is configured, `register-vendor` operates in an explicitly documented interim onboarding mode (`REQUIRE_VENDOR_EMAIL_VERIFICATION` unset/false). To enforce mandatory email verification before vendor login:
1. Configure a custom SMTP provider (e.g., Resend, Postmark, SendGrid, or AWS SES) in Supabase Dashboard → **Project Settings → Authentication → SMTP Settings**.
2. Set the following Edge Function secrets in Supabase Dashboard → **Edge Functions → Secrets** (or `supabase secrets set`):
   ```bash
   REQUIRE_VENDOR_EMAIL_VERIFICATION=true
   PUBLIC_SITE_URL=https://your-app.vercel.app
   ```
3. Once enabled, `register-vendor` creates unverified accounts (`email_confirm: false`), dispatches a verification link via your custom SMTP provider, blocks unverified vendors from obtaining a session, and activates the **Resend Verification Email** flow on `/register` and `/login`.

### 2. Administrator Password Rotation & Attack Protection
1. Sign in as the initial Organization Administrator and immediately rotate the password in **Settings → My Profile → Account Security & Password Rotation** (or directly in Supabase Dashboard → **Authentication → Users**).
2. Enable **Leaked Password Protection** in Supabase Dashboard → **Authentication → Attack Protection**.
