const { mockDb } = require('../db');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const PatientService = require('./PatientService');
const DoctorService = require('./DoctorService');
const AppointmentService = require('./AppointmentService');
const GoogleSheetsService = require('./GoogleSheetsService');
const HandoffService = require('./HandoffService');
const AIService = require('./AIService');

// In-Memory Stateful Session Storage keyed by clean phone number
const sessions = new Map();

function getCleanPhone(phone) {
  if (!phone) return '919812345678';
  if (typeof phone === 'object' && phone.normalized) return phone.normalized;
  const res = normalizePhoneNumber(phone);
  return res.normalized || String(phone).replace(/[^\d]/g, '');
}

function getLanguageSelectionPrompt() {
  return `🌐 **Vardan Hospital Bahraich - Language Selection / भाषा चयन**\n\nNamaste! Kripya aage badhne ke liye apni pasandida bhasha (Language) chunein:\n\n1. **Hindi (हिंदी)**\n2. **Hinglish (Hindi + English)**\n3. **English**\n\n(Kripya **1, 2, ya 3** reply karein / Please reply **1, 2, or 3**)`;
}

function getWelcomeMenu(lang = 'hinglish') {
  if (lang === 'hi') {
    return `नमस्ते जी! **वर्दान अस्पताल बहराइच** व्हाट्सएप असिस्टेंट में आपका स्वागत है। 🏥\n\n📍 RTO ऑफिस रोड, नजीर पुरा, बहराइच (24x7 खुला)\n\nआप क्या करना चाहते हैं?\n\n1. डॉक्टर अपॉइंटमेंट बुक करें\n2. डॉक्टर एवं न्यूरोलॉजी कैंप समय\n3. अस्पताल का पता एवं मार्ग\n4. अपनी अपॉइंटमेंट चेक करें\n5. रिसेप्शनिस्ट / स्टाफ से बात करें\n\n(कृपया **1, 2, 3, 4 या 5** रिप्लाई करें)`;
  }
  if (lang === 'en') {
    return `Welcome to **Vardan Hospital, Bahraich** WhatsApp Assistant. 🏥\n\n📍 RTO Office Road, Nazir Pura, Bahraich (24x7 Open)\n\nHow can we assist you today?\n\n1. Book Doctor Appointment\n2. Doctors & Neurology Camp Timings\n3. Hospital Address & Route\n4. Check My Appointment Status\n5. Talk to Hospital Staff / Receptionist\n\n(Please reply with **1, 2, 3, 4, or 5**)`;
  }
  return `Namaste ji! **Vardan Hospital, Bahraich** WhatsApp Assistant mein aapka swagat hai. 🏥\n\n📍 RTO Office Road, Nazir Pura, Bahraich (24x7 Open)\n\nAap kya karna chahte hain?\n\n1. Doctor Appointment Book Karein\n2. Doctors aur Neurology Camp Timings\n3. Hospital Address aur Route\n4. Meri Appointment Check Karein\n5. Receptionist se baat karein\n\n(Kripya **1, 2, 3, 4 ya 5** reply karein)`;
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
        language: null, // null until patient selects preferred language!
        doctorId: null,
        doctorName: null,
        appointmentDate: null,
        appointmentTime: null,
        patientName: null,
        patientPhone: cleanPhone,
        patientAge: null,
        patientGender: null,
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
    const existingLang = sessions.get(cleanPhone)?.language || null;
    sessions.set(cleanPhone, {
      step: 'IDLE',
      language: existingLang,
      doctorId: null,
      doctorName: null,
      appointmentDate: null,
      appointmentTime: null,
      patientName: null,
      patientPhone: cleanPhone,
      patientAge: null,
      patientGender: null,
      isHumanHandoff: false
    });
  }

  /**
   * Main Process Message Handler for Incoming WhatsApp Text
   */
  async processIncomingMessage(hospitalId, senderPhone, rawText = '') {
    const cleanPhone = getCleanPhone(senderPhone);
    const text = rawText.trim();
    const input = text.toLowerCase();
    const state = this.getSession(cleanPhone);

    console.log(`[ConversationManager] Phone: ${cleanPhone} | Step: ${state.step} | Lang: ${state.language} | Msg: "${text}"`);

    // -------------------------------------------------------------
    // 0. GLOBAL RESET COMMAND (AVAILABLE IN ANY STATE)
    // -------------------------------------------------------------
    if (input === 'reset' || input === 'cancel' || input === 'restart' || input === 'start over' || input === 'shuru') {
      const activeHandoff = mockDb.human_handoffs.find(
        h => h.hospital_id === hospitalId && (h.phone === cleanPhone || h.phone === '+' + cleanPhone) && h.status !== 'resolved'
      );
      if (activeHandoff) {
        await HandoffService.resolveHandoff(hospitalId, activeHandoff.id);
      }
      state.isHumanHandoff = false;
      this.resetSession(cleanPhone);
      return `🔄 **Vardan Hospital WhatsApp Assistant Reset Ho Gaya Hai**\n\n` + getWelcomeMenu(state.language || 'hinglish');
    }

    // -------------------------------------------------------------
    // 1. HUMAN HANDOFF CHECK & TAKEOVER
    // -------------------------------------------------------------
    const activeHandoff = mockDb.human_handoffs.find(
      h => h.hospital_id === hospitalId && (h.phone === cleanPhone || h.phone === '+' + cleanPhone) && h.status !== 'resolved'
    );

    if (activeHandoff || state.isHumanHandoff) {
      if (input === 'bot' || input === 'unpause') {
        await HandoffService.resolveHandoff(hospitalId, activeHandoff?.id);
        state.isHumanHandoff = false;
        this.resetSession(cleanPhone);
        return `🤖 **Vardan Hospital Automated WhatsApp Assistant Re-activated**\n\n` + getWelcomeMenu(state.language || 'hinglish');
      }
      // Pause automated bot response while human receptionist has taken over
      console.log(`[ConversationManager] Human Handoff active for ${cleanPhone}. Skipping automated bot reply.`);
      return null;
    }

    // -------------------------------------------------------------
    // 2. MEDICAL EMERGENCY SAFETY GUARDRAIL
    // -------------------------------------------------------------
    const emergencyKeywords = ['chest pain', 'sine me dard', 'saans nahi aari', 'unconscious', 'behoshi', 'blood loss', 'heart attack', 'accident', 'emergency', 'khoon beh raha hai'];
    if (emergencyKeywords.some(kw => input.includes(kw))) {
      await HandoffService.triggerHandoff(hospitalId, { phone: cleanPhone, reason: 'Medical Emergency Detected' });
      return `⚠️ **VARDAN HOSPITAL EMERGENCY (24x7)**\n\nKripya turant hospital emergency room mein pahuche:\n📍 **RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich** (Pin: 271801)\n📞 **Emergency Line: +91 98123 45678**\n\nHospital Medical Staff ko alert bhej diya gaya hai.`;
    }

    // -------------------------------------------------------------
    // 3. MEDICAL ADVICE SAFETY GUARDRAIL
    // -------------------------------------------------------------
    const medicalAdviceKeywords = ['konsi dawa khau', 'prescribe', 'diagnose', 'dawa batao', 'treatment batao', 'tablet name'];
    if (medicalAdviceKeywords.some(kw => input.includes(kw))) {
      await HandoffService.triggerHandoff(hospitalId, { phone: cleanPhone, reason: 'Medical prescription advice request' });
      return `Namaste. Hum ek prashasnik (administrative) hospital assistant hain. Chikitsakiy salah ya prescription ke liye kripya doctor se consult karein.\n\nVardan Hospital Receptionist ko soochit kar diya gaya hai. Baath karne ke liye prateeksha karein.`;
    }

    // -------------------------------------------------------------
    // 4. HUMAN RECEPTIONIST HANDOFF REQUEST
    // -------------------------------------------------------------
    const handoffKeywords = ['receptionist', 'reception', 'human', 'staff', 'baat karni hai', 'call', 'agent', 'manager', 'shikayat'];
    if (handoffKeywords.some(kw => input.includes(kw))) {
      await HandoffService.triggerHandoff(hospitalId, { phone: cleanPhone, reason: 'Patient requested receptionist' });
      state.isHumanHandoff = true;
      return `Namaste ji 🙏\n\n**Vardan Hospital Bahraich Receptionist/Staff** ko aapse connect kiya jaa raha hai. Kripya thodi der prateeksha karein.\n\n(Bot restart karne ke liye **reset** reply karein).`;
    }

    // -------------------------------------------------------------
    // 4.5 LANGUAGE CHOICE & CHANGE HANDLING (MUST HAPPEN BEFORE OPTIONS!)
    // -------------------------------------------------------------
    const langChangeKeywords = ['bhasha badlo', 'change language', 'language', 'bhasha', 'language switch', 'change lang'];
    if (langChangeKeywords.some(kw => input.includes(kw))) {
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
        return `Kripya sahi bhasha chunne ke liye **1, 2, ya 3** reply karein / Please reply **1, 2, or 3**:\n\n1. **Hindi (हिंदी)**\n2. **Hinglish (Hindi + English)**\n3. **English**`;
      }
    }

    // ENFORCE LANGUAGE SELECTION ON FIRST GREETING OR UNSET SESSION
    if (!state.language) {
      state.step = 'SELECT_LANGUAGE';
      return getLanguageSelectionPrompt();
    }

    // -------------------------------------------------------------
    // 4.8 PRESCRIPTION & FOLLOW-UP REPLY HANDLING
    // -------------------------------------------------------------
    const pendingPrescriptionFollowup = mockDb.followups.find(
      f => f.hospital_id === hospitalId &&
           (f.patient_id === 'pat_' + cleanPhone || f.patient_id === (mockDb.patients.find(p => p.phone === cleanPhone)?.id)) &&
           f.status === 'prescription_requested'
    );

    if (pendingPrescriptionFollowup || state.step === 'WAITING_PRESCRIPTION_FOLLOWUP' || (input.includes('parcha') && (input.includes('din') || input.includes('baad') || input.includes('photo')))) {
      const FollowupService = require('./FollowupService');
      const reply = await FollowupService.processPrescriptionReply(hospitalId, cleanPhone, rawText);
      state.step = 'IDLE';
      return reply;
    }

    // -------------------------------------------------------------
    // 5. EXISTING APPOINTMENT CHECK
    // -------------------------------------------------------------
    if (state.step === 'IDLE' && (input.includes('meri appointment') || input.includes('check appointment') || input.includes('my appointment') || input === '4')) {
      const apts = mockDb.appointments.filter(
        a => a.hospital_id === hospitalId && (a.patient_id === 'pat_' + cleanPhone || a.notes?.includes(cleanPhone))
      );
      if (apts.length > 0) {
        const latest = apts[0];
        return `📅 **Aapka Upcoming Appointment - Vardan Hospital**\n\nPatient: **${latest.patient_name}**\nDoctor: **${latest.doctor_name}**\nDate: **${latest.appointment_date}**\nTime: **${latest.appointment_time}**\nStatus: **${latest.status.toUpperCase()}**\nCode: **${latest.appointment_code}**\n\n📍 RTO Office Road, Nazir Pura, Bahraich (24x7 Open)`;
      } else {
        return `Aapka koi active appointment record nahi mila. Naya appointment book karne ke liye **1** reply karein.`;
      }
    }

    // -------------------------------------------------------------
    // 5.5 DYNAMIC FAQ LOOKUP (LOCATION, TIMINGS, FEES, SERVICES, ETC.)
    // -------------------------------------------------------------
    if (state.step === 'IDLE' && input.length > 2 && input !== '1' && input !== '2' && input !== '4' && !input.startsWith('reset')) {
      try {
        const FaqService = require('./FaqService');
        const activeFaqs = await FaqService.listFaqs(hospitalId, { status: 'active' });
        const matchedFaq = activeFaqs.find(f => {
          const q = f.question.toLowerCase();
          const kwList = (f.keywords || '').toLowerCase().split(',').map(k => k.trim()).filter(Boolean);
          if (q.includes(input)) return true;
          return kwList.some(kw => kw.length >= 3 && input.includes(kw));
        });

        if (matchedFaq) {
          return `❓ **${matchedFaq.question}**\n\n${matchedFaq.answer}`;
        }
      } catch (e) {
        console.warn('[ConversationManager] FAQ Lookup error:', e.message);
      }
    }

    // -------------------------------------------------------------
    // 6. HOSPITAL LOCATION / INFORMATION
    // -------------------------------------------------------------
    if (state.step === 'IDLE' && (input.includes('address') || input.includes('kahan') || input.includes('location') || input.includes('rto') || input.includes('rasta') || input === '3')) {
      return `📍 **VARDAN HOSPITAL BAHRAICH**\n\n**Pata**: RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich, Uttar Pradesh (Pin: 271801).\n\n⏰ **Samay**: 24 Ghante Khula (24x7 Emergency Services).\n🏥 **Suvidhaen**: General Medicine, 24x7 In-house Pathology & Digital X-Ray, Wheelchair Accessible Parking, Sterilized Equipment.\n📞 **Helpline**: +91 98123 45678`;
    }

    // -------------------------------------------------------------
    // 7. DOCTOR INFORMATION & TIMINGS MENU (DYNAMIC DOCTORS FROM DATABASE)
    // -------------------------------------------------------------
    if (state.step === 'IDLE' && (input === '2' || input === 'doctor list' || input === 'doctors list' || input === 'all doctors' || input === 'doctors')) {
      const activeDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });
      if (activeDoctors.length === 0) {
        return `🏥 Vardan Hospital mein filhal koi doctor active nahi hain. Kripya reception par call karein: +91 98123 45678`;
      }
      const docLines = activeDoctors.map((d, i) => `${i + 1}. **${d.name}** (${d.specialization})\n   Timing: ${d.available_hours ? (d.available_hours.start + ' - ' + d.available_hours.end) : 'Available'} | Fee: ₹${d.consultation_fee}`).join('\n\n');
      return `🏥 **Vardan Hospital Bahraich - Doctors & Camp Timings**:\n\n${docLines}\n\nAppointment book karne ke liye **1** reply karein.`;
    }

    // -------------------------------------------------------------
    // 8. STATEFUL APPOINTMENT BOOKING FLOW (DYNAMIC DOCTORS & SLOTS)
    // -------------------------------------------------------------
    const todayStr = new Date().toISOString().split('T')[0];

    // STEP A: Start Booking Intent or option '1' -> Present Dynamic Doctor Choice First
    if (state.step === 'IDLE' && (input === '1' || input.includes('appointment') || input.includes('book') || input.includes('dikhaana') || input.includes('milna'))) {
      const activeDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });
      const allDoctors = mockDb.doctors.filter(d => d.hospital_id === hospitalId);

      // Check if user specifically requested a doctor who is on leave
      const onLeaveDoc = allDoctors.find(d => {
        if (d.status !== 'on_leave' && d.status !== 'leave') return false;
        const cleanDocName = d.name.toLowerCase().replace(/^dr\.?\s+/i, '').replace(/^doctor\s+/i, '').trim();
        const cleanInput = input.toLowerCase().replace(/^dr\.?\s+/i, '').replace(/^doctor\s+/i, '').trim();
        return cleanInput.includes(cleanDocName) || cleanDocName.includes(cleanInput);
      });

      if (onLeaveDoc) {
        if (activeDoctors.length === 0) {
          return `⚠️ **${onLeaveDoc.name}** filhal **Leave (Chhutti)** par hain, isliye unki appointment book nahi ho sakti.\n\nFilhal koi anya doctor active nahi hain. Kripya hospital reception par call karein: +91 98123 45678`;
        }
        const activeList = activeDoctors.map((d, i) => `${i + 1}. **${d.name}** (${d.specialization})`).join('\n');
        return `⚠️ **${onLeaveDoc.name}** filhal **Leave (Chhutti)** par hain, isliye unki appointment book nahi ho sakti.\n\nKripya hamare baaki available doctors me se appointment lein:\n\n${activeList}\n\n(Doctor ka number ya naam reply karein)`;
      }

      if (activeDoctors.length === 0) {
        return `⚠️ **Vardan Hospital Bahraich**\n\nFilhal appointment ke liye koi active doctor uplabdh nahi hain. Kripya hospital reception helpline par call karein:\n📞 **+91 98123 45678**`;
      }

      state.step = 'SELECT_DOCTOR';
      state.appointmentDate = todayStr;
      state.doctorOptions = activeDoctors.map(d => d.id);

      const docListFormatted = activeDoctors.map((d, i) => `${i + 1}. **${d.name}** (${d.specialization}) - ₹${d.consultation_fee}`).join('\n');
      return `🏥 **Vardan Hospital Bahraich - Appointment Booking (Aaj Ke Liye: ${todayStr})**\n\nKripya bataiye kis Doctor se appointment lena chahte hain?\n\n${docListFormatted}\n\n(Kripya doctor ka number **1, 2, 3...** ya doctor ka **naam** reply karein)`;
    }

    // STEP B: Doctor Selection -> Dynamic Index & Fuzzy Name Matching -> Fetch Open Slots
    if (state.step === 'SELECT_DOCTOR') {
      const activeDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });
      const allDoctors = mockDb.doctors.filter(d => d.hospital_id === hospitalId);
      let doc = null;

      // 1. Numeric index match (1, 2, 3...)
      if (/^\d+$/.test(input)) {
        const idx = parseInt(input, 10) - 1;
        if (idx >= 0 && idx < activeDoctors.length) {
          doc = activeDoctors[idx];
        }
      }

      // 2. Doctor Name normalization and matching
      if (!doc) {
        const cleanInput = input
          .replace(/^dr\.?\s+/i, '')
          .replace(/^doctor\s+/i, '')
          .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '')
          .trim();

        // Check if user chose a doctor who is on leave
        const onLeaveDoc = allDoctors.find(d => {
          if (d.status !== 'on_leave' && d.status !== 'leave') return false;
          const cleanDocName = d.name.toLowerCase()
            .replace(/^dr\.?\s+/i, '')
            .replace(/^doctor\s+/i, '')
            .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '')
            .trim();
          return cleanDocName.includes(cleanInput) || cleanInput.includes(cleanDocName);
        });

        if (onLeaveDoc) {
          const docListFormatted = activeDoctors.map((d, i) => `${i + 1}. **${d.name}** (${d.specialization})`).join('\n');
          return `⚠️ **${onLeaveDoc.name}** filhal **Leave (Chhutti)** par hain, isliye unki appointment book nahi ho sakti.\n\nKripya hamare baaki available doctors me se select karein:\n\n${docListFormatted}\n\n(Reset karne ke liye **reset** likhein)`;
        }

        doc = activeDoctors.find(d => {
          const cleanDocName = d.name.toLowerCase()
            .replace(/^dr\.?\s+/i, '')
            .replace(/^doctor\s+/i, '')
            .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '')
            .trim();
          const cleanSpec = (d.specialization || '').toLowerCase();
          return cleanDocName.includes(cleanInput) ||
                 cleanInput.includes(cleanDocName) ||
                 cleanSpec.includes(cleanInput) ||
                 d.name.toLowerCase().includes(input);
        });
      }

      if (!doc) {
        const docListFormatted = activeDoctors.map((d, i) => `${i + 1}. **${d.name}** (${d.specialization})`).join('\n');
        return `Kripya sahi doctor chunne ke liye doctor ka number (**1, 2, 3...**) ya doctor ka naam reply karein:\n\n${docListFormatted}\n\n(Reset karne ke liye **reset** likhein)`;
      }

      state.doctorId = doc.id;
      state.doctorName = doc.name;

      // Fetch Available Slots for TODAY up to 10 PM!
      const allSlots = await AppointmentService.getAvailableSlots(hospitalId, doc.id, todayStr);
      const openSlots = allSlots.filter(s => s.available).slice(0, 8);

      if (openSlots.length === 0) {
        return `⚠️ Dr. ${doc.name} ke aaj (raat 10 baje tak) saare slots booked hain. Kripya doosre doctor ko chunne ke liye **1** ya **reset** reply karein.`;
      }

      state.availableSlots = openSlots;
      state.step = 'SELECT_TIME_SLOT';

      const slotListFormatted = openSlots.map((s, idx) => `${idx + 1}. **${s.formattedTime}**`).join('\n');

      return `👨‍⚕️ Doctor Selected: **${doc.name}** (${doc.specialization})\n\n⏰ **Aaj Ke Khali Time Slots (Raat 10 Baje Tak)**:\n${slotListFormatted}\n\nKripya apna pasandida **Time Slot Number (1, 2, 3, etc.)** reply karein.`;
    }

    // STEP C: Time Slot Selection -> Confirm Time & Immediately Request Patient Details
    if (state.step === 'SELECT_TIME_SLOT') {
      let chosenSlotObj = null;

      // Check numeric choice 1, 2, 3...
      if (/^\d+$/.test(text)) {
        const idx = parseInt(text, 10) - 1;
        if (idx >= 0 && state.availableSlots && idx < state.availableSlots.length) {
          chosenSlotObj = state.availableSlots[idx];
        }
      }

      // Check text matching time format (e.g. 10:00 AM, 11:30, 2 PM)
      if (!chosenSlotObj && state.availableSlots) {
        chosenSlotObj = state.availableSlots.find(s => 
          input.includes(s.formattedTime.toLowerCase()) || 
          input.includes(s.time.substring(0, 5))
        );
      }

      if (!chosenSlotObj) {
        const slotListFormatted = (state.availableSlots || []).map((s, idx) => `${idx + 1}. **${s.formattedTime}**`).join('\n');
        return `Kripya khali time slots me se select karne ke liye slot ka number (**1, 2, 3...**) reply karein:\n\n${slotListFormatted}\n\n(Reset karne ke liye **reset** likhein)`;
      }

      state.appointmentTime = chosenSlotObj.time;
      state.step = 'COLLECT_PATIENT_DETAILS';

      return `⏰ Time Slot Selected: **${chosenSlotObj.formattedTime}**\n\nKripya patient ki jankari bhejein:\n\n1. **Patient Ka Naam (Full Name)**\n2. **Mobile Number**\n3. **Umar (Age)**\n4. **Gender (Male / Female)**\n\n*(Aap ek saath bhi reply kar sakte hain, e.g. "Nitin Singh, 9876543210, 25 saal, Male")*`;
    }

    // STEP D: Patient Details Collection & Today's Booking Finalization
    if (state.step === 'COLLECT_PATIENT_DETAILS') {
      // Extract Patient Details using multi-format AI NLU & Regex
      const extractedInfo = AIService.extractPatientData(text);

      if (extractedInfo.name && !state.patientName) state.patientName = extractedInfo.name;
      if (extractedInfo.phone && state.patientPhone === cleanPhone) state.patientPhone = extractedInfo.phone;
      if (extractedInfo.age && !state.patientAge) state.patientAge = extractedInfo.age;
      if (extractedInfo.gender && !state.patientGender) state.patientGender = extractedInfo.gender;

      // Fallback single-field assignment for step-by-step replies
      if (!state.patientName && text.length >= 2 && !/\d/.test(text) && !/male|female|purush|mahila/i.test(text)) {
        state.patientName = text.trim();
      } else if (!state.patientAge && /\b\d{1,2}\b/.test(text)) {
        const num = parseInt(text.match(/\b\d{1,2}\b/)[0], 10);
        if (num > 0 && num < 100) state.patientAge = num;
      } else if (!state.patientGender && /male|female|purush|mahila|m|f/i.test(text)) {
        state.patientGender = /female|mahila|f/i.test(text) ? 'Female' : 'Male';
      }

      // Check missing patient details
      const missingFields = [];
      if (!state.patientName) missingFields.push('Full Name (Naam)');
      if (!state.patientAge) missingFields.push('Umar (Age)');
      if (!state.patientGender) missingFields.push('Gender (Male / Female)');

      if (missingFields.length > 0) {
        let capturedMsg = `Selected Doctor: **${state.doctorName}**\nTime Slot: **${state.appointmentTime}**\n`;
        if (state.patientName) capturedMsg += `- Name: ${state.patientName}\n`;
        if (state.patientAge) capturedMsg += `- Age: ${state.patientAge}\n`;
        if (state.patientGender) capturedMsg += `- Gender: ${state.patientGender}\n`;

        return `Kripya patient ki details likh kar bhejein (**${missingFields.join(', ')}**):\n\n${capturedMsg}\nExample: *"Nitin Singh, 25 saal, Male"*`;
      }

      // All required details collected -> Book Appointment for TODAY!
      try {
        const finalPhone = state.patientPhone || cleanPhone;
        const finalName = state.patientName || 'Valued Patient';
        const finalAge = state.patientAge || 30;
        const finalGender = state.patientGender || 'Male';
        const finalDate = todayStr;
        const finalTime = state.appointmentTime || '11:30:00';

        // 1. Create Patient Record
        const patientRes = await PatientService.createPatient(hospitalId, {
          name: finalName,
          phone: finalPhone,
          age: finalAge,
          gender: finalGender,
          address: 'Bahraich',
          city: 'Bahraich',
          source: 'whatsapp'
        });

        // 2. Book Appointment & Generate Token Number
        const appointment = await AppointmentService.bookAppointment(hospitalId, {
          patientId: patientRes.patient.id,
          doctorId: state.doctorId,
          appointmentDate: finalDate,
          appointmentTime: finalTime,
          notes: `WhatsApp Booking for ${finalName} (${finalPhone})`,
          bookingSource: 'whatsapp'
        });

        const docObj = mockDb.doctors.find(d => d.id === state.doctorId);
        const deptObj = mockDb.departments.find(dep => dep.id === docObj?.department_id);
        const departmentName = deptObj?.name || docObj?.specialization || 'General Medicine';

        const confirmedDetails = {
          tokenNumber: appointment.token_number || 'TOKEN #01',
          appointmentCode: appointment.appointment_code,
          patientName: finalName,
          patientPhone: finalPhone,
          age: finalAge,
          gender: finalGender,
          doctorName: state.doctorName,
          department: departmentName,
          date: finalDate,
          time: finalTime
        };

        // 3. Append to Google Sheets
        await GoogleSheetsService.appendAppointmentRow(confirmedDetails);

        this.resetSession(cleanPhone);

        return `✅ *APPOINTMENT CONFIRMED*\n\n🎫 **TOKEN NO**: *${confirmedDetails.tokenNumber}*\n\n👤 Patient Name: **${confirmedDetails.patientName}**\n📱 Phone: **${confirmedDetails.patientPhone}**\n🎂 Age/Gender: **${confirmedDetails.age} yrs (${confirmedDetails.gender})**\n👨‍⚕️ Doctor: **${confirmedDetails.doctorName}**\n📅 Date: **${confirmedDetails.date}**\n⏰ Time: **${confirmedDetails.time.substring(0, 5)}**\n\n📍 **Vardan Hospital**, RTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich (Pin: 271801)\n📞 Reception Helpline: +91 98123 45678`;
      } catch (err) {
        console.error('[ConversationManager Booking Error]', err);
        this.resetSession(cleanPhone);
        return `⚠️ Appointment booking me samasya aayi. Kripya reception par call karein: +91 98123 45678`;
      }
    }

    // -------------------------------------------------------------
    // 8.5 LANGUAGE SWITCH REQUEST CHECK
    // -------------------------------------------------------------
    const langSwitchKeywords = ['language change', 'bhasha badlo', 'change language', 'bhasha badliye', 'english me', 'hindi me', 'bhojpuri', 'gujarati', 'marathi', 'tamil', 'language'];
    if (langSwitchKeywords.some(kw => input.includes(kw))) {
      const aiResponse = await AIService.processDialogue(hospitalId, cleanPhone, text);
      if (aiResponse?.replyText) {
        return aiResponse.replyText;
      }
    }

    // -------------------------------------------------------------
    // 9. WELCOME MENU GREETINGS FALLBACK
    // -------------------------------------------------------------
    const greetings = ['hi', 'hello', 'namaste', 'hey', 'start', 'menu', 'hosp', 'shuru'];
    if (greetings.some(g => input === g || input.startsWith(g))) {
      return getWelcomeMenu(state.language || 'hinglish');
    }

    // -------------------------------------------------------------
    // 10. AI GENERATIVE NLU FALLBACK (Gemini 2.5 Flash / Llama 3.3 70B)
    // -------------------------------------------------------------
    const aiResponse = await AIService.processDialogue(hospitalId, cleanPhone, text, state.language || 'hinglish');
    if (aiResponse?.replyText) {
      return aiResponse.replyText;
    }

    return getWelcomeMenu(state.language || 'hinglish');
  }
}

module.exports = new ConversationManager();
