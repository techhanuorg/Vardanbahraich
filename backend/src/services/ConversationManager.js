const { mockDb, all, get, run, syncMemoryCache, safeJsonParse } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const PatientService = require('./PatientService');
const DoctorService = require('./DoctorService');
const AppointmentService = require('./AppointmentService');
const GoogleSheetsService = require('./GoogleSheetsService');
const HandoffService = require('./HandoffService');
const AIService = require('./AIService');
const HospitalInfoService = require('./HospitalInfoService');

function parseFamilySelection(text = '') {
  const cleaned = String(text || '').trim().replace(/^2[\.\)\-\s:]*/, '').trim();
  const relations = [
    { key: 'Mummy', pattern: /\b(mummy|mother|mom|maa|ammi)\b/i },
    { key: 'Papa', pattern: /\b(papa|father|dad|pita|abbu|pitaji)\b/i },
    { key: 'Wife', pattern: /\b(wife|patni|biwi)\b/i },
    { key: 'Husband', pattern: /\b(husband|pati)\b/i },
    { key: 'Beta', pattern: /\b(beta|son|ladka)\b/i },
    { key: 'Beti', pattern: /\b(beti|daughter|ladki)\b/i },
    { key: 'Bhai', pattern: /\b(bhai|brother)\b/i },
    { key: 'Behen', pattern: /\b(behen|sister|didi)\b/i },
    { key: 'Self', pattern: /\b(self|khud|apne liye|myself)\b/i }
  ];

  // Try separated format e.g. "Mummy - Sunita Devi" or "Papa: Ramesh"
  const sepMatch = cleaned.match(/^([A-Za-z]+)\s*[-:]\s*(.+)$/);
  if (sepMatch) {
    const rawRel = sepMatch[1].trim();
    const rawName = sepMatch[2].trim();
    const matchedRel = relations.find((r) => r.pattern.test(rawRel))?.key || (rawRel.charAt(0).toUpperCase() + rawRel.slice(1).toLowerCase());
    return { relation: matchedRel, memberName: rawName };
  }

  let detectedRel = 'Other';
  let remainder = cleaned;
  for (const r of relations) {
    if (r.pattern.test(remainder)) {
      detectedRel = r.key;
      remainder = remainder.replace(r.pattern, '').replace(/[-:,]/g, ' ').trim();
      break;
    }
  }
  return { relation: detectedRel, memberName: remainder };
}

// In-Memory Stateful Session Storage keyed by clean phone number
const sessions = new Map();

function getCleanPhone(phone) {
  if (!phone) return '918318141915';
  if (typeof phone === 'object' && phone.normalized) return phone.normalized;
  const res = normalizePhoneNumber(phone);
  return res.normalized || String(phone).replace(/[^\d]/g, '');
}

function getLanguageSelectionPrompt() {
  return `🌐 **Vardan Hospital Bahraich - Language Selection / भाषा चयन**\n\nNamaste! Kripya aage badhne ke liye apni pasandida bhasha (Language) chunein:\n\n1. **Hindi (हिंदी)**\n2. **Hinglish (Hindi + English)**\n3. **English**\n\n(Kripya **1, 2, ya 3** reply karein / Please reply **1, 2, or 3**)`;
}

function getWelcomeMenu(lang = 'hinglish') {
  if (lang === 'hi') {
    return `नमस्ते जी! **वर्दान अस्पताल बहराइच** व्हाट्सएप असिस्टेंट में आपका स्वागत है। 🏥\n\n📍 RTO ऑफिस रोड, नजीर पुरा, बहराइच (24x7 खुला)\n\nआप क्या करना चाहते हैं?\n\n1. डॉक्टर अपॉइंटमेंट बुक करें\n2. डॉक्टर एवं कैंप समय\n3. अस्पताल का पता एवं मार्ग\n4. अपनी अपॉइंटमेंट चेक करें\n5. रिसेप्शनिस्ट / स्टाफ से बात करें\n\n(कृपया **1, 2, 3, 4 या 5** रिप्लाई करें)`;
  }
  if (lang === 'en') {
    return `Welcome to **Vardan Hospital, Bahraich** WhatsApp Assistant. 🏥\n\n📍 RTO Office Road, Nazir Pura, Bahraich (24x7 Open)\n\nHow can we assist you today?\n\n1. Book Doctor Appointment\n2. Doctors & OPD Timings\n3. Hospital Address & Route\n4. Check My Appointment Status\n5. Talk to Hospital Staff / Receptionist\n\n(Please reply with **1, 2, 3, 4, or 5**)`;
  }
  return `Namaste ji! **Vardan Hospital, Bahraich** WhatsApp Assistant mein aapka swagat hai. 🏥\n\n📍 RTO Office Road, Nazir Pura, Bahraich (24x7 Open)\n\nAap kya karna chahte hain?\n\n1. Doctor Appointment Book Karein\n2. Doctors aur OPD Timings\n3. Hospital Address aur Route\n4. Meri Appointment Check Karein\n5. Receptionist se baat karein\n\n(Kripya **1, 2, 3, 4 ya 5** reply karein)`;
}

