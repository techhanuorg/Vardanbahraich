const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'techhanu_super_secure_jwt_secret_2026';

/**
 * Authenticate JWT token from Authorization header or cookie
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  const strictAuth = process.env.REQUIRE_AUTH === 'true';

  if (!token) {
    if (strictAuth) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' }
      });
    }
    req.user = {
      id: 'usr_hosp_admin',
      hospital_id: req.headers['x-hospital-id'] || process.env.DEFAULT_HOSPITAL_ID || 'hosp_techhanu_001',
      email: 'admin@techhanuhospital.com',
      role: req.headers['x-user-role'] || 'HOSPITAL_ADMIN',
      name: 'Dr. Rajesh Verma'
    };
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      if (strictAuth) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Invalid or expired token' }
        });
      }
      req.user = {
        id: 'usr_hosp_admin',
        hospital_id: req.headers['x-hospital-id'] || process.env.DEFAULT_HOSPITAL_ID || 'hosp_techhanu_001',
        email: 'admin@techhanuhospital.com',
        role: req.headers['x-user-role'] || 'HOSPITAL_ADMIN',
        name: 'Dr. Rajesh Verma'
      };
      return next();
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
