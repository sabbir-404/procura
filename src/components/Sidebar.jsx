import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Users2,
  BookOpen,
  ShoppingBag,
  CheckSquare,
  BarChart3,
  Settings,
  Sparkles,
  Building2,
  ChevronLeft,
  ChevronRight,
  Gavel,
  Bell,
  Send,
  Store,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({ isCollapsed, setIsCollapsed, mobileOpen, setMobileOpen }) {
  const location = useLocation();
  const prefersReduced = useReducedMotion();
  const { approvals, tenders, notifications, purchaseOrders } = useApp();
  const { currentUser, currentRole } = useAuth();

  const pendingApprovalsCount = approvals.filter((a) => a.status === 'Pending').length;
  const unreadNotifsCount = notifications.filter((n) => !n.read).length;
  const activeTendersCount = tenders.filter(
    (t) => t.status === 'Published' || t.status === 'Under Evaluation'
  ).length;
  const publishedTendersCount = tenders.filter((t) => t.status === 'Published').length;

  const getNavItems = () => {
    if (currentRole === 'vendor') {
      return [
        { name: 'Vendor Dashboard', to: '/vendor/dashboard', icon: LayoutDashboard },
        { name: 'Available Tenders', to: '/vendor/tenders', icon: Gavel, badgeCount: publishedTendersCount },
        { name: 'My Submitted Bids', to: '/vendor/my-bids', icon: Send },
        { name: 'Awarded Orders', to: '/purchase-orders', icon: ShoppingBag, badgeCount: purchaseOrders.length },
        { name: 'Notifications', to: '/notifications', icon: Bell, badgeCount: unreadNotifsCount },
        { name: 'Help & Guide', to: '/help', icon: BookOpen },
        { name: 'Settings & Profile', to: '/settings', icon: Settings },
      ];
    }

    if (currentRole === 'approver') {
      return [
        { name: 'Overview', to: '/dashboard', icon: LayoutDashboard },
        { name: 'Approval Center', to: '/approvals', icon: CheckSquare, badgeCount: pendingApprovalsCount },
        { name: 'Requisitions', to: '/requisitions', icon: FileSpreadsheet },
        { name: 'Tenders & Evaluation', to: '/tenders', icon: Gavel, badge: 'Blind' },
        { name: 'Suppliers Directory', to: '/suppliers', icon: Users2 },
        { name: 'Purchase Orders', to: '/purchase-orders', icon: ShoppingBag },
        { name: 'Procurement Analytics', to: '/analytics', icon: BarChart3 },
        { name: 'Notifications', to: '/notifications', icon: Bell, badgeCount: unreadNotifsCount },
        { name: 'Help & Guide', to: '/help', icon: BookOpen },
        { name: 'Settings', to: '/settings', icon: Settings },
      ];
    }

    if (currentRole === 'procurement_officer') {
      return [
        { name: 'Overview', to: '/dashboard', icon: LayoutDashboard },
        { name: 'Requisitions', to: '/requisitions', icon: FileSpreadsheet },
        { name: 'Tenders & Bidding', to: '/tenders', icon: Gavel, badgeCount: activeTendersCount },
        { name: 'Suppliers Directory', to: '/suppliers', icon: Users2 },
        { name: 'Purchase Orders', to: '/purchase-orders', icon: ShoppingBag },
        { name: 'Analytics', to: '/analytics', icon: BarChart3 },
        { name: 'Notifications', to: '/notifications', icon: Bell, badgeCount: unreadNotifsCount },
        { name: 'Help & Guide', to: '/help', icon: BookOpen },
        { name: 'Settings', to: '/settings', icon: Settings },
      ];
    }

    return [
      { name: 'Overview', to: '/dashboard', icon: LayoutDashboard },
      { name: 'Requisitions', to: '/requisitions', icon: FileSpreadsheet },
      { name: 'Tenders & Bidding', to: '/tenders', icon: Gavel, badgeCount: activeTendersCount },
      { name: 'Suppliers Directory', to: '/suppliers', icon: Users2 },
      { name: 'Purchase Orders', to: '/purchase-orders', icon: ShoppingBag },
      { name: 'Approval Center', to: '/approvals', icon: CheckSquare, badgeCount: pendingApprovalsCount },
      { name: 'Analytics', to: '/analytics', icon: BarChart3 },
      { name: 'Notifications', to: '/notifications', icon: Bell, badgeCount: unreadNotifsCount },
      { name: 'Help & Guide', to: '/help', icon: BookOpen },
      { name: 'Settings', to: '/settings', icon: Settings },
    ];
  };

  const navItems = getNavItems();

  const renderSidebarContent = (collapsed = false) => (
    <>
      <div className="h-16 px-4 border-b border-slate-100 flex items-center justify-between">
        <NavLink
          to={currentRole === 'vendor' ? '/vendor/dashboard' : '/dashboard'}
          onClick={() => setMobileOpen?.(false)}
          className="flex items-center gap-3 group overflow-hidden"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 flex items-center justify-center text-white shadow-sm shadow-teal-500/20 group-hover:scale-105 transition-transform shrink-0">
            <Sparkles className="w-5 h-5 text-teal-100" />
          </div>
          {!collapsed && (
            <div className="flex flex-col truncate">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold text-slate-900 tracking-tight">Procura</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200/60 uppercase tracking-wider">
                  Live
                </span>
              </div>
              <span className="text-[11px] text-slate-600 font-medium -mt-0.5">Procurement Platform</span>
            </div>
          )}
        </NavLink>

        {mobileOpen ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close Menu"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          setIsCollapsed && (
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden lg:block p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )
        )}
      </div>

      <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {!collapsed && (
          <div className="px-3 mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              {currentRole === 'vendor' ? 'Vendor Portal' : 'Navigation'}
            </span>
            <span className="text-[10px] font-medium text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
              {currentUser?.roleLabel?.split(' ')[0] || 'User'}
            </span>
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.to === '/dashboard' || item.to === '/vendor/dashboard'
              ? location.pathname === item.to || (item.to === '/dashboard' && location.pathname === '/')
              : location.pathname.startsWith(item.to);

          return (
            <NavLink
              key={item.name}
              to={item.to}
              onClick={() => setMobileOpen?.(false)}
              title={collapsed ? item.name : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
              } rounded-xl text-xs font-medium transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 focus-visible:ring-inset ${
                isActive
                  ? 'bg-teal-50/90 text-teal-800 font-semibold border border-teal-200/80 shadow-subtle'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
              }`}
            >
              {isActive && !collapsed && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-teal-600"
                />
              )}
              <div className="flex items-center gap-3">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-teal-600' : 'text-slate-600'
                  }`}
                />
                {!collapsed && <span>{item.name}</span>}
              </div>

              {!collapsed && item.badge && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-teal-100/70 text-teal-700 border border-teal-200/60">
                  {item.badge}
                </span>
              )}

              {!collapsed && item.badgeCount > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                  {item.badgeCount}
                </span>
              )}

              {collapsed && item.badgeCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 absolute top-2 right-2" />
              )}
            </NavLink>
          );
        })}
      </div>

      <div className="p-3 border-t border-slate-100">
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 font-bold text-xs flex items-center justify-center shrink-0">
              {currentRole === 'vendor' ? (
                <Store className="w-4 h-4 text-teal-700" />
              ) : (
                <Building2 className="w-4 h-4 text-teal-700" />
              )}
            </div>
            {!collapsed && (
              <div className="flex flex-col truncate">
                <span className="text-xs font-semibold text-slate-800 leading-tight truncate">
                  {currentUser?.organization || 'Procura'}
                </span>
                <span className="text-[10px] text-teal-700 font-medium truncate">
                  {currentUser?.roleLabel}
                </span>
              </div>
            )}
          </div>
          {!collapsed && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-200/60 mt-1.5">
              <span>Currency: BDT (৳)</span>
              <span className="font-medium text-emerald-700 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Connected
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex bg-white border-r border-slate-200/90 flex-col shrink-0 select-none h-screen sticky top-0 z-30 transition-all duration-200 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarContent(isCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={prefersReduced ? { x: 0 } : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReduced ? { x: 0 } : { x: '-100%' }}
              transition={{ duration: prefersReduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col z-10 shadow-2xl"
            >
              {renderSidebarContent(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
