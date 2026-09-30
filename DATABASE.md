# DATABASE DOCUMENTATION — PostgreSQL Schema

## Core Tables (24 Total)

1. `hospitals`: Multi-tenant hospital isolation records.
2. `users`: System users (SUPER_ADMIN, HOSPITAL_ADMIN, DOCTOR, STAFF, RECEPTIONIST).
3. `roles`: Role definitions and JSON permissions array.
4. `departments`: Hospital clinical departments.
5. `doctors`: Medical doctor profiles, fees, experience, languages, schedules.
6. `doctor_schedules`: Day/hour availability and slot override settings.
7. `patients`: Patient master table with `patient_code`, normalized phone, and `consent_status`.
8. `appointments`: Appointment bookings with `appointment_code` (`HSP-XXXXX`) and status state machine.
9. `appointment_slots`: Explicit slot reservation table for double-booking transaction locks.
10. `followups`: Medication follow-up tracker for 3, 5, 7, 10, 15, 30, custom day courses.
11. `medications`: Master medication catalog.
12. `patient_medications`: Prescribed medications linked to follow-up schedules.
13. `message_templates`: Pre-approved WhatsApp message templates.
14. `conversations`: WhatsApp conversation state and human handoff toggle.
15. `messages`: Inbound and outbound message log entries.
16. `campaigns`: Bulk campaign configuration and summary metrics.
17. `campaign_recipients`: Campaign recipient log entries with delivery status.
18. `imports`: CSV/XLSX/Google Sheets import jobs.
19. `import_rows`: Raw and normalized import row status (valid, invalid, duplicate, imported).
20. `google_connections`: Google Spreadsheet ID, column mapping, and sync history.
21. `whatsapp_sessions`: OpenWA session connection state and QR code metadata.
22. `webhook_events`: Idempotency tracking table for incoming webhook event IDs.
23. `audit_logs`: Operational audit trail for administrative actions.
24. `human_handoffs`: Human staff escalation queue records.
