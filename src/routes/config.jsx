import React, { lazy } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Placeholder from '../components/Placeholder';

// Layouts
import AuthLayout from '../components/Auth/AuthLayout';
import DashboardLayout from '../components/layout/DashboardLayout';

// Guards
import AuthGuard from '../components/guards/AuthGuard';
import GuestGuard from '../components/guards/GuestGuard';
import CustomerOnlyGuard from '../components/guards/CustomerOnlyGuard';
import VendorOnlyGuard from '../components/guards/VendorOnlyGuard';
import CustomerStoreRouteGuard from '../components/guards/CustomerStoreRouteGuard';
import CustomerHomeRedirect from '../components/routing/CustomerHomeRedirect';

// Lazy Pages
const LoginForm = lazy(() => import('../components/Auth/LoginForm').then(m => ({ default: m.LoginForm })));
const RegisterForm = lazy(() => import('../components/Auth/RegisterForm').then(m => ({ default: m.RegisterForm })));
const TermsPage = lazy(() => import('../components/Auth/TermsPage').then(m => ({ default: m.TermsPage })));
const VerificationForm = lazy(() => import('../components/Auth/VerificationForm').then(m => ({ default: m.VerificationForm })));
const Profile = lazy(() => import('../pages/customer/Profile'));
const Shopping = lazy(() => import('../pages/customer/Shopping'));
const Cart = lazy(() => import('../pages/customer/Cart'));
const Checkout = lazy(() => import('../pages/customer/Checkout'));
const Orders = lazy(() => import('../pages/customer/Orders'));
const OrderSuccess = lazy(() => import('../pages/customer/OrderSuccess'));
const Projects = lazy(() => import('../pages/customer/Projects'));
const ProjectDetails = lazy(() => import('../pages/customer/ProjectDetails'));
const ProjectCheckout = lazy(() => import('../pages/customer/ProjectCheckout'));
const ProjectBids = lazy(() => import('../pages/customer/ProjectBids'));
const Inspire = lazy(() => import('../pages/customer/Inspire'));
const InspireCallback = lazy(() => import('../pages/customer/InspireCallback'));
const VendorProfile = lazy(() => import('../pages/customer/VendorProfile'));
const ProductDetails = lazy(() => import('../pages/customer/ProductDetails'));
const SimilarProducts = lazy(() => import('../pages/customer/SimilarProducts'));
const VendorKyc = lazy(() => import('../pages/vendor/Kyc'));
const VendorShop = lazy(() => import('../pages/vendor/Shop'));
const VendorExplore = lazy(() => import('../pages/vendor/Explore'));
const VendorExploreProject = lazy(() => import('../pages/vendor/ExploreProject'));
const VendorBids = lazy(() => import('../pages/vendor/Bids'));
const VendorBidsView = lazy(() => import('../pages/vendor/BidsView'));
const VendorProjects = lazy(() => import('../pages/vendor/Projects'));
const VendorManageProject = lazy(() => import('../pages/vendor/ManageProject'));
const VendorReviews = lazy(() => import('../pages/vendor/VendorReviews'));
const VendorGuidelines = lazy(() => import('../pages/vendor/VendorGuidelines'));
const Messages = lazy(() => import('../pages/chat/Messages'));
const Faq = lazy(() => import('../pages/customer/Faq'));
const Unsubscribe = lazy(() => import('../pages/public/Unsubscribe'));
const TrackParcel = lazy(() => import('../pages/public/TrackParcel'));

function DashboardToCustomerRedirect() {
  const location = useLocation();
  const nextPath = String(location?.pathname || '/dashboard').replace(/^\/dashboard(?=\/|$)/, '/customer');
  const next = `${nextPath}${location?.search || ''}${location?.hash || ''}`;
  return <Navigate to={next} replace />;
}

