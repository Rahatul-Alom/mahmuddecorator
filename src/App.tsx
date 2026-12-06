import { MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/public/Navbar';
import { Footer } from './components/public/Footer';
import { FloatingWhatsApp } from './components/public/FloatingWhatsApp';
import { SeoManager } from './components/SeoManager';
import { HomePage } from './pages/public/HomePage';
import { ServicesPage } from './pages/public/ServicesPage';
import { ServiceDetailPage } from './pages/public/ServiceDetailPage';
import { GalleryPage } from './pages/public/GalleryPage';
import { AboutPage } from './pages/public/AboutPage';
import { ReviewsPage } from './pages/public/ReviewsPage';
import { ContactPage } from './pages/public/ContactPage';
import { BookingPage } from './pages/public/BookingPage';
import { BookingStatusPage } from './pages/public/BookingStatusPage';
import { AdminLogin } from './pages/admin/AdminLogin';
import { AdminLayout } from './components/admin/AdminLayout';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminBookings } from './pages/admin/AdminBookings';
import { AdminCalendar } from './pages/admin/AdminCalendar';
import { AdminCustomers } from './pages/admin/AdminCustomers';
import { AdminServices } from './pages/admin/AdminServices';
import { AdminProducts } from './pages/admin/AdminProducts';
import { AdminEquipment } from './pages/admin/AdminEquipment';
import { AdminInvoices } from './pages/admin/AdminInvoices';
import { AdminReviews } from './pages/admin/AdminReviews';
import { AdminNotifications } from './pages/admin/AdminNotifications';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminSettings } from './pages/admin/AdminSettings';

function AppRouter() {
  const { currentPath, adminToken, navigate, authChecking } = useApp();
  const pathOnly = currentPath.split('?')[0].replace(/\/+$/, '') || '/';

  // Admin routes
  if (pathOnly === '/admin' || pathOnly.startsWith('/admin/')) {
    if (authChecking) {
      return (
        <div className="min-h-screen bg-[#1F1930] flex items-center justify-center" role="status" aria-live="polite">
          <span className="text-sm font-medium text-white/80">যাচাই করা হচ্ছে...</span>
        </div>
      );
    }
    if (!adminToken) {
      return <AdminLogin />;
    }

    let adminContent = <AdminDashboard />;
    if (pathOnly === '/admin/bookings') adminContent = <AdminBookings />;
    else if (pathOnly === '/admin/calendar') adminContent = <AdminCalendar />;
    else if (pathOnly === '/admin/customers') adminContent = <AdminCustomers />;
    else if (pathOnly === '/admin/services') adminContent = <AdminServices />;
    else if (pathOnly === '/admin/products') adminContent = <AdminProducts />;
    else if (pathOnly === '/admin/equipment') adminContent = <AdminEquipment />;
    else if (pathOnly === '/admin/invoices' || pathOnly === '/admin/payments') adminContent = <AdminInvoices />;
    else if (pathOnly === '/admin/reviews') adminContent = <AdminReviews />;
    else if (pathOnly === '/admin/notifications') adminContent = <AdminNotifications />;
    else if (pathOnly === '/admin/reports') adminContent = <AdminReports />;
    else if (pathOnly === '/admin/settings') adminContent = <AdminSettings />;

    return <AdminLayout>{adminContent}</AdminLayout>;
  }

  // Public routes
  let publicContent = <HomePage />;
  if (pathOnly === '/services') publicContent = <ServicesPage />;
  else if (pathOnly.startsWith('/services/')) {
    const slug = pathOnly.slice('/services/'.length);
    publicContent = <ServiceDetailPage slug={slug} />;
  } else if (pathOnly === '/gallery') publicContent = <GalleryPage />;
  else if (pathOnly === '/about') publicContent = <AboutPage />;
  else if (pathOnly === '/reviews') publicContent = <ReviewsPage />;
  else if (pathOnly === '/contact') publicContent = <ContactPage />;
  else if (pathOnly === '/booking') publicContent = <BookingPage />;
  else if (pathOnly === '/booking-status') publicContent = <BookingStatusPage />;
  else if (pathOnly !== '/') {
    publicContent = (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-heading text-3xl font-bold text-[#1F1930]">পাতাটি খুঁজে পাওয়া যায়নি</h1>
        <p className="text-sm text-[#4B445C]">আপনি যে লিংকে প্রবেশ করেছেন তা সঠিক নয়।</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
        >
          হোমপেজে ফিরে যান
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7FA] text-[#1F1930]">
      <Navbar />
      <main className="flex-1">{publicContent}</main>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <SeoManager />
        <AppRouter />
      </AppProvider>
    </MotionConfig>
  );
}
