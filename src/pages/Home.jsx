import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  ShieldCheck,
  Lock,
  FileSpreadsheet,
  Gavel,
  Scale,
  ShoppingBag,
  BarChart3,
  CheckCircle2,
  ArrowRight,
  Building2,
  Store,
  Users2,
  FileCheck2,
  Menu,
  X,
  Clock,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FadeInSection, StaggerContainer, StaggerItem } from '../components/MotionPrimitives';

const FEATURES = [
  {
    icon: Lock,
    title: 'Double-Blind Anonymous Bidding',
    description:
      'Vendor bids are sealed in PostgreSQL with randomized bidder tokens. Evaluators assess technical merit and pricing objectively while corporate identities stay server-masked until auditable disclosure.',
  },
  {
    icon: FileCheck2,
    title: 'Multi-Tier DOFP Approvals',
    description:
      'Automate Delegation of Financial Powers routing based on configurable spend ceilings, supporting Approve, Reject, and Request Changes with full history.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Centralized Requisitions',
    description:
      'Capture line items, specifications, server-verified VAT calculations, and encrypted supporting documents from draft through final authorization.',
  },
  {
    icon: Scale,
    title: 'Structured Bid Evaluation & Clarifications',
    description:
      'Review sealed vendor quotations side-by-side across pricing, delivery SLA, warranty, and technical compliance, exchange blind clarifications, and record committee scores.',
  },
  {
    icon: ShoppingBag,
    title: 'Purchase Order & Fulfillment Tracking',
    description:
      'Automatically convert awarded bids or approved requisitions into binding Purchase Orders with milestone timelines, payment states, and printable documents.',
  },
  {
    icon: BarChart3,
    title: 'Live Spend Analytics & Audit Trails',
    description:
      'Monitor real-time spend trajectories, departmental allocation, vendor concentration, and immutable identity disclosure logs backed directly by PostgreSQL.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Requisition & Specification',
    desc: 'Internal departments submit itemized requisitions with budget estimates and technical attachments.',
  },
  {
    step: '02',
    title: 'DOFP Multi-Tier Sign-Off',
    desc: 'Requests route automatically to authorized Approvers and Executive Directors based on spend thresholds.',
  },
  {
    step: '03',
    title: 'Tender & Sealed Vendor Bids',
    desc: 'Procurement publishes tenders; registered vendors submit encrypted, duplicate-protected sealed bids.',
  },
  {
    step: '04',
    title: 'Blind Evaluation & Audit Reveal',
    desc: 'Committees score masked tokens objectively. Identity disclosure requires written justification logged permanently.',
  },
  {
    step: '05',
    title: 'Contract Award & PO Fulfillment',
    desc: 'Awarding a bid atomically generates a Purchase Order, updates supplier metrics, and notifies the winning vendor.',
  },
];

