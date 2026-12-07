import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Search,
  Bell,
  HelpCircle,
  ChevronDown,
  Shield,
  LogOut,
  RefreshCw,
  Sliders,
  Menu,
  Gavel,
  FileSpreadsheet,
  ShoppingBag,
  Users2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import Modal from './Modal';
import { getInitials, timeAgo } from '../utils/formatters';

export default function Topbar({ onOpenMobileMenu }) {
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const dropdownMotion = {
    initial: prefersReduced ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 },
    transition: { duration: prefersReduced ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] },
  };
  const {
    notifications,
    markNotificationRead,
    refreshAll,
    dataLoading,
    tenders,
    requisitions,
    suppliers,
    purchaseOrders,
    addToast,
  } = useApp();
  const { currentUser, currentRole, signOut } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setShowNotifications(false);
        setShowProfileMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const routeTitles = {
    '/': { title: 'Procurement Dashboard', section: 'Overview' },
    '/dashboard': { title: 'Procurement Dashboard', section: 'Overview' },
    '/requisitions': { title: 'Requisitions Management', section: 'Purchasing' },
    '/requisitions/create': { title: 'Create New Requisition', section: 'Requisitions' },
    '/tenders': { title: 'Tender Management & Bidding', section: 'Tenders' },
    '/suppliers': { title: 'Supplier Directory & Management', section: 'Vendors' },
    '/purchase-orders': { title: 'Purchase Orders', section: 'Orders' },
    '/approvals': { title: 'Approval Center', section: 'Workflows' },
    '/analytics': { title: 'Procurement Analytics & Intelligence', section: 'Reports' },
    '/notifications': { title: 'Notification Center', section: 'Alerts' },
    '/help': { title: 'Help & Workflow Guide', section: 'Documentation' },
    '/settings': { title: 'System & Organization Settings', section: 'Preferences' },
    '/vendor/dashboard': { title: 'Vendor Portal Overview', section: 'Vendor' },
    '/vendor/tenders': { title: 'Available Tenders for Bidding', section: 'Vendor' },
    '/vendor/my-bids': { title: 'My Submitted Bids', section: 'Vendor' },
  };

  const getPageInfo = () => {
    if (location.pathname.includes('/tenders/') && location.pathname.includes('/evaluation')) {
      return { title: 'Anonymous Bid Evaluation Dossier', section: 'Tenders & Bidding' };
    }
    if (location.pathname.includes('/vendor/tenders/') && location.pathname.includes('/submit-bid')) {
      return { title: 'Submit Competitive Sealed Bid', section: 'Vendor Portal' };
    }
    if (location.pathname.includes('/requisitions/') && location.pathname.includes('/edit')) {
      return { title: 'Edit Requisition', section: 'Requisitions' };
    }
    return routeTitles[location.pathname] || { title: 'Procurement Platform', section: 'Procura' };
  };

  const currentRoute = getPageInfo();
  const unreadNotifs = (notifications || []).filter((n) => !n.read);

  // Live cross-entity global search (respecting role visibility already enforced by RLS)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results = [];

    tenders.forEach((t) => {
      if (
        t.code?.toLowerCase().includes(q) ||
        t.title?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q)
      ) {
        results.push({
          type: 'Tender',
          code: t.code,
          title: t.title,
          to: currentRole === 'vendor' ? '/vendor/tenders' : `/tenders/${t.id}/evaluation`,
          icon: Gavel,
        });
      }
    });

    if (currentRole !== 'vendor') {
      requisitions.forEach((r) => {
        if (
          r.code?.toLowerCase().includes(q) ||
          r.title?.toLowerCase().includes(q) ||
          r.department?.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Requisition',
            code: r.code,
            title: r.title,
            to: '/requisitions',
            icon: FileSpreadsheet,
          });
        }
      });

      suppliers.forEach((s) => {
        if (
          s.code?.toLowerCase().includes(q) ||
          s.name?.toLowerCase().includes(q) ||
          s.category?.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'Supplier',
            code: s.code,
            title: s.name,
            to: '/suppliers',
            icon: Users2,
          });
        }
      });
    }

    purchaseOrders.forEach((po) => {
      if (
        po.code?.toLowerCase().includes(q) ||
        po.supplier?.toLowerCase().includes(q) ||
        po.trackingNumber?.toLowerCase().includes(q)
      ) {
        results.push({
          type: 'Purchase Order',
          code: po.code,
          title: `${po.supplier} (${po.orderStatus})`,
          to: '/purchase-orders',
          icon: ShoppingBag,
        });
      }
    });

    return results.slice(0, 8);
  }, [searchQuery, tenders, requisitions, suppliers, purchaseOrders, currentRole]);

  const handleSignOut = async () => {
    setShowProfileMenu(false);
    try {
      await signOut();
      addToast('Signed out securely.', 'info');
      navigate('/login', { replace: true });
    } catch (err) {
      addToast(err.message || 'Sign out failed.', 'error');
    }
  };

  const shortRoleLabel =
    currentRole === 'admin'
      ? 'Admin'
      : currentRole === 'procurement_officer'
      ? 'Officer'
      : currentRole === 'approver'
      ? 'Approver'
      : currentRole === 'vendor'
      ? 'Vendor'
      : currentUser?.roleLabel || 'User';

  return (
    <header className="h-16 bg-white border-b border-slate-200/90 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 shadow-subtle">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="hidden 2xl:flex items-center gap-2 text-xs text-slate-500 font-medium shrink-0">
          <span>Procura</span>
          <span className="text-slate-300">/</span>
          <span className="text-slate-600 font-normal">{currentRoute.section}</span>
          <span className="text-slate-300">/</span>
        </div>
        <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
          {currentRoute.title}
        </h1>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Verified Role Badge (server-authenticated, non-spoofable) */}
        <div
          className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-teal-50 border border-teal-200/80 text-teal-800 text-xs font-semibold shrink-0"
          title={`Authenticated Role: ${currentUser?.roleLabel}`}
        >
          <Shield className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          <span className="2xl:hidden">{shortRoleLabel}</span>
          <span className="hidden 2xl:inline truncate max-w-[175px]">{currentUser?.roleLabel}</span>
        </div>

        {/* Live Global Search */}
        <div className="hidden lg:block relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Global search"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search (⌘K)..."
            className="h-9 w-44 xl:w-56 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />

          <AnimatePresence>
            {searchOpen && searchQuery.trim().length >= 2 && (
              <motion.div
                {...dropdownMotion}
                className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-elevated border border-slate-200/90 py-1.5 z-50 origin-top-right"
              >
                {searchResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-400 text-center">
                    No matching records for "{searchQuery}"
                  </div>
                ) : (
                  searchResults.map((res, idx) => {
                    const Icon = res.icon;
                    return (
                      <button
                        key={`${res.type}-${res.code}-${idx}`}
                        type="button"
                        onMouseDown={() => {
                          navigate(res.to);
                          setSearchQuery('');
                          setSearchOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-teal-50/50 flex items-center gap-2.5 text-xs cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-teal-700 text-[11px]">{res.code}</span>
                            <span className="text-[10px] text-slate-400 uppercase">{res.type}</span>
                          </div>
                          <p className="text-slate-800 truncate">{res.title}</p>
                        </div>
                      </button>
                    );
                  })
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Manual Sync */}
        <button
          type="button"
          aria-label="Refresh data from Supabase"
          onClick={() => refreshAll()}
          disabled={dataLoading}
          className="procura-icon-btn"
          title="Refresh data from Supabase"
        >
          <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin text-teal-600' : ''}`} />
        </button>

        {/* Notifications Bell */}
        <div className="relative">
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={showNotifications}
            aria-haspopup="true"
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowProfileMenu(false);
            }}
            className="relative procura-icon-btn"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-teal-500 ring-2 ring-white" />
            )}
          </button>

          <AnimatePresence>
            {showNotifications && (
              <motion.div
                {...dropdownMotion}
                className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-elevated border border-slate-200/90 py-2 z-50 origin-top-right"
              >
                <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">Notifications</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                    {unreadNotifs.length} unread
                  </span>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {(notifications || []).length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">No notifications yet.</div>
                  ) : (
                    (notifications || []).slice(0, 5).map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          markNotificationRead(n.id);
                          navigate(n.link);
                          setShowNotifications(false);
                        }}
                        className={`p-3 text-xs cursor-pointer transition-colors ${
                          n.read ? 'hover:bg-slate-50 opacity-80' : 'bg-teal-50/20 hover:bg-teal-50/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-slate-900 leading-tight">{n.title}</span>
                          <span className="text-[10px] text-slate-400 whitespace-nowrap">
                            {timeAgo(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="px-4 py-2 border-t border-slate-100 text-center">
                  <button
                    onClick={() => {
                      navigate('/notifications');
                      setShowNotifications(false);
                    }}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    View all notifications →
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Help Modal */}
        <button
          type="button"
          aria-label="Governance and Anonymous Bidding Protocol"
          onClick={() => setShowHelpModal(true)}
          className="procura-icon-btn"
          title="Governance & Anonymous Bidding Protocol"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <div className="h-5 w-[1px] bg-slate-200 hidden sm:block" />

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            aria-label="Account menu"
            aria-expanded={showProfileMenu}
            aria-haspopup="menu"
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowNotifications(false);
            }}
            className="flex items-center gap-2 py-1 pl-1 pr-1.5 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-teal-600 text-white font-bold text-xs flex items-center justify-center ring-1 ring-teal-200 shrink-0">
              {getInitials(currentUser?.name)}
            </div>
            <div className="hidden md:flex flex-col min-w-0">
              <span
                className="text-xs font-semibold text-slate-800 leading-tight truncate max-w-[165px]"
                title={currentUser?.name}
              >
                {currentUser?.name}
              </span>
              <span
                className="text-[10px] text-slate-500 truncate max-w-[165px]"
                title={currentUser?.email}
              >
                {currentUser?.email}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <AnimatePresence>
            {showProfileMenu && (
              <motion.div
                {...dropdownMotion}
                className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-elevated border border-slate-200/90 py-2 z-50 origin-top-right"
              >
                <div className="px-4 py-2 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-900">{currentUser?.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{currentUser?.email}</p>
                  <span className="mt-1 inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                    {currentUser?.roleLabel}
                  </span>
                </div>

                <div className="py-1 text-xs text-slate-700">
                  <button
                    onClick={() => {
                      navigate('/settings');
                      setShowProfileMenu(false);
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                  >
                    <span>Profile & Preferences</span>
                    <Sliders className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    onClick={handleSignOut}
                    className="w-full text-left px-4 py-2 text-rose-600 hover:bg-rose-50 flex items-center justify-between cursor-pointer"
                  >
                    <span>Sign Out / Switch Account</span>
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Modal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        title="Procura Security & Double-Blind Anonymous Bidding Protocol"
        subtitle="Server-Enforced Governance & Row Level Security"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs text-slate-600">
          <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1">
            <h4 className="font-semibold text-teal-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-600" />
              Database-Enforced Double-Blind Anonymity
            </h4>
            <p className="text-teal-800 leading-relaxed">
              Submitted vendor bids are sealed in PostgreSQL and assigned a randomized anonymous token (<code>BIDDER-XXXX</code>). Direct table queries on sealed bids are blocked by Row Level Security; evaluation endpoints redact company identities server-side until formally disclosed.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 text-sm">Active Enforcement Rules:</h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-700">
              <li>Vendors can only access published tenders, their own submitted bids, and Purchase Orders awarded to them.</li>
              <li>Competitor proposals, pricing, and internal evaluation notes are strictly inaccessible to vendors.</li>
              <li>Identity disclosure requires an Approver or Administrator role plus a documented justification, permanently logged in an append-only audit trail.</li>
            </ul>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setShowHelpModal(false);
                navigate('/help');
              }}
              className="procura-btn-primary"
            >
              <span>Open Full Role & Workflow Guide</span>
            </button>
          </div>
        </div>
      </Modal>
    </header>
  );
}
