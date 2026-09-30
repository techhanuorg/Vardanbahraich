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

// Root Ping
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'Techhanu Hospital WhatsApp Automation Backend',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Register API Routes
app.use('/api', apiRoutes);

// Global Error Handler
app.use(errorHandler);

// Start Server
app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🏥 Vardan Hospital Backend Server Running on Port ${PORT}`);
  console.log(`🚀 API Base Endpoint: http://localhost:${PORT}/api`);
  console.log(`📩 Webhook Endpoint:  http://localhost:${PORT}/api/webhooks/openwa`);
  console.log(`====================================================`);

  // Start Appointment Reminder Scheduler
  try {
    const ReminderScheduler = require('./services/ReminderScheduler');
    ReminderScheduler.start();
  } catch (err) {
    console.error('Failed to start ReminderScheduler:', err.message);
  }
});
