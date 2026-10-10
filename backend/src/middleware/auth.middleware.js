const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'techhanu_super_secure_jwt_secret_2026';

/**
 * Authenticate JWT token from Authorization header or cookie
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  // In development mode fallback: do NOT allow arbitrary role spoofing via headers
  if (!token) {
    if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_DEV_ANON) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication token required' }
      });
    }

    req.user = {
      id: 'usr_hosp_admin',
      hospital_id: req.headers['x-hospital-id'] || process.env.DEFAULT_HOSPITAL_ID || 'hosp_techhanu_001',
      email: 'admin@techhanuhospital.com',
      role: 'HOSPITAL_ADMIN', // Strict: NEVER allow client header to elevate to SUPER_ADMIN without token
      name: 'Dr. Rajesh Verma'
    };
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Authentication token is invalid or expired' }
      });
    }
    req.user = user;
    next();
  });
}

/**
 * Role-Based Access Control (RBAC) middleware generator
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' }
      });
    }

    if (req.user.role === 'SUPER_ADMIN') {
      return next(); // Super Admin bypasses role checks
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied for your role' }
      });
    }

    next();
  };
}

module.exports = {
  authenticateToken,
  requireRole,
  JWT_SECRET
};
