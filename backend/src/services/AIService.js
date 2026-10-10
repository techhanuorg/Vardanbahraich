require('dotenv').config();
const axios = require('axios');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const HospitalInfoService = require('./HospitalInfoService');
const DoctorService = require('./DoctorService');
const FaqService = require('./FaqService');

class AIService {
  constructor() {
    this.provider = process.env.AI_PROVIDER || 'gemini';
    this.primaryModel = process.env.AI_MODEL || 'gemini-2.5-flash';

    this.geminiKeyPool = [];
    for (let i = 1; i <= 50; i++) {
      const key = process.env[`GEMINI_API_KEY_${i}`];
      if (key && !key.startsWith('your_')) {
        this.geminiKeyPool.push(key);
      }
    }
    this.currentGeminiKeyIndex = 0;

    this.openrouterKeyPool = [];
    for (let i = 1; i <= 50; i++) {
      const key = process.env[`OPENROUTER_API_KEY_${i}`];
      if (key && !key.startsWith('your_')) {
        this.openrouterKeyPool.push(key);
      }
    }
    this.currentOpenrouterKeyIndex = 0;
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

  async callGemini(userMessage, systemPrompt) {
    const key = this.getGeminiApiKey();
    if (!key) return null;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`;
      const payload = {
        contents: [
          { role: 'user', parts: [{ text: `${systemPrompt}\n\nPatient message: ${userMessage}` }] }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 350
        }
      };
      const res = await axios.post(url, payload, { timeout: 8000 });
      const candidate = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return candidate ? candidate.trim() : null;
    } catch (e) {
      console.warn('[AIService Gemini Warning]', e.response?.data?.error?.message || e.message);
      return null;
    }
  }

  async callOpenRouter(userMessage, systemPrompt) {
    const key = this.getOpenRouterApiKey();
    if (!key) return null;
    try {
      const res = await axios.post(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          model: 'meta-llama/llama-3.3-70b-instruct:free',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage }
          ],
          max_tokens: 350,
          temperature: 0.2
        },
        {
          headers: {
            'Authorization': `Bearer ${key}`,
            'HTTP-Referer': 'https://vardanhospital.com',
            'X-Title': 'Vardan Hospital Bahraich'
          },
          timeout: 10000
        }
      );
      const text = res.data?.choices?.[0]?.message?.content;
      return text ? text.trim() : null;
    } catch (e) {
      console.warn('[AIService OpenRouter Warning]', e.response?.data?.error?.message || e.message);
      return null;
    }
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

    // 1B. Doctor Query & Schedule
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
        const isToday = input.includes('aaj') || (!input.includes('kal') && !input.includes('sunday') && !input.includes('monday') && !input.includes('tuesday') && !input.includes('wednesday') && !input.includes('thursday') && !input.includes('friday') && !input.includes('saturday'));
        const targetDay = isToday ? kolkataInfo.dayName : (input.includes('kal') ? HospitalInfoService.getDayNameForDate(new Date(kolkataInfo.timestamp.getTime() + 86400000).toISOString().split('T')[0]) : kolkataInfo.dayName);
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
      const activeFaqs = await FaqService.listFaqs(hospitalId, { status: 'active' });
      const matchedFaq = activeFaqs.find(f => {
        const q = f.question.toLowerCase();
        const ans = f.answer.toLowerCase();
        const kwList = (f.keywords || '').toLowerCase().split(',').map(k => k.trim()).filter(Boolean);
        
        if (q.includes(input) || input.includes(q)) return true;
        
        const inputWords = input.split(/\s+/).filter(w => w.length >= 3);
        const matchKeyword = kwList.some(kw => input.includes(kw));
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
    const docsFormatted = liveDocs.map(d => `- ${d.name} (${d.specialization}, Days: ${d.available_days.join('/')}, Time: ${d.available_hours.start}-${d.available_hours.end}, Fee: Rs ${d.consultation_fee})`).join('\n');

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

CRITICAL NO-HALLUCINATION RULE:
1. You MUST ONLY use the authorized hospital data provided above.
2. NEVER invent or guess doctor names, timings, fees, hospital hours, facilities, departments, or emergency numbers.
3. If the user asks for hospital-specific facts, doctor timings, or services that ARE NOT explicitly listed in the authorized data above, you MUST respond ONLY with exact text:
"Is information ka record abhi available nahi hai. Aap hospital reception se confirm kar sakte hain."
4. Do NOT make up any hospital information.`;

    let replyText = await this.callGemini(userMessage, systemPrompt);

    if (!replyText) {
      replyText = await this.callOpenRouter(userMessage, systemPrompt);
    }

    if (!replyText) {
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

    const hinglishKeywords = ['naam', 'mera', 'dikhaana', 'h', 'dawa', 'kb', 'hai', 'mujhe', 'chahiye', 'karna', 'aap', 'se', 'milna', 'kahan', 'address', 'samay', 'timings'];
    if (hinglishKeywords.some(kw => input.includes(kw))) return 'hinglish';

    return 'en';
  }

  detectIntent(text = '') {
    const input = text.toLowerCase();

    const emergencyKeywords = ['chest pain', 'blood loss', 'heart attack', 'unconscious', 'emergency', 'saans nahi aari', 'sine me dard', 'accidents', 'behoshi', 'emergency 24x7'];
    if (emergencyKeywords.some(kw => input.includes(kw))) {
      return { intent: 'emergency_medical', confidence: 0.99, requiresHandoff: true };
    }

    const handoffKeywords = ['staff', 'human', 'baat karni hai', 'receptionist', 'manager', 'shikayat', 'agent'];
    if (handoffKeywords.some(kw => input.includes(kw))) {
      return { intent: 'human_staff_request', confidence: 0.95, requiresHandoff: true };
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

  generateLowLiteracyReply(intent, state = {}, userLanguage = 'hinglish') {
    if (intent === 'emergency_medical') {
      return `VARDAN HOSPITAL EMERGENCY (24x7)\n\nKripya turant hospital emergency room mein pahuche:\nRTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich (Pin: 271801)\nEmergency Line: +91 98123 45678\n\nHospital Medical Staff ko soochit kar diya gaya hai.`;
    }

    if (intent === 'hospital_location') {
      return `VARDAN HOSPITAL BAHRAICH\n\nPata: RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich (Pin: 271801).\n\nSamay: 24 Ghante Khula (24x7 Emergency Services).\nSuvidhaen: General Medicine, 24x7 In-house Pathology & Digital X-Ray, Wheelchair Accessible Parking.`;
    }

    return `Is information ka record abhi available nahi hai. Aap hospital reception se confirm kar sakte hain.`;
  }
}

module.exports = new AIService();
