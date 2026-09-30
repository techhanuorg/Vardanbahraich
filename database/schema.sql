-- Techhanu Hospital WhatsApp Automation & Management System
-- Database Schema (PostgreSQL)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. HOSPITALS (Tenants)
CREATE TABLE IF NOT EXISTS hospitals (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'hosp_' || md5(random()::text || clock_timestamp()::text),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(100),
    address TEXT,
    logo_url TEXT,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    settings JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. USERS
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'usr_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash TEXT NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'STAFF', 'RECEPTIONIST')),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'locked')),
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. ROLES & PERMISSIONS
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- 4. DEPARTMENTS
CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'dept_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    head_doctor_name VARCHAR(255),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. DOCTORS
CREATE TABLE IF NOT EXISTS doctors (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'doc_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    department_id VARCHAR(64) REFERENCES departments(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    photo_url TEXT,
    specialization VARCHAR(255) NOT NULL,
    qualification VARCHAR(255),
    experience_years INT DEFAULT 0,
    languages TEXT[] DEFAULT ARRAY['Hindi', 'English'],
    consultation_fee DECIMAL(10, 2) DEFAULT 0.00,
    bio TEXT,
    available_days TEXT[] DEFAULT ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    available_hours JSONB DEFAULT '{"start": "09:00", "end": "17:00", "slot_duration_mins": 30}'::jsonb,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'on_leave')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. DOCTOR SCHEDULES & OVERRIDES
CREATE TABLE IF NOT EXISTS doctor_schedules (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'sch_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    slot_duration_mins INT DEFAULT 30,
    is_available BOOLEAN DEFAULT TRUE,
    override_reason VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. PATIENTS
CREATE TABLE IF NOT EXISTS patients (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'pat_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    patient_code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    alternate_phone VARCHAR(20),
    age INT,
    date_of_birth DATE,
    gender VARCHAR(20) CHECK (gender IN ('male', 'female', 'other', 'unknown')),
    preferred_language VARCHAR(20) DEFAULT 'hi' CHECK (preferred_language IN ('hi', 'hinglish', 'en', 'mr', 'bn', 'gu', 'ta', 'te')),
    address TEXT,
    city VARCHAR(100),
    source VARCHAR(50) DEFAULT 'whatsapp' CHECK (source IN ('whatsapp', 'walk_in', 'csv_import', 'google_sheets', 'manual')),
    consent_status VARCHAR(20) DEFAULT 'opted_in' CHECK (consent_status IN ('opted_in', 'opted_out', 'pending')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_hospital_patient_code UNIQUE (hospital_id, patient_code),
    CONSTRAINT unique_hospital_phone UNIQUE (hospital_id, phone)
);

-- 8. APPOINTMENTS
CREATE TABLE IF NOT EXISTS appointments (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'apt_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    appointment_code VARCHAR(50) NOT NULL,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    department_id VARCHAR(64) REFERENCES departments(id) ON DELETE SET NULL,
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    status VARCHAR(20) DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled', 'no_show', 'rescheduled')),
    booking_source VARCHAR(50) DEFAULT 'whatsapp',
    notes TEXT,
    cancel_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_doctor_slot UNIQUE (hospital_id, doctor_id, appointment_date, appointment_time)
);

-- 9. APPOINTMENT SLOTS (Explicit lock tracking)
CREATE TABLE IF NOT EXISTS appointment_slots (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'slot_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    slot_time TIME NOT NULL,
    is_booked BOOLEAN DEFAULT FALSE,
    appointment_id VARCHAR(64) REFERENCES appointments(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. FOLLOWUPS
CREATE TABLE IF NOT EXISTS followups (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'fol_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64) REFERENCES doctors(id) ON DELETE SET NULL,
    appointment_id VARCHAR(64) REFERENCES appointments(id) ON DELETE SET NULL,
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    duration_days INT NOT NULL CHECK (duration_days > 0),
    followup_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'reminded', 'completed', 'cancelled', 'skipped')),
    reason VARCHAR(255) DEFAULT 'Medication Course Complete',
    notes TEXT,
    last_reminder_sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 11. MEDICATIONS
CREATE TABLE IF NOT EXISTS medications (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'med_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    dosage_form VARCHAR(50),
    instructions TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 12. PATIENT MEDICATIONS
CREATE TABLE IF NOT EXISTS patient_medications (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'pmed_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    followup_id VARCHAR(64) REFERENCES followups(id) ON DELETE CASCADE,
    medication_name VARCHAR(255) NOT NULL,
    dosage VARCHAR(100),
    frequency VARCHAR(100),
    duration_days INT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 13. MESSAGE TEMPLATES
CREATE TABLE IF NOT EXISTS message_templates (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'tmpl_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    template_name VARCHAR(100) NOT NULL,
    category VARCHAR(50) DEFAULT 'utility' CHECK (category IN ('utility', 'marketing', 'authentication', 'reminder')),
    language VARCHAR(10) DEFAULT 'hi',
    content TEXT NOT NULL,
    variables TEXT[] DEFAULT ARRAY[]::TEXT[],
    status VARCHAR(20) DEFAULT 'approved' CHECK (status IN ('draft', 'approved', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 14. CONVERSATIONS
CREATE TABLE IF NOT EXISTS conversations (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'conv_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    phone VARCHAR(20) NOT NULL,
    conversation_state JSONB DEFAULT '{}'::jsonb,
    is_human_handoff BOOLEAN DEFAULT FALSE,
    assigned_staff_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    last_message_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 15. MESSAGES
CREATE TABLE IF NOT EXISTS messages (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'msg_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    conversation_id VARCHAR(64) REFERENCES conversations(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE SET NULL,
    openwa_message_id VARCHAR(255),
    direction VARCHAR(10) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    sender_phone VARCHAR(20),
    recipient_phone VARCHAR(20),
    message_type VARCHAR(30) DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'document', 'audio', 'location', 'template', 'button_reply')),
    content TEXT,
    media_url TEXT,
    status VARCHAR(20) DEFAULT 'sent' CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed')),
    error_message TEXT,
    raw_payload JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 16. CAMPAIGNS
CREATE TABLE IF NOT EXISTS campaigns (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'cmp_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    target_audience VARCHAR(50) NOT NULL,
    template_id VARCHAR(64) REFERENCES message_templates(id) ON DELETE SET NULL,
    message_content TEXT NOT NULL,
    scheduled_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'processing', 'completed', 'cancelled', 'failed')),
    total_recipients INT DEFAULT 0,
    successful_count INT DEFAULT 0,
    failed_count INT DEFAULT 0,
    opted_out_skipped INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 17. CAMPAIGN RECIPIENTS
CREATE TABLE IF NOT EXISTS campaign_recipients (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'cmpr_' || md5(random()::text || clock_timestamp()::text),
    campaign_id VARCHAR(64) NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    phone VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'skipped_optout')),
    sent_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 18. IMPORTS
CREATE TABLE IF NOT EXISTS imports (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'imp_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('csv', 'xlsx', 'google_sheets')),
    total_rows INT DEFAULT 0,
    valid_rows INT DEFAULT 0,
    invalid_rows INT DEFAULT 0,
    duplicate_rows INT DEFAULT 0,
    imported_rows INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'validating', 'confirmed', 'completed', 'failed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 19. IMPORT ROWS
CREATE TABLE IF NOT EXISTS import_rows (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'impr_' || md5(random()::text || clock_timestamp()::text),
    import_id VARCHAR(64) NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    row_number INT NOT NULL,
    raw_data JSONB NOT NULL,
    normalized_data JSONB,
    status VARCHAR(20) DEFAULT 'valid' CHECK (status IN ('valid', 'invalid', 'duplicate', 'imported')),
    error_details TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 20. GOOGLE CONNECTIONS
CREATE TABLE IF NOT EXISTS google_connections (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'gconn_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    spreadsheet_id VARCHAR(255) NOT NULL,
    sheet_name VARCHAR(100) DEFAULT 'Sheet1',
    column_mapping JSONB DEFAULT '{}'::jsonb,
    auto_sync BOOLEAN DEFAULT FALSE,
    sync_direction VARCHAR(20) DEFAULT 'bi_directional' CHECK (sync_direction IN ('import_only', 'export_only', 'bi_directional')),
    last_sync_at TIMESTAMP WITH TIME ZONE,
    last_sync_status VARCHAR(50) DEFAULT 'success',
    sync_summary JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 21. WHATSAPP SESSIONS
CREATE TABLE IF NOT EXISTS whatsapp_sessions (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'wasession_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    session_name VARCHAR(100) NOT NULL DEFAULT 'techhanu_main',
    status VARCHAR(30) DEFAULT 'DISCONNECTED' CHECK (status IN ('CONNECTED', 'PAIRING', 'DISCONNECTED', 'DEGRADED', 'UNAUTHORIZED')),
    phone_number VARCHAR(20),
    qr_code_data TEXT,
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    last_error TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_hospital_session UNIQUE (hospital_id, session_name)
);

-- 22. WEBHOOK EVENTS (Idempotency protection)
CREATE TABLE IF NOT EXISTS webhook_events (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'wevt_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE CASCADE,
    event_id VARCHAR(255) UNIQUE NOT NULL,
    source VARCHAR(50) NOT NULL CHECK (source IN ('openwa', 'n8n', 'google', 'custom')),
    event_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) DEFAULT 'processed' CHECK (status IN ('received', 'processed', 'failed', 'duplicate')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 23. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'aud_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) REFERENCES hospitals(id) ON DELETE CASCADE,
    user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    user_email VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    resource VARCHAR(100) NOT NULL,
    resource_id VARCHAR(64),
    metadata JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 24. HUMAN HANDOFFS
CREATE TABLE IF NOT EXISTS human_handoffs (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'hho_' || md5(random()::text || clock_timestamp()::text),
    hospital_id VARCHAR(64) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    conversation_id VARCHAR(64) NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    trigger_reason VARCHAR(100) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'resolved')),
    assigned_staff_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- INDEXES FOR MAXIMUM QUERY PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_patients_hospital ON patients(hospital_id);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(hospital_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments(hospital_id, doctor_id);
CREATE INDEX IF NOT EXISTS idx_followups_date ON followups(hospital_id, followup_date, status);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_hospital ON audit_logs(hospital_id, created_at);
CREATE INDEX IF NOT EXISTS idx_webhook_events ON webhook_events(event_id);
