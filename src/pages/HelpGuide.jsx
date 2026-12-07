import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ShieldCheck,
  Briefcase,
  UserCheck,
  Store,
  Lock,
  ArrowRight,
  CheckCircle2,
  Ban,
  FileSpreadsheet,
  Gavel,
  ShoppingBag,
  Users2,
  BarChart3,
  Settings,
  CheckSquare,
  Send,
  Bell,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_GUIDES = {
  admin: {
    key: 'admin',
    title: 'Organization Administrator',
    badge: 'admin',
    icon: ShieldCheck,
    tone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    purpose:
      'Full institutional governance, multi-tier approval authority, double-blind evaluation oversight, organization/DOFP configuration, and complete user lifecycle management across all four roles.',
    modules: [
      { name: 'Overview Dashboard', path: '/dashboard', icon: Layers, desc: 'Live PO spend, pending approvals, active tenders, and recent organization activity.' },
      { name: 'Requisitions', path: '/requisitions', icon: FileSpreadsheet, desc: 'Create, edit, cancel, export, or delete internal purchase requisitions.' },
      { name: 'Approval Center', path: '/approvals', icon: CheckSquare, desc: 'Approve, Reject, or Request Changes on submitted requisitions.' },
      { name: 'Tenders & Evaluation', path: '/tenders', icon: Gavel, desc: 'Publish tenders, grade sealed bids, send clarifications, disclose identities, and award contracts.' },
      { name: 'Suppliers Directory', path: '/suppliers', icon: Users2, desc: 'Onboard, edit, inspect, export, or delete organization suppliers.' },
      { name: 'Purchase Orders', path: '/purchase-orders', icon: ShoppingBag, desc: 'Issue direct or requisition-linked POs, update fulfillment/payment milestones, print POs.' },
      { name: 'Analytics', path: '/analytics', icon: BarChart3, desc: 'Filter live spend trajectories, department allocation, top suppliers, and export CSVs.' },
      { name: 'Settings & User Management', path: '/settings', icon: Settings, desc: 'Manage Organization Profile, DOFP limits, and all users (create, edit, disable, password reset, delete).' },
    ],
    restrictions: [
      'Cannot delete, demote, or disable your own active Administrator account.',
      'Cannot delete or demote the last active Administrator in the organization.',
      'Strictly scoped to your own organization (cross-organization access is blocked by PostgreSQL RLS and Edge Function checks).',
      'Cannot view or retrieve any user password (only initiate secure password-reset emails).',
      'Cannot delete awarded tenders, tenders with identity disclosure audit logs, or requisitions linked to Purchase Orders.',
    ],
    walkthrough: [
      'Open Settings → Governance & DOFP to verify Tier 1 and Tier 2 approval thresholds.',
      'Open Settings → User Management to provision Procurement Officers, Approvers, additional Admins, or Vendors.',
      'Review high-value requisitions in Approval Center and authorize or request revisions.',
      'Monitor active tenders in Tenders & Bidding, review anonymous bids, log auditable identity disclosures when quorum is met, and award contracts to auto-generate Purchase Orders.',
    ],
  },
  procurement_officer: {
    key: 'procurement_officer',
    title: 'Senior Procurement Officer',
    badge: 'procurement_officer',
    icon: Briefcase,
    tone: 'bg-teal-50 text-teal-700 border-teal-200',
    purpose:
      'Executes day-to-day purchasing operations: drafts and submits requisitions, onboards and maintains suppliers, publishes competitive tenders, coordinates anonymous vendor clarifications, and manages Purchase Order fulfillment.',
    modules: [
      { name: 'Overview Dashboard', path: '/dashboard', icon: Layers, desc: 'Operational spend metrics, active tender pipeline, and pending actions.' },
      { name: 'Requisitions', path: '/requisitions', icon: FileSpreadsheet, desc: 'Create, save drafts, edit/resubmit, cancel, and attach specifications.' },
      { name: 'Tenders & Bidding', path: '/tenders', icon: Gavel, desc: 'Create draft or published tenders, transition tenders to Under Evaluation, inspect masked bids, and send anonymous clarifications.' },
      { name: 'Suppliers Directory', path: '/suppliers', icon: Users2, desc: 'Add and update supplier records, categories, contact details, and status.' },
      { name: 'Purchase Orders', path: '/purchase-orders', icon: ShoppingBag, desc: 'Create direct or requisition-linked POs, update delivery/payment status, and print POs.' },
      { name: 'Analytics', path: '/analytics', icon: BarChart3, desc: 'Track department spend, tender savings, and export CSV reports.' },
      { name: 'Notifications & Settings', path: '/settings', icon: Settings, desc: 'Update your personal profile and rotate your own password.' },
    ],
    restrictions: [
      'Cannot access the Approval Center or approve/reject requisitions (enforced by ProtectedRoute and process_approval_decision RPC).',
      'Cannot grade bids, reveal sealed bidder identities, or award tender contracts (restricted to Admin and Approver roles).',
      'Cannot delete requisitions, tenders, suppliers, or purchase orders permanently (Admin-only).',
      'Cannot access Organization Profile, Governance & DOFP, or Admin User Management tabs.',
    ],
    walkthrough: [
      'Go to Requisitions → Create Requisition, enter itemized quantities, unit prices, tax rate, and supporting documents, then submit for DOFP approval.',
      'Once approved, open Tenders & Bidding → Create Tender to publish the competitive solicitation with a submission deadline.',
      'After bids arrive, move the tender to Under Evaluation and send anonymous clarification questions if technical details need confirmation.',
      'After the Approver awards the contract and a Purchase Order is generated, track fulfillment milestones in Purchase Orders through Delivered/Completed.',
    ],
  },
  approver: {
    key: 'approver',
    title: 'Evaluation Committee Lead (Approver)',
    badge: 'approver',
    icon: UserCheck,
    tone: 'bg-amber-50 text-amber-700 border-amber-200',
    purpose:
      'Provides independent financial authorization and impartial double-blind tender evaluation: reviews requisition approval chains, grades anonymous vendor proposals, authorizes audited identity disclosure, and awards contracts.',
    modules: [
      { name: 'Overview Dashboard', path: '/dashboard', icon: Layers, desc: 'Pending approval queue, active evaluations, and recent audit activity.' },
      { name: 'Approval Center', path: '/approvals', icon: CheckSquare, desc: 'Review requisition line items and attachments; Approve, Request Changes, or Reject with written comments.' },
      { name: 'Tenders & Evaluation', path: '/tenders', icon: Gavel, desc: 'Open Anonymous Evaluation dossiers to grade masked bids, send clarifications, disclose identities with written justification, and award contracts.' },
      { name: 'Requisitions', path: '/requisitions', icon: FileSpreadsheet, desc: 'Inspect requisition details, line items, and full audit history (read-only).' },
      { name: 'Suppliers Directory', path: '/suppliers', icon: Users2, desc: 'Review registered supplier profiles and historical PO fulfillment (read-only).' },
      { name: 'Purchase Orders', path: '/purchase-orders', icon: ShoppingBag, desc: 'Review issued and awarded Purchase Orders (read-only).' },
      { name: 'Procurement Analytics', path: '/analytics', icon: BarChart3, desc: 'Review spend trends, department allocation, and tender budget savings.' },
    ],
    restrictions: [
      'Cannot create, edit, cancel, or delete requisitions, tenders, suppliers, or direct purchase orders.',
      'Cannot see unrevealed vendor company names on sealed bids (redacted server-side by get_evaluation_bids until explicit auditable disclosure).',
      'Cannot access Organization Profile, Governance & DOFP, or Admin User Management.',
    ],
    walkthrough: [
      'Open Approval Center to review pending requisitions, verify budget justification and attachments, and click Approve, Request Changes, or Reject.',
      'Open Tenders & Evaluation and select a tender under evaluation to inspect sealed bids identified only by anonymous tokens (BIDDER-XXXXXX).',
      'Click Grade on each sealed bid to enter a technical compliance status, numeric score (0–100), and committee rationale.',
      'When evaluation quorum is met, click Reveal (providing a 10+ character justification logged permanently to identity_audit_logs), then click Award to finalize the contract and auto-generate the Purchase Order.',
    ],
  },
  vendor: {
    key: 'vendor',
    title: 'Verified Vendor (Supplier)',
    badge: 'vendor',
    icon: Store,
    tone: 'bg-sky-50 text-sky-700 border-sky-200',
    purpose:
      'External supplier representative participating in competitive tenders: discovers published tenders, saves private bid drafts, submits sealed anonymous bids with attachments, answers blind clarifications, and tracks awarded Purchase Orders.',
    modules: [
      { name: 'Vendor Dashboard', path: '/vendor/dashboard', icon: Layers, desc: 'Summary of open tenders, submitted bids, clarifications needing reply, and awarded orders.' },
      { name: 'Available Tenders', path: '/vendor/tenders', icon: Gavel, desc: 'Browse published tenders within your organization with scope, budget ceiling, and deadlines.' },
      { name: 'My Submitted Bids', path: '/vendor/my-bids', icon: Send, desc: 'Resume saved drafts, review sealed bid tokens, respond to anonymous clarifications, or withdraw before deadline.' },
      { name: 'Awarded Orders', path: '/purchase-orders', icon: ShoppingBag, desc: 'Inspect and print official Purchase Orders awarded specifically to your company.' },
      { name: 'Notifications', path: '/notifications', icon: Bell, desc: 'Receive tender, clarification, and award alerts relevant to your vendor role.' },
      { name: 'Settings & Profile', path: '/settings', icon: Settings, desc: 'Update your contact details and rotate your password.' },
    ],
    restrictions: [
      'Cannot access internal staff routes (/dashboard, /requisitions, /tenders, /suppliers, /approvals, /analytics).',
      'Cannot view draft or closed tenders, competitor bids, competitor pricing, or internal evaluator notes/scores.',
      'Cannot submit or withdraw a bid after the tender submission deadline (enforced server-side in UTC).',
      'Cannot view Purchase Orders belonging to any other supplier (enforced by PostgreSQL RLS).',
    ],
    walkthrough: [
      'Register via Vendor Registration (or sign in with credentials provisioned by an Organization Administrator).',
      'Open Available Tenders to inspect tender scope, technical specifications, required documents, and submission deadline.',
      'Click Submit Bid to enter unit price, delivery lead time, warranty, payment terms, technical proposal, and upload sealed supporting documents — save as Draft or Submit Sealed Bid.',
      'Monitor My Submitted Bids to answer evaluator clarification questions anonymously; once awarded, inspect and print your official contract in Awarded Orders.',
    ],
  },
};

