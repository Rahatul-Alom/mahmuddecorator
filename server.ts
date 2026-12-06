import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import type { ViteDevServer } from 'vite';
import { initDatabase } from './server/db';
import { apiRouter } from './server/routes';
import { announceSetupKeyIfNeeded } from './server/auth';
import { buildSitemap, injectSeo, resolveBaseUrl } from './server/seo';

const PORT = Number(process.env.PORT || 3000);
// `npm start` passes --production, so a deployed server can never fall back to the Vite dev server
// (which would serve source files and the SQLite database to anyone).
// Make the flag authoritative for every module (demo-data seeding, cookies, error output ...)
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production';
const IS_PROD = process.env.NODE_ENV === 'production';
// ALLOW_EMBED=true হলে সাইটটি iframe এ (যেমন AI Studio প্রিভিউ) দেখানো যাবে; ডিফল্টে প্রোডাকশনে বন্ধ (clickjacking সুরক্ষা)
const ALLOW_EMBED = process.env.ALLOW_EMBED === 'true';

function buildCsp(): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // React/motion inline style attribute
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ALLOW_EMBED ? 'frame-ancestors *' : "frame-ancestors 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}

async function startServer() {
  initDatabase();
  announceSetupKeyIfNeeded();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Never serve project internals (database, server code, configs, lockfiles) in ANY mode.
  // In dev, Vite's middleware would otherwise happily return them.
  const BLOCKED_PATHS =
    /^\/(data|server|scripts|supabase|\.git|\.aistudio|\.vite|dist\/server)(\/|$)|^\/(\.env[^/]*|package(-lock)?\.json|bun\.lockb?|tsconfig[^/]*|vite\.config\.[a-z]+|server\.ts|README\.md|\.gitignore|\.npmrc)$/i;
  app.use((req, res, next) => {
    let decoded: string;
    try {
      decoded = path.posix.normalize(decodeURIComponent(req.path));
    } catch {
      res.status(400).type('text/plain').send('Bad request');
      return;
    }
    if (BLOCKED_PATHS.test(decoded) || /\.(db|db-wal|db-shm|sqlite3?)$/i.test(decoded)) {
      res.status(404).type('text/plain').send('Not found');
      return;
    }
    next();
  });

  // Security headers
  const csp = buildCsp();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (IS_PROD) {
      res.setHeader('Content-Security-Policy', csp);
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      if (!ALLOW_EMBED) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    next();
  });

  // Body limits: only the image-upload route may exceed 200kb (base64 images up to 3MB)
  app.use('/api/admin/upload', express.json({ limit: '5mb' }));
  app.use(express.json({ limit: '200kb' }));

  // Admin / personal-data responses must never be cached by browsers or proxies
  app.use(['/api/admin', '/api/bookings'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Uploaded images: served as inert images only (no script execution even if a file were mislabeled)
  app.use(
    '/uploads',
    express.static(path.resolve(process.cwd(), 'public/uploads'), {
      index: false,
      dotfiles: 'deny',
      maxAge: '30d',
      immutable: true,
      setHeaders: (res) => {
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // SEO endpoints
  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolveBaseUrl(req.get('host'), req.protocol);
    res
      .type('text/plain')
      .send(
        `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nDisallow: /booking-status\n\nSitemap: ${baseUrl}/sitemap.xml\n`
      );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = resolveBaseUrl(req.get('host'), req.protocol);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(buildSitemap(baseUrl));
  });

  // API routes
  app.use('/api', apiRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'অনুরোধকৃত API রুট পাওয়া যায়নি' });
  });

  // Frontend (dev: Vite middleware, prod: built dist/) with per-URL SEO tags injected into the HTML
  const distDir = path.resolve(process.cwd(), 'dist');
  let vite: ViteDevServer | null = null;

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: { middlewareMode: true, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/data/**', '**/*.db*', '**/server/**'] } },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    // Hashed build assets are immutable; index.html itself is rendered dynamically below
    app.use(
      express.static(distDir, {
        index: false,
        dotfiles: 'deny',
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(jpg|jpeg|png|webp|svg|ttf|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          }
        },
      })
    );
  }

  app.get('*', async (req, res, next) => {
    try {
      // File-like requests that reached here do not exist: a real 404, never the SPA shell
      if (path.extname(req.path)) {
        res.status(404).type('text/plain').send('Not found');
        return;
      }
      const baseUrl = resolveBaseUrl(req.get('host'), req.protocol);
      let template: string;
      if (vite) {
        template = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
      } else {
        const indexFile = path.join(distDir, 'index.html');
        if (!fs.existsSync(indexFile)) {
          res.status(404).send('Build not found — run "npm run build" first');
          return;
        }
        template = fs.readFileSync(indexFile, 'utf8');
      }
      const { html, status } = injectSeo(template, req.path, baseUrl);
      res.status(status).setHeader('Cache-Control', 'no-cache').type('html').send(html);
    } catch (err) {
      if (vite && err instanceof Error) vite.ssrFixStacktrace(err);
      next(err);
    }
  });

  // Global error handler: never leak stack traces / file paths to the client
  app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const e = err as { status?: number; statusCode?: number; type?: string; message?: string };
    const status = e.status ?? e.statusCode ?? 500;
    if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    if (res.headersSent) return;
    let message = 'সার্ভারে একটি সমস্যা হয়েছে, অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন';
    if (e.type === 'entity.parse.failed') message = 'অনুরোধের তথ্যের ফরম্যাট সঠিক নয়';
    else if (e.type === 'entity.too.large') message = 'অনুরোধের আকার অনেক বড়';
    else if (status < 500 && status >= 400) message = 'অনুরোধটি সঠিক নয়';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
}

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
