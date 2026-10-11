const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

const apiRoutes = require('./routes/api.routes');
const { errorHandler } = require('./middleware/error.middleware');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS & Body Parsers
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request Logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

const path = require('path');
const fs = require('fs');

// Root Health Ping
app.get('/api/health-check', (req, res) => {
  res.json({
    status: 'online',
    service: 'Vardan Hospital WhatsApp Automation System',
    version: '1.1.0-bootstrap-doctors',
    uptime_seconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Register API Routes
app.use('/api', apiRoutes);

// Static Doctor Assets (Portraits & Posters)
const doctorsStaticPath = path.join(__dirname, '../public/doctors');
if (fs.existsSync(doctorsStaticPath)) {
  app.use('/doctors', express.static(doctorsStaticPath));
}

// Serve Frontend Static Build in Production / Render
const frontendDistPath = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  console.log(`[Production Deployment] Serving static frontend from ${frontendDistPath}`);
  app.use(express.static(frontendDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      status: 'online',
      service: 'Vardan Hospital WhatsApp Automation Backend',
      version: '1.0.0',
      timestamp: new Date().toISOString()
    });
  });
}

// 24x7 Cloud Anti-Sleep Keep-Alive Ping Service (Prevents Render Free Container Sleeping)
const http = require('http');
const https = require('https');

function startCloudKeepAlivePing(port) {
  const pingUrl = process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}/api/health-check`;
  console.log(`📡 [24x7 Cloud KeepAlive] Anti-Sleep Guard active for: ${pingUrl}`);
  
  setInterval(() => {
    try {
      const client = pingUrl.startsWith('https') ? https : http;
      client.get(pingUrl, (res) => {
        console.log(`💓 [24x7 KeepAlive Ping] Cloud Server online & active (Status: ${res.statusCode})`);
      }).on('error', (err) => {
        // Silently handle transient network warnings
      });
    } catch (e) {}
  }, 300000); // Self-ping every 5 minutes (300s)
}

// Global Error Handler
app.use(errorHandler);

// Start Server
app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🏥 Vardan Hospital Backend Server Running on Port ${PORT}`);
  console.log(`🚀 API Base Endpoint: http://localhost:${PORT}/api`);
  console.log(`📩 Webhook Endpoint:  http://localhost:${PORT}/api/webhooks/openwa`);
  console.log(`====================================================`);

  // Database Bootstrap & Self-Healing Integrity Check
  try {
    const { bootstrapDatabase } = require('./db/bootstrap');
    bootstrapDatabase();
  } catch (err) {
    console.error('Failed to run database bootstrap:', err.message);
  }

  // Start Appointment Reminder Scheduler
  try {
    const ReminderScheduler = require('./services/ReminderScheduler');
    ReminderScheduler.start();
  } catch (err) {
    console.error('Failed to start ReminderScheduler:', err.message);
  }

  // Start 24x7 Cloud Keep-Alive Ping
  startCloudKeepAlivePing(PORT);
});
