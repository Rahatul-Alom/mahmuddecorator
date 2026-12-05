-- Mahmud Decorator & Sound Service - Supabase Row Level Security (RLS) Policies

CREATE OR REPLACE FUNCTION is_active_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM admin_users au
    JOIN profiles p ON p.id = au.profile_id
    WHERE p.auth_user_id = auth.uid()
      AND au.is_active = TRUE
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable RLS across all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read access for active services, categories, packages, images, approved reviews, public settings, and availability blocks
CREATE POLICY "Public read active categories" ON service_categories FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read active services" ON services FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read active packages" ON service_packages FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read service images" ON service_images FOR SELECT USING (TRUE);
CREATE POLICY "Public read approved reviews" ON reviews FOR SELECT USING (is_approved = TRUE);
CREATE POLICY "Public submit review as unapproved" ON reviews FOR INSERT WITH CHECK (is_approved = FALSE);
CREATE POLICY "Public read website settings" ON website_settings FOR SELECT USING (TRUE);
CREATE POLICY "Public read availability blocks" ON availability FOR SELECT USING (TRUE);

-- Admin full management policies (strictly verified via is_active_admin())
CREATE POLICY "Admin manage profiles" ON profiles FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage admin_users" ON admin_users FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage categories" ON service_categories FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage services" ON services FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage packages" ON service_packages FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage images" ON service_images FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage customers" ON customers FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage bookings" ON bookings FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage booking history" ON booking_status_history FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage equipment" ON equipment FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage equipment bookings" ON equipment_bookings FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage availability" ON availability FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage invoices" ON invoices FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage payments" ON payments FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage reviews" ON reviews FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage settings" ON website_settings FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage notification templates" ON notification_templates FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage notification logs" ON notification_logs FOR ALL USING (is_active_admin());
CREATE POLICY "Admin manage admin notifications" ON admin_notifications FOR ALL USING (is_active_admin());
CREATE POLICY "Admin read audit logs" ON admin_audit_logs FOR ALL USING (is_active_admin());
