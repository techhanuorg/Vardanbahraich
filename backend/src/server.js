const express = require('express');
const compression = require('compression');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();
for (const envCandidate of [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../save/api_keys.env'),
  path.resolve(__dirname, '../../save/.env')
]) {
  if (fs.existsSync(envCandidate)) {
    dotenv.config({ path: envCandidate, override: false });
  }
}

const apiRoutes = require('./routes/api.routes');
const { errorHandler } = require('./middleware/error.middleware');

const app = express();
const PORT = process.env.PORT || 5000;

// Security Headers Middleware
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// Enable Gzip compression, CORS preflight caching & Body Parsers
app.use(compression({ threshold: 1024, level: 6 }));
app.use(cors({ origin: '*', credentials: true, maxAge: 86400 }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request Logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

// Root Health Ping
app.get('/api/health-check', (req, res) => {
  res.json({
    status: 'online',
    service: 'Vardan Hospital WhatsApp Automation System',
    version: '1.2.0-vardan-wa-antiban',
    uptime_seconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Register API Routes
app.use('/api', apiRoutes);

// Static Doctor Assets (Portraits & Posters with AVIF/WebP content negotiation & CDN edge caching)
const doctorsStaticPath = path.join(__dirname, '../public/doctors');
if (fs.existsSync(doctorsStaticPath)) {
  app.use('/doctors', (req, res, next) => {
    const reqExt = path.extname(req.path).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(reqExt)) return next();
    const accept = String(req.headers['accept'] || '');
    const stem = req.path.replace(/^\/+/, '').slice(0, -reqExt.length);
    const tryVariant = (ext, mime) => {
      const candidate = path.join(doctorsStaticPath, stem + ext);
      if (candidate.startsWith(doctorsStaticPath) && fs.existsSync(candidate)) {
        res.setHeader('Content-Type', mime);
        res.setHeader('Vary', 'Accept');
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        res.setHeader('CDN-Cache-Control', 'public, max-age=604800');
        res.sendFile(candidate);
        return true;
      }
      return false;
    };
    if (accept.includes('image/avif') && tryVariant('.avif', 'image/avif')) return;
    if (accept.includes('image/webp') && reqExt !== '.webp' && tryVariant('.webp', 'image/webp')) return;
    next();
  });
  app.use('/doctors', express.static(doctorsStaticPath, {
    maxAge: '7d',
    etag: true,
    lastModified: true,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, max-age=604800');
    }
  }));
}

// Serve Frontend Static Build in Production / Render (Pre-compressed .br / .gz + Edge CDN Headers)
const frontendDistPath = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  console.log(`[Production Deployment] Serving static frontend from ${frontendDistPath}`);

  // Pre-compressed Brotli (.br) & Gzip (.gz) content negotiation for built static assets
  const PRECOMPRESSED_MIME = {
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8'
  };
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    const ext = path.extname(req.path).toLowerCase();
    const mime = PRECOMPRESSED_MIME[ext];
    if (!mime) return next();

    const relPath = req.path.replace(/^\/+/, '');
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    const trySend = (suffix, encoding) => {
      const candidate = path.join(frontendDistPath, relPath + suffix);
      if (candidate.startsWith(frontendDistPath) && fs.existsSync(candidate)) {
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Content-Type', mime);
        res.setHeader('Vary', 'Accept-Encoding');
        if (relPath === 'sw.js') {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Service-Worker-Allowed', '/');
        } else if (relPath === 'manifest.webmanifest') {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (relPath.startsWith('assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.setHeader('CDN-Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        }
        res.sendFile(candidate);
        return true;
      }
      return false;
    };

    if (acceptEnc.includes('br') && trySend('.br', 'br')) return;
    if (acceptEnc.includes('gzip') && trySend('.gz', 'gzip')) return;
    next();
  });

  app.use(express.static(frontendDistPath, {
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      const normalized = filePath.replace(/\\/g, '/');
      if (normalized.endsWith('/sw.js')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Service-Worker-Allowed', '/');
      } else if (normalized.endsWith('/manifest.webmanifest') || normalized.endsWith('/index.html')) {
        if (normalized.endsWith('/manifest.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      } else if (normalized.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('CDN-Cache-Control', 'public, max-age=31536000, immutable');
      } else if (normalized.includes('/icons/') || normalized.includes('/doctors/')) {
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        res.setHeader('CDN-Cache-Control', 'public, max-age=604800');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      status: 'online',
      service: 'Vardan Hospital WhatsApp Automation Backend',
      version: '1.2.0',
      timestamp: new Date().toISOString()
    });
  });
}

// 24x7 Cloud Anti-Sleep Keep-Alive Ping Service (Prevents Render Free Container Sleeping)
const http = require('http');
const https = require('https');

function startCloudKeepAlivePing(port) {
  if (process.env.NODE_ENV === 'test') return;
  const externalBase = process.env.RENDER_EXTERNAL_URL ? process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '') : '';
  const pingUrl = externalBase ? `${externalBase}/api/health-check` : `http://localhost:${port}/api/health-check`;
  console.log(`📡 [24x7 Cloud KeepAlive] Anti-Sleep Guard active for: ${pingUrl}`);
  
  const timer = setInterval(() => {
    try {
      const client = pingUrl.startsWith('https') ? https : http;
      client.get(pingUrl, (res) => {
        res.resume(); // Drain response stream cleanly to prevent socket leak
        console.log(`💓 [24x7 KeepAlive Ping] Cloud Server online & active (Status: ${res.statusCode})`);
      }).on('error', () => {
        // Silently handle transient network warnings
      });
    } catch (e) {}
  }, 300000); // Self-ping every 5 minutes (300s)
  if (typeof timer.unref === 'function') timer.unref();
}

// Global Error Handler
app.use(errorHandler);

const AlertService = require('./services/AlertService');
if (process.env.NODE_ENV !== 'test') {
  process.on('uncaughtException', (err) => {
    console.error('❌ Uncaught Exception:', err);
    AlertService.notifyProblem({
      module: 'Backend Process',
      location: 'server.js -> uncaughtException',
      severity: 'CRITICAL',
      error: err,
      allowQueue: true
    }).catch(() => {});
  });

  process.on('unhandledRejection', (reason) => {
    console.error('❌ Unhandled Rejection:', reason);
    AlertService.notifyProblem({
      module: 'Backend Process',
      location: 'server.js -> unhandledRejection',
      severity: 'ERROR',
      error: reason instanceof Error ? reason : String(reason),
      allowQueue: true
    }).catch(() => {});
  });
}

// Start Server
app.listen(PORT, async () => {
  console.log(`====================================================`);
  console.log(`🏥 Vardan Hospital Backend Server Running on Port ${PORT}`);
  console.log(`🚀 API Base Endpoint: http://localhost:${PORT}/api`);
  console.log(`📩 Webhook Endpoint:  http://localhost:${PORT}/api/webhooks/openwa`);
  console.log(`====================================================`);

  // Database Bootstrap & Self-Healing Integrity Check (await before schedulers/WA init)
  try {
    const { bootstrapDatabase } = require('./db/bootstrap');
    await bootstrapDatabase();
  } catch (err) {
    console.error('Failed to run database bootstrap:', err.message);
    AlertService.notifyProblem({
      module: 'Database Bootstrap',
      location: 'server.js -> bootstrapDatabase',
      severity: 'CRITICAL',
      error: err,
      allowQueue: true
    }).catch(() => {});
  }

  // Initialize Baileys WhatsApp Engine after SQLite bootstrap is ready
  try {
    if (process.env.NODE_ENV !== 'test' && process.env.DISABLE_WA_AUTO_INIT !== 'true') {
      const WhatsAppService = require('./services/WhatsAppService');
      WhatsAppService.initBaileys();
    }
  } catch (err) {
    console.error('Failed to initialize WhatsAppService:', err.message);
    AlertService.notifyProblem({
      module: 'WhatsApp Engine',
      location: 'server.js -> initBaileys',
      severity: 'CRITICAL',
      error: err,
      allowQueue: false
    }).catch(() => {});
  }

  // Start Appointment Reminder Scheduler
  try {
    const ReminderScheduler = require('./services/ReminderScheduler');
    ReminderScheduler.start();
  } catch (err) {
    console.error('Failed to start ReminderScheduler:', err.message);
    AlertService.notifyProblem({
      module: 'Reminder Scheduler',
      location: 'server.js -> ReminderScheduler.start',
      severity: 'ERROR',
      error: err,
      allowQueue: true
    }).catch(() => {});
  }

  // Start 24x7 Cloud Keep-Alive Ping
  startCloudKeepAlivePing(PORT);
});

// Graceful Shutdown (SIGTERM / SIGINT): preserve WhatsApp auth without logout & flush all DB state cleanly
if (process.env.NODE_ENV !== 'test') {
  let shuttingDown = false;
  const handleShutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`🛑 [${signal}] Gracefully shutting down Vardan Hospital backend & persisting state...`);
    try {
      const ReminderScheduler = require('./services/ReminderScheduler');
      ReminderScheduler.stop();
    } catch (e) {}
    try {
      const WhatsAppService = require('./services/WhatsAppService');
      await WhatsAppService.gracefulShutdown();
    } catch (e) {}
    try {
      const { savePersistentBackup } = require('./db/persistent_backup');
      await savePersistentBackup({ immediate: true });
    } catch (e) {}
    try {
      const { run } = require('./db');
      await run('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {}
    process.exit(0);
  };
  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}
