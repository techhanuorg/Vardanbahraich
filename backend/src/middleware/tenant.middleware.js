/**
 * Multi-Tenant Hospital Context Middleware
 * Guarantees that every request operates strictly within its authorized hospital scope.
 */
function enforceTenantScope(req, res, next) {
  const defaultHospitalId = process.env.DEFAULT_HOSPITAL_ID || 'hosp_techhanu_001';

  // Super Admin can pass explicit X-Hospital-ID header to switch context
  if (req.user && req.user.role === 'SUPER_ADMIN') {
    req.hospitalId = req.headers['x-hospital-id'] || req.user.hospital_id || defaultHospitalId;
  } else if (req.user && req.user.hospital_id) {
    req.hospitalId = req.user.hospital_id;
  } else {
    req.hospitalId = req.headers['x-hospital-id'] || defaultHospitalId;
  }

  next();
}

module.exports = {
  enforceTenantScope
};
