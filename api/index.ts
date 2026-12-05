import 'dotenv/config';
import express from 'express';
import { initDatabase, db } from '../server/db';
import { apiRouter } from '../server/routes';

const app = express();
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '5mb' }));

// Ensure SQLite database & seed data are ready before handling any API request
app.use(async (_req, _res, next) => {
  try {
    await initDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/robots.txt', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  res
    .type('text/plain')
    .send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const staticPaths = ['/', '/services', '/gallery', '/about', '/reviews', '/contact', '/booking', '/booking-status'];
  const services = db.prepare('SELECT slug, updated_at FROM services WHERE is_active = 1').all() as Array<{
    slug: string;
    updated_at: string;
  }>;

  const urls = [
    ...staticPaths.map((p) => `<url><loc>${baseUrl}${p}</loc><changefreq>weekly</changefreq></url>`),
    ...services.map(
      (s) =>
        `<url><loc>${baseUrl}/services/${s.slug}</loc><lastmod>${String(s.updated_at || '').slice(0, 10)}</lastmod><changefreq>weekly</changefreq></url>`
    ),
  ];

  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
});

app.use('/api', apiRouter);

export default app;
