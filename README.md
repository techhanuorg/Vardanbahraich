# Techhanu Hospital WhatsApp Automation & Management System

> Production-structured, multi-tenant hospital automation platform utilizing OpenWA (WhatsApp Gateway), n8n (Automation Engine), Node.js/Express (Backend Logic), PostgreSQL (Primary Database), React + Tailwind CSS (WordPress-Style Dashboard), and a Pluggable AI Service Layer.

---

## 🚀 Key Features

- **WhatsApp Gateway Layer (`WhatsAppService`)**: Abstraction over OpenWA for text, templates, images, audio, location, bulk sending, and session heartbeat status.
- **n8n Automation Engine**: 20 modular workflow definitions for end-to-end orchestration without giant monolithic flows.
- **Pluggable AI Layer (`AIService`)**: Multi-language low-literacy Hinglish/Hindi NLP, unstructured patient data JSON extraction, and emergency safety guardrails.
- **Patient Management System**: Phone normalizer (+91 / 91 / 10-digit), duplicate patient detection across phone/name/DOB.
- **Doctor CRUD & Schedules**: Doctor profiles, photo URLs, consultation fees, experience, languages, and flexible availability hours.
- **Appointment Booking Engine**: Slot generation with database-level atomic transaction locks to prevent double-booking.
- **Medication Follow-up Module**: Automatic N-day course follow-up date calculator (3, 5, 7, 10, 15, 30, custom days) with day N-1 automated reminders.
- **Import Center**: Drag-and-drop CSV/XLSX file processor, Google Sheets importer, field mapping, duplicate preview review step, and explicit confirmation before sending.
- **Google Sheets Integration**: Bi-directional patient record synchronization with batching and sync logging.
- **Bulk Messaging & Campaigns**: Audience filters (All, Doctor-specific, Follow-ups due), template selector with variable replacement preview, and safety confirmation modals ("I understand this will send messages to X recipients").
- **Human Handoff & Live Queue**: Instant staff takeover toggle that suppresses automated AI replies while human staff is engaged.
- **WordPress-Inspired Dashboard**: Clean information architecture (`#f0f0f1` background, `#1d2327` dark slate sidebar, `#2271b1` WordPress blue buttons, compact data tables).
- **Techhanu Super Admin (`/super-admin`)**: Protected multi-hospital tenant context switcher (`hospital_id` isolation), global audit logs, and database backup manager.

---

## 🛠️ Stack Architecture

- **Frontend**: React, Vite, Tailwind CSS, Lucide Icons, Axios, React Router v7.
- **Backend**: Node.js, Express, PostgreSQL, JSON Web Tokens (JWT), bcryptjs, Zod.
- **Gateway & Automation**: OpenWA REST API, n8n Automation Engine.
- **Deployment**: Docker, Docker Compose, Nginx.

---

## 📜 Documentation Sitemap

1. [SETUP.md](SETUP.md) — Local development and environment setup instructions.
2. [ARCHITECTURE.md](ARCHITECTURE.md) — System component architecture & layered design.
3. [API.md](API.md) — Complete REST API endpoint documentation.
4. [DATABASE.md](DATABASE.md) — PostgreSQL schema diagram & table definitions.
5. [N8N_WORKFLOWS.md](N8N_WORKFLOWS.md) — List and documentation of all 20 n8n workflows.
6. [OPENWA_SETUP.md](OPENWA_SETUP.md) — WhatsApp gateway pairing and session configuration.
7. [DEPLOYMENT.md](DEPLOYMENT.md) — Production containerization and Docker Compose guide.
8. [SECURITY.md](SECURITY.md) — Multi-tenancy isolation, RBAC, and safety policies.
9. [TROUBLESHOOTING.md](TROUBLESHOOTING.md) — Common error resolution guide.
