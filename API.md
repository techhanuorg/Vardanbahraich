# REST API SPECIFICATION — Techhanu Hospital

## Base Endpoint
`http://localhost:5000/api`

## Authentication Header
`Authorization: Bearer <JWT_TOKEN>`
`X-Hospital-ID: hosp_techhanu_001`

---

## Endpoint List

### 1. Authentication & System
- `POST /auth/login` — Authenticate user & generate JWT
- `GET /health` — Check health status of OpenWA, n8n, DB, AI Provider
- `GET /dashboard/summary` — Key KPI metrics and dashboard tables

### 2. Patient Management
- `GET /patients?search=...` — List patients with filters
- `POST /patients` — Create new patient with phone normalization & duplicate check
- `GET /patients/:id` — Detailed patient profile with timeline & history

### 3. Doctor Management
- `GET /doctors` — List medical doctors
- `POST /doctors` — Add new doctor profile
- `PUT /doctors/:id` — Update doctor schedule & status

### 4. Appointments & Slot Locking
- `GET /appointments/slots?doctor_id=...&date=...` — Available time slots
- `GET /appointments?filter=today|tomorrow|all` — List appointments
- `POST /appointments` — Book appointment with atomic double-booking lock
- `PUT /appointments/:id/status` — Update appointment status

### 5. Follow-ups
- `GET /followups?dateFilter=today|upcoming` — Medication follow-up list
- `POST /followups` — Schedule medication course follow-up
- `POST /followups/:id/reminder` — Manually trigger WhatsApp reminder

### 6. CSV/XLSX & Google Sheets Import
- `POST /imports/preview` — Parse, validate phone numbers, detect duplicates
- `POST /imports/:id/confirm` — Confirm and execute batch import
- `GET /google/connection` — Fetch Google Sheets configuration
- `POST /google/sync` — Execute bi-directional Google Sheets sync

### 7. Campaigns & Webhooks
- `GET /campaigns` — List bulk WhatsApp campaigns
- `POST /campaigns` — Create campaign draft
- `POST /campaigns/:id/dispatch` — Dispatch campaign after safety check
- `POST /webhooks/openwa` — Inbound OpenWA message webhook handler
- `POST /webhooks/n8n` — Inbound n8n orchestration webhook handler
