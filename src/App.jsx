import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import Home from './pages/Home';
import Login from './pages/auth/Login';
import RegisterVendor from './pages/auth/RegisterVendor';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Requisitions = lazy(() => import('./pages/Requisitions'));
const CreateRequisition = lazy(() => import('./pages/CreateRequisition'));
const Tenders = lazy(() => import('./pages/tenders/Tenders'));
const AnonymousEvaluation = lazy(() => import('./pages/tenders/AnonymousEvaluation'));
const Suppliers = lazy(() => import('./pages/Suppliers'));
const Quotations = lazy(() => import('./pages/Quotations'));
const PurchaseOrders = lazy(() => import('./pages/PurchaseOrders'));
const Approvals = lazy(() => import('./pages/Approvals'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Notifications = lazy(() => import('./pages/notifications/Notifications'));
const Settings = lazy(() => import('./pages/settings/Settings'));

const VendorDashboard = lazy(() => import('./pages/vendor/VendorDashboard'));
const VendorTenders = lazy(() => import('./pages/vendor/VendorTenders'));
const SubmitBid = lazy(() => import('./pages/vendor/SubmitBid'));
const MyBids = lazy(() => import('./pages/vendor/MyBids'));

const INTERNAL_ROLES = ['admin', 'procurement_officer', 'approver'];
const ALL_ROLES = ['admin', 'procurement_officer', 'approver', 'vendor'];

function FallbackRedirect() {
  const { currentRole, authLoading, isAuthenticated } = useAuth();
  if (authLoading) return null;
  if (!isAuthenticated) return <Navigate to="/" replace />;
  return <Navigate to={currentRole === 'vendor' ? '/vendor/dashboard' : '/dashboard'} replace />;
}

function PageFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-slate-400 gap-2 text-xs">
      <Loader2 className="w-5 h-5 text-teal-600 animate-spin" />
      <span>Loading workspace...</span>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AuthProvider>
          <AppProvider>
            <BrowserRouter>
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/" element={<Home />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<RegisterVendor />} />

                  {/* Authenticated Application Shell */}
                  <Route
                    element={
                      <ProtectedRoute allowedRoles={ALL_ROLES}>
                        <DashboardLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route
                      path="/dashboard"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <Dashboard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/requisitions"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <Requisitions />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/requisitions/create"
                      element={
                        <ProtectedRoute allowedRoles={['admin', 'procurement_officer']}>
                          <CreateRequisition />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/requisitions/:id/edit"
                      element={
                        <ProtectedRoute allowedRoles={['admin', 'procurement_officer']}>
                          <CreateRequisition />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/tenders"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <Tenders />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/tenders/:id/evaluation"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <AnonymousEvaluation />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/vendor/dashboard"
                      element={
                        <ProtectedRoute allowedRoles={['vendor']}>
                          <VendorDashboard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/vendor/tenders"
                      element={
                        <ProtectedRoute allowedRoles={['vendor']}>
                          <VendorTenders />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/vendor/tenders/:id/submit-bid"
                      element={
                        <ProtectedRoute allowedRoles={['vendor']}>
                          <SubmitBid />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/vendor/my-bids"
                      element={
                        <ProtectedRoute allowedRoles={['vendor']}>
                          <MyBids />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/suppliers"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <Suppliers />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/quotations"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <Quotations />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/purchase-orders"
                      element={
                        <ProtectedRoute allowedRoles={ALL_ROLES}>
                          <PurchaseOrders />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/approvals"
                      element={
                        <ProtectedRoute allowedRoles={['admin', 'approver']}>
                          <Approvals />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/analytics"
                      element={
                        <ProtectedRoute allowedRoles={INTERNAL_ROLES}>
                          <Analytics />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/notifications"
                      element={
                        <ProtectedRoute allowedRoles={ALL_ROLES}>
                          <Notifications />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <ProtectedRoute allowedRoles={ALL_ROLES}>
                          <Settings />
                        </ProtectedRoute>
                      }
                    />
                  </Route>

                  <Route path="*" element={<FallbackRedirect />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AppProvider>
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