class ConversationManager {
  /**
   * Get or initialize session state for phone
   */
  getSession(phone) {
    const cleanPhone = getCleanPhone(phone);
    if (!sessions.has(cleanPhone)) {
      sessions.set(cleanPhone, {
        step: 'IDLE',
        language: 'hinglish', // Default to Hinglish to prevent repeated language prompts
        doctorId: null,
        doctorName: null,
        doctorChoiceMap: {},
        appointmentDate: null,
        appointmentTime: null,
        patientName: null,
        patientPhone: cleanPhone,
        patientAge: null,
        patientGender: null,
        patientRelation: 'Self',
        patientMemberName: null,
        recommendedDoctorId: null,
        savedFamilyMembers: [],
        availableSlots: [],
        isHumanHandoff: false
      });
    }
    return sessions.get(cleanPhone);
  }

  /**
   * Reset session state
   */
  resetSession(phone) {
    const cleanPhone = getCleanPhone(phone);
    const existingLang = sessions.get(cleanPhone)?.language || 'hinglish';
    sessions.set(cleanPhone, {
      step: 'IDLE',
      language: existingLang,
      doctorId: null,
      doctorName: null,
      doctorChoiceMap: {},
      appointmentDate: null,
      appointmentTime: null,
      patientName: null,
      patientPhone: cleanPhone,
      patientAge: null,
      patientGender: null,
      patientRelation: 'Self',
      patientMemberName: null,
      recommendedDoctorId: null,
      savedFamilyMembers: [],
      availableSlots: [],
      isHumanHandoff: false
    });
  }

  /**
   * Helper to fetch available slots and format the prompt
   */
  async fetchAndPresentSlots(hospitalId, doc, targetDate, state) {
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;
    const tomorrowDate = new Date(kolkataInfo.timestamp.getTime() + 86400000);
    const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(tomorrowDate);

    const allSlots = await AppointmentService.getAvailableSlots(hospitalId, doc.id, targetDate);
    const openSlots = allSlots.filter((s) => s.available).slice(0, 8);

    if (openSlots.length === 0) {
      if (targetDate === todayStr) {
        state.step = 'SELECT_DATE_FALLBACK';
        state.doctorId = doc.id;
        state.doctorName = doc.name;
        return `⚠️ Dr. *${doc.name}* ke aaj (${todayStr}) ke sabhi OPD samay nikal chuke hain ya booked hain.\n\n📅 Kya aap *Kal (${tomorrowStr})* ke liye appointment lena chahte hain?\n\n(Kal ke time slots dekhne ke liye *kal* ya *1* reply karein)`;
      }
      return `⚠️ Dr. ${doc.name} ke ${targetDate} ke saare slots booked hain. Kripya kisi doosre doctor ya date ke liye naya message bhejein.`;
    }

    state.availableSlots = openSlots;
    state.step = 'SELECT_TIME_SLOT';

    const slotListFormatted = openSlots.map((s, idx) => `[${idx + 1}] *${s.formattedTime}*`).join('\n');
    return `👨‍⚕️ Doctor Selected: *${doc.name}* (${doc.specialization})\n📅 Date: *${targetDate}*\n\n⏰ *Available Time Slots*:\n${slotListFormatted}\n\nKripya apna pasandida *Slot Number (1, 2, 3...)* reply karein.`;
  }

