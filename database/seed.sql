-- Techhanu Hospital WhatsApp Automation & Management System
-- Initial Seed Data

-- 1. HOSPITALS
INSERT INTO hospitals (id, name, code, phone, email, address, status, settings)
VALUES (
    'hosp_techhanu_001',
    'Techhanu Multi-Specialty Hospital',
    'TECHHANU_HQ',
    '+919876543210',
    'admin@techhanuhospital.com',
    '123 Healthcare Avenue, Tech City, New Delhi - 110001',
    'active',
    '{"auto_reminder_hours": [24, 2], "language_default": "hi", "emergency_phone": "+919999999999"}'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- 2. USERS (Default password for all demo accounts: "HospitalAdmin@2026")
-- Password hash generated using bcrypt ($2a$10$wE9K/v4d71e.O6N23s.XQ.Z5R0a6R8m/8Qe8Z7nN71xP2qZ6hP.C2 or similar standard demo hash)
INSERT INTO users (id, hospital_id, name, email, phone, password_hash, role, status)
VALUES 
(
    'usr_super_admin',
    'hosp_techhanu_001',
    'Techhanu System Master',
    'superadmin@techhanu.com',
    '+919800000000',
    '$2a$10$gO1Kz3wH8oP9sE1yC4g6u.0Qj9n9t9y8x7w6v5u4t3s2r1q0p9o8n', -- Managed in auth service with default fallback
    'SUPER_ADMIN',
    'active'
),
(
    'usr_hosp_admin',
    'hosp_techhanu_001',
    'Dr. Rajesh Verma (Hospital Admin)',
    'admin@techhanuhospital.com',
    '+919876543210',
    '$2a$10$gO1Kz3wH8oP9sE1yC4g6u.0Qj9n9t9y8x7w6v5u4t3s2r1q0p9o8n',
    'HOSPITAL_ADMIN',
    'active'
),
(
    'usr_receptionist',
    'hosp_techhanu_001',
    'Priya Sharma (Reception Desk)',
    'reception@techhanuhospital.com',
    '+919876543211',
    '$2a$10$gO1Kz3wH8oP9sE1yC4g6u.0Qj9n9t9y8x7w6v5u4t3s2r1q0p9o8n',
    'RECEPTIONIST',
    'active'
) ON CONFLICT (id) DO NOTHING;

-- 3. DEPARTMENTS
INSERT INTO departments (id, hospital_id, name, description, head_doctor_name)
VALUES 
('dept_cardio', 'hosp_techhanu_001', 'Cardiology', 'Heart & Cardiovascular Care', 'Dr. Amit Sharma'),
('dept_ortho', 'hosp_techhanu_001', 'Orthopedics', 'Bone, Joint & Musculoskeletal Care', 'Dr. Sunita Patel'),
('dept_pedia', 'hosp_techhanu_001', 'Pediatrics', 'Child Healthcare & Immunization', 'Dr. Vikas Gupta'),
('dept_genmed', 'hosp_techhanu_001', 'General Medicine', 'General Diagnosis & Preventive Care', 'Dr. Neha Verma')
ON CONFLICT (id) DO NOTHING;

-- 4. DOCTORS
INSERT INTO doctors (id, hospital_id, department_id, name, photo_url, specialization, qualification, experience_years, languages, consultation_fee, bio, available_days, available_hours)
VALUES 
(
    'doc_amit_sharma',
    'hosp_techhanu_001',
    'dept_cardio',
    'Dr. Amit Sharma',
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400&auto=format&fit=crop&q=80',
    'Senior Cardiologist',
    'MBBS, MD, DM (Cardiology)',
    14,
    ARRAY['Hindi', 'English'],
    800.00,
    'Specialist in coronary angioplasty, heart failure management, and preventive cardiology.',
    ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    '{"start": "09:00", "end": "14:00", "slot_duration_mins": 30}'::jsonb
),
(
    'doc_sunita_patel',
    'hosp_techhanu_001',
    'dept_ortho',
    'Dr. Sunita Patel',
    'https://images.unsplash.com/photo-1594824813566-88855ce7896c?w=400&auto=format&fit=crop&q=80',
    'Orthopedic Surgeon',
    'MBBS, MS (Orthopedics)',
    10,
    ARRAY['Hindi', 'English', 'Gujarati'],
    700.00,
    'Expert in joint replacement surgery, arthroscopy, and sports trauma management.',
    ARRAY['Monday', 'Wednesday', 'Friday', 'Saturday'],
    '{"start": "10:00", "end": "16:00", "slot_duration_mins": 30}'::jsonb
),
(
    'doc_vikas_gupta',
    'hosp_techhanu_001',
    'dept_pedia',
    'Dr. Vikas Gupta',
    'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=400&auto=format&fit=crop&q=80',
    'Pediatric Specialist',
    'MBBS, DCH, MD (Pediatrics)',
    8,
    ARRAY['Hindi', 'English'],
    500.00,
    'Dedicated pediatrician focusing on newborn care, pediatric nutrition, and vaccinations.',
    ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    '{"start": "11:00", "end": "17:00", "slot_duration_mins": 20}'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- 5. PATIENTS
INSERT INTO patients (id, hospital_id, patient_code, name, phone, age, gender, preferred_language, address, city, source, consent_status, notes)
VALUES 
(
    'pat_ramesh_kumar',
    'hosp_techhanu_001',
    'PAT-10001',
    'Ramesh Kumar',
    '919876543210',
    42,
    'male',
    'hi',
    'House 45, Main Market Road',
    'New Delhi',
    'whatsapp',
    'opted_in',
    'Patient complained of mild chest discomfort during exertion.'
),
(
    'pat_sunita_sharma',
    'hosp_techhanu_001',
    'PAT-10002',
    'Sunita Sharma',
    '919876543211',
    35,
    'female',
    'hinglish',
    'Flat 302, Green Park Apartments',
    'Noida',
    'whatsapp',
    'opted_in',
    'Knee pain follow-up required after 10 days of medication.'
),
(
    'pat_rahul_verma',
    'hosp_techhanu_001',
    'PAT-10003',
    'Rahul Verma',
    '919876543212',
    28,
    'male',
    'en',
    'Sector 62',
    'Gurugram',
    'csv_import',
    'opted_in',
    'General routine checkup.'
) ON CONFLICT (id) DO NOTHING;

-- 6. APPOINTMENTS
INSERT INTO appointments (id, hospital_id, appointment_code, patient_id, doctor_id, department_id, appointment_date, appointment_time, status, booking_source, notes)
VALUES 
(
    'apt_1001',
    'hosp_techhanu_001',
    'HSP-10482',
    'pat_ramesh_kumar',
    'doc_amit_sharma',
    'dept_cardio',
    CURRENT_DATE,
    '10:30:00',
    'confirmed',
    'whatsapp',
    'Booked via WhatsApp Assistant'
),
(
    'apt_1002',
    'hosp_techhanu_001',
    'HSP-10483',
    'pat_sunita_sharma',
    'doc_sunita_patel',
    'dept_ortho',
    CURRENT_DATE + INTERVAL '1 day',
    '11:00:00',
    'confirmed',
    'whatsapp',
    'Knee Pain Consultation'
) ON CONFLICT (id) DO NOTHING;

-- 7. FOLLOWUPS
INSERT INTO followups (id, hospital_id, patient_id, doctor_id, appointment_id, start_date, duration_days, followup_date, status, reason)
VALUES 
(
    'fol_2001',
    'hosp_techhanu_001',
    'pat_sunita_sharma',
    'doc_sunita_patel',
    'apt_1002',
    CURRENT_DATE - INTERVAL '9 days',
    10,
    CURRENT_DATE + INTERVAL '1 day',
    'scheduled',
    'Orthopedic Medication Course Complete'
) ON CONFLICT (id) DO NOTHING;

-- 8. MESSAGE TEMPLATES
INSERT INTO message_templates (id, hospital_id, template_name, category, language, content, variables, status)
VALUES 
(
    'tmpl_apt_confirm',
    'hosp_techhanu_001',
    'Appointment Confirmation',
    'utility',
    'hi',
    'Namaste {{patient_name}} ji.\n\nAapka appointment confirm ho gaya hai:\nDoctor: {{doctor_name}}\nDate: {{appointment_date}}\nTime: {{appointment_time}}\nAppointment ID: {{appointment_id}}\n\nTechhanu Hospital aane ke liye dhanyawad.',
    ARRAY['patient_name', 'doctor_name', 'appointment_date', 'appointment_time', 'appointment_id'],
    'approved'
),
(
    'tmpl_apt_remind',
    'hosp_techhanu_001',
    'Appointment Reminder',
    'reminder',
    'hi',
    'Namaste {{patient_name}} ji.\n\nAapki doctor appointment kal {{appointment_time}} par {{doctor_name}} ke saath hai.\nAppointment ID: {{appointment_id}}\n\nKripya samay par hospital pahuche.',
    ARRAY['patient_name', 'appointment_time', 'doctor_name', 'appointment_id'],
    'approved'
),
(
    'tmpl_fol_remind',
    'hosp_techhanu_001',
    'Followup Reminder',
    'reminder',
    'hi',
    'Namaste {{patient_name}} ji.\n\nAapki dawa ka course kal poora ho raha hai.\nDoctor se follow-up ke liye appointment lena chahenge?\n\n1. Appointment Book Karein\n2. Baad Mein\n3. Staff Se Baat Karein',
    ARRAY['patient_name'],
    'approved'
) ON CONFLICT (id) DO NOTHING;

-- 9. WHATSAPP SESSION INITIALIZATION
INSERT INTO whatsapp_sessions (id, hospital_id, session_name, status, phone_number)
VALUES (
    'wasession_default',
    'hosp_techhanu_001',
    'techhanu_main',
    'CONNECTED',
    '+919876543210'
) ON CONFLICT (id) DO NOTHING;