const LIFECYCLE_STAGES = [
  { step: '01', title: 'User Onboarding', actors: 'Admin / Vendor', desc: 'Admins provision all 4 roles via Settings → User Management, or vendors self-register via /register (auto-linking a supplier record).' },
  { step: '02', title: 'Requisition Creation', actors: 'Procurement Officer / Admin', desc: 'Itemized purchase requisitions with quantities, server-verified VAT totals, and document uploads are saved as Draft or submitted as Pending.' },
  { step: '03', title: 'Multi-Tier DOFP Approval', actors: 'Approver / Admin', desc: 'Approvals auto-route by organization DOFP spend ceilings. Authorized approvers Approve, Request Changes, or Reject with audit history.' },
  { step: '04', title: 'Tender Publication', actors: 'Procurement Officer / Admin', desc: 'Tenders define scope, specifications, budget ceiling, and submission deadline, then publish to eligible vendors.' },
  { step: '05', title: 'Sealed Anonymous Bidding', actors: 'Vendor', desc: 'Vendors save private drafts or submit sealed bids before UTC deadline. PostgreSQL generates a randomized BIDDER-XXXXXX token and stores attachments under opaque UUID paths.' },
  { step: '06', title: 'Double-Blind Evaluation & Clarifications', actors: 'Approver / Admin / Officer', desc: 'Evaluators inspect redacted proposals via get_evaluation_bids, exchange anonymous clarifications, and record technical compliance + scores via evaluate_bid.' },
  { step: '07', title: 'Auditable Disclosure & Award', actors: 'Approver / Admin', desc: 'Identity disclosure requires written justification logged permanently in identity_audit_logs. Awarding atomically closes bidding, marks non-winning bids, and issues a Purchase Order.' },
  { step: '08', title: 'Purchase Order & Analytics', actors: 'All Authorized Roles', desc: 'Staff track PO milestones (Issued → Processing → Shipped → Delivered → Completed) and live analytics; the winning vendor views and prints their awarded PO.' },
];