  /**
   * Main Process Message Handler for Incoming WhatsApp Text
   */
  async processIncomingMessage(hospitalId, senderPhone, rawText = '') {
    const cleanPhone = getCleanPhone(senderPhone);
    const text = rawText.trim();
    const input = text.toLowerCase();
    const state = this.getSession(cleanPhone);

    console.log(`[ConversationManager] Phone: ${cleanPhone} | Step: ${state.step} | Msg: "${text}"`);

    // -------------------------------------------------------------
    // 1. HUMAN HANDOFF CHECK & TAKEOVER (SQLite + memory persistent)
    // -------------------------------------------------------------
    const activeHandoff = await HandoffService.hasActiveHandoff(hospitalId, cleanPhone);

    if (activeHandoff || state.isHumanHandoff) {
      if (input === 'reset' || input === 'bot' || input === 'restart') {
        await HandoffService.resolveHandoff(hospitalId, activeHandoff?.id, cleanPhone);
        state.isHumanHandoff = false;
        this.resetSession(cleanPhone);
        return `🤖 **Vardan Hospital Automated WhatsApp Assistant Re-activated**\n\n` + getWelcomeMenu(state.language || 'hinglish');
      }
      return null;
    }

    const existingPatient = await PatientService.findByPhone(hospitalId, cleanPhone).catch(() => null);

    // -------------------------------------------------------------
    // 1B. POST-VISIT FEEDBACK / REVIEW SHIELD (1-5 Rating Reply)
    // -------------------------------------------------------------
    const ratingMatch = text.match(/^\s*([1-5])(?:\s*(?:stars?|star|\/\s*5))?\s*$/i);
    if (state.step === 'IDLE' && ratingMatch) {
      const last10 = cleanPhone.slice(-10);
      try {
        const completedApts = await all(
          `SELECT a.*, p.phone AS joined_phone
           FROM appointments a
           LEFT JOIN patients p ON a.patient_id = p.id
           WHERE a.hospital_id = ?
             AND COALESCE(a.feedback_requested, 0) = 1
             AND (a.queue_status = 'completed' OR a.status = 'completed')
           ORDER BY COALESCE(a.completed_at, a.created_at) DESC`,
          [hospitalId]
        );
        const pendingApt = completedApts.find((a) => {
          const phones = [a.joined_phone, a.patient_phone, a.notes].filter(Boolean).join(' ');
          return phones.includes(last10) || a.patient_id === existingPatient?.id;
        });

        if (pendingApt) {
          const alreadyLogged = await get(
            `SELECT id FROM feedback_logs WHERE hospital_id = ? AND appointment_id = ? LIMIT 1`,
            [hospitalId, pendingApt.id]
          ).catch(() => null);

          if (!alreadyLogged) {
            const rating = parseInt(ratingMatch[1], 10);
            const fbId = 'fb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
            const fbStatus = rating >= 4 ? 'resolved' : 'pending_callback';
            const patDisplayName = pendingApt.patient_member_name || pendingApt.patient_name || existingPatient?.name || 'Valued Patient';

            await run(
              `INSERT INTO feedback_logs (id, hospital_id, appointment_id, patient_name, phone, doctor_id, rating, comment, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [fbId, hospitalId, pendingApt.id, patDisplayName, cleanPhone, pendingApt.doctor_id, rating, text, fbStatus]
            );
            syncMemoryCache('feedback_logs');
            const { scheduleSavePersistentBackup } = require('../db/persistent_backup');
            scheduleSavePersistentBackup();

            let googleReviewUrl = process.env.GOOGLE_REVIEW_URL || '';
            try {
              const hospRow = await get(`SELECT settings FROM hospitals WHERE id = ?`, [hospitalId]);
              const settings = safeJsonParse(hospRow?.settings, {});
              if (settings.google_review_url) googleReviewUrl = settings.google_review_url;
            } catch (e) {}
            if (!googleReviewUrl) {
              googleReviewUrl = 'https://g.page/r/VardanHospitalBahraich/review';
            }

            if (rating >= 4) {
              return `🙏 *Dhanyawad ${patDisplayName} ji!*\n\nAapke *${rating}/5* feedback ke liye bahut-bahut shukriya. Agar aapko humari seva acchi lagi ho, toh kripya Google par chhota sa review zaroor likhein:\n\n⭐ ${googleReviewUrl}\n\nSwasth rahein — Vardan Hospital, Bahraich`;
            } else {
              return `🙏 *Kshama karein ${patDisplayName} ji (${rating}/5 Rating Received)*\n\nHumein khed hai ki aapka anubhav humari ummeed ke anuroop nahi raha. Humne aapka feedback senior hospital management ko callback ke liye bhej diya hai — hamari team jald hi aapse sampark karegi.\n\nDirect Sahayata: +91 83181 41915`;
            }
          }
        }
      } catch (fbErr) {
        console.warn('[ConversationManager Feedback Check Error]', fbErr.message);
      }
    }

    // -------------------------------------------------------------
    // 2. INSTANT GREETINGS & MENU TRIGGER (0ms Latency)
    // -------------------------------------------------------------
    const isGreeting = ['hi', 'hello', 'namaste', 'hey', 'start', 'hosp', 'pranam', 'ram ram', 'reset', 'restart', 'menu', 'shuru'].some((g) => input === g || input.startsWith(g + ' ') || input.startsWith(g + '!'));
    if (state.step === 'IDLE' && isGreeting) {
      this.resetSession(cleanPhone);
      return getWelcomeMenu(state.language || 'hinglish');
    }

    // -------------------------------------------------------------
    // 3. MEDICAL EMERGENCY SAFETY GUARDRAIL
    // -------------------------------------------------------------
    const emergencyKeywords = ['chest pain', 'sine me dard', 'heavy bleeding', 'khoon beh', 'khoon bah', 'breathing difficulty', 'saans nahi aari', 'saans lene me', 'unconscious', 'behoshi', 'blood loss', 'heart attack', 'accident', 'emergency'];
    if (emergencyKeywords.some((kw) => input.includes(kw))) {
      await HandoffService.triggerHandoff(hospitalId, {
        patientId: existingPatient?.id || null,
        phone: cleanPhone,
        reason: 'Medical Emergency Detected'
      });
      return `⚠️ **VARDAN HOSPITAL EMERGENCY (24x7)**\n\nKripya turant hospital emergency room mein pahuche:\n📍 **RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich** (Pin: 271801)\n📞 **Emergency Line: +91 83181 41915**\n\nHospital Medical Staff ko alert bhej diya gaya hai.`;
    }

    // -------------------------------------------------------------
    // 4. MEDICAL ADVICE SAFETY GUARDRAIL
    // -------------------------------------------------------------
    const medicalAdviceKeywords = ['konsi dawa khau', 'prescribe', 'diagnose', 'dawa batao', 'treatment batao', 'tablet name'];
    if (medicalAdviceKeywords.some((kw) => input.includes(kw))) {
      await HandoffService.triggerHandoff(hospitalId, {
        patientId: existingPatient?.id || null,
        phone: cleanPhone,
        reason: 'Medical prescription advice request'
      });
      return `Namaste. Hum ek prashasnik (administrative) hospital assistant hain. Chikitsakiy salah ya prescription ke liye kripya doctor se consult karein.\n\nVardan Hospital Receptionist ko soochit kar diya gaya hai. Baat karne ke liye prateeksha karein.`;
    }

    // -------------------------------------------------------------
    // 5. HUMAN RECEPTIONIST HANDOFF REQUEST
    // -------------------------------------------------------------
    const handoffKeywords = ['receptionist', 'reception', 'human', 'staff', 'baat karni hai', 'call', 'agent', 'manager', 'shikayat'];
    if (handoffKeywords.some((kw) => input.includes(kw)) || (state.step === 'IDLE' && input === '5')) {
      await HandoffService.triggerHandoff(hospitalId, {
        patientId: existingPatient?.id || null,
        phone: cleanPhone,
        reason: 'Patient requested receptionist'
      });
      state.isHumanHandoff = true;
      return `Namaste ji 🙏\n\n**Vardan Hospital Bahraich Receptionist/Staff** ko aapse connect kiya jaa raha hai. Kripya thodi der prateeksha karein.\n\n(Bot restart karne ke liye **reset** reply karein).`;
    }

    // -------------------------------------------------------------
    // 6. LANGUAGE SWITCH
    // -------------------------------------------------------------
    const langChangeKeywords = ['bhasha badlo', 'change language', 'language', 'bhasha', 'language switch', 'change lang'];
    if (langChangeKeywords.some((kw) => input.includes(kw))) {
      state.step = 'SELECT_LANGUAGE';
      return getLanguageSelectionPrompt();
    }

    if (state.step === 'SELECT_LANGUAGE') {
      if (input === '1' || input.includes('hindi') || input.includes('हिंदी')) {
        state.language = 'hi';
        state.step = 'IDLE';
        return `✅ **भाषा: हिंदी चुनी गई।**\n\n` + getWelcomeMenu('hi');
      } else if (input === '2' || input.includes('hinglish')) {
        state.language = 'hinglish';
        state.step = 'IDLE';
        return `✅ **Language: Hinglish selected.**\n\n` + getWelcomeMenu('hinglish');
      } else if (input === '3' || input.includes('english') || input === 'en') {
        state.language = 'en';
        state.step = 'IDLE';
        return `✅ **Language: English selected.**\n\n` + getWelcomeMenu('en');
      } else {
        return `Kripya sahi bhasha chunne ke liye **1, 2, ya 3** reply karein:\n\n1. **Hindi (हिंदी)**\n2. **Hinglish (Hindi + English)**\n3. **English**`;
      }
    }

    // -------------------------------------------------------------
    // 7. LIVE QUEUE STATUS & EXISTING APPOINTMENT CHECK (STATUS / QUEUE)
    // -------------------------------------------------------------
    const isQueueStatusCmd =
      state.step === 'IDLE' &&
      (/^(status|queue)$/i.test(input) ||
        input === '4' ||
        input.includes('token status') ||
        input.includes('queue status') ||
        input.includes('meri turn') ||
        input.includes('kitna wait') ||
        input.includes('meri appointment') ||
        input.includes('check appointment') ||
        input.includes('my appointment'));

    if (isQueueStatusCmd) {
      const kolkataToday = HospitalInfoService.getKolkataCurrentDateInfo().dateStr;
      const apts = await AppointmentService.listAppointments(hospitalId, {});
      const last10 = cleanPhone.slice(-10);
      const userApts = apts.filter(
        (a) =>
          !['cancelled', 'rejected'].includes(String(a.status || '').toLowerCase()) &&
          ((existingPatient && a.patient_id === existingPatient.id) ||
            a.patient_id === 'pat_' + cleanPhone ||
            (a.patient_phone && a.patient_phone.includes(last10)) ||
            (a.notes && a.notes.includes(last10)))
      );

      const todaysActive = userApts.filter((a) => a.appointment_date === kolkataToday && a.queue_status !== 'completed' && a.status !== 'completed');
      if (todaysActive.length > 0) {
        const lines = [];
        for (const apt of todaysActive) {
          const liveQ = await AppointmentService.getLiveQueueStatus(hospitalId, { doctorId: apt.doctor_id, date: kolkataToday });
          const patientToken = AppointmentService.parseTokenSeq(apt.token_number);
          const runningToken = liveQ.currentToken || 0;
          const tokensAhead = Math.max(0, patientToken - runningToken);
          const etaMins = tokensAhead * (liveQ.avgMinsPerPatient || 5);
          const memberLabel = `${apt.patient_member_name || apt.patient_name}${apt.patient_relation && apt.patient_relation !== 'Self' ? ` (${apt.patient_relation})` : ''}`;

          lines.push(
            `🎫 *${memberLabel}* (${apt.doctor_name})\nAbhi Token #${runningToken} chal raha hai, aapka Token #${patientToken} hai — lagbhag ${etaMins} min mein number aayega.`
          );
        }
        return `🏥 *Live OPD Queue Status (${kolkataToday} IST)*\n\n${lines.join('\n\n')}\n\n📍 Vardan Hospital, RTO Office Road, Bahraich`;
      }

      if (userApts.length > 0) {
        const latest = userApts[0];
        return `📅 *Aapka Upcoming Appointment - Vardan Hospital*\n\nPatient: *${latest.patient_member_name || latest.patient_name}*\nDoctor: *${latest.doctor_name}*\nDate: *${latest.appointment_date}*\nTime: *${latest.appointment_time}*\nToken: *#${AppointmentService.parseTokenSeq(latest.token_number) || latest.token_number}*\nStatus: *${String(latest.status || 'confirmed').toUpperCase()}*\nCode: *${latest.appointment_code}*\n\n📍 RTO Office Road, Nazir Pura, Bahraich (24x7 Open)`;
      }

      return `Aapka koi active appointment record nahi mila. Naya appointment book karne ke liye *1* reply karein.`;
    }

    // -------------------------------------------------------------
    // 8. HOSPITAL LOCATION / INFORMATION
    // -------------------------------------------------------------
    if (state.step === 'IDLE' && (input === '3' || input.includes('address') || input.includes('kahan') || input.includes('location') || input.includes('rto') || input.includes('rasta'))) {
      return `📍 **VARDAN HOSPITAL BAHRAICH**\n\n**Pata**: RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich, Uttar Pradesh (Pin: 271801).\n\n⏰ **Samay**: 24 Ghante Khula (24x7 Emergency Services).\n🏥 **Suvidhaen**: General Medicine, 24x7 Pathology Lab, Digital X-Ray, Wheelchair Accessible Parking, Sterilized Medical Equipment.\n📞 **Helpline**: +91 83181 41915`;
    }

    // -------------------------------------------------------------
    // 9. DOCTOR INFORMATION & TIMINGS (Option 2)
    // -------------------------------------------------------------
    if (state.step === 'IDLE' && (input === '2' || input.includes('doctor list') || input.includes('doctors list') || input.includes('doctor ki timing'))) {
      let liveDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });
      if (!liveDoctors || liveDoctors.length === 0) {
        liveDoctors = await DoctorService.listDoctors('hosp_techhanu_001', {});
      }
      if (!liveDoctors || liveDoctors.length === 0) {
        liveDoctors = [
          { name: 'Dr. Naseeb Ali', specialization: 'General Physician & Fever Clinic Specialist', consultation_fee: 300, available_hours: { start: '09:00', end: '20:00' } },
          { name: 'Dr. Praveen Kumar Jha', specialization: 'Senior Urologist & Renal Transplant Specialist', consultation_fee: 500, available_hours: { start: '09:00', end: '14:00' } },
          { name: 'Dr. M. S. Siddiqui', specialization: 'Orthopedic & Joint Replacement Surgeon', consultation_fee: 500, available_hours: { start: '12:00', end: '17:00' } },
          { name: 'Dr. Atul Kumar Pandey', specialization: 'Consultant Neurologist (KGMU)', consultation_fee: 800, available_hours: { start: '10:00', end: '16:00' } }
        ];
      }
      const docList = liveDoctors.map((d, i) => `${i + 1}. **${d.name}** (${d.specialization})\n   Timing: ${d.available_hours?.start || '09:00'} - ${d.available_hours?.end || '20:00'} | Fee: ₹${d.consultation_fee}`).join('\n\n');
      return `🏥 **Vardan Hospital Bahraich - Doctors & OPD Timings**:\n\n${docList}\n\nAppointment book karne ke liye **1** reply karein.`;
    }

