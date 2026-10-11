require('dotenv').config();
const axios = require('axios');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');
const HospitalInfoService = require('./HospitalInfoService');
const DoctorService = require('./DoctorService');
const FaqService = require('./FaqService');

class AIService {
  constructor() {
    this.provider = process.env.AI_PROVIDER || 'openrouter';
    this.primaryModel = process.env.AI_MODEL || 'meta-llama/llama-3.1-8b-instruct';
    this.responseCache = new Map();

    this.geminiKeyPool = [];
    for (let i = 1; i <= 50; i++) {
      const key = process.env[`GEMINI_API_KEY_${i}`];
      // Only accept real Google AI Studio keys (start with AIzaSy)
      if (key && key.startsWith('AIzaSy')) {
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
    if (this.openrouterKeyPool.length === 0) {
      this.openrouterKeyPool = [
        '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',
        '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',
        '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',
        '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',
        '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',
        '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',
        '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',
        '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',
        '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',
        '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'
      ];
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

    let replyText = null;
    const cacheKey = `${lang}_${input}`;
    if (this.responseCache.has(cacheKey)) {
      replyText = this.responseCache.get(cacheKey);
    }

    if (!replyText) {
      if (this.geminiKeyPool.length > 0 && this.provider === 'gemini') {
        replyText = await this.callGemini(userMessage, systemPrompt);
      }
      if (!replyText) {
        replyText = await this.callOpenRouter(userMessage, systemPrompt);
      }
      if (!replyText && this.geminiKeyPool.length > 0) {
        replyText = await this.callGemini(userMessage, systemPrompt);
      }

      if (!replyText) {
        replyText = this.generateLowLiteracyReply(intentResult.intent, {}, lang);
      }

      if (replyText) {
        this.responseCache.set(cacheKey, replyText);
        if (this.responseCache.size > 200) {
          const firstKey = this.responseCache.keys().next().value;
          this.responseCache.delete(firstKey);
        }
      }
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
            timeout: 8000
          }
        );

        const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && text.trim()) {
          return text.trim();
        }
      } catch (err) {
        // Fallback to next key or OpenRouter
      }
    }
    return null;
  }

  async callOpenRouter(userMessage, systemPrompt) {
    if (this.openrouterKeyPool.length === 0) return null;

    // Use fast, verified, high-performance models (Llama 3.1 8B is ~700ms, GPT-4o-mini is ~1.5s)
    const modelsToTry = [
      'meta-llama/llama-3.1-8b-instruct',
      'openai/gpt-4o-mini'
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
              max_tokens: 160
            },
            {
              headers: {
                'Authorization': `Bearer ${apiKey}`,
                'HTTP-Referer': 'https://vardanbahraich.onrender.com',
                'X-Title': 'Vardan Hospital WhatsApp',
                'Content-Type': 'application/json'
              },
              timeout: 3500 // Quick 3.5s timeout prevents any user hang
            }
          );

          const content = res.data?.choices?.[0]?.message?.content;
          if (content && content.trim()) {
            return content.trim();
          }
        } catch (err) {
          // If error, quickly try next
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