export default function HelpGuide() {
  const { currentUser, currentRole } = useAuth();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState(currentRole || 'admin');

  const activeGuide = ROLE_GUIDES[selectedRole] || ROLE_GUIDES.admin;
  const ActiveIcon = activeGuide.icon;
  const isViewingOwnRole = selectedRole === currentRole;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="procura-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Procura Help & Workflow Guide</h2>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              Your Role: {currentUser?.roleLabel || currentRole}
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            Procura is an enterprise procurement and supplier management platform featuring multi-tier DOFP approvals,
            database-enforced double-blind anonymous bidding, auditable identity disclosure, Purchase Order tracking,
            and live spend analytics.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate(currentRole === 'vendor' ? '/vendor/dashboard' : '/dashboard')}
          className="procura-btn-secondary shrink-0 self-start lg:self-auto"
        >
          <span>Return to Dashboard</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Role Selector */}
      <div className="procura-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Role-Based Workspace Guides</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a role below to inspect its exact responsibilities, accessible pages, security boundaries, and walkthrough.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Role guides">
          {Object.values(ROLE_GUIDES).map((role) => {
            const Icon = role.icon;
            const selected = selectedRole === role.key;
            const isMine = currentRole === role.key;
            return (
              <button
                key={role.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedRole(role.key)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{role.title.split(' (')[0]}</span>
                {isMine && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      selected ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-800'
                    }`}
                  >
                    You
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Role Details */}
        <div className="pt-2 space-y-5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-start gap-3">
            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${activeGuide.tone}`}>
              <ActiveIcon className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-slate-900">{activeGuide.title}</h4>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                  role: {activeGuide.badge}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{activeGuide.purpose}</p>
            </div>
          </div>

          {/* Accessible Modules */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Accessible Modules & Key Actions
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeGuide.modules.map((mod) => {
                const ModIcon = mod.icon;
                return (
                  <div
                    key={mod.name}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <ModIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">{mod.name}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{mod.desc}</p>
                      </div>
                    </div>
                    {isViewingOwnRole && (
                      <button
                        type="button"
                        onClick={() => navigate(mod.path)}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Walkthrough + Restrictions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-teal-50/40 border border-teal-200/70 space-y-2.5">
              <h4 className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>Practical Step-by-Step Workflow</span>
              </h4>
              <ol className="space-y-2 text-xs text-slate-700 list-decimal pl-4">
                {activeGuide.walkthrough.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ol>
            </div>

            <div className="p-4 rounded-xl bg-rose-50/40 border border-rose-200/70 space-y-2.5">
              <h4 className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <Ban className="w-4 h-4 text-rose-600" />
                <span>Access Restrictions & Enforced Boundaries</span>
              </h4>
              <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4">
                {activeGuide.restrictions.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Complete Procurement Lifecycle */}
      <div className="procura-card p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">End-to-End Procurement Lifecycle</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            How every role connects from initial account onboarding through final Purchase Order fulfillment.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {LIFECYCLE_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/60 flex flex-col justify-between space-y-2"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
                    Step {stage.step}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 truncate">{stage.actors}</span>
                </div>
                <h4 className="text-xs font-bold text-slate-900">{stage.title}</h4>
                <p className="text-[11px] text-slate-600 leading-relaxed">{stage.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Double-Blind Anonymity Governance */}
      <div className="procura-card p-4 sm:p-5 bg-gradient-to-r from-teal-50/70 via-white to-white border-teal-200/80 space-y-2">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-teal-600 shrink-0" />
          <h3 className="text-sm font-bold text-slate-900">Double-Blind Anonymous Bidding Protection</h3>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Procura enforces bidder anonymity inside PostgreSQL rather than relying on frontend masking. Direct reads on
          sealed bids and identity mappings are restricted by Row Level Security. Evaluators inspect masked bidder
          tokens (<code>BIDDER-XXXXXX</code>) and redacted document labels (<code>Sealed_Document_N</code>) until an
          authorized Administrator or Approver performs an audited identity disclosure with a written justification
          recorded permanently in <code>identity_audit_logs</code>.
        </p>
      </div>
    </div>
  );
}