export const routes = [
  // --- AUTH ROUTES ---
  {
    path: '/',
    element: (
      <GuestGuard>
        <AuthLayout />
      </GuestGuard>
    ),
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: 'login', element: <LoginForm /> },
      { path: 'register', element: <RegisterForm /> },
      { path: 'terms', element: <TermsPage /> },
      { path: 'verification', element: <VerificationForm /> }
    ]
  },
  
  // --- CUSTOMER ROUTES---
  {
    path: '/customer',
    element: (
      <AuthGuard>
        <CustomerOnlyGuard>
          <DashboardLayout />
        </CustomerOnlyGuard>
      </AuthGuard>
    ),
    children: [
      { index: true, element: <CustomerHomeRedirect /> },
    
      { path: 'shopping', element: <Shopping /> },
      {
        path: 'shopping/:id',
        element: (
          <CustomerStoreRouteGuard requireCatalog>
            <ProductDetails />
          </CustomerStoreRouteGuard>
        ),
      },
      {
        path: 'shopping/:id/similar',
        element: (
          <CustomerStoreRouteGuard requireCatalog>
            <SimilarProducts />
          </CustomerStoreRouteGuard>
        ),
      },
      {
        path: 'cart',
        element: (
          <CustomerStoreRouteGuard requirePurchasing>
            <Cart />
          </CustomerStoreRouteGuard>
        ),
      },
      {
        path: 'checkout',
        element: (
          <CustomerStoreRouteGuard requirePurchasing>
            <Checkout />
          </CustomerStoreRouteGuard>
        ),
      },
      {
        path: 'orders',
        element: (
          <CustomerStoreRouteGuard requirePurchasing>
            <Orders />
          </CustomerStoreRouteGuard>
        ),
      },
      {
        path: 'orders/success',
        element: (
          <CustomerStoreRouteGuard requirePurchasing>
            <OrderSuccess />
          </CustomerStoreRouteGuard>
        ),
      },

      { 
        path: 'profile', 
        element: <Profile />
      },
      {
        path: 'faq',
        element: <Faq />,
      },
      { 
        path: 'projects', 
        element: <Projects />
      },
      {
        path: 'projects/:id',
        element: <ProjectDetails />,
      },
      {
        path: 'projects/:id/checkout',
        element: <ProjectCheckout />,
      },
      {
        path: 'projects/:id/bids',
        element: <ProjectBids />,
      },
      { path: 'inspire', element: <Inspire /> },
      { path: 'inspire/pinterest-callback', element: <InspireCallback /> },
      {
        path: 'vendors/:vendorId',
        element: <VendorProfile />,
      },
      { 
        path: 'messages', 
        element: <Messages />
      }
    ]
  },

  // --- BACKWARD COMPAT: /dashboard/* -> /customer/* ---
  {
    path: '/dashboard/*',
    element: <DashboardToCustomerRedirect />,
  },

  // --- VENDOR ROUTES ---
  {
    path: '/vendor',
    element: (
      <AuthGuard>
        <VendorOnlyGuard>
          <DashboardLayout />
        </VendorOnlyGuard>
      </AuthGuard>
    ),
    children: [
      { index: true, element: <Navigate to="/vendor/shop" replace /> },
      { path: 'explore', element: <VendorExplore /> },
      { path: 'explore/:id', element: <VendorExploreProject /> },
      { path: 'bids', element: <VendorBids /> },
      { path: 'bids/:id', element: <VendorBidsView /> },
      { path: 'projects', element: <VendorProjects /> },
      // Backward compatible paths
      { path: 'projects/assignment-requests', element: <Navigate to="/vendor/projects?tab=pending" replace /> },
      { path: 'projects/assigned', element: <Navigate to="/vendor/projects?tab=active" replace /> },
      { path: 'projects/:id', element: <VendorManageProject /> },
      { path: 'shop', element: <VendorShop /> },
      { path: 'kyc', element: <VendorKyc /> },
      { path: 'profile', element: <Profile /> },
      { path: 'reviews', element: <VendorReviews /> },
      { path: 'diamond-guidelines', element: <VendorGuidelines /> },
      { path: 'guidelines', element: <Navigate to="/vendor/diamond-guidelines" replace /> },
      { path: 'faq', element: <Faq /> },
      { path: 'messages', element: <Messages /> }
    ]
  },
  
  // --- FALLBACK ---
  // Public: reached from email links whether or not the user is signed in.
  { path: '/unsubscribe', element: <Unsubscribe /> },
  // Public: parcel tracking linked from the invoice / dispatch email.
  { path: '/track/:docket', element: <TrackParcel /> },

  { path: '*', element: <Navigate to="/login" replace /> }
];
