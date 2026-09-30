# SECURITY & COMPLIANCE REQUIREMENTS

## Security Policies Implemented

1. **Multi-Tenant Data Isolation**:
   - Every database query and service operation requires `hospital_id`.
   - Middleware `enforceTenantScope` prevents cross-hospital data leakage.

2. **Authentication & Password Hashing**:
   - Password hashing via bcrypt (`$2a$10$...`).
   - Stateless JWT authorization tokens with expiration.

3. **Role-Based Access Control (RBAC)**:
   - `SUPER_ADMIN`: Access across all tenants & system logs.
   - `HOSPITAL_ADMIN`: Full hospital management.
   - `DOCTOR`: Assigned appointments and patients.
   - `STAFF`: Patient records & follow-ups.
   - `RECEPTIONIST`: Appointment booking & patient registration.

4. **Medical Safety Guardrails**:
   - AI is restricted from diagnosing or prescribing.
   - Immediate human staff escalation triggered on emergency keywords ("sine me dard", "blood loss").

5. **Campaign Safety & Opt-Out Handling**:
   - Patients with `consent_status === 'opted_out'` are automatically filtered out.
   - Confirmation prompt required before dispatching campaigns.