export default function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, currentRole, authLoading } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!authLoading && isAuthenticated && currentRole) {
      navigate(currentRole === 'vendor' ? '/vendor/dashboard' : '/dashboard', { replace: true });
    }
  }, [authLoading, isAuthenticated, currentRole, navigate]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-teal-500 selection:text-white">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 flex items-center justify-center text-white shadow-sm shadow-teal-600/20 group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5 text-teal-100" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold text-slate-900 tracking-tight leading-none">
                Procura
              </span>
              <span className="text-[10px] font-semibold text-teal-700 uppercase tracking-wider mt-0.5">
                Enterprise Procurement
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold text-slate-600">
            <a href="#overview" className="hover:text-teal-700 transition-colors">
              Overview
            </a>
            <a href="#features" className="hover:text-teal-700 transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-teal-700 transition-colors">
              Workflow
            </a>
            <a href="#benefits" className="hover:text-teal-700 transition-colors">
              Benefits
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Link
              to="/login"
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm shadow-teal-600/20 transition-all inline-flex items-center gap-1.5"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Vendor Registration</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Nav */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-3 text-xs font-semibold">
            <div className="flex flex-col space-y-2 text-slate-700">
              <a href="#overview" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Overview
              </a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Features
              </a>
              <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Workflow
              </a>
              <a href="#benefits" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Benefits
              </a>
            </div>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <Link
                to="/login"
                className="w-full py-2.5 text-center rounded-lg border border-slate-200 text-slate-800 bg-slate-50"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="w-full py-2.5 text-center rounded-lg bg-teal-600 text-white"
              >
                Vendor Registration
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-900 text-white">
        <div className="absolute -top-24 right-1/4 w-[28rem] h-[28rem] bg-teal-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 left-1/4 w-[24rem] h-[24rem] bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7 space-y-6"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-200 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
                <span>Double-Blind Bidding • Row-Level Security • Audit Ready</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-white">
                Enterprise Procurement Built for{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-300 to-emerald-300">
                  Transparency & Control
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                Procura unifies internal requisitions, multi-tier financial approvals, sealed double-blind vendor tenders, purchase orders, and live spend analytics in one secure platform.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  to="/register"
                  className="px-6 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm shadow-lg shadow-teal-500/20 transition-all inline-flex items-center justify-center gap-2 hover:-translate-y-0.5"
                >
                  <Store className="w-4 h-4" />
                  <span>Vendor Registration</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm transition-all inline-flex items-center justify-center gap-2"
                >
                  <span>Sign In to Platform</span>
                </Link>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                  Role-Based Access Control
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                  Sealed Vendor Isolation
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                  Immutable Disclosure Logs
                </span>
              </div>
            </motion.div>

            {/* Architectural Preview Card */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-teal-500/20 border border-teal-400/30">
                      <Lock className="w-4 h-4 text-teal-300" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Double-Blind Evaluation Engine</p>
                      <p className="text-[11px] text-slate-400">Database-enforced identity protection</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    RLS Active
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  {[
                    {
                      icon: Gavel,
                      label: 'Sealed Bid Tokenization',
                      status: 'Identity Masked',
                      desc: 'Vendors receive unique BIDDER-XXXX tokens; competitor bids remain strictly private.',
                    },
                    {
                      icon: ShieldCheck,
                      label: 'Committee Blind Scoring',
                      status: 'Objective Matrix',
                      desc: 'Evaluators score technical compliance, delivery SLA, warranty, and commercial price.',
                    },
                    {
                      icon: FileCheck2,
                      label: 'Auditable Identity Disclosure',
                      status: 'Append-Only Log',
                      desc: 'Disclosure requires written business justification recorded with actor and timestamp.',
                    },
                    {
                      icon: ShoppingBag,
                      label: 'Atomic Purchase Order Generation',
                      status: 'End-to-End Sync',
                      desc: 'Awarding a contract creates the PO, updates supplier metrics, and alerts stakeholders.',
                    },
                  ].map((row) => {
                    const Icon = row.icon;
                    return (
                      <div
                        key={row.label}
                        className="p-3 rounded-xl bg-slate-900/70 border border-white/10 flex items-start gap-3"
                      >
                        <div className="p-1.5 rounded-lg bg-teal-500/15 text-teal-300 shrink-0 mt-0.5">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">{row.label}</span>
                            <span className="text-[10px] font-mono text-teal-300 shrink-0">
                              {row.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{row.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Platform Overview */}
      <section id="overview" className="py-16 sm:py-20 bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Platform Overview
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              One authoritative system for internal buyers and external suppliers
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Eliminate fragmented spreadsheets, email-based RFQ chasing, and opaque vendor evaluations. Procura enforces clear role separation between Administrators, Procurement Officers, Evaluation Committees, and External Vendors.
            </p>
          </FadeInSection>

          <StaggerContainer className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: Layers,
                title: 'Structured Purchasing Control',
                desc: 'Standardize requisitions, line-item specifications, VAT calculations, and supporting documentation before budgets are committed.',
              },
              {
                icon: Lock,
                title: 'Fair Competitive Tendering',
                desc: 'Server-side Row Level Security ensures vendors only see published tenders and their own submissions—never competitors or internal notes.',
              },
              {
                icon: Clock,
                title: 'Real-Time Operational Visibility',
                desc: 'Track every approval tier, tender deadline, purchase order milestone, and supplier performance indicator from live database queries.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.title}>
                  <div className="h-full p-6 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 hover:bg-white hover:shadow-card transition-all">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/70 text-teal-700 flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </div>
      </section>

      {/* Key Features */}
      <section id="features" className="py-16 sm:py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Key Capabilities
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Purpose-built modules for enterprise procurement teams
            </h2>
            <p className="mt-2.5 text-sm text-slate-600">
              Every module is connected to PostgreSQL with transactional integrity and granular role permissions.
            </p>
          </FadeInSection>

          <StaggerContainer className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <StaggerItem key={feat.title}>
                  <div className="h-full bg-white p-6 rounded-2xl border border-slate-200/90 shadow-card hover:shadow-elevated hover:border-teal-300/80 hover:-translate-y-0.5 transition-all">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/70 text-teal-700 flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{feat.title}</h3>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">{feat.description}</p>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </div>
      </section>

      {/* End-to-End Procurement Workflow */}
      <section id="workflow" className="py-16 sm:py-20 bg-white border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Procurement Lifecycle
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              From initial request to verified delivery in five governed stages
            </h2>
          </FadeInSection>

          <StaggerContainer className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {WORKFLOW_STEPS.map((wf) => (
              <StaggerItem key={wf.step}>
                <div className="h-full p-5 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 hover:bg-white transition-all flex flex-col">
                  <span className="text-xs font-mono font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full self-start">
                    Step {wf.step}
                  </span>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{wf.title}</h3>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">{wf.desc}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* Role Benefits & CTA */}
      <section id="benefits" className="py-16 sm:py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <FadeInSection>
              <div className="h-full bg-white p-7 rounded-2xl border border-slate-200/90 shadow-card space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-900 text-white">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">For Procurement Organizations</h3>
                    <p className="text-xs text-slate-500">Administrators, Officers & Evaluation Committees</p>
                  </div>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-700">
                  {[
                    'Enforce DOFP approval thresholds and multi-tier accountability automatically.',
                    'Eliminate vendor bias with server-masked double-blind tender evaluation.',
                    'Centralize supplier profiles, contracts, PO fulfillment, and spend analytics.',
                    'Provision and manage internal staff roles exclusively under Administrator control.',
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-800"
                  >
                    <span>Sign in to Internal Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </FadeInSection>

            <FadeInSection delay={0.08}>
              <div className="h-full bg-white p-7 rounded-2xl border border-teal-200 shadow-card space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-teal-600 text-white">
                    <Users2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">For External Vendors & Suppliers</h3>
                    <p className="text-xs text-slate-500">Dedicated Self-Service Vendor Portal</p>
                  </div>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-700">
                  {[
                    'Register your business online and automatically establish your verified supplier profile.',
                    'Browse published procurement tenders with full specifications and required documents.',
                    'Submit sealed bids with encrypted document uploads and guaranteed bid confidentiality.',
                    'Respond to committee clarifications and track awarded Purchase Orders in real time.',
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition-all"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Register as a Vendor</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </FadeInSection>
          </div>

          {/* Bottom CTA Banner */}
          <FadeInSection>
            <div className="rounded-2xl p-8 sm:p-10 bg-gradient-to-r from-slate-900 via-slate-900 to-teal-950 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-slate-800 shadow-elevated">
              <div className="max-w-xl">
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Ready to participate in transparent corporate tenders?
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Register your supplier organization in minutes or sign in with your existing Procura credentials.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/register"
                  className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs transition-all inline-flex items-center gap-1.5"
                >
                  <span>Vendor Registration</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/login"
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs transition-all"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 block">Procura Procurement Platform</span>
              <span className="text-[11px] text-slate-500">
                Secured by Supabase Auth, PostgreSQL RLS & Encrypted Document Storage
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-medium">
            <a href="#overview" className="hover:text-teal-700">Overview</a>
            <a href="#features" className="hover:text-teal-700">Features</a>
            <a href="#workflow" className="hover:text-teal-700">Workflow</a>
            <Link to="/register" className="text-teal-700 font-semibold hover:underline">
              Vendor Registration
            </Link>
            <Link to="/login" className="text-slate-800 font-semibold hover:underline">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
