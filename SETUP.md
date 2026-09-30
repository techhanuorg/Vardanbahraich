# SETUP GUIDE — Techhanu Hospital System

## Prerequisites
- Node.js (v18+ or v20+)
- PostgreSQL (v14+ or Docker)
- n8n instance (optional for local testing; backend includes mock runner)
- OpenWA Gateway (optional for local testing; backend includes mock runner)

---

## Quick Start (Local Development)

### 1. Database Setup
```bash
# Start PostgreSQL container or local service
psql -U postgres -d postgres -c "CREATE DATABASE techhanu_hospital;"
psql -U postgres -d techhanu_hospital -f database/schema.sql
psql -U postgres -d techhanu_hospital -f database/seed.sql
```

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Backend API will be running at `http://localhost:5000`.

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Dashboard UI will be available at `http://localhost:3000`.

---

## Default Login Credentials

- **Hospital Admin**: `admin@techhanuhospital.com` / `HospitalAdmin@2026`
- **Super Admin**: `superadmin@techhanu.com` / `HospitalAdmin@2026`
