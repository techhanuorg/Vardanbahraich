const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
dotenv.config();
if (process.env.NODE_ENV !== 'test') {
  for (const envCandidate of [
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../save/api_keys.env'),
    path.resolve(__dirname, '../../../save/.env')
  ]) {
    if (fs.existsSync(envCandidate)) {
      dotenv.config({ path: envCandidate, override: false });
    }
  }
}
const axios = require('axios');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const HospitalInfoService = require('./HospitalInfoService');
const DoctorService = require('./DoctorService');
const FaqService = require('./FaqService');

class AIService {
  constructor() {
    this.provider = process.env.AI_PROVIDER || 'groq';
    this.primaryModel = process.env.AI_MODEL || 'llama-3.3-70b-versatile';
    this.groqModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
    this.groqWhisperModel = process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3';
    this.groqVisionModel = process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';

    this.groqKeyPool = [];
    if (process.env.GROQ_API_KEY && !process.env.GROQ_API_KEY.startsWith('your_')) {
      this.groqKeyPool.push(process.env.GROQ_API_KEY.trim());
    }
    if (process.env.GROQ_API_KEYS) {
      for (const k of process.env.GROQ_API_KEYS.split(',')) {
        if (k.trim() && !k.trim().startsWith('your_')) this.groqKeyPool.push(k.trim());
      }
    }
    this.currentGroqKeyIndex = 0;

    this.geminiKeyPool = [];
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.startsWith('AIzaSy')) {
      this.geminiKeyPool.push(process.env.GEMINI_API_KEY.trim());
    }
    if (process.env.GEMINI_API_KEYS) {
      for (const k of process.env.GEMINI_API_KEYS.split(',')) {
        if (k.trim().startsWith('AIzaSy')) this.geminiKeyPool.push(k.trim());
      }
    }
    for (let i = 1; i <= 50; i++) {
      const key = process.env[`GEMINI_API_KEY_${i}`];
      if (key && key.startsWith('AIzaSy')) {
        this.geminiKeyPool.push(key.trim());
      }
    }
    this.currentGeminiKeyIndex = 0;