    // -------------------------------------------------------------
    // 10. APPOINTMENT BOOKING FLOW (DYNAMIC DOCTORS & PRECISE INTENT)
    // -------------------------------------------------------------
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const todayStr = kolkataInfo.dateStr;
    const tomorrowDate = new Date(kolkataInfo.timestamp.getTime() + 86400000);
    const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(tomorrowDate);

    // STEP A: Start Booking Intent or option '1'
    if (state.step === 'IDLE' && (input === '1' || input.includes('appointment') || input.includes('book') || input.includes('dikhaana') || input.includes('milna') || input.includes('doctor ko dikhana'))) {
      let liveDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });
      if (!liveDoctors || liveDoctors.length === 0) {
        liveDoctors = await DoctorService.listDoctors('hosp_techhanu_001', {});
      }
      if (!liveDoctors || liveDoctors.length === 0) {
        liveDoctors = [
          { id: 'doc_naseeb_ali', name: 'Dr. Naseeb Ali', specialization: 'General Physician & Fever Clinic Specialist' },
          { id: 'doc_praveen_jha', name: 'Dr. Praveen Kumar Jha', specialization: 'Senior Urologist & Renal Transplant Specialist' },
          { id: 'doc_ms_siddiqui', name: 'Dr. M. S. Siddiqui', specialization: 'Orthopedic & Joint Replacement Surgeon' },
          { id: 'doc_atul_pandey', name: 'Dr. Atul Kumar Pandey', specialization: 'Consultant Neurologist (KGMU)' }
        ];
      }

      // Save dynamic choice map in state
      state.doctorChoiceMap = {};
      liveDoctors.forEach((d, idx) => {
        state.doctorChoiceMap[String(idx + 1)] = d;
      });

      // Detect if date was specified (e.g. "kal" -> tomorrow, otherwise today)
      let targetDate = todayStr;
      if (input.includes('kal') || input.includes('tomorrow')) {
        targetDate = tomorrowStr;
      }
      state.appointmentDate = targetDate;
      state.step = 'SELECT_DOCTOR';

      // Check if user already mentioned a doctor in their initial message or came from a symptom recommendation!
      let prematched = liveDoctors.find((d) => {
        const normDocName = d.name.toLowerCase().replace(/dr\.?|\s+/g, '');
        const cleanMsg = input.replace(/dr\.?|\s+/g, '');
        const spec = (d.specialization || '').toLowerCase();
        if (cleanMsg.includes(normDocName) || normDocName.includes(cleanMsg)) return true;
        if (spec && input.includes(spec)) return true;
        const parts = d.name.toLowerCase().split(/\s+/).filter((p) => p.length >= 4 && p !== 'doctor');
        return parts.some((p) => input.includes(p));
      });
      if (!prematched && (input === '1' || input === 'book') && state.recommendedDoctorId) {
        prematched = liveDoctors.find((d) => d.id === state.recommendedDoctorId) || null;
      }

      if (prematched) {
        state.doctorId = prematched.id;
        state.doctorName = prematched.name;
        return await this.fetchAndPresentSlots(hospitalId, prematched, targetDate, state);
      }

      const docMenu = liveDoctors.map((d, i) => `[${i + 1}] *${d.name}* (${d.specialization})`).join('\n');
      return `🏥 *Vardan Hospital Bahraich - Appointment Booking (${targetDate})*\n\nKripya bataiye kis Doctor se appointment lena chahte hain?\n\n${docMenu}\n\n(Kripya *1, 2, 3...* ya Doctor ka *Naam* reply karein)`;
    }

    // STEP A2: Fallback when today's slots are full and user wants tomorrow
    if (state.step === 'SELECT_DATE_FALLBACK') {
      if (input === '1' || input.includes('kal') || input.includes('yes') || input.includes('tomorrow') || input.includes('haan')) {
        state.appointmentDate = tomorrowStr;
        const liveDoctors = await DoctorService.listDoctors(hospitalId, {});
        const doc = liveDoctors.find((d) => d.id === state.doctorId) || { id: state.doctorId, name: state.doctorName, specialization: 'General Specialist' };
        return await this.fetchAndPresentSlots(hospitalId, doc, tomorrowStr, state);
      }
    }

    // STEP B: Doctor Selection
    if (state.step === 'SELECT_DOCTOR') {
      const liveDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });
      let selectedDoc = null;

      // 1. Check numeric selection
      if (/^\d+$/.test(input)) {
        if (state.doctorChoiceMap && state.doctorChoiceMap[input]) {
          selectedDoc = state.doctorChoiceMap[input];
        } else {
          const idx = parseInt(input, 10) - 1;
          if (idx >= 0 && idx < liveDoctors.length) {
            selectedDoc = liveDoctors[idx];
          }
        }
      }

      // 2. Check name or specialty match
      if (!selectedDoc) {
        const cleanMsg = input.replace(/dr\.?|\s+/g, '');
        selectedDoc = liveDoctors.find((d) => {
          const normDocName = d.name.toLowerCase().replace(/dr\.?|\s+/g, '');
          const spec = (d.specialization || '').toLowerCase();
          if (cleanMsg.includes(normDocName) || normDocName.includes(cleanMsg)) return true;
          if (spec && input.includes(spec)) return true;
          const parts = d.name.toLowerCase().split(/\s+/).filter((p) => p.length >= 3 && p !== 'dr' && p !== 'dr.');
          return parts.some((p) => input.includes(p));
        });
      }

      if (!selectedDoc) {
        const docMenu = liveDoctors.map((d, i) => `[${i + 1}] *${d.name}* (${d.specialization})`).join('\n');
        return `Kripya sahi doctor chunne ke liye *1, 2, 3...* ya doctor ka naam reply karein:\n\n${docMenu}`;
      }

      state.doctorId = selectedDoc.id;
      state.doctorName = selectedDoc.name;
      const targetDate = state.appointmentDate || todayStr;

      return await this.fetchAndPresentSlots(hospitalId, selectedDoc, targetDate, state);
    }

    // STEP C: Time Slot Selection
    if (state.step === 'SELECT_TIME_SLOT') {
      let chosenSlot = null;

      // Number selection 1, 2, 3...
      if (/^\d+$/.test(text)) {
        const idx = parseInt(text, 10) - 1;
        if (idx >= 0 && state.availableSlots && idx < state.availableSlots.length) {
          chosenSlot = state.availableSlots[idx];
        }
      }

      // Text time matching e.g. "10:00 AM", "11:30"
      if (!chosenSlot && state.availableSlots) {
        chosenSlot = state.availableSlots.find((s) =>
          input.includes(s.formattedTime.toLowerCase()) || input.includes(s.time.substring(0, 5))
        );
      }

      // Fallback to first available slot if ambiguous
      if (!chosenSlot && state.availableSlots && state.availableSlots.length > 0) {
        chosenSlot = state.availableSlots[0];
      }

      if (!chosenSlot) {
        return `Kripya khali time slots me se select karne ke liye slot ka number (**1, 2, 3...**) reply karein.`;
      }

      state.appointmentTime = chosenSlot.time;
      const savedMembers = await PatientService.listFamilyMembersByPhone(hospitalId, cleanPhone).catch(() => []);
      state.savedFamilyMembers = savedMembers;
      state.step = 'SELECT_FAMILY_MEMBER';

      let savedPrompt = '';
      if (savedMembers.length > 0) {
        const listStr = savedMembers
          .map((m, idx) => `• ${m.member_name} (${m.relation || 'Self'})${idx === 0 ? '' : ''}`)
          .join('\n');
        savedPrompt = `\n\n*Saved Profiles on this number:*\n${listStr}`;
      }

      return `⏰ Time Slot Selected: *${chosenSlot.formattedTime}*\n\nYeh appointment kiske liye hai? (1. Apne liye / Self, 2. Family member — naam aur rishta likhein, jaise: Mummy - Sunita Devi)${savedPrompt}`;
    }

    // STEP C2: Family Member Selection
    if (state.step === 'SELECT_FAMILY_MEMBER') {
      const savedMembers = state.savedFamilyMembers || [];

      if (input === '1' || /^(self|apne liye|khud|myself|me)$/i.test(input)) {
        state.patientRelation = 'Self';
        const selfMember = savedMembers.find((m) => (m.relation || '').toLowerCase() === 'self');
        if (selfMember) {
          state.patientMemberName = selfMember.member_name;
          state.patientName = selfMember.member_name;
          if (selfMember.age) state.patientAge = selfMember.age;
          if (selfMember.gender) state.patientGender = selfMember.gender;
        } else if (existingPatient && !['WhatsApp User', 'Valued Patient', 'Unknown Patient'].includes(existingPatient.name)) {
          state.patientMemberName = existingPatient.name;
          state.patientName = existingPatient.name;
          if (existingPatient.age) state.patientAge = existingPatient.age;
          if (existingPatient.gender) state.patientGender = existingPatient.gender;
        }
        state.step = 'COLLECT_PATIENT_DETAILS';
        if (state.patientName && state.patientAge && state.patientGender) {
          // Everything already known for Self -> fall straight into COLLECT_PATIENT_DETAILS confirmation below!
        } else {
          return `✅ Booking for: *Self*${state.patientName ? ` (${state.patientName})` : ''}\n\nKripya patient ki baaki jankari bhejein (Full Name, Age, Gender — e.g. *"Ramesh Singh, 32 saal, Male"*):`;
        }
      } else if (input === '2' || /^(family|family member)$/i.test(input)) {
        return `Kripya family member ka *Rishta aur Naam* likhkar bhejein (e.g. *Mummy - Sunita Devi* ya *Papa - Mohan Lal*):`;
      } else {
        const parsedFam = parseFamilySelection(text);
        const matchedSaved = savedMembers.find(
          (m) =>
            m.member_name.toLowerCase() === text.toLowerCase() ||
            (parsedFam.memberName && m.member_name.toLowerCase() === parsedFam.memberName.toLowerCase())
        );

        state.patientRelation = matchedSaved?.relation || parsedFam.relation || 'Family Member';
        state.patientMemberName = matchedSaved?.member_name || parsedFam.memberName || '';
        state.patientName = state.patientMemberName || null;
        if (matchedSaved?.age) state.patientAge = matchedSaved.age;
        if (matchedSaved?.gender) state.patientGender = matchedSaved.gender;

        if (!state.patientName) {
          return `Kripya family member ka naam aur rishta dono likhein (jaise: *Mummy - Sunita Devi*):`;
        }

        state.step = 'COLLECT_PATIENT_DETAILS';
        if (!(state.patientAge && state.patientGender)) {
          return `✅ Family Member: *${state.patientName}* (${state.patientRelation})\n\nKripya *${state.patientName}* ki *Umar (Age)* aur *Gender (Male/Female)* bhejein (e.g. *"55 saal, Female"*):`;
        }
      }
    }

    // STEP D: Patient Details Collection & Finalization
    if (state.step === 'COLLECT_PATIENT_DETAILS') {
      const extractedInfo = AIService.extractPatientData(text);

      if (extractedInfo.name && !state.patientName) state.patientName = extractedInfo.name;
      if (extractedInfo.phone && state.patientPhone === cleanPhone) state.patientPhone = extractedInfo.phone;
      if (extractedInfo.age && !state.patientAge) state.patientAge = extractedInfo.age;
      if (extractedInfo.gender && !state.patientGender) state.patientGender = extractedInfo.gender;

      // Single-field step fallback
      if (!state.patientName && text.length >= 2 && !/\d/.test(text) && !/male|female|purush|mahila|self|apne liye/i.test(text)) {
        state.patientName = text.trim();
      } else if (!state.patientAge && /\b\d{1,2}\b/.test(text)) {
        const num = parseInt(text.match(/\b\d{1,2}\b/)[0], 10);
        if (num > 0 && num < 100) state.patientAge = num;
      } else if (!state.patientGender && /male|female|purush|mahila|m|f/i.test(text)) {
        state.patientGender = /female|mahila|f/i.test(text) ? 'Female' : 'Male';
      }

      const missingFields = [];
      if (!state.patientName) missingFields.push('Full Name (Naam)');
      if (!state.patientAge) missingFields.push('Umar (Age)');
      if (!state.patientGender) missingFields.push('Gender (Male / Female)');

      if (missingFields.length > 0) {
        let capturedMsg = `Selected Doctor: **${state.doctorName}**\nTime Slot: **${state.appointmentTime}**\nRelation: **${state.patientRelation || 'Self'}**\n`;
        if (state.patientName) capturedMsg += `- Name: ${state.patientName}\n`;
        if (state.patientAge) capturedMsg += `- Age: ${state.patientAge}\n`;
        if (state.patientGender) capturedMsg += `- Gender: ${state.patientGender}\n`;

        return `Kripya patient ki details likh kar bhejein (**${missingFields.join(', ')}**):\n\n${capturedMsg}\nExample: *"Nitin Singh, 25 saal, Male"*`;
      }

      // All details gathered -> Book in SQLite!
      try {
        const finalPhone = state.patientPhone || cleanPhone;
        const finalName = state.patientMemberName || state.patientName || 'Valued Patient';
        const finalRelation = state.patientRelation || 'Self';
        const finalAge = state.patientAge || 30;
        const finalGender = state.patientGender || 'Male';
        const finalDate = state.appointmentDate || todayStr;
        const finalTime = state.appointmentTime || '10:00:00';

        let resolvedPatId = existingPatient?.id || null;
        if (!resolvedPatId || finalRelation === 'Self') {
          const patientRes = await PatientService.createPatient(hospitalId, {
            name: finalName,
            phone: finalPhone,
            age: finalAge,
            gender: finalGender,
            relation: finalRelation,
            address: 'Bahraich',
            city: 'Bahraich',
            source: 'whatsapp'
          });
          resolvedPatId = patientRes.patient.id;
        }

        const appointment = await AppointmentService.bookAppointment(hospitalId, {
          patientId: resolvedPatId,
          patientName: finalName,
          patientPhone: finalPhone,
          patientRelation: finalRelation,
          patientMemberName: finalName,
          age: finalAge,
          gender: finalGender,
          doctorId: state.doctorId,
          appointmentDate: finalDate,
          appointmentTime: finalTime,
          notes: `WhatsApp Booking for ${finalName} (${finalRelation}) [${finalPhone}]`,
          bookingSource: 'whatsapp'
        });

        const liveDoctors = await DoctorService.listDoctors(hospitalId, {});
        const docObj = liveDoctors.find((d) => d.id === state.doctorId);
        const tokenNumDisplay = AppointmentService.parseTokenSeq(appointment.token_number) || appointment.token_number || 1;

        const confirmedDetails = {
          tokenNumber: `#${tokenNumDisplay}`,
          appointmentCode: appointment.appointment_code,
          patientName: finalName,
          patientPhone: finalPhone,
          age: finalAge,
          gender: finalGender,
          doctorName: state.doctorName,
          department: docObj?.specialization || 'General Medicine',
          date: finalDate,
          time: finalTime
        };

        // Sync with Google Sheets if configured
        try {
          await GoogleSheetsService.appendAppointmentRow(confirmedDetails);
        } catch (gsErr) {}

        this.resetSession(cleanPhone);

        return `✅ *APPOINTMENT CONFIRMED*\n\n🎫 *TOKEN NO*: *#${tokenNumDisplay}*\n\n👤 Patient: *${confirmedDetails.patientName}*${finalRelation !== 'Self' ? ` (${finalRelation})` : ''}\n📱 Phone: *${confirmedDetails.patientPhone}*\n🎂 Age/Gender: *${confirmedDetails.age} yrs (${confirmedDetails.gender})*\n👨‍⚕️ Doctor: *${confirmedDetails.doctorName}*\n📅 Date: *${confirmedDetails.date}*\n⏰ Time: *${confirmedDetails.time.substring(0, 5)}*\n\n🖼️ Aapka Token Slip Image WhatsApp par bhej diya gaya hai.\n📍 *Vardan Hospital*, RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich (Pin: 271801)\n📞 Helpline: +91 83181 41915`;
      } catch (err) {
        console.error('[ConversationManager Booking Error]', err);
        if (err.code === 'APPOINTMENT_SLOT_TAKEN' && Array.isArray(err.alternativeSlots) && err.alternativeSlots.length > 0) {
          state.availableSlots = err.alternativeSlots;
          state.step = 'SELECT_TIME_SLOT';
          const altList = err.alternativeSlots.map((s, idx) => `[${idx + 1}] *${s.formattedTime}*`).join('\n');
          return `⚠️ Maaf kijiye, yeh slot abhi kisi aur patient ne book kar liya hai.\n\n⏰ *Agle Available Slots (${state.doctorName})*:\n${altList}\n\nKripya naya *Slot Number (1, 2, 3...)* reply karein.`;
        }
        this.resetSession(cleanPhone);
        return `⚠️ Appointment booking me samasya aayi: ${err.message || 'Slot unavailable'}. Kripya reception par call karein: +91 83181 41915`;
      }
    }

    // -------------------------------------------------------------
    // 11. SYMPTOM & DOCTOR EXPERTISE MATCHING (LIVE DB)
    // -------------------------------------------------------------
    try {
      const symptomResult = await AIService.matchDoctorsBySymptom(hospitalId, text, state.language || 'hinglish');
      if (symptomResult) {
        if (symptomResult.recommendedDoctor?.id) {
          state.recommendedDoctorId = symptomResult.recommendedDoctor.id;
        }
        return symptomResult.replyText;
      }
    } catch (e) {}

    // -------------------------------------------------------------
    // 12. FAQ MATCHING FALLBACK
    // -------------------------------------------------------------
    try {
      const FaqService = require('./FaqService');
      const activeFaqs = await FaqService.listFaqs(hospitalId, { status: 'active' });
      const matchedFaq = activeFaqs.find((f) => {
        const q = f.question.toLowerCase();
        const kwList = (f.keywords || '').toLowerCase().split(',').map((k) => k.trim()).filter(Boolean);
        if (q.includes(input)) return true;
        return kwList.some((kw) => kw.length >= 3 && input.includes(kw));
      });

      if (matchedFaq) {
        return `❓ **${matchedFaq.question}**\n\n${matchedFaq.answer}`;
      }
    } catch (e) {}

    // -------------------------------------------------------------
    // 12. GREETINGS FALLBACK
    // -------------------------------------------------------------
    const greetings = ['hi', 'hello', 'namaste', 'hey', 'start', 'hosp', 'pranam', 'ram ram'];
    if (greetings.some((g) => input === g || input.startsWith(g))) {
      return getWelcomeMenu(state.language || 'hinglish');
    }

    // -------------------------------------------------------------
    // 13. GENERATIVE AI NLU (OpenRouter & Gemini Multi-Key Pool)
    // -------------------------------------------------------------
    const aiResponse = await AIService.processDialogue(hospitalId, cleanPhone, text, state.language || 'hinglish');
    if (aiResponse?.replyText) {
      return aiResponse.replyText;
    }

    return getWelcomeMenu(state.language || 'hinglish');
  }
}

module.exports = new ConversationManager();
