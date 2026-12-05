export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'rejected'
  | 'completed';

export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'refunded';

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank_transfer' | 'other';

export type CalendarDayStatus = 'available' | 'limited' | 'full' | 'unavailable';

export interface ServiceCategory {
  id: string;
  slug: string;
  name_bn: string;
  description_bn: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
}

export interface ServicePackage {
  id: string;
  service_id: string;
  name_bn: string;
  description_bn: string;
  price: number;
  features_bn: string[];
  is_popular: boolean;
  is_active: boolean;
}

export interface ServiceImage {
  id: string;
  service_id: string;
  image_url: string;
  alt_bn: string;
  is_primary: boolean;
  sort_order: number;
}

export interface Service {
  id: string;
  category_id: string;
  category_name_bn?: string;
  category_slug?: string;
  slug: string;
  title_bn: string;
  short_description_bn: string;
  full_description_bn: string;
  features_bn: string[];
  starting_price: number;
  daily_capacity: number;
  is_featured: boolean;
  is_active: boolean;
  images: ServiceImage[];
  packages: ServicePackage[];
  equipment_requirements?: { equipment_id: string; equipment_name_bn: string; quantity_required: number }[];
}

export interface Customer {
  id: string;
  full_name: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  internal_notes: string;
  total_bookings?: number;
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  booking_code: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_whatsapp: string;
  customer_email: string;
  service_id: string;
  service_title_bn: string;
  category_id: string;
  category_name_bn: string;
  package_id: string | null;
  package_name_bn: string;
  event_date: string; // YYYY-MM-DD
  end_date?: string; // YYYY-MM-DD (defaults to event_date)
  start_time: string; // HH:mm
  end_time: string;   // HH:mm
  event_type: string;
  venue: string;
  guest_count: number;
  additional_notes: string;
  internal_notes: string;
  estimated_total: number;
  status: BookingStatus;
  custom_items?: BookingCustomItem[];
  created_at: string;
  updated_at: string;
}

export interface CustomProduct {
  id: string;
  name_bn: string;
  category_bn: string;
  unit_bn: string;
  unit_price: number;
  description_bn: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BookingCustomItem {
  id: string;
  booking_id: string;
  product_id: string | null;
  product_name_bn: string;
  unit_bn: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Equipment {
  id: string;
  name_bn: string;
  category_bn: string;
  total_quantity: number;
  unit_price: number;
  description_bn: string;
  is_active: boolean;
  created_at: string;
}

export interface AvailabilityBlock {
  id: string;
  block_date: string; // YYYY-MM-DD
  start_time: string | null;
  end_time: string | null;
  service_id: string | null;
  service_title_bn?: string | null;
  is_full_day: boolean;
  reason_bn: string;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  booking_id: string;
  booking_code: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  service_title_bn: string;
  package_name_bn: string;
  event_date: string;
  end_date?: string;
  event_time: string;
  venue: string;
  service_price: number;
  additional_charges: number;
  discount: number;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  payment_status: PaymentStatus;
  notes_bn: string;
  issued_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  invoice_id: string;
  booking_id: string;
  booking_code?: string;
  invoice_number?: string;
  customer_name?: string;
  amount: number;
  payment_type: 'advance' | 'partial' | 'final' | 'refund';
  payment_method: PaymentMethod;
  reference: string;
  notes_bn: string;
  paid_at: string;
  created_at: string;
}

export interface Review {
  id: string;
  customer_name: string;
  event_category_bn: string;
  service_id: string | null;
  rating: number;
  comment_bn: string;
  review_date: string;
  is_approved: boolean;
  created_at: string;
}

export interface GalleryItem {
  id: string;
  title_bn: string;
  category_bn: string;
  category_key: string;
  image_url: string;
  event_location_bn: string;
  sort_order: number;
}

export interface WebsiteSettings {
  id: string;
  business_name_bn: string;
  business_name_en: string;
  logo_text_bn: string;
  logo_url?: string;
  primary_phone: string;
  whatsapp_number: string;
  email: string;
  address_bn: string;
  google_maps_url: string;
  facebook_url: string;
  instagram_url: string;
  business_hours_bn: string;
  footer_text_bn: string;
  seo_title_bn: string;
  seo_description_bn: string;
  sms_enabled: boolean;
  email_enabled: boolean;
  notify_on_booking: boolean;
  notify_on_confirm: boolean;
  notify_on_payment: boolean;
  updated_at: string;
}

export interface NotificationTemplate {
  id: string;
  event_key: string;
  title_bn: string;
  sms_template_bn: string;
  email_subject_bn: string;
  email_template_bn: string;
  is_active: boolean;
}

export interface NotificationLog {
  id: string;
  booking_id: string | null;
  booking_code?: string | null;
  recipient: string;
  channel: 'sms' | 'email' | 'whatsapp';
  event_key: string;
  message_bn: string;
  status: 'sent' | 'queued' | 'skipped_no_gateway' | 'failed';
  error_message: string | null;
  idempotency_key: string;
  retry_count: number;
  created_at: string;
}

export interface AdminNotification {
  id: string;
  title_bn: string;
  message_bn: string;
  type: 'booking' | 'payment' | 'review' | 'system';
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  admin_email: string;
  action_bn: string;
  entity_type: string;
  entity_id: string;
  details_bn: string;
  created_at: string;
}