    this.openrouterKeyPool = [];
    if (process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY.startsWith('your_')) {
      this.openrouterKeyPool.push(process.env.OPENROUTER_API_KEY.trim());
    }
    if (process.env.OPENROUTER_API_KEYS) {
      for (const k of process.env.OPENROUTER_API_KEYS.split(',')) {
        if (k.trim() && !k.trim().startsWith('your_')) this.openrouterKeyPool.push(k.trim());
      }
    }
    for (let i = 1; i <= 50; i++) {
      const key = process.env[`OPENROUTER_API_KEY_${i}`];
      if (key && !key.startsWith('your_')) {
        this.openrouterKeyPool.push(key.trim());
      }
    }
    this.currentOpenrouterKeyIndex = 0;
  }

  getGroqApiKey() {
    if (this.groqKeyPool.length === 0) return null;
    const key = this.groqKeyPool[this.currentGroqKeyIndex];
    this.currentGroqKeyIndex = (this.currentGroqKeyIndex + 1) % this.groqKeyPool.length;
    return key;
  }

  getGeminiApiKey() {
    if (this.geminiKeyPool.length === 0) return null;
    const key = this.geminiKeyPool[this.currentGeminiKeyIndex];
    this.currentGeminiKeyIndex = (this.currentGeminiKeyIndex + 1) % this.geminiKeyPool.length;
    return key;
  }

  getOpenRouterApiKey() {
    if (this.openrouterKeyPool.length === 0) return process.env.AI_API_KEY || null;
    const key = this.openrouterKeyPool[this.currentOpenrouterKeyIndex];
    this.currentOpenrouterKeyIndex = (this.currentOpenrouterKeyIndex + 1) % this.openrouterKeyPool.length;
    return key;
  }


  /**
   * Main Process Dialogue for WhatsApp Inbound Messages
   * Enforces 3-Tier Priority System & Strict NO-HALLUCINATION Policy
   */
  async processDialogue(hospitalId, senderPhone, userMessage = '', preferredLanguage = null) {
    const lang = preferredLanguage || this.detectLanguage(userMessage);
    const intentResult = this.detectIntent(userMessage);
    const input = userMessage.trim().toLowerCase();
    const kolkataInfo = HospitalInfoService.getKolkataCurrentDateInfo();
    const hospSummary = HospitalInfoService.getHospitalSummary(hospitalId);

    // -------------------------------------------------------------
    // PRIORITY 1 — LIVE / STRUCTURED DATABASE QUERY (DOCTORS, SCHEDULES, TIMINGS, LOCATION)
    // -------------------------------------------------------------
    
    // 1A. Hospital Timing & Emergency Query
    const isTimingQuery = /\b(open|khulta|khulne|samay|timing|timings|hours|24x7|kab tak)\b/i.test(input) && !input.includes('doctor') && !input.includes('dr');
    if (isTimingQuery) {
      const reply = `⏰ **Vardan Hospital Timings**:\n- Vardan Hospital 24 Ghante Khula Rehta Hai (24x7 Emergency Care & Admission Available).\n- OPD Timing: Monday to Saturday (09:00 AM to 08:00 PM).\n- Emergency Helpline: ${hospSummary.emergencyPhone}`;
      return { success: true, intent: 'hospital_timing', language: lang, replyText: reply, requiresHandoff: false };
    }

    // 1B. Symptom & Expertise Matching + Doctor Query & Schedule (Live DB Data Only)
    const symptomMatch = await this.matchDoctorsBySymptom(hospitalId, userMessage, lang);
    if (symptomMatch) {
      return symptomMatch;
    }

    const isDoctorQuery = /\b(doctor|dr|timing|timings|aaj|kal|available|aate|schedule|fee|fees|opd|specialist|physician|neurologist|cardiologist|ent|child)\b/i.test(input);

    if (isDoctorQuery) {
      const liveDoctors = await DoctorService.listDoctors(hospitalId, { status: 'active' });

      // Match doctor by name parts or specialization
      const docMatch = liveDoctors.find(d => {
        const nameParts = d.name.toLowerCase().replace('dr.', '').trim().split(/\s+/);
        const specLower = (d.specialization || '').toLowerCase();
        return nameParts.some(p => p.length >= 3 && input.includes(p)) ||
               (specLower && input.includes(specLower));
      });

      if (docMatch) {
        const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const explicitDay = weekdays.find(d => input.includes(d));
        const isToday = input.includes('aaj') || (!input.includes('kal') && !explicitDay);
        const tomorrowDateKolkata = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(kolkataInfo.timestamp.getTime() + 86400000));
        const targetDay = explicitDay
          ? explicitDay.charAt(0).toUpperCase() + explicitDay.slice(1)
          : isToday
          ? kolkataInfo.dayName
          : (input.includes('kal') ? HospitalInfoService.getDayNameForDate(tomorrowDateKolkata) : kolkataInfo.dayName);
        const isAvail = docMatch.available_days.some(day => day.toLowerCase() === targetDay.toLowerCase());

        let reply = '';
        if (lang === 'hi') {
          reply = `👨‍⚕️ **${docMatch.name}** (${docMatch.specialization})\nयोग्यता: ${docMatch.qualification}\nफीस: ₹${docMatch.consultation_fee}\n\n`;
          if (isAvail) {
            reply += `✅ ${targetDay} को डॉक्टर उपलब्ध हैं। समय: ${docMatch.available_hours.start} से ${docMatch.available_hours.end}.`;
          } else {
            reply += `❌ ${targetDay} को डॉक्टर उपलब्ध नहीं हैं। उपलब्ध दिन: ${docMatch.available_days.join(', ')}.`;
          }
        } else {
          reply = `👨‍⚕️ **${docMatch.name}** (${docMatch.specialization})\nQualification: ${docMatch.qualification}\nConsultation Fee: ₹${docMatch.consultation_fee}\n\n`;
          if (isAvail) {
            reply += `✅ Doctor is available on ${targetDay} (${docMatch.available_hours.start} - ${docMatch.available_hours.end}).`;
          } else {
            reply += `❌ Doctor is not scheduled on ${targetDay}. Available Days: ${docMatch.available_days.join(', ')}.`;
          }
        }

        return { success: true, intent: 'doctor_info', language: lang, replyText: reply, requiresHandoff: false };
      }

      // Check unconfigured specialty query (e.g. Cardiologist, ENT, Dentist)
      const specialtyKeywords = ['cardiologist', 'ent', 'dermatologist', 'eye doctor', 'dentist', 'skin doctor'];
      const foundSpecialty = specialtyKeywords.find(sk => input.includes(sk));
      if (foundSpecialty) {
        await FaqService.recordSuggestedFaq(hospitalId, userMessage, `${foundSpecialty} specialist availability query`);
        
        return {
          success: true,
          intent: 'unknown_specialist',
          language: lang,
          replyText: 'Is information ka record abhi available nahi hai. Aap hospital reception se confirm kar sakte hain.',
          requiresHandoff: false
        };
      }
    }

    // -------------------------------------------------------------
    // PRIORITY 2 — FAQ / KNOWLEDGE BASE SEARCH
    // -------------------------------------------------------------
    try {
      const stopWords = new Set(['hai', 'hain', 'kya', 'kab', 'kaun', 'kaise', 'kahan', 'aap', 'the', 'for', 'and', 'are', 'you', 'this', 'that', 'mein', 'liye', 'aate', 'milenge', 'hota', 'hoti', 'doctor', 'hospital']);
      const activeFaqs = await FaqService.listFaqs(hospitalId, { status: 'active' });
      const matchedFaq = activeFaqs.find(f => {
        const q = f.question.toLowerCase();
        const ans = f.answer.toLowerCase();
        const kwList = (f.keywords || '').toLowerCase().split(',').map(k => k.trim()).filter(k => k.length >= 3);

        if (q.includes(input) || input.includes(q)) return true;

        const inputWords = input.split(/\s+/).filter(w => w.length >= 3 && !stopWords.has(w));
        if (inputWords.length === 0) return false;

        const matchKeyword = kwList.some(kw => new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(input));
        const matchQuestionWord = inputWords.filter(w => q.includes(w) || ans.includes(w)).length >= 2;

        return matchKeyword || matchQuestionWord;
      });

      if (matchedFaq) {
        return {
          success: true,
          intent: 'faq_matched',
          language: lang,
          replyText: matchedFaq.answer,
          requiresHandoff: false
        };
      }
    } catch (e) {
      console.warn('[AIService] FAQ lookup error:', e.message);
    }

    // -------------------------------------------------------------
    // PRIORITY 3 — GENERAL AI WITH STRICT NO-HALLUCINATION GUARDRAIL
    // -------------------------------------------------------------
    let activeFaqsText = '';
    try {
      activeFaqsText = await FaqService.getActiveFaqsFormatted(hospitalId);
    } catch (e) {}

    const liveDocs = await DoctorService.listDoctors(hospitalId, { status: 'active' });
    const docsFormatted = liveDocs
      .map(
        (d) =>
          `- ${d.name} (${d.specialization}, Days: ${(d.available_days || []).join('/')}, Time: ${d.available_hours?.start || '09:00'}-${d.available_hours?.end || '20:00'}, Fee: Rs ${d.consultation_fee}${
            d.expertise_summary ? `, Expertise: ${d.expertise_summary}` : ''
          }${d.specialization_tags ? `, Symptoms/Tags: ${d.specialization_tags}` : ''}${
            d.services_offered ? `, Services: ${d.services_offered}` : ''
          })`
      )
      .join('\n');

    const langInstruction = lang === 'hi'
      ? 'Respond strictly in clear HINDI using Devenagari script.'
      : lang === 'en'
      ? 'Respond strictly in clear ENGLISH.'
      : 'Respond strictly in HINGLISH (Hindi using Roman script).';

    const systemPrompt = `You are the official WhatsApp AI Assistant for Vardan Hospital.
Current Timezone: Asia/Kolkata (Today is ${kolkataInfo.dayName}, Date: ${kolkataInfo.dateStr}).

AUTHORIZED HOSPITAL DATA:
Hospital Name: ${hospSummary.name}
Address: ${hospSummary.address}
Emergency Phone: ${hospSummary.emergencyPhone}
Hours: ${hospSummary.hospitalHours.description}
OPD: ${hospSummary.opdHours.generalOpd}
Facilities: ${hospSummary.facilities.join(', ')}

LIVE DOCTORS RECORD:
${docsFormatted}

OFFICIAL FAQS:
${activeFaqsText}

${langInstruction}

CRITICAL NO-HALLUCINATION & MEDICAL SAFETY RULE:
1. You MUST ONLY use the authorized hospital data provided above.
2. NEVER invent or guess doctor names, timings, fees, hospital hours, facilities, departments, or emergency numbers.
3. NEVER prescribe medicines or give a final medical diagnosis. Always recommend an in-person doctor consultation.
4. For emergency symptoms (chest pain, heavy bleeding, breathing difficulty, unconsciousness), immediately advise visiting Vardan Hospital Emergency Ward (24x7) or calling ${hospSummary.emergencyPhone}.
5. If user describes symptoms matching a doctor's Specialization, Tags, or Expertise above, warmly recommend the matching doctor with their OPD days/timings, available services, and invite them to reply "1" to book an appointment.
6. If the user asks for hospital-specific facts, doctor timings, or services that ARE NOT explicitly listed in the authorized data above, respond ONLY with exact text:
"Is information ka record abhi available nahi hai. Aap hospital reception se confirm kar sakte hain."`;

    let replyText = null;
    if (this.provider === 'openrouter') {
      replyText = (await this.callOpenRouter(userMessage, systemPrompt))
        || (await this.callGroq(userMessage, systemPrompt))
        || (await this.callGemini(userMessage, systemPrompt));
    } else if (this.provider === 'gemini') {
      replyText = (await this.callGemini(userMessage, systemPrompt))
        || (await this.callGroq(userMessage, systemPrompt))
        || (await this.callOpenRouter(userMessage, systemPrompt));
    } else {
      replyText = (await this.callGroq(userMessage, systemPrompt))
        || (await this.callGemini(userMessage, systemPrompt))
        || (await this.callOpenRouter(userMessage, systemPrompt));
    }

    if (!replyText) {
      const hasConfiguredAiKey =
        this.openrouterKeyPool.length > 0 ||
        this.groqKeyPool.length > 0 ||
        this.geminiKeyPool.length > 0;
      if (hasConfiguredAiKey && process.env.NODE_ENV !== 'test') {
        try {
          const AlertService = require('./AlertService');
          AlertService.notifyProblem({
            module: 'AI Assistant',
            location: 'AIService.js -> processDialogue',
            severity: 'ERROR',
            error: 'Configured AI providers failed or timed out; rule-based fallback reply sent.',
            details: { provider: this.provider, intent: intentResult.intent },
            hospitalId,
            allowQueue: true
          }).catch(() => {});
        } catch (e) {}
      }
      replyText = this.generateLowLiteracyReply(intentResult.intent, {}, lang);
    }


    if (replyText.includes('available nahi hai') || replyText.includes('confirm kar sakte hain')) {
      await FaqService.recordSuggestedFaq(hospitalId, userMessage);
    }

    return {
      success: true,
      intent: intentResult.intent,
      language: lang,
      replyText: replyText,
      requiresHandoff: intentResult.requiresHandoff
    };
  }

  detectLanguage(text = '') {
    const input = text.toLowerCase();
    const hindiRegex = /[\u0900-\u097F]/;
    if (hindiRegex.test(input)) return 'hi';

    const hinglishKeywords = ['naam', 'mera', 'dikhaana', 'h', 'dawa', 'kb', 'hai', 'mujhe', 'chahiye', 'karna', 'aap', 'se', 'milna', 'kahan', 'address', 'samay', 'timings', 'bukhar', 'khansi', 'dard', 'din'];
    if (hinglishKeywords.some(kw => input.includes(kw))) return 'hinglish';

    return 'en';
  }

  /**
   * Match patient symptoms (Hindi / Hinglish / English) against live DB doctors'
   * manual specialization_tags, expertise_summary, services_offered & specialization.
   * Never prescribes medicines or invents doctors.
   */
  async matchDoctorsBySymptom(hospitalId, userMessage = '', preferredLang = null) {
    const input = String(userMessage || '').trim().toLowerCase();
    if (!input || input.length < 3) return null;

    // Immediate medical emergency guardrail
    const emergencyKeywords = [
      'chest pain', 'sine me dard', 'heavy bleeding', 'khoon beh', 'khoon bah',
      'breathing difficulty', 'saans nahi', 'saans lene me', 'unconscious',
      'behoshi', 'behosh', 'heart attack', 'stroke', 'accident'
    ];
    if (emergencyKeywords.some((kw) => input.includes(kw))) {
      const hospSummary = HospitalInfoService.getHospitalSummary(hospitalId);
      return {
        success: true,
        intent: 'emergency_medical',
        language: preferredLang || 'hinglish',
        requiresHandoff: true,
        replyText: `⚠️ *VARDAN HOSPITAL 24x7 EMERGENCY ALERT*\n\nAapke lakshan gambhir ho sakte hain — kripya der na karein aur turant *Vardan Hospital Emergency Ward* pahunchein ya turant helpline par call karein:\n\n📍 ${hospSummary.address}\n📞 Emergency Helpline: *${hospSummary.emergencyPhone}*`
      };
    }

    const liveDocs = await DoctorService.listDoctors(hospitalId, { status: 'active' });
    if (!liveDocs || liveDocs.length === 0) return null;

    const cleanWords = input
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !['hai', 'hain', 'mujhe', 'mere', 'mein', 'se', 'aur', 'kya', 'ka', 'ke', 'ki', 'ko', 'for', 'the', 'and', 'with', 'days', 'din'].includes(w));

    let bestDoc = null;
    let bestScore = 0;
    let matchedReasons = [];

    for (const doc of liveDocs) {
      let score = 0;
      const hits = [];
      const tags = String(doc.specialization_tags || '')
        .toLowerCase()
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const summary = String(doc.expertise_summary || '').toLowerCase();
      const services = String(doc.services_offered || '').toLowerCase();
      const spec = String(doc.specialization || '').toLowerCase();

      for (const tag of tags) {
        if (tag.length >= 2 && input.includes(tag)) {
          score += 12;
          hits.push(tag);
        }
      }

      for (const word of cleanWords) {
        if (word.length < 3) continue;
        if (tags.some((t) => t.split(/\s+/).includes(word))) {
          score += 6;
          if (!hits.includes(word)) hits.push(word);
        }
        if (summary.includes(word)) {
          score += 4;
          if (!hits.includes(word)) hits.push(word);
        }
        if (services.includes(word)) {
          score += 3;
        }
        if (spec.includes(word)) {
          score += 3;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestDoc = doc;
        matchedReasons = hits;
      }
    }

    if (!bestDoc || bestScore < 4) return null;

    const lang = preferredLang || this.detectLanguage(userMessage);
    const daysText = Array.isArray(bestDoc.available_days) && bestDoc.available_days.length > 0
      ? bestDoc.available_days.join(', ')
      : 'Monday to Saturday';
    const timingText = bestDoc.available_hours
      ? `${bestDoc.available_hours.start || '09:00'} - ${bestDoc.available_hours.end || '20:00'}`
      : '09:00 - 20:00';
    const servicesText = bestDoc.services_offered
      ? bestDoc.services_offered
      : 'OPD Consultation aur Doctor Checkup';

    let replyText = '';
    if (lang === 'en') {
      replyText = `🩺 *Recommended Specialist at Vardan Hospital Bahraich*\n\nBased on your symptoms, we recommend consulting:\n👨‍⚕️ *${bestDoc.name}* — ${bestDoc.specialization}${bestDoc.expertise_summary ? `\n📋 Expertise: ${bestDoc.expertise_summary}` : ''}\n📅 *Available:* ${daysText} (${timingText}) | Fee: ₹${bestDoc.consultation_fee}\n🔬 *Services / Checkups:* ${servicesText}\n\n📅 Reply *1* to book your OPD appointment right away.\n*(Note: Only a consulting doctor can prescribe medicines after checkup.)*`;
    } else if (lang === 'hi') {
      replyText = `🩺 *वर्दान अस्पताल बहराइच — विशेषज्ञ सलाह*\n\nआपके लक्षणों के आधार पर आप इन डॉक्टर से परामर्श ले सकते हैं:\n👨‍⚕️ *${bestDoc.name}* (${bestDoc.specialization})${bestDoc.expertise_summary ? `\n📋 विशेषज्ञता: ${bestDoc.expertise_summary}` : ''}\n📅 *उपलब्धता:* ${daysText} | समय: ${timingText} | फीस: ₹${bestDoc.consultation_fee}\n🔬 *उपलब्ध जांच / सेवाएं:* ${servicesText}\n\n📅 अपॉइंटमेंट बुक करने के लिए *1* रिप्लाई करें।\n*(नोट: बिना जांच किसी दवा की सलाह नहीं दी जाती, कृपया डॉक्टर से मिलें।)*`;
    } else {
      replyText = `Namaste ji! Aapki samasya ke liye **Vardan Hospital, Bahraich** mein best doctor:\n\n👨‍⚕️ *${bestDoc.name}* (${bestDoc.specialization})${bestDoc.expertise_summary ? `\n📋 *Visheshagya:* ${bestDoc.expertise_summary}` : ''}\n📅 *OPD Days & Timing:* ${daysText} (${timingText}) | Fee: ₹${bestDoc.consultation_fee}\n🔬 *Available Checkups / Services:* ${servicesText}\n\n📅 Seedha appointment book karne ke liye *1* ya *book* reply karein.\n*(Note: Hum online dawa prescribe nahi karte — sahi checkup aur ilaj ke liye doctor se OPD mein milein.)*`;
    }

    return {
      success: true,
      intent: 'symptom_recommendation',
      language: lang,
      recommendedDoctor: bestDoc,
      matchedSymptoms: matchedReasons,
      replyText,
      requiresHandoff: false
    };
  }

  detectIntent(text = '') {
    const input = text.toLowerCase();

    const emergencyKeywords = ['chest pain', 'heavy bleeding', 'breathing difficulty', 'saans lene me dikkat', 'blood loss', 'heart attack', 'unconscious', 'emergency', 'saans nahi aari', 'sine me dard', 'accidents', 'behoshi', 'khoon bahna', 'emergency 24x7'];
    if (emergencyKeywords.some(kw => input.includes(kw))) {
      return { intent: 'emergency_medical', confidence: 0.99, requiresHandoff: true };
    }

    const handoffKeywords = ['staff', 'human', 'baat karni hai', 'receptionist', 'manager', 'shikayat', 'agent'];
    if (handoffKeywords.some(kw => input.includes(kw))) {
      return { intent: 'human_staff_request', confidence: 0.95, requiresHandoff: true };
    }

    const symptomKeywords = ['fever', 'bukhar', 'khansi', 'cough', 'cold', 'jukham', 'dard', 'pain', 'sugar', 'bp', 'infection', 'pet', 'headache', 'sir dard', 'chakkar', 'ulti', 'vomit', 'khujli', 'rash', 'kidney', 'stone', 'pathri', 'haddi', 'joint', 'ghutne', 'urine', 'bimari', 'takleef', 'problem', 'symptom'];
    if (symptomKeywords.some(kw => input.includes(kw))) {
      return { intent: 'symptom_triage', confidence: 0.91, requiresHandoff: false };
    }

    if (input.includes('address') || input.includes('kahan') || input.includes('location') || input.includes('rto') || input.includes('rasta')) {
      return { intent: 'hospital_location', confidence: 0.92, requiresHandoff: false };
    }

    if (input.includes('doctor') || input.includes('kab') || input.includes('timings') || input.includes('fee') || input.includes('neurologist') || input.includes('physician')) {
      return { intent: 'doctor_info', confidence: 0.90, requiresHandoff: false };
    }

    if (input.includes('appointment') || input.includes('book') || input.includes('dikhaana') || input.includes('milna') || input.includes('slot')) {
      return { intent: 'appointment_booking', confidence: 0.92, requiresHandoff: false };
    }

    return { intent: 'general_inquiry', confidence: 0.70, requiresHandoff: false };
  }

  extractPatientData(text = '') {
    const input = text.trim();
    let name = null;
    let age = null;
    let gender = null;
    let phone = null;

    // 1. Phone Number Extraction (10-digit Indian Mobile)
    const phoneMatch = input.match(/(?:\+91|91)?\s*([6-9]\d{9})/);
    if (phoneMatch) {
      phone = '91' + phoneMatch[1];
    }

    // 2. Gender Extraction
    const cleanedForGender = input.replace(/\bfemale\b/gi, '');
    if (/\b(?:female|aurat|mahila|woman|girl|lady|f)\b/i.test(input) && !/\b(?:male|aadmi|man|boy|purush)\b/i.test(cleanedForGender)) {
      gender = 'Female';
    } else if (/\b(?:male|aadmi|man|boy|purush|m)\b/i.test(input)) {
      gender = 'Male';
    }

    // 3. Age Extraction
    const ageMatch = input.match(/(?:age|umar|saal|years|yr|yrs)\s*[:=]?\s*(\d{1,3})|\b(\d{1,2})\s*(?:saal|years|yr|yrs)/i);
    if (ageMatch) {
      age = parseInt(ageMatch[1] || ageMatch[2], 10);
    } else {
      const sansPhone = input.replace(/(?:\+91|91)?\s*[6-9]\d{9}/g, '').replace(/\d{4}-\d{2}-\d{2}/g, '');
      const numMatches = sansPhone.match(/\b([1-9]\d?)\b/g);
      if (numMatches) {
        for (const n of numMatches) {
          const val = parseInt(n, 10);
          if (val >= 1 && val <= 100) {
            age = val;
            break;
          }
        }
      }
    }

    // 4. Name Extraction

    // Pattern 1: Labeled format (e.g. "naam Aditya", "name: Nitin", "naam: Amit Srivastava")
    const labeledNameMatch = input.match(/(?:naam|name|patient name|patient)\s*[:=\-]?\s*([A-Za-z\s]+?)(?=\r?\n|\b(?:mobile|phone|number|age|umar|gender|sex|male|female|hai|is|hu|hoon|\d+)\b|$)/i);
    if (labeledNameMatch && labeledNameMatch[1].trim().length >= 2) {
      let candidate = labeledNameMatch[1].trim();
      candidate = candidate.replace(/\b(?:mobile|phone|number|age|umar|gender|sex|male|female|hai|is|hu|hoon)\b/gi, '').trim();
      if (candidate.length >= 2) {
        name = candidate;
      }
    }

    // Pattern 2: Multi-line inputs (e.g., "aditya\n8470901434\n15\nmale")
    if (!name && input.includes('\n')) {
      const lines = input.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        const lineClean = line.replace(/(?:naam|name)\s*[:=]?\s*/gi, '').trim();
        if (/^[A-Za-z\s]{2,40}$/.test(lineClean) && !/^(male|female|boy|girl|man|woman|purush|mahila)$/i.test(lineClean)) {
          name = lineClean;
          break;
        }
      }
    }

    // Pattern 3: Single-line space/comma separated (e.g. "Amit srivastava 9451183429 25 male", "Nitin Singh, 9876543210, 25 saal, Male")
    if (!name) {
      let residual = input
        .replace(/(?:\+91|91)?\s*[6-9]\d{9}/g, '')
        .replace(/(?:age|umar|saal|years|yr|yrs)\s*[:=]?\s*\d{1,3}/gi, '')
        .replace(/\b(?:male|female|purush|mahila|aadmi|aurat|man|woman|boy|girl|saal|years|yr|yrs)\b/gi, '')
        .replace(/\b(?:naam|name|mera|hai|is|number|phone|mobile|patient|gender|sex|age|umar)\b/gi, '')
        .replace(/[0-9]/g, '')
        .replace(/[^A-Za-z\s]/g, ' ')
        .trim();

      residual = residual.replace(/\s+/g, ' ').trim();
      if (residual.length >= 2 && !/^(male|female|purush|mahila)$/i.test(residual)) {
        name = residual;
      }
    }

    return {
      name,
      phone,
      age,
      gender,
      extracted: {
        name: name || 'Unknown Patient',
        phone: phone || '',
        age: age || null,
        gender: gender ? gender.toLowerCase() : 'male'
      },
      rawExtracted: { name, phone, age, gender },
      isComplete: Boolean(name && age && gender)
    };
  }

  async callGroq(userMessage, systemPrompt) {
    if (this.groqKeyPool.length === 0) return null;

    for (let attempt = 0; attempt < Math.min(this.groqKeyPool.length, 3); attempt++) {
      const apiKey = this.getGroqApiKey();
      if (!apiKey) continue;

      try {
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: this.groqModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userMessage }
            ],
            temperature: 0.2,
            max_tokens: 450
          },
          {
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 10000
          }
        );

        const content = res.data?.choices?.[0]?.message?.content;
        if (content && content.trim()) {
          return content.trim();
        }
      } catch (err) {
        console.warn('[AIService.callGroq Warning]', err.response?.status || err.message);
      }
    }
    return null;
  }

  async transcribeAudioBuffer(audioBuffer, mimeType = 'audio/ogg') {
    if (!audioBuffer || audioBuffer.length === 0) return null;

    const rawMime = String(mimeType || 'audio/ogg').toLowerCase();
    const baseMime = rawMime.split(';')[0].trim() || 'audio/ogg';

    const ext = baseMime.includes('mp4') || baseMime.includes('m4a')
      ? 'm4a'
      : baseMime.includes('mpeg') || baseMime.includes('mp3')
      ? 'mp3'
      : baseMime.includes('wav')
      ? 'wav'
      : baseMime.includes('webm')
      ? 'webm'
      : 'ogg';

    // 1. Primary: Groq Whisper Large-v3 (supports long 30s-120s voice notes with 30s timeout)
    const groqAttempts = Math.min(this.groqKeyPool.length, 6);
    for (let attempt = 0; attempt < groqAttempts; attempt++) {
      const apiKey = this.getGroqApiKey();
      if (!apiKey) continue;

      try {
        const form = new FormData();
        const blob = new Blob([audioBuffer], { type: baseMime });
        form.append('file', blob, `voice_note.${ext}`);
        form.append('model', this.groqWhisperModel);
        form.append('temperature', '0');

        const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${apiKey}` },
          body: form,
          signal: AbortSignal.timeout(30000)
        });

        if (response.ok) {
          const data = await response.json();
          if (data && data.text && data.text.trim()) {
            return data.text.trim();
          }
        } else {
          const errTxt = await response.text().catch(() => '');
          console.warn(`[AIService.transcribeAudioBuffer Groq HTTP ${response.status}]`, errTxt.slice(0, 150));
        }
      } catch (err) {
        console.warn('[AIService.transcribeAudioBuffer Groq Error]', err.message);
      }
    }

    // 2. Fallback: Gemini Native Multimodal Audio Transcription (when Groq keys unavailable or failed)
    const geminiAttempts = Math.min(this.geminiKeyPool.length, 4);
    if (geminiAttempts > 0) {
      const audioBase64 = Buffer.isBuffer(audioBuffer)
        ? audioBuffer.toString('base64')
        : Buffer.from(audioBuffer).toString('base64');
      const geminiMime = baseMime === 'application/ogg' ? 'audio/ogg' : baseMime;

      for (let attempt = 0; attempt < geminiAttempts; attempt++) {
        const apiKey = this.getGeminiApiKey();
        if (!apiKey) continue;

        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
          const res = await axios.post(
            url,
            {
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: 'Transcribe this hospital patient voice message accurately word-for-word in its spoken language (Hindi, Hinglish, or English). Output ONLY the plain transcript text, with no quotes or explanation.'
                    },
                    {
                      inline_data: {
                        mime_type: geminiMime,
                        data: audioBase64
                      }
                    }
                  ]
                }
              ],
              generationConfig: { temperature: 0.1, maxOutputTokens: 400 }
            },
            { headers: { 'Content-Type': 'application/json' }, timeout: 25000 }
          );
          const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text && text.trim()) {
            return text.trim();
          }
        } catch (err) {
          console.warn('[AIService.transcribeAudioBuffer Gemini Warning]', err.response?.status || err.message);
        }
      }
    }

    return null;
  }

  async analyzeImageBuffer(imageBuffer, mimeType = 'image/jpeg', caption = '') {
    if (!imageBuffer) return null;
    const base64Data = Buffer.isBuffer(imageBuffer)
      ? imageBuffer.toString('base64')
      : Buffer.from(imageBuffer).toString('base64');
    const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

    const visionPrompt = `You are Vardan Hospital Bahraich WhatsApp Assistant.
Read this patient-sent image (prescription, lab report, OPD slip, or symptom photo).
${caption ? `Patient caption: "${caption}"` : ''}
Summarize clearly in concise Hinglish (Roman Hindi):
- If it's a prescription/report: state patient name (if visible), test/medicine notes, and remind them not to self-medicate and confirm with Vardan Hospital doctor.
- Never invent unreadable text or doctor names.
- Offer option to book an OPD appointment or talk to reception (+91 83181 41915).`;

    if (this.groqKeyPool.length > 0) {
      for (let attempt = 0; attempt < Math.min(this.groqKeyPool.length, 3); attempt++) {
        const apiKey = this.getGroqApiKey();
        if (!apiKey) continue;

        try {
          const res = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
              model: this.groqVisionModel,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: visionPrompt },
                    { type: 'image_url', image_url: { url: `data:${safeMime};base64,${base64Data}` } }
                  ]
                }
              ],
              temperature: 0.2,
              max_tokens: 450
            },
            {
              headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
              },
              timeout: 12000
            }
          );

          const text = res.data?.choices?.[0]?.message?.content;
          if (text && text.trim()) return text.trim();
        } catch (err) {
          // Fallback to next key or Gemini
        }
      }
    }

    if (this.geminiKeyPool.length > 0) {
      const apiKey = this.getGeminiApiKey();
      if (apiKey) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
          const res = await axios.post(
            url,
            {
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: visionPrompt },
                    { inline_data: { mime_type: safeMime, data: base64Data } }
                  ]
                }
              ]
            },
            { headers: { 'Content-Type': 'application/json' }, timeout: 12000 }
          );
          const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text && text.trim()) return text.trim();
        } catch (err) {}
      }
    }

    return null;
  }

  /**
   * Extract structured Prescription OCR (medicines, dosage, course duration, follow-up days) from a photo or caption
   */
  async extractPrescriptionFromImage(imageBufferOrBase64 = null, mimeType = 'image/jpeg', caption = '') {
    const base64Data = imageBufferOrBase64
      ? (Buffer.isBuffer(imageBufferOrBase64)
          ? imageBufferOrBase64.toString('base64')
          : String(imageBufferOrBase64).replace(/^data:image\/\w+;base64,/, ''))
      : null;
    const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

    const ocrPrompt = `You are a clinical OCR parser for Vardan Hospital Bahraich.
Extract ONLY readable information from this medical prescription image${caption ? ` and note: "${caption}"` : ''}.
Respond ONLY with valid JSON matching this schema (no markdown fences):
{
  "patientName": "",
  "diagnosis": "",
  "medicines": [
    { "name": "", "dosage": "", "frequency": "", "durationDays": 5, "instructions": "" }
  ],
  "labTests": "",
  "advice": "",
  "followupDays": 7,
  "summary": ""
}`;

    let rawJsonText = null;
    if (base64Data && this.groqKeyPool.length > 0) {
      for (let attempt = 0; attempt < Math.min(this.groqKeyPool.length, 3); attempt++) {
        const apiKey = this.getGroqApiKey();
        if (!apiKey) continue;
        try {
          const res = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
              model: this.groqVisionModel,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: ocrPrompt },
                    { type: 'image_url', image_url: { url: `data:${safeMime};base64,${base64Data}` } }
                  ]
                }
              ],
              temperature: 0.1,
              max_tokens: 700
            },
            {
              headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
              timeout: 14000
            }
          );
          rawJsonText = res.data?.choices?.[0]?.message?.content;
          if (rawJsonText) break;
        } catch (err) {}
      }
    }

    if (!rawJsonText && base64Data && this.geminiKeyPool.length > 0) {
      const apiKey = this.getGeminiApiKey();
      if (apiKey) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
          const res = await axios.post(
            url,
            {
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: ocrPrompt },
                    { inline_data: { mime_type: safeMime, data: base64Data } }
                  ]
                }
              ]
            },
            { headers: { 'Content-Type': 'application/json' }, timeout: 14000 }
          );
          rawJsonText = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        } catch (err) {}
      }
    }

    if (rawJsonText) {
      try {
        const cleaned = rawJsonText.replace(/```json|```/gi, '').trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
        const medicines = Array.isArray(parsed.medicines)
          ? parsed.medicines
              .filter((m) => m && m.name)
              .map((m) => ({
                name: String(m.name).trim(),
                dosage: String(m.dosage || '1 tab').trim(),
                frequency: String(m.frequency || '1-0-1').trim(),
                durationDays: Math.max(1, parseInt(m.durationDays || 5, 10) || 5),
                instructions: String(m.instructions || 'After food').trim()
              }))
          : [];
        const maxMedDays = medicines.reduce((mx, m) => Math.max(mx, m.durationDays), 0);
        const followupDays = parseInt(parsed.followupDays || maxMedDays || 7, 10) || 7;
        return {
          success: true,
          ocrProvider: 'ai_vision',
          patientName: parsed.patientName || '',
          diagnosis: parsed.diagnosis || '',
          medicines,
          labTests: parsed.labTests || '',
          advice: parsed.advice || '',
          followupDays,
          summary: parsed.summary || `Extracted ${medicines.length} medicine(s); follow-up recommended in ${followupDays} day(s).`
        };
      } catch (parseErr) {}
    }

    // Deterministic fallback parser from caption/notes when AI Vision API key is unavailable
    const text = String(caption || '').trim();
    const daysMatch = text.match(/(\d{1,2})\s*(?:days?|din|d)\b/i);
    const followupDays = daysMatch ? Math.max(1, parseInt(daysMatch[1], 10)) : 5;
    const medTokens = text
      ? text
          .split(/[,;\n]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2)
          .slice(0, 8)
      : [];
    const medicines = medTokens.map((line) => ({
      name: line.replace(/\s*\d{1,2}\s*(?:days?|din)\b/gi, '').trim() || line,
      dosage: '1 tab',
      frequency: '1-0-1',
      durationDays: followupDays,
      instructions: 'As prescribed'
    }));

    return {
      success: true,
      ocrProvider: 'fallback_parser',
      patientName: '',
      diagnosis: '',
      medicines,
      labTests: '',
      advice: 'Follow doctor instructions and complete full course.',
      followupDays,
      summary:
        medicines.length > 0
          ? `Parsed ${medicines.length} medicine item(s) with ${followupDays}-day follow-up.`
          : 'Prescription image uploaded. Review medicines and confirm follow-up duration.'
    };
  }

  async callGemini(userMessage, systemPrompt) {
    if (this.geminiKeyPool.length === 0) return null;

    for (let attempt = 0; attempt < Math.min(this.geminiKeyPool.length, 3); attempt++) {
      const apiKey = this.getGeminiApiKey();
      if (!apiKey) continue;

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
        const res = await axios.post(
          url,
          {
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\nPatient Query: ${userMessage}` }]
              }
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 500
            }
          },
          {
            headers: { 'Content-Type': 'application/json' },
            timeout: 11000
          }
        );

        const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && text.trim()) {
          return text.trim();
        }
      } catch (err) {
        console.warn('[AIService.callGemini Warning]', err.response?.status || err.message);
      }
    }
    return null;
  }

  async callOpenRouter(userMessage, systemPrompt) {
    if (this.openrouterKeyPool.length === 0) return null;

    // Use fast, verified, high-performance models
    const modelsToTry = [
      'openai/gpt-4o-mini',       // Lightning-fast (<1s response)
      'google/gemini-2.5-flash'   // Quality fallback (~1.5s)
    ];

    for (let attempt = 0; attempt < Math.min(this.openrouterKeyPool.length, 3); attempt++) {
      const apiKey = this.getOpenRouterApiKey();
      if (!apiKey) continue;

      for (const model of modelsToTry) {
        try {
          const res = await axios.post(
            'https://openrouter.ai/api/v1/chat/completions',
            {
              model,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userMessage }
              ],
              temperature: 0.2,
              max_tokens: 300
            },
            {
              headers: {
                'Authorization': `Bearer ${apiKey}`,
                'HTTP-Referer': 'https://vardanbahraich.onrender.com',
                'X-Title': 'Vardan Hospital WhatsApp',
                'Content-Type': 'application/json'
              },
              timeout: 7000
            }
          );

          const content = res.data?.choices?.[0]?.message?.content;
          if (content && content.trim()) {
            return content.trim();
          }
        } catch (err) {
          console.warn('[AIService.callOpenRouter Warning]', err.response?.status || err.message);
        }
      }
    }
    return null;
  }


  generateLowLiteracyReply(intent, state = {}, userLanguage = 'hinglish') {
    if (intent === 'emergency_medical') {
      return `VARDAN HOSPITAL EMERGENCY (24x7)\n\nKripya turant hospital emergency room mein pahuche:\nRTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich (Pin: 271801)\nEmergency Line: +91 83181 41915\n\nHospital Medical Staff ko soochit kar diya gaya hai.`;
    }

    if (intent === 'hospital_location') {
      return `VARDAN HOSPITAL BAHRAICH\n\nPata: RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich (Pin: 271801).\n\nSamay: 24 Ghante Khula (24x7 Emergency Services).\nSuvidhaen: General Medicine, In-house Pathology Lab, Digital X-Ray, Wheelchair Accessible Parking.`;
    }

    return `Is information ka record abhi available nahi hai. Aap hospital reception se confirm kar sakte hain.`;
  }
}

module.exports = new AIService();
