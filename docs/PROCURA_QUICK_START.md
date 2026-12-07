# Procura — Quick Start Guide

Get started quickly based on your assigned role in Procura.

---

## 1. Organization Administrator (`admin`)

1. **Sign In:** Open `/login` and sign in with your administrator email and password.
2. **Rotate Initial Password:** Go to **Settings → My Profile → Account Security & Password Rotation** and set a strong unique password.
3. **Configure Governance:** Open **Settings → Organization Profile** and **Settings → Governance & DOFP** to set company details and Tier 1 / Tier 2 approval spend limits.
4. **Provision Your Team:** Open **Settings → User Management → Create New User** to add:
   - Senior Procurement Officers (`procurement_officer`)
   - Evaluation Committee Leads / Approvers (`approver`)
   - Additional Administrators (`admin`)
   - Vendors (`vendor` — automatically creates or links a supplier record)
5. **Monitor Operations:** Use **Overview** (`/dashboard`), **Approval Center** (`/approvals`), **Tenders & Bidding** (`/tenders`), and **Analytics** (`/analytics`) to supervise the full procurement lifecycle.

---

## 2. Senior Procurement Officer (`procurement_officer`)

1. **Sign In:** Log in at `/login` to open your operational dashboard (`/dashboard`).
2. **Onboard Suppliers:** Visit **Suppliers Directory** (`/suppliers`) and click **Add New Supplier** to maintain your approved vendor registry.
3. **Create a Requisition:** Open **Requisitions → Create Requisition** (`/requisitions/create`), add itemized line items and optional specification documents, and click **Submit for Approval** (or **Save Draft** to finish later).
4. **Publish a Tender:** Once approved, go to **Tenders & Bidding** (`/tenders`), click **Create Tender**, set technical specifications, budget ceiling, and deadline, and publish.
5. **Coordinate Bidding & Fulfillment:**
   - Open **Evaluate** on a tender (`/tenders/:id/evaluation`) to inspect sealed anonymous bids and send blind clarification questions.
   - After an Approver awards a contract, track and update delivery and payment milestones in **Purchase Orders** (`/purchase-orders`).

---

## 3. Evaluation Committee Lead / Approver (`approver`)

1. **Sign In:** Log in at `/login` to view pending approvals and active blind evaluations on `/dashboard`.
2. **Authorize Requisitions:** Open **Approval Center** (`/approvals`), inspect itemized costs and supporting documents, and click **Approve**, **Request Changes**, or **Reject** with written notes.
3. **Evaluate Sealed Bids Anonymously:** Open **Tenders & Evaluation** (`/tenders`) and click **Evaluate** on any tender under evaluation (`/tenders/:id/evaluation`).
   - Review anonymous bidder tokens (`BIDDER-XXXXXX`), pricing, delivery SLA, warranty, and sealed attachments.
   - Click **Grade** on each bid to enter technical compliance, a score (`0–100`), and rationale.
   - Use the **Clarification** button if you need blind vendor answers before scoring.
4. **Disclose & Award:** Once committee review is complete, click **Reveal** (entering a 10+ character justification logged permanently to the audit trail) and click **Award** to finalize the winning vendor and automatically generate a Purchase Order.

---

## 4. Verified Vendor / Supplier (`vendor`)

1. **Register or Sign In:**
   - New vendors: click **Vendor Registration** (`/register`), complete company and contact details, and submit.
   - Admin-provisioned vendors: sign in directly at `/login`.
2. **Browse Open Tenders:** Open **Available Tenders** (`/vendor/tenders`) to review published tenders, specifications, budgets, and deadlines.
3. **Prepare & Submit a Sealed Bid:** Click **Submit Bid** on a tender (`/vendor/tenders/:id/submit-bid`), enter unit price, delivery lead time, warranty, payment terms, technical proposal, and upload supporting documents.
   - Click **Save Draft** to continue later (drafts remain private and hidden from evaluators).
   - Click **Submit Sealed Bid** before the UTC deadline to receive your anonymous bidder token (`BIDDER-XXXXXX`).
4. **Answer Clarifications & Track Awards:**
   - Check **My Submitted Bids** (`/vendor/my-bids`) for evaluator clarification questions and reply anonymously (or withdraw a bid before deadline if needed).
   - Once awarded, open **Awarded Orders** (`/purchase-orders`) to view and print your official Purchase Order.

---

## 5. Developer Local Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure local .env (copy from .env.example; never commit .env or service_role keys)
#    VITE_SUPABASE_URL=https://<project-ref>.supabase.co
#    VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>

# 3. Start local dev server
npm run dev

# 4. Run production build
npm run build

# 5. Preview production build
npm run preview
```

For full technical architecture, database schema, RPC reference, and security details, see [`PROCURA_TECHNICAL_ARCHITECTURE.md`](./PROCURA_TECHNICAL_ARCHITECTURE.md) and [`PROCURA_FUNCTION_REFERENCE.md`](./PROCURA_FUNCTION_REFERENCE.md).
