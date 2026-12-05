import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export interface StatementLike {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

export interface DatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => StatementLike;
}

function resolveWritableDataDir(): string {
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (!isServerless) {
    const localDir = path.resolve(process.cwd(), 'data');
    try {
      if (!fs.existsSync(localDir)) {
        fs.mkdirSync(localDir, { recursive: true });
      }
      fs.accessSync(localDir, fs.constants.W_OK);
      return localDir;
    } catch {
      // Fall back to OS temp directory when deployment filesystem is read-only
    }
  }
  const tmpDir = path.join(os.tmpdir(), 'mahmud-data');
  if (!fs.existsSync(tmpDir)) {
    fs.mkdirSync(tmpDir, { recursive: true });
  }
  return tmpDir;
}

let dbImpl: DatabaseLike | null = null;
let initPromise: Promise<void> | null = null;

function requireDb(): DatabaseLike {
  if (!dbImpl) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbImpl;
}

export const db: DatabaseLike = {
  exec(sql: string) {
    requireDb().exec(sql);
  },
  prepare(sql: string) {
    return requireDb().prepare(sql);
  },
};

export function uid(prefix = ''): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}-${id}` : id;
}

async function openDatabase(): Promise<{ impl: DatabaseLike; isSqlJs: boolean; persist?: () => void }> {
  const dataDir = resolveWritableDataDir();
  const dbPath = path.join(dataDir, 'mahmud.db');

  try {
    const sqliteMod = await import('node:sqlite');
    if (sqliteMod?.DatabaseSync) {
      const nativeDb = new sqliteMod.DatabaseSync(dbPath);
      nativeDb.exec('PRAGMA foreign_keys = ON;');
      try {
        nativeDb.exec('PRAGMA journal_mode = WAL;');
      } catch {
        // Ignore WAL mode failure on ephemeral/serverless filesystems
      }
      return {
        impl: nativeDb as unknown as DatabaseLike,
        isSqlJs: false,
      };
    }
  } catch {
    // Fall back to pure-JS sql.js when node:sqlite is unavailable (e.g. Node 20 on Vercel)
  }

  const sqlJsMod = (await import('sql.js/dist/sql-asm.js')) as {
    default?: (cfg?: Record<string, unknown>) => Promise<{
      Database: new (data?: ArrayLike<number>) => {
        exec: (sql: string) => unknown;
        prepare: (sql: string) => {
          bind: (params?: unknown[]) => boolean;
          step: () => boolean;
          getAsObject: () => Record<string, unknown>;
          run: (params?: unknown[]) => unknown;
          free: () => void;
        };
        export: () => Uint8Array;
      };
    }>;
  };

  const initSqlJs = sqlJsMod.default ?? (sqlJsMod as unknown as NonNullable<typeof sqlJsMod.default>);
  const SQL = await initSqlJs();
  const existingBytes = fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : undefined;
  const sqlDb = new SQL.Database(existingBytes);

  let txDepth = 0;
  const persist = () => {
    try {
      fs.writeFileSync(dbPath, Buffer.from(sqlDb.export()));
    } catch {
      // Ignore transient disk write errors
    }
  };

  const toSqlParams = (params: unknown[]): unknown[] =>
    params.map((p) => (p === undefined ? null : p));

  const impl: DatabaseLike = {
    exec(sql: string) {
      if (/\bBEGIN\b/i.test(sql)) txDepth++;
      sqlDb.exec(sql);
      if (/\b(COMMIT|ROLLBACK)\b/i.test(sql)) {
        txDepth = Math.max(0, txDepth - 1);
        if (txDepth === 0) persist();
      } else if (txDepth === 0 && /\b(CREATE|INSERT|UPDATE|DELETE|ALTER|DROP)\b/i.test(sql)) {
        persist();
      }
    },
    prepare(sql: string): StatementLike {
      return {
        run(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          try {
            stmt.run(toSqlParams(params));
          } finally {
            stmt.free();
          }
          if (txDepth === 0) persist();
        },
        get(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          try {
            stmt.bind(toSqlParams(params));
            if (!stmt.step()) return undefined;
            return stmt.getAsObject();
          } finally {
            stmt.free();
          }
        },
        all(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          const rows: Record<string, unknown>[] = [];
          try {
            stmt.bind(toSqlParams(params));
            while (stmt.step()) {
              rows.push(stmt.getAsObject());
            }
            return rows;
          } finally {
            stmt.free();
          }
        },
      };
    },
  };

  impl.exec('PRAGMA foreign_keys = ON;');
  return { impl, isSqlJs: true, persist };
}

export async function initDatabase(): Promise<void> {
  if (initPromise) {
    return initPromise;
  }
  initPromise = (async () => {
    const opened = await openDatabase();
    dbImpl = opened.impl;
    db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name_bn TEXT NOT NULL,
      description_bn TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'sparkles',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES service_categories(id) ON DELETE RESTRICT,
      slug TEXT UNIQUE NOT NULL,
      title_bn TEXT NOT NULL,
      short_description_bn TEXT NOT NULL,
      full_description_bn TEXT NOT NULL,
      features_json TEXT NOT NULL DEFAULT '[]',
      starting_price REAL NOT NULL DEFAULT 0,
      daily_capacity INTEGER NOT NULL DEFAULT 2,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_packages (
      id TEXT PRIMARY KEY,
      service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
      name_bn TEXT NOT NULL,
      description_bn TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_popular INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_images (
      id TEXT PRIMARY KEY,
      service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      alt_bn TEXT NOT NULL DEFAULT '',
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS equipment (
      id TEXT PRIMARY KEY,
      name_bn TEXT NOT NULL,
      category_bn TEXT NOT NULL,
      total_quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      description_bn TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_equipment (
      id TEXT PRIMARY KEY,
      service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
      equipment_id TEXT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      quantity_required INTEGER NOT NULL DEFAULT 1,
      UNIQUE(service_id, equipment_id)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      internal_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_code TEXT UNIQUE NOT NULL,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
      package_id TEXT REFERENCES service_packages(id) ON DELETE SET NULL,
      event_date TEXT NOT NULL,
      end_date TEXT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      event_type TEXT NOT NULL,
      venue TEXT NOT NULL,
      guest_count INTEGER NOT NULL DEFAULT 100,
      additional_notes TEXT DEFAULT '',
      internal_notes TEXT DEFAULT '',
      estimated_total REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled','rejected','completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(event_date);
    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
    CREATE INDEX IF NOT EXISTS idx_bookings_service ON bookings(service_id);

    CREATE TABLE IF NOT EXISTS equipment_bookings (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      equipment_id TEXT NOT NULL REFERENCES equipment(id) ON DELETE RESTRICT,
      quantity_reserved INTEGER NOT NULL DEFAULT 1,
      event_date TEXT NOT NULL,
      end_date TEXT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_eq_bookings_date ON equipment_bookings(event_date, equipment_id);

    CREATE TABLE IF NOT EXISTS availability (
      id TEXT PRIMARY KEY,
      block_date TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      service_id TEXT REFERENCES services(id) ON DELETE CASCADE,
      is_full_day INTEGER NOT NULL DEFAULT 1,
      reason_bn TEXT NOT NULL DEFAULT 'অন্যান্য বুকিং / রক্ষণাবেক্ষণ',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_availability_date ON availability(block_date);

    CREATE TABLE IF NOT EXISTS booking_status_history (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      note_bn TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      invoice_number TEXT UNIQUE NOT NULL,
      booking_id TEXT UNIQUE NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      service_price REAL NOT NULL DEFAULT 0,
      additional_charges REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      due_amount REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','partially_paid','paid','refunded')),
      notes_bn TEXT DEFAULT '',
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL CHECK(payment_type IN ('advance','partial','final','refund')),
      payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bkash','nagad','bank_transfer','other')),
      reference TEXT DEFAULT '',
      notes_bn TEXT DEFAULT '',
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      event_category_bn TEXT NOT NULL,
      service_id TEXT REFERENCES services(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment_bn TEXT NOT NULL,
      review_date TEXT NOT NULL,
      is_approved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id TEXT PRIMARY KEY,
      title_bn TEXT NOT NULL,
      category_bn TEXT NOT NULL,
      category_key TEXT NOT NULL,
      image_url TEXT NOT NULL,
      event_location_bn TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_settings (
      id TEXT PRIMARY KEY,
      business_name_bn TEXT NOT NULL,
      business_name_en TEXT NOT NULL,
      logo_text_bn TEXT NOT NULL,
      logo_url TEXT NOT NULL DEFAULT '/logo.svg',
      primary_phone TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      email TEXT NOT NULL,
      address_bn TEXT NOT NULL,
      google_maps_url TEXT NOT NULL,
      facebook_url TEXT NOT NULL,
      instagram_url TEXT NOT NULL,
      business_hours_bn TEXT NOT NULL,
      footer_text_bn TEXT NOT NULL,
      seo_title_bn TEXT NOT NULL,
      seo_description_bn TEXT NOT NULL,
      sms_enabled INTEGER NOT NULL DEFAULT 1,
      email_enabled INTEGER NOT NULL DEFAULT 1,
      notify_on_booking INTEGER NOT NULL DEFAULT 1,
      notify_on_confirm INTEGER NOT NULL DEFAULT 1,
      notify_on_payment INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_templates (
      id TEXT PRIMARY KEY,
      event_key TEXT UNIQUE NOT NULL,
      title_bn TEXT NOT NULL,
      sms_template_bn TEXT NOT NULL,
      email_subject_bn TEXT NOT NULL,
      email_template_bn TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id TEXT PRIMARY KEY,
      booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
      recipient TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('sms','email','whatsapp')),
      event_key TEXT NOT NULL,
      message_bn TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('sent','queued','skipped_no_gateway','failed')),
      error_message TEXT,
      idempotency_key TEXT UNIQUE NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_notifications (
      id TEXT PRIMARY KEY,
      title_bn TEXT NOT NULL,
      message_bn TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('booking','payment','review','system')),
      reference_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_email TEXT NOT NULL,
      action_bn TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_bn TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_products (
      id TEXT PRIMARY KEY,
      name_bn TEXT NOT NULL,
      category_bn TEXT NOT NULL,
      unit_bn TEXT NOT NULL DEFAULT 'টি',
      unit_price REAL NOT NULL DEFAULT 0,
      description_bn TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS booking_custom_items (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES custom_products(id) ON DELETE SET NULL,
      product_name_bn TEXT NOT NULL,
      unit_bn TEXT NOT NULL DEFAULT 'টি',
      unit_price REAL NOT NULL DEFAULT 0,
      quantity INTEGER NOT NULL DEFAULT 1,
      line_total REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_booking_custom_items_booking ON booking_custom_items(booking_id);
    `);

    ensureSchemaColumns();
    seedInitialData();
    seedCustomProducts();
    if (opened.isSqlJs && opened.persist) {
      opened.persist();
    }
  })();
  return initPromise;
}

function ensureSchemaColumns(): void {
  const hasColumn = (table: string, col: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    return cols.some((c) => c.name === col);
  };

  if (!hasColumn('bookings', 'end_date')) {
    db.exec('ALTER TABLE bookings ADD COLUMN end_date TEXT;');
  }
  db.exec("UPDATE bookings SET end_date = event_date WHERE end_date IS NULL OR end_date = '';");

  if (!hasColumn('equipment_bookings', 'end_date')) {
    db.exec('ALTER TABLE equipment_bookings ADD COLUMN end_date TEXT;');
  }
  db.exec("UPDATE equipment_bookings SET end_date = event_date WHERE end_date IS NULL OR end_date = '';");

  if (!hasColumn('website_settings', 'logo_url')) {
    db.exec("ALTER TABLE website_settings ADD COLUMN logo_url TEXT NOT NULL DEFAULT '/logo.svg';");
  }
  db.exec("UPDATE website_settings SET logo_url = '/logo.svg' WHERE logo_url IS NULL OR logo_url = '';");
}

function addDaysISO(baseDate: Date, offsetDays: number): string {
  const d = new Date(baseDate.getTime() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function seedInitialData(): void {
  const existingSettings = db.prepare('SELECT COUNT(*) as cnt FROM website_settings').get() as { cnt: number };
  if (existingSettings.cnt === 0) {
    db.prepare(`
      INSERT INTO website_settings (
        id, business_name_bn, business_name_en, logo_text_bn, logo_url,
        primary_phone, whatsapp_number, email, address_bn,
        google_maps_url, facebook_url, instagram_url, business_hours_bn,
        footer_text_bn, seo_title_bn, seo_description_bn,
        sms_enabled, email_enabled, notify_on_booking, notify_on_confirm, notify_on_payment
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'default-settings',
      'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
      'Mahmud Decorator & Sound Service',
      'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
      '/logo.svg',
      '+8801711000000',
      '8801711000000',
      'info@mahmuddecorator.com',
      'বাড়ি ২৪, রোড ৭, ধানমন্ডি, ঢাকা-১২০৫, বাংলাদেশ',
      'https://maps.google.com/?q=Dhanmondi+Dhaka+Bangladesh',
      'https://facebook.com/mahmuddecorator',
      'https://instagram.com/mahmuddecorator',
      'প্রতিদিন সকাল ৯:০০ টা থেকে রাত ১০:০০ টা পর্যন্ত',
      '© ২০২৬ মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — সর্বস্বত্ব সংরক্ষিত।',
      'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — প্রিমিয়াম ইভেন্ট ডেকোরেশন ও সাউন্ড সিস্টেম',
      'বিয়ে, গায়ে হলুদ, কর্পোরেট ইভেন্ট, ফ্লোরাল ডেকোরেশন, ক্যাটারিং ও প্রফেশনাল সাউন্ড সিস্টেম অনলাইনে বুকিং করুন।',
      1, 1, 1, 1, 1
    );
  }

  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM service_categories').get() as { cnt: number };
  if (catCount.cnt > 0) return;

  const categories = [
    {
      id: 'cat-wedding',
      slug: 'wedding-decoration',
      name_bn: 'ওয়েডিং ডেকোরেশন',
      description_bn: 'বিয়ে, বৌভাত ও গায়ে হলুদের রাজকীয় স্টেজ, পালকি এবং মণ্ডপ সাজসজ্জা।',
      icon: 'crown',
      sort_order: 1,
    },
    {
      id: 'cat-corporate',
      slug: 'corporate-social-events',
      name_bn: 'কর্পোরেট এন্ড সোশাল ইভেন্টস',
      description_bn: 'সেমিনার, এজিএম, প্রোডাক্ট লঞ্চ ও গালা ডিনারের সম্পূর্ণ ইভেন্ট ম্যানেজমেন্ট।',
      icon: 'building',
      sort_order: 2,
    },
    {
      id: 'cat-catering',
      slug: 'catering-service',
      name_bn: 'ক্যাটারিং সার্ভিস',
      description_bn: 'ঐতিহ্যবাহী কাচ্চি বিরিয়ানি থেকে শুরু করে রয়্যাল বুফে ও ডেজার্ট ব্যবস্থাপনা।',
      icon: 'utensils',
      sort_order: 3,
    },
    {
      id: 'cat-floral',
      slug: 'floral-decoration-lighting',
      name_bn: 'ফ্লোরাল ডেকোরেশন এন্ড লাইটিং',
      description_bn: 'তাজা ফুলের গেট, ফ্লোরাল ওয়াকওয়ে, ঝাড়বাতি ও ফেয়ারি লাইট আলোকসজ্জা।',
      icon: 'flower',
      sort_order: 4,
    },
    {
      id: 'cat-pa',
      slug: 'public-address-system',
      name_bn: 'পাবলিক এড্রেস সিস্টেম',
      description_bn: 'সভা-সমাবেশ, মাহফিল, কর্পোরেট সম্মেলন ও বড় মাঠের জন্য ক্রিস্টাল ক্লিয়ার পিএ সিস্টেম।',
      icon: 'mic',
      sort_order: 5,
    },
    {
      id: 'cat-sound',
      slug: 'professional-sound-lighting',
      name_bn: 'প্রফেশনাল সাউন্ড এন্ড লাইটিং',
      description_bn: 'লাইন অ্যারে স্পিকার, ডিজিটাল মিক্সার, ডিজে রিগ এবং মুভিং হেড স্টেজ লাইটিং।',
      icon: 'volume',
      sort_order: 6,
    },
  ];

  const insertCat = db.prepare(`
    INSERT INTO service_categories (id, slug, name_bn, description_bn, icon, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const c of categories) {
    insertCat.run(c.id, c.slug, c.name_bn, c.description_bn, c.icon, c.sort_order);
  }

  const services = [
    {
      id: 'srv-wedding-royal',
      category_id: 'cat-wedding',
      slug: 'royal-wedding-stage-decoration',
      title_bn: 'রয়্যাল ওয়েডিং ও গায়ে হলুদ স্টেজ ডেকোরেশন',
      short_description_bn: 'তাজা ফুল, ভেলভেট সোফা, ক্রিস্টাল ঝাড়বাতি ও আর্ট ড্রেপিংসহ আধুনিক ওয়েডিং স্টেজ।',
      full_description_bn:
        'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস আপনার জীবনের সবচেয়ে স্মরণীয় বিবাহ ও গায়ে হলুদের আসরকে সাজিয়ে তোলে নিখুঁত নান্দনিকতায়। আমাদের অভিজ্ঞ ডিজাইনার টিম ভেন্যুর আয়তন ও আপনার পছন্দের থিম অনুযায়ী কাস্টম স্টেজ, ফ্লোরাল আর্চ, কার্পেট ওয়াকওয়ে এবং মৃদু অ্যাম্বিয়েন্ট লাইটিং তৈরি করে।',
      features: [
        'সম্পূর্ণ তাজা গোলাপ, অর্কিড ও রজনীগন্ধার স্টেজ সাজসজ্জা',
        'প্রিমিয়াম ভেলভেট সোফা ও গোল্ডেন সিটিং অ্যারেঞ্জমেন্ট',
        'প্রধান ফটক ও রেড কার্পেট ওয়াকওয়ে ডেকোরেশন',
        'ক্রিস্টাল ঝাড়বাতি ও ওয়ার্ম ফোকাস লাইটিং',
        'অন-সাইট টেকনিক্যাল ও ডেকোরেশন টিম সাপোর্ট',
      ],
      starting_price: 45000,
      daily_capacity: 2,
      is_featured: 1,
      image: '/src/assets/images/hero_wedding_stage_1796368423940.jpg',
      secondaryImage: '/src/assets/images/service_wedding_decor_1796368423913.jpg',
      packages: [
        {
          id: 'pkg-wedding-silver',
          name_bn: 'সিলভার ওয়েডিং প্যাকেজ',
          description_bn: 'মাঝারি কনভেনশন হল বা পারিবারিক আয়োজনের জন্য আদর্শ।',
          price: 45000,
          features: ['২০ ফিট ফ্লোরাল স্টেজ', 'ভেলভেট বর-কনে সোফা', 'গেট ও ওয়াকওয়ে সাজ', 'বেসিক স্টেজ লাইটিং'],
          is_popular: 0,
        },
        {
          id: 'pkg-wedding-royal',
          name_bn: 'রয়্যাল গোল্ড প্যাকেজ',
          description_bn: 'বড় কনভেনশন সেন্টারের জন্য বিলাসবহুল ফ্লোরাল ও ক্রিস্টাল সেটআপ।',
          price: 85000,
          features: ['৩৬ ফিট কাস্টম রয়্যাল স্টেজ', 'দুটো ক্রিস্টাল ঝাড়বাতি ও আর্চ', 'ভিআইপি ফটো বুথ ও লাউঞ্জ', 'প্রফেশনাল ওয়ার্ম আপলাইটিং'],
          is_popular: 1,
        },
        {
          id: 'pkg-wedding-platinum',
          name_bn: 'প্ল্যাটিনাম গ্র্যান্ড প্যাকেজ',
          description_bn: 'সম্পূর্ণ বিয়ে ও বৌভাত ভেন্যুর এক্সক্লুসিভ থিমভিত্তিক ডেকোরেশন।',
          price: 140000,
          features: ['৪৮ ফিট মহারাজা স্টেজ সেটআপ', 'এক্সক্লুসিভ ইমপোর্টেড ফ্লাওয়ার', 'এন্ট্রান্স টানেল ও সিলিং ড্রেপিং', 'সাউন্ড ও লাইটিং কম্বো সাপোর্ট'],
          is_popular: 0,
        },
      ],
    },
    {
      id: 'srv-corporate-gala',
      category_id: 'cat-corporate',
      slug: 'corporate-conference-gala-setup',
      title_bn: 'কর্পোরেট কনফারেন্স ও গালা ইভেন্ট ম্যানেজমেন্ট',
      short_description_bn: 'কর্পোরেট ব্র্যান্ডিং ব্যাকড্রপ, ভিআইপি আসন, এলইডি ওয়াল ও ব্যাংকুয়েট সেটআপ।',
      full_description_bn:
        'কর্পোরেট সেমিনার, বার্ষিক সাধারণ সভা, প্রোডাক্ট লঞ্চ কিংবা গালা ডিনার—প্রতিটি কর্পোরেট ইভেন্টে সময়নিষ্ঠা ও পেশাদারিত্বই আমাদের মূল শক্তি। আমরা নির্ভুল মঞ্চ, পোডিয়াম, এলইডি ব্যাকড্রপ এবং অতিথিদের জন্য পরিচ্ছন্ন ডাইনিং ও সিটিং ব্যবস্থা নিশ্চিত করি।',
      features: [
        'কাস্টম প্রিন্টেড ব্র্যান্ডিং ব্যাকড্রপ ও পোডিয়াম',
        'রাউন্ড টেবিল ব্যাংকুয়েট সেটআপ ও ফ্রেশ সেন্টারপিস',
        'আর্কিটেকচারাল পার লাইট ও প্রোফাইল স্পটলাইট',
        'নিরবচ্ছিন্ন অডিও-ভিজ্যুয়াল ও মাইক্রোফোন সাপোর্ট',
      ],
      starting_price: 35000,
      daily_capacity: 2,
      is_featured: 1,
      image: '/src/assets/images/service_corporate_event_1796368424578.jpg',
      secondaryImage: '/src/assets/images/service_sound_lighting_1796368425811.jpg',
      packages: [
        {
          id: 'pkg-corp-seminar',
          name_bn: 'এক্সিকিউটিভ সেমিনার প্যাকেজ',
          description_bn: '১৫০-২৫০ জন অতিথির সেমিনার বা ওয়ার্কশপের জন্য।',
          price: 35000,
          features: ['২৪ ফিট ব্র্যান্ডেড স্টেজ', 'পোডিয়াম ও ৪টি ওয়্যারলেস মাইক', 'থিয়েটার স্টাইল সিটিং', 'বেসিক অডিও সিস্টেম'],
          is_popular: 0,
        },
        {
          id: 'pkg-corp-gala',
          name_bn: 'প্রিমিয়াম গালা ডিনার প্যাকেজ',
          description_bn: '৩০০+ অতিথির গালা ডিনার ও অ্যাওয়ার্ড নাইটের জন্য।',
          price: 75000,
          features: ['৩০ ফিট ওয়াইড স্টেজ ও ট্রাস লাইট', 'রাউন্ড ব্যাংকুয়েট টেবিল সেটআপ', 'ডিজিটাল সাউন্ড সিস্টেম', 'ভিআইপি রিসেপশন ডেস্ক'],
          is_popular: 1,
        },
      ],
    },
    {
      id: 'srv-catering-royal',
      category_id: 'cat-catering',
      slug: 'royal-bengali-catering-service',
      title_bn: 'রয়্যাল বেঙ্গলি ওয়েডিং ও কর্পোরেট ক্যাটারিং',
      short_description_bn: 'স্বাস্থ্যসম্মত পরিবেশে বাবুর্চি রান্না, রয়্যাল শেফিং ডিশ ও প্রশিক্ষিত ওয়েটার সার্ভিস।',
      full_description_bn:
        'বিয়ে বা কর্পোরেট আয়োজনের সবচেয়ে গুরুত্বপূর্ণ অংশ হলো আপ্যায়ন। আমাদের অভিজ্ঞ বাবুর্চি ও হসপিটালিটি টিম ঐতিহ্যবাহী বাসমতি কাচ্চি, মোরগ পোলাও, রোস্ট, কাবাব, বোরহানি ও লাইভ ডেজার্ট স্টেশনসহ পরিপাটি বুফে ও টেবিল সার্ভিস প্রদান করে।',
      features: [
        'অভিজ্ঞ ও স্বাস্থ্যসচেতন শেফ ও বাবুর্চি টিম',
        'পলিশড ব্রাস ও স্টেইনলেস স্টিল শেফিং ডিশ সেট',
        'প্রশিক্ষিত ও ইউনিফর্মধারী পরিবেশন কর্মী',
        'পরিচ্ছন্ন ক্রোকারিজ, গ্লাসওয়্যার ও টেবিল লিনেন',
      ],
      starting_price: 55000,
      daily_capacity: 2,
      is_featured: 1,
      image: '/src/assets/images/service_catering_dining_1796368425419.jpg',
      secondaryImage: '/src/assets/images/hero_wedding_stage_1796368423940.jpg',
      packages: [
        {
          id: 'pkg-cat-classic',
          name_bn: 'ক্লাসিক ১০০ জন মেহমান প্যাকেজ',
          description_bn: 'বাসমতি কাচ্চি/মোরগ পোলাওসহ পূর্ণাঙ্গ ঐতিহ্যবাহী মেনু।',
          price: 55000,
          features: ['১০০ জনের পূর্ণাঙ্গ মিল', 'সালাদ, বোরহানি ও জর্দা/ফিরনি', 'সম্পূর্ণ ক্রোকারিজ সেটআপ', '৮ জন অভিজ্ঞ পরিবেশন কর্মী'],
          is_popular: 0,
        },
        {
          id: 'pkg-cat-royal',
          name_bn: 'রয়্যাল বুফে ৩০০ জন প্যাকেজ',
          description_bn: 'বড় বিয়ে ও ওয়ালিমার জন্য গ্র্যান্ড বুফে ও লাইভ কাবাব কর্নার।',
          price: 165000,
          features: ['৩০০ জনের মাল্টি-কুইজিন বুফে', 'লাইভ নান ও শিক কাবাব স্টেশন', 'লাক্সারি টেবিল রানার ও গ্লাসওয়্যার', '১৮ জন হসপিটালিটি স্টাফ'],
          is_popular: 1,
        },
      ],
    },
    {
      id: 'srv-floral-gate',
      category_id: 'cat-floral',
      slug: 'floral-entrance-and-fairy-lighting',
      title_bn: 'ফ্লোরাল এন্ট্রান্স গেট ও ফেয়ারি লাইটিং',
      short_description_bn: 'তাজা ফুলের তোরণ, গার্ডেন ফেয়ারি লাইট ক্যানোপি ও আলোকিত প্রবেশপথ।',
      full_description_bn:
        'অতিথিদের প্রথম ইমপ্রেশন তৈরি হয় প্রবেশপথেই। মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস তৈরি করে চমৎকার ফ্লোরাল গেট, বাড়ির আলোকসজ্জা, স্ট্রিং ফেয়ারি লাইট ছাউনি ও বাগানের লন্ঠন পথ।',
      features: [
        'তাজা বেলি, গোলাপ ও জারবেরা ফুলের আর্চ গেট',
        'হাজারো ওয়ার্ম ও গোল্ডেন এলইডি ফেয়ারি লাইট ক্যানোপি',
        'ভবন ও গাছের আউটডোর আর্কিটেকচারাল আলোকসজ্জা',
        'নিরাপদ ওয়াটারপ্রুফ কেবল ও ব্যাকআপ পাওয়ার সাপোর্ট',
      ],
      starting_price: 22000,
      daily_capacity: 3,
      is_featured: 1,
      image: '/src/assets/images/service_floral_lighting_1796368426439.jpg',
      secondaryImage: '/src/assets/images/service_wedding_decor_1796368423913.jpg',
      packages: [
        {
          id: 'pkg-floral-gate',
          name_bn: 'ফ্লোরাল গেট ও লবি প্যাকেজ',
          description_bn: 'প্রবেশ গেট ও অভ্যর্থনা কর্নারের তাজা ফুলের সাজ।',
          price: 22000,
          features: ['১২ ফিট ফ্লোরাল আর্চ গেট', 'ওয়াকওয়ে ফ্লাওয়ার পট', 'ওয়ার্ম ল্যান্টার্ন গাইডলাইট'],
          is_popular: 0,
        },
        {
          id: 'pkg-floral-garden',
          name_bn: 'গ্র্যান্ড গার্ডেন ও ভবন লাইটিং',
          description_bn: 'পুরো বাড়ি, বাগান ও প্রবেশপথের সম্পূর্ণ আলোকসজ্জা ও ফ্লোরাল সাজ।',
          price: 48000,
          features: ['ভবন ও বাগান ফেয়ারি লাইট ক্যানোপি', 'ডাবল লেয়ার ফ্লোরাল গেট', 'আরজিবি ওয়াশ আপলাইট', 'ইনস্টলেশন ও রাতব্যাপী মনিটরিং'],
          is_popular: 1,
        },
      ],
    },
    {
      id: 'srv-pa-system',
      category_id: 'cat-pa',
      slug: 'public-address-pa-system-rental',
      title_bn: 'পাবলিক এড্রেস (PA) সিস্টেম ভাড়া',
      short_description_bn: 'ওয়াজ মাহফিল, সামাজিক অনুষ্ঠান, উদ্বোধন ও বড় সমাবেশের জন্য নির্ভুল সাউন্ড।',
      full_description_bn:
        'যেকোনো জনসমাবেশ, বার্ষিক ক্রীড়া প্রতিযোগিতা, মিলাদ-মাহফিল বা সামাজিক অনুষ্ঠানে দূর-দূরান্ত পর্যন্ত স্পষ্ট ও প্রতিধ্বনিমুক্ত শব্দ পৌঁছে দিতে আমাদের রয়েছে আধুনিক পিএ সিস্টেম, হর্ন স্পিকার, কলম স্পিকার এবং অভিজ্ঞ সাউন্ড অপারেটর।',
      features: [
        'হাই-ক্ল্যারিটি কলম ও হর্ন স্পিকার অ্যারে',
        'লং-রেঞ্জ ইউএইচএফ ওয়্যারলেস ও কলার মাইক্রোফোন',
        'অ্যান্টি-ফিডব্যাক ইকুয়ালাইজার ও মিক্সার কন্ট্রোল',
        'সার্ভিস চলাকালীন সার্বক্ষণিক সাউন্ড ইঞ্জিনিয়ার',
      ],
      starting_price: 12000,
      daily_capacity: 4,
      is_featured: 1,
      image: '/src/assets/images/service_sound_lighting_1796368425811.jpg',
      secondaryImage: '/src/assets/images/service_corporate_event_1796368424578.jpg',
      packages: [
        {
          id: 'pkg-pa-standard',
          name_bn: 'স্ট্যান্ডার্ড পিএ প্যাকেজ',
          description_bn: 'ইনডোর সভা বা ছোট মহল্লার আয়োজনের জন্য।',
          price: 12000,
          features: ['৪টি কলম/টপ স্পিকার', '২টি ওয়্যারলেস ও ২টি তারযুক্ত মাইক', '৮-চ্যানেল মিক্সার ও অপারেটর'],
          is_popular: 0,
        },
        {
          id: 'pkg-pa-mega',
          name_bn: 'মেগা আউটডোর পিএ প্যাকেজ',
          description_bn: 'বড় মাঠ, মাহফিল ও জনসভার জন্য উচ্চক্ষমতাসম্পন্ন সেটআপ।',
          price: 28000,
          features: ['১২টি হর্ন ও ৪টি বেস স্পিকার', '৬টি মাইক্রোফোন (পোডিয়ামসহ)', 'ডুয়েল অ্যাম্প্লিফায়ার র‍্যাক ও জেনারেটর ব্যাকআপ অপশন'],
          is_popular: 1,
        },
      ],
    },
    {
      id: 'srv-pro-sound',
      category_id: 'cat-sound',
      slug: 'professional-line-array-sound-and-stage-lighting',
      title_bn: 'প্রফেশনাল লাইন অ্যারে সাউন্ড ও স্টেজ লাইটিং',
      short_description_bn: 'কনসার্ট, মেহেদি সন্ধ্যা ও ওয়েডিং রিসেপশনের জন্য জেবিএল লাইন অ্যারে ও ডিএমএক্স লাইটিং।',
      full_description_bn:
        'বড় কনসার্ট, কালচারাল নাইট, মেহেদি ও সংগীত সন্ধ্যার প্রাণ হলো নিখুঁত বেস ও ক্রিস্টাল ক্লিয়ার অডিও। আমরা সরবরাহ করি আন্তর্জাতিক মানের লাইন অ্যারে স্পিকার, ডিজিটাল মিক্সিং কনসোল, স্টেজ মনিটর এবং প্রোগ্রামকৃত মুভিং হেড ও স্মোক ইফেক্ট।',
      features: [
        'হাই-পাওয়ার লাইন অ্যারে টপ ও ডুয়েল সাবউফার',
        'ডিজিটাল ৩২-চ্যানেল মিক্সিং কনসোল ও স্টেজ স্নেক',
        'মুভিং হেড শার্পি, এলইডি পার ও ডিএমএক্স কন্ট্রোলার',
        'দক্ষ সাউন্ড ইঞ্জিনিয়ার ও লাইট ডিজাইনার টিম',
      ],
      starting_price: 25000,
      daily_capacity: 2,
      is_featured: 1,
      image: '/src/assets/images/service_sound_lighting_1796368425811.jpg',
      secondaryImage: '/src/assets/images/service_corporate_event_1796368424578.jpg',
      packages: [
        {
          id: 'pkg-sound-mehendi',
          name_bn: 'হলুদ ও মেহেদি নাইট সাউন্ড প্যাকেজ',
          description_bn: 'সাউন্ড সিস্টেম, সাবউফার ও রঙিন স্টেজ লাইটিংসহ।',
          price: 25000,
          features: ['৪টি টপ + ২টি ১৮" সাবউফার', '৮টি এলইডি পার ও ২টি মুভিং হেড', '৪টি ওয়্যারলেস মাইক ও মিক্সার'],
          is_popular: 0,
        },
        {
          id: 'pkg-sound-concert',
          name_bn: 'গ্র্যান্ড লাইন অ্যারে ও ট্রাস লাইটিং',
          description_bn: 'বড় কনসার্ট ও লাইভ ব্যান্ড পারফরম্যান্সের পূর্ণাঙ্গ অডিও-লাইট রিগ।',
          price: 65000,
          features: ['৮টি লাইন অ্যারে + ৪টি ডুয়েল সাবউফার', 'ডিজিটাল ৩২-চ্যানেল মিক্সার ও ৪টি স্টেজ মনিটর', '১৬টি মুভিং হেড/পার ও অ্যালুমিনিয়াম ট্রাস'],
          is_popular: 1,
        },
      ],
    },
  ];

  const insertSrv = db.prepare(`
    INSERT INTO services (
      id, category_id, slug, title_bn, short_description_bn, full_description_bn,
      features_json, starting_price, daily_capacity, is_featured, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const insertPkg = db.prepare(`
    INSERT INTO service_packages (id, service_id, name_bn, description_bn, price, features_json, is_popular, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const insertImg = db.prepare(`
    INSERT INTO service_images (id, service_id, image_url, alt_bn, is_primary, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const s of services) {
    insertSrv.run(
      s.id,
      s.category_id,
      s.slug,
      s.title_bn,
      s.short_description_bn,
      s.full_description_bn,
      JSON.stringify(s.features),
      s.starting_price,
      s.daily_capacity,
      s.is_featured
    );
    insertImg.run(uid('img'), s.id, s.image, s.title_bn, 1, 1);
    insertImg.run(uid('img'), s.id, s.secondaryImage, `${s.title_bn} — অতিরিক্ত দৃশ্য`, 0, 2);

    for (const p of s.packages) {
      insertPkg.run(p.id, s.id, p.name_bn, p.description_bn, p.price, JSON.stringify(p.features), p.is_popular);
    }
  }

  // Equipment inventory
  const equipmentList = [
    { id: 'eq-line-array', name_bn: 'প্রফেশনাল লাইন অ্যারে স্পিকার', category_bn: 'সাউন্ড সিস্টেম', total_quantity: 12, unit_price: 4500, description_bn: 'আউটডোর ও বড় হলের জন্য উচ্চক্ষমতার লাইন অ্যারে স্পিকার মডিউল' },
    { id: 'eq-subwoofer', name_bn: 'ডুয়েল ১৮-ইঞ্চি সাবউফার', category_bn: 'সাউন্ড সিস্টেম', total_quantity: 8, unit_price: 3500, description_bn: 'গভীর ও স্পষ্ট বেস আউটপুটের জন্য প্রফেশনাল সাবউফার' },
    { id: 'eq-wireless-mic', name_bn: 'ইউএইচএফ ওয়্যারলেস মাইক্রোফোন সেট', category_bn: 'মাইক্রোফোন', total_quantity: 16, unit_price: 800, description_bn: 'নয়েজ-ফ্রি লং রেঞ্জ ওয়্যারলেস হ্যান্ডহেল্ড মাইক্রোফোন' },
    { id: 'eq-digital-mixer', name_bn: '৩২-চ্যানেল ডিজিটাল অডিও মিক্সার', category_bn: 'সাউন্ড সিস্টেম', total_quantity: 3, unit_price: 6000, description_bn: 'লাইভ কনসার্ট ও কর্পোরেট অডিও কন্ট্রোলের জন্য ডিজিটাল কনসোল' },
    { id: 'eq-moving-head', name_bn: 'মুভিং হেড বিম ও শার্পি লাইট', category_bn: 'লাইটিং', total_quantity: 24, unit_price: 1200, description_bn: 'ডিএমএক্স প্রোগ্রামযোগ্য স্টেজ বিম লাইট' },
    { id: 'eq-chandelier', name_bn: 'ক্রিস্টাল ওয়েডিং ঝাড়বাতি', category_bn: 'ডেকোরেশন', total_quantity: 8, unit_price: 3000, description_bn: 'স্টেজ ও ডাইনিং হলের জন্য বিলাসবহুল ক্রিস্টাল ঝাড়বাতি' },
    { id: 'eq-sofa', name_bn: 'রয়্যাল ভেলভেট ওয়েডিং সোফা সেট', category_bn: 'ডেকোরেশন', total_quantity: 5, unit_price: 4000, description_bn: 'বর-কনের আসনের জন্য কারুকার্যময় ভেলভেট সোফা' },
    { id: 'eq-chafing', name_bn: 'রয়্যাল ব্রাস শেফিং ডিশ সেট', category_bn: 'ক্যাটারিং', total_quantity: 20, unit_price: 700, description_bn: 'বুফে খাবার গরম রাখার প্রিমিয়াম শেফিং ডিশ' },
  ];

  const insertEq = db.prepare(`
    INSERT INTO equipment (id, name_bn, category_bn, total_quantity, unit_price, description_bn)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const eq of equipmentList) {
    insertEq.run(eq.id, eq.name_bn, eq.category_bn, eq.total_quantity, eq.unit_price, eq.description_bn);
  }

  const srvEqMappings = [
    ['srv-wedding-royal', 'eq-sofa', 1],
    ['srv-wedding-royal', 'eq-chandelier', 2],
    ['srv-corporate-gala', 'eq-wireless-mic', 4],
    ['srv-corporate-gala', 'eq-moving-head', 4],
    ['srv-catering-royal', 'eq-chafing', 6],
    ['srv-floral-gate', 'eq-moving-head', 4],
    ['srv-pa-system', 'eq-wireless-mic', 3],
    ['srv-pro-sound', 'eq-line-array', 4],
    ['srv-pro-sound', 'eq-subwoofer', 2],
    ['srv-pro-sound', 'eq-digital-mixer', 1],
    ['srv-pro-sound', 'eq-moving-head', 6],
  ] as const;

  const insertSrvEq = db.prepare(`
    INSERT INTO service_equipment (id, service_id, equipment_id, quantity_required)
    VALUES (?, ?, ?, ?)
  `);
  for (const [sid, eid, qty] of srvEqMappings) {
    insertSrvEq.run(uid('se'), sid, eid, qty);
  }

  // Gallery items covering all 9 Bengali categories
  const galleryItems = [
    { title: 'রয়্যাল গোলাপ ও অর্কিড ওয়েডিং স্টেজ', cat: 'বিয়ে', key: 'wedding', img: '/src/assets/images/hero_wedding_stage_1796368423940.jpg', loc: 'বসুন্ধরা কনভেনশন সিটি, ঢাকা' },
    { title: 'গায়ে হলুদ ও মেহেদি ফ্লোরাল আসর', cat: 'ফ্লোরাল ডেকোরেশন', key: 'floral', img: '/src/assets/images/service_wedding_decor_1796368423913.jpg', loc: 'গুলশান ক্লাব, ঢাকা' },
    { title: 'বৌভাত রিসেপশন ভেন্যু সজ্জা', cat: 'বৌভাত', key: 'reception', img: '/src/assets/images/hero_wedding_stage_1796368423940.jpg', loc: 'সেনা মালঞ্চ, ঢাকা' },
    { title: 'কর্পোরেট লিডারশিপ কনফারেন্স ও গালা', cat: 'কর্পোরেট ইভেন্ট', key: 'corporate', img: '/src/assets/images/service_corporate_event_1796368424578.jpg', loc: 'বঙ্গবন্ধু আন্তর্জাতিক সম্মেলন কেন্দ্র' },
    { title: 'প্রিমিয়াম স্টেজ ড্রেপিং ও ঝাড়বাতি', cat: 'স্টেজ ডেকোরেশন', key: 'stage', img: '/src/assets/images/service_wedding_decor_1796368423913.jpg', loc: 'ধানমন্ডি ক্লাব, ঢাকা' },
    { title: 'লাইন অ্যারে সাউন্ড ও ডিজিটাল মিক্সিং রিগ', cat: 'সাউন্ড সিস্টেম', key: 'sound', img: '/src/assets/images/service_sound_lighting_1796368425811.jpg', loc: 'আর্মি স্টেডিয়াম গ্রাউন্ড, ঢাকা' },
    { title: 'গার্ডেন ফেয়ারি লাইট ও এন্ট্রান্স গেট', cat: 'লাইটিং', key: 'lighting', img: '/src/assets/images/service_floral_lighting_1796368426439.jpg', loc: 'উত্তরা লেকভিউ গার্ডেন' },
    { title: 'রয়্যাল বুফে ও ব্রাস শেফিং ডিশ ডাইনিং', cat: 'ক্যাটারিং', key: 'catering', img: '/src/assets/images/service_catering_dining_1796368425419.jpg', loc: 'রেডিসন ব্লু ওয়াটার গার্ডেন' },
    { title: 'থিম ভিত্তিক জন্মদিন ও পারিবারিক উৎসব', cat: 'জন্মদিন', key: 'birthday', img: '/src/assets/images/service_floral_lighting_1796368426439.jpg', loc: 'বনানী পার্ক লাউঞ্জ, ঢাকা' },
  ];
  const insertGal = db.prepare(`
    INSERT INTO gallery_items (id, title_bn, category_bn, category_key, image_url, event_location_bn, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  galleryItems.forEach((g, idx) => {
    insertGal.run(uid('gal'), g.title, g.cat, g.key, g.img, g.loc, idx + 1);
  });

  // Customers, Bookings, Invoices, Payments (Real data for analytics & demo)
  const today = new Date();
  const customers = [
    { id: 'cust-1', name: 'তানভীর আহমেদ চৌধুরী', phone: '01712345678', wa: '01712345678', email: 'tanvir@example.com', addr: 'বাড়ি ১২, রোড ৪, বনানী, ঢাকা' },
    { id: 'cust-2', name: 'সাদিয়া আফরিন মিম', phone: '01819876543', wa: '01819876543', email: 'sadia@example.com', addr: 'সেক্টর ৭, উত্তরা, ঢাকা' },
    { id: 'cust-3', name: 'রাশেদুল ইসলাম (এপেক্স কর্পোরেশন)', phone: '01911223344', wa: '01911223344', email: 'rashed@apexbd.com', addr: 'মতিঝিল বাণিজ্যিক এলাকা, ঢাকা' },
    { id: 'cust-4', name: 'মাহবুবুর রহমান', phone: '01615445566', wa: '01615445566', email: '', addr: 'মিরপুর ডিওএইচএস, ঢাকা' },
    { id: 'cust-5', name: 'ফারহানা ইয়াসমিন', phone: '01755667788', wa: '01755667788', email: 'farhana@example.com', addr: 'ধানমন্ডি ৯/এ, ঢাকা' },
  ];
  const insertCust = db.prepare(`
    INSERT INTO customers (id, full_name, phone, whatsapp, email, address)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const c of customers) {
    insertCust.run(c.id, c.name, c.phone, c.wa, c.email, c.addr);
  }

  const bookingsSeed = [
    {
      id: 'bk-seed-1',
      code: 'MDS-2026-1001',
      custId: 'cust-1',
      srvId: 'srv-wedding-royal',
      pkgId: 'pkg-wedding-royal',
      date: addDaysISO(today, 4),
      start: '17:00',
      end: '23:00',
      type: 'বিবাহ ও রিসেপশন',
      venue: 'সেনা মালঞ্চ, ঢাকা ক্যান্টনমেন্ট',
      guests: 500,
      total: 85000,
      status: 'confirmed',
      paid: 40000,
      method: 'bkash',
      ptype: 'advance',
      invNo: 'INV-2026-1001',
    },
    {
      id: 'bk-seed-2',
      code: 'MDS-2026-1002',
      custId: 'cust-2',
      srvId: 'srv-floral-gate',
      pkgId: 'pkg-floral-garden',
      date: addDaysISO(today, 7),
      start: '18:00',
      end: '23:00',
      type: 'গায়ে হলুদ',
      venue: 'উত্তরা লেকভিউ কমিউনিটি হল',
      guests: 300,
      total: 48000,
      status: 'pending',
      paid: 0,
      method: 'cash',
      ptype: 'advance',
      invNo: null,
    },
    {
      id: 'bk-seed-3',
      code: 'MDS-2026-1003',
      custId: 'cust-3',
      srvId: 'srv-corporate-gala',
      pkgId: 'pkg-corp-gala',
      date: addDaysISO(today, -12),
      start: '10:00',
      end: '18:00',
      type: 'কর্পোরেট বার্ষিক সম্মেলন',
      venue: 'ইন্টারন্যাশনাল কনভেনশন সিটি বসুন্ধরা',
      guests: 400,
      total: 75000,
      status: 'completed',
      paid: 75000,
      method: 'bank_transfer',
      ptype: 'final',
      invNo: 'INV-2026-1002',
    },
    {
      id: 'bk-seed-4',
      code: 'MDS-2026-1004',
      custId: 'cust-4',
      srvId: 'srv-pro-sound',
      pkgId: 'pkg-sound-concert',
      date: addDaysISO(today, -5),
      start: '16:00',
      end: '22:30',
      type: 'সাংস্কৃতিক সন্ধ্যা ও মেহেদি',
      venue: 'মিরপুর ডিওএইচএস কনভেনশন সেন্টার',
      guests: 600,
      total: 65000,
      status: 'completed',
      paid: 65000,
      method: 'nagad',
      ptype: 'final',
      invNo: 'INV-2026-1003',
    },
    {
      id: 'bk-seed-5',
      code: 'MDS-2026-1005',
      custId: 'cust-5',
      srvId: 'srv-catering-royal',
      pkgId: 'pkg-cat-royal',
      date: addDaysISO(today, 12),
      start: '13:00',
      end: '17:00',
      type: 'বৌভাত মধ্যাহ্নভোজ',
      venue: 'ধানমন্ডি অফিসার্স ক্লাব',
      guests: 320,
      total: 165000,
      status: 'confirmed',
      paid: 60000,
      method: 'cash',
      ptype: 'advance',
      invNo: 'INV-2026-1004',
    },
  ];

  const insertBk = db.prepare(`
    INSERT INTO bookings (
      id, booking_code, customer_id, service_id, package_id, event_date, end_date,
      start_time, end_time, event_type, venue, guest_count, estimated_total, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertHist = db.prepare(`
    INSERT INTO booking_status_history (id, booking_id, old_status, new_status, changed_by, note_bn)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertInv = db.prepare(`
    INSERT INTO invoices (
      id, invoice_number, booking_id, customer_id, service_price, additional_charges,
      discount, total_amount, paid_amount, due_amount, payment_status
    ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
  `);
  const insertPay = db.prepare(`
    INSERT INTO payments (id, invoice_id, booking_id, amount, payment_type, payment_method, reference, notes_bn)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const b of bookingsSeed) {
    insertBk.run(
      b.id,
      b.code,
      b.custId,
      b.srvId,
      b.pkgId,
      b.date,
      b.date,
      b.start,
      b.end,
      b.type,
      b.venue,
      b.guests,
      b.total,
      b.status
    );
    insertHist.run(uid('hist'), b.id, null, 'pending', 'customer', 'অনলাইন বুকিং আবেদন জমা হয়েছে');
    if (b.status !== 'pending') {
      insertHist.run(uid('hist'), b.id, 'pending', b.status, 'admin', 'অ্যাডমিন কর্তৃক আপডেট');
    }

    // Reserve equipment for confirmed bookings
    if (b.status === 'confirmed') {
      const reqs = db.prepare('SELECT equipment_id, quantity_required FROM service_equipment WHERE service_id = ?').all(b.srvId) as Array<{ equipment_id: string; quantity_required: number }>;
      const insEqBk = db.prepare(`
        INSERT INTO equipment_bookings (id, booking_id, equipment_id, quantity_reserved, event_date, end_date, start_time, end_time)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of reqs) {
        insEqBk.run(uid('eb'), b.id, r.equipment_id, r.quantity_required, b.date, b.date, b.start, b.end);
      }
    }

    if (b.invNo) {
      const invId = uid('inv');
      const due = Math.max(0, b.total - b.paid);
      const pStatus = b.paid >= b.total ? 'paid' : b.paid > 0 ? 'partially_paid' : 'unpaid';
      insertInv.run(invId, b.invNo, b.id, b.custId, b.total, b.total, b.paid, due, pStatus);
      if (b.paid > 0) {
        insertPay.run(
          uid('pay'),
          invId,
          b.id,
          b.paid,
          b.ptype,
          b.method,
          `TXN-${b.code.slice(-4)}`,
          b.ptype === 'advance' ? 'বুকিং কনফার্মেশন অগ্রিম পেমেন্ট' : 'চূড়ান্ত বিল পরিশোধ'
        );
      }
    }
  }

  // Unavailable block example
  db.prepare(`
    INSERT INTO availability (id, block_date, service_id, is_full_day, reason_bn)
    VALUES (?, ?, NULL, 1, ?)
  `).run(uid('avl'), addDaysISO(today, 15), 'সরকারি ছুটি ও বার্ষিক ইকুইপমেন্ট রক্ষণাবেক্ষণ');

  // Reviews
  const reviewsSeed = [
    {
      name: 'ডা. কামরুল হাসান',
      cat: 'ওয়েডিং ডেকোরেশন',
      srv: 'srv-wedding-royal',
      rating: 5,
      comment: 'আমার বোনের বিয়েতে মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের কাজ সত্যিই অসাধারণ ছিল। তাজা ফুলের স্টেজ আর আলোকসজ্জা সবার প্রশংসা কুড়িয়েছে।',
      date: addDaysISO(today, -20),
      approved: 1,
    },
    {
      name: 'নুসরাত জাহান তিশা',
      cat: 'ফ্লোরাল ডেকোরেশন এন্ড লাইটিং',
      srv: 'srv-floral-gate',
      rating: 5,
      comment: 'গায়ে হলুদের মঞ্চ ও গেটের ফেয়ারি লাইট সাজানো একদম স্বপ্নের মতো হয়েছিল। তাদের টিম খুবই সময়নিষ্ঠ এবং আন্তরিক।',
      date: addDaysISO(today, -14),
      approved: 1,
    },
    {
      name: 'ইঞ্জিনিয়ার সালাহউদ্দিন',
      cat: 'কর্পোরেট এন্ড সোশাল ইভেন্টস',
      srv: 'srv-corporate-gala',
      rating: 5,
      comment: 'আমাদের ৪০০ জনের কর্পোরেট সেমিনারে সাউন্ড ও স্টেজ ব্যবস্থাপনা নিখুঁত ছিল। কোনো টেকনিক্যাল ঝামেলা ছাড়াই প্রোগ্রাম শেষ হয়েছে।',
      date: addDaysISO(today, -10),
      approved: 1,
    },
    {
      name: 'শামসুল আলম খান',
      cat: 'প্রফেশনাল সাউন্ড এন্ড লাইটিং',
      srv: 'srv-pro-sound',
      rating: 5,
      comment: 'লাইন অ্যারে সাউন্ড সিস্টেমের কোয়ালিটি ছিল দারুণ। বড় খোলা মাঠেও পেছনের সারির অতিথিরা স্পষ্ট শব্দ শুনতে পেয়েছেন।',
      date: addDaysISO(today, -4),
      approved: 1,
    },
    {
      name: 'রোকেয়া বেগম',
      cat: 'ক্যাটারিং সার্ভিস',
      srv: 'srv-catering-royal',
      rating: 4,
      comment: 'বৌভাতের খাবারের মান এবং পরিবেশন কর্মীদের ব্যবহার অত্যন্ত ভালো ছিল। কাচ্চি ও রোস্ট অতিথিরা খুব পছন্দ করেছেন।',
      date: addDaysISO(today, -2),
      approved: 1,
    },
    {
      name: 'জাহিদুল ইসলাম',
      cat: 'পাবলিক এড্রেস সিস্টেম',
      srv: 'srv-pa-system',
      rating: 5,
      comment: 'আমাদের এলাকায় বার্ষিক আয়োজনে পিএ সিস্টেম সার্ভিস সময়মতো পৌঁছে দিয়েছেন।',
      date: addDaysISO(today, -1),
      approved: 0,
    },
  ];
  const insertRev = db.prepare(`
    INSERT INTO reviews (id, customer_name, event_category_bn, service_id, rating, comment_bn, review_date, is_approved)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of reviewsSeed) {
    insertRev.run(uid('rev'), r.name, r.cat, r.srv, r.rating, r.comment, r.date, r.approved);
  }

  // Notification templates
  const templates = [
    {
      key: 'booking_submitted',
      title: 'বুকিং আবেদন গ্রহণ বার্তা',
      sms: 'প্রিয় {customer_name}, মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসে আপনার বুকিং আবেদন (ID: {booking_code}) গৃহীত হয়েছে। ইভেন্ট তারিখ: {event_date}। শীঘ্রই আমাদের প্রতিনিধি যোগাযোগ করবেন।',
      subj: 'বুকিং আবেদন গৃহীত — {booking_code}',
      email: 'প্রিয় {customer_name},\n\nমাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসে আপনার বুকিং আবেদন (বুকিং আইডি: {booking_code}) সফলভাবে জমা হয়েছে। সার্ভিস: {service_title}, তারিখ: {event_date}।\n\nধন্যবাদান্তে,\nমাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
    },
    {
      key: 'booking_confirmed',
      title: 'বুকিং কনফার্মেশন বার্তা',
      sms: 'অভিনন্দন {customer_name}! আপনার বুকিং ({booking_code}) কনফার্ম করা হয়েছে। তারিখ: {event_date}, স্থান: {venue}। যেকোনো প্রয়োজনে কল করুন: {business_phone}।',
      subj: 'বুকিং কনফার্ম হয়েছে — {booking_code}',
      email: 'প্রিয় {customer_name},\n\nআপনার বুকিং ({booking_code}) চূড়ান্তভাবে কনফার্ম করা হয়েছে। নির্ধারিত সময়ে আমাদের টিম উপস্থিত থাকবে।\n\nধন্যবাদান্তে,\nমাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
    },
    {
      key: 'booking_cancelled',
      title: 'বুকিং বাতিল বার্তা',
      sms: 'প্রিয় {customer_name}, আপনার বুকিং ({booking_code}) বাতিল করা হয়েছে। বিস্তারিত জানতে যোগাযোগ করুন: {business_phone}।',
      subj: 'বুকিং বাতিল সংক্রান্ত তথ্য — {booking_code}',
      email: 'প্রিয় {customer_name},\n\nআপনার বুকিং ({booking_code}) বাতিল করা হয়েছে। যেকোনো সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।',
    },
    {
      key: 'payment_recorded',
      title: 'পেমেন্ট প্রাপ্তি বার্তা',
      sms: 'প্রিয় {customer_name}, আপনার বুকিং ({booking_code}) এর বিপরীতে {paid_amount} পেমেন্ট গৃহীত হয়েছে। বকেয়া: {due_amount}। মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস।',
      subj: 'পেমেন্ট রসিদ — {booking_code}',
      email: 'প্রিয় {customer_name},\n\nআপনার {paid_amount} পেমেন্ট সফলভাবে যুক্ত হয়েছে। বর্তমান বকেয়া: {due_amount}।',
    },
    {
      key: 'invoice_generated',
      title: 'ইনভয়েস তৈরি বার্তা',
      sms: 'প্রিয় {customer_name}, আপনার বুকিং ({booking_code}) এর ইনভয়েস ({invoice_number}) তৈরি হয়েছে। মোট বিল: {total_amount}। মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস।',
      subj: 'ইনভয়েস {invoice_number} — মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
      email: 'প্রিয় {customer_name},\n\nআপনার ইভেন্টের ইনভয়েস ({invoice_number}) প্রস্তুত করা হয়েছে। মোট বিল: {total_amount}।',
    },
  ];
  const insertTpl = db.prepare(`
    INSERT INTO notification_templates (id, event_key, title_bn, sms_template_bn, email_subject_bn, email_template_bn, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  for (const t of templates) {
    insertTpl.run(uid('tpl'), t.key, t.title, t.sms, t.subj, t.email);
  }

  // Initial admin notifications
  db.prepare(`
    INSERT INTO admin_notifications (id, title_bn, message_bn, type, reference_id, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(
    uid('anot'),
    'নতুন বুকিং আবেদন অপেক্ষমাণ',
    'সাদিয়া আফরিন মিম (MDS-2026-1002) এর বুকিং আবেদন যাচাইয়ের জন্য অপেক্ষমাণ রয়েছে।',
    'booking',
    'bk-seed-2'
  );
  db.prepare(`
    INSERT INTO admin_notifications (id, title_bn, message_bn, type, reference_id, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(
    uid('anot'),
    'নতুন কাস্টমার রিভিউ',
    'জাহিদুল ইসলাম একটি নতুন ৫-স্টার রিভিউ জমা দিয়েছেন (অনুমোদনের অপেক্ষায়)।',
    'review',
    null
  );
}

function seedCustomProducts(): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM custom_products').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const products = [
    {
      id: 'prod-table',
      name_bn: 'টেবিল',
      category_bn: 'ফার্নিচার ও সিটিং',
      unit_bn: 'টি',
      unit_price: 150,
      description_bn: 'ডাইনিং বা রাউন্ড ব্যাংকুয়েট টেবিল',
      sort_order: 1,
    },
    {
      id: 'prod-chair',
      name_bn: 'চেয়ার',
      category_bn: 'ফার্নিচার ও সিটিং',
      unit_bn: 'টি',
      unit_price: 30,
      description_bn: 'পরিচ্ছন্ন কভারসহ ইভেন্ট চেয়ার',
      sort_order: 2,
    },
    {
      id: 'prod-stage',
      name_bn: 'স্টেইজ',
      category_bn: 'স্টেজ ও গেট',
      unit_bn: 'টি',
      unit_price: 15000,
      description_bn: 'তাজা ফুল ও কাপড়ের ডেকোরেশনসহ কাস্টম স্টেজ',
      sort_order: 3,
    },
    {
      id: 'prod-gate',
      name_bn: 'গেইট',
      category_bn: 'স্টেজ ও গেট',
      unit_bn: 'টি',
      unit_price: 8000,
      description_bn: 'ফ্লোরাল ও লাইটিংসহ প্রবেশ তোরণ/গেইট',
      sort_order: 4,
    },
    {
      id: 'prod-plate',
      name_bn: 'প্লেট',
      category_bn: 'ক্রোকারিজ ও কিচেন',
      unit_bn: 'টি',
      unit_price: 15,
      description_bn: 'প্রিমিয়াম চায়না ডিনার প্লেট',
      sort_order: 5,
    },
    {
      id: 'prod-glass',
      name_bn: 'গ্লাস',
      category_bn: 'ক্রোকারিজ ও কিচেন',
      unit_bn: 'টি',
      unit_price: 10,
      description_bn: 'পরিচ্ছন্ন কাঁচের পানির গ্লাস',
      sort_order: 6,
    },
    {
      id: 'prod-jug',
      name_bn: 'জগ',
      category_bn: 'ক্রোকারিজ ও কিচেন',
      unit_bn: 'টি',
      unit_price: 40,
      description_bn: 'ডাইনিং টেবিলের পানির জগ',
      sort_order: 7,
    },
    {
      id: 'prod-patil',
      name_bn: 'পাতিল',
      category_bn: 'ক্রোকারিজ ও কিচেন',
      unit_bn: 'টি',
      unit_price: 500,
      description_bn: 'বাবুর্চি রান্নার বড় পাতিল ও ডেকচি',
      sort_order: 8,
    },
    {
      id: 'prod-table-cloth',
      name_bn: 'টেবিল ক্লথ',
      category_bn: 'ফার্নিচার ও সিটিং',
      unit_bn: 'টি',
      unit_price: 100,
      description_bn: 'ইস্ত্রি করা পরিষ্কার টেবিল কভার ও রানার',
      sort_order: 9,
    },
    {
      id: 'prod-chafing-dish',
      name_bn: 'শেফিং ডিশ',
      category_bn: 'ক্রোকারিজ ও কিচেন',
      unit_bn: 'টি',
      unit_price: 700,
      description_bn: 'বুফে খাবার গরম রাখার রয়্যাল শেফিং ডিশ',
      sort_order: 10,
    },
    {
      id: 'prod-sound-set',
      name_bn: 'সাউন্ড সিস্টেম সেট',
      category_bn: 'সাউন্ড ও লাইটিং',
      unit_bn: 'সেট',
      unit_price: 8000,
      description_bn: 'স্পিকার, মিক্সার ও ওয়্যারলেস মাইক্রোফোন সেট',
      sort_order: 11,
    },
    {
      id: 'prod-lighting-set',
      name_bn: 'লাইটিং সেট',
      category_bn: 'সাউন্ড ও লাইটিং',
      unit_bn: 'সেট',
      unit_price: 5000,
      description_bn: 'স্টেজ ফোকাস ও ফেয়ারি লাইট আলোকসজ্জা',
      sort_order: 12,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO custom_products (id, name_bn, category_bn, unit_bn, unit_price, description_bn, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  for (const p of products) {
    stmt.run(p.id, p.name_bn, p.category_bn, p.unit_bn, p.unit_price, p.description_bn, p.sort_order);
  }
}
