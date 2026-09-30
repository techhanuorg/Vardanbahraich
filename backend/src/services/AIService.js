require('dotenv').config();
const axios = require('axios');
const { normalizePhoneNumber } = require('../utils/phoneNormalizer');

class AIService {
  constructor() {
    this.provider = process.env.AI_PROVIDER || 'gemini';
    this.primaryModel = process.env.AI_MODEL || 'gemini-2.5-flash';

    // 15 Gemini API Keys Pool with automatic rotation & failover
    this.geminiKeyPool = [];
    for (let i = 1; i <= 15; i++) {
      const key = process.env[`GEMINI_API_KEY_${i}`];
      if (key && !key.startsWith('your_')) {
        this.geminiKeyPool.push(key);
      }
    }
    this.currentGeminiKeyIndex = 0;

    // OpenRouter Fallback Pool
    this.openrouterKeyPool = [];
    for (let i = 1; i <= 10; i++) {
      const key = process.env[`OPENROUTER_API_KEY_${i}`];
      if (key && !key.startsWith('your_')) {
        this.openrouterKeyPool.push(key);
      }
    }
    this.currentOpenrouterKeyIndex = 0;
  }

  /**
   * Get Active Gemini API Key with Round-Robin Rotation across all 15 Gemini Keys
   */
  getGeminiApiKey() {
    if (this.geminiKeyPool.length === 0) return null;
    const key = this.geminiKeyPool[this.currentGeminiKeyIndex];
    this.currentGeminiKeyIndex = (this.currentGeminiKeyIndex + 1) % this.geminiKeyPool.length;
    return key;
  }

  /**
   * Get Active OpenRouter API Key with Round-Robin Rotation
   */
  getOpenRouterApiKey() {
    if (this.openrouterKeyPool.length === 0) return process.env.AI_API_KEY || null;
    const key = this.openrouterKeyPool[this.currentOpenrouterKeyIndex];
    this.currentOpenrouterKeyIndex = (this.currentOpenrouterKeyIndex + 1) % this.openrouterKeyPool.length;
    return key;
  }

  /**
   * Main Process Dialogue for WhatsApp Inbound Messages
   */
  async processDialogue(hospitalId, senderPhone, userMessage = '') {
    const lang = this.detectLanguage(userMessage);
    const intentResult = this.detectIntent(userMessage);

    let activeFaqsText = '';
    try {
      const FaqService = require('./FaqService');
      activeFaqsText = await FaqService.getActiveFaqsFormatted(hospitalId);
    } catch (e) {
      console.warn('[AIService] Could not fetch dynamic FAQs:', e.message);
    }

    const systemPrompt = `You are the official WhatsApp AI Assistant for Vardan Hospital located at RTO Office Road, next to Adnan Complex, Nazir Pura, Bahraich, Uttar Pradesh (Pin: 271801).
Vardan Hospital operates 24 Hours, 7 Days a week (24x7 Emergency Services).
Specialities: General Medicine, General Physician clinic, and visiting super-specialists (senior neurologists) for dedicated consultation camps.
Facilities: In-house Chemist / Pharmacy shop, Wheelchair-accessible parking lot, and sterilized medical equipment.
Doctors:
- Dr. Amit Sharma (General Physician & General Medicine, Mon-Sat 09:00 AM - 08:00 PM, Fee: Rs 400)
- Dr. Neha Verma (Visiting Senior Neurologist - Special Camp, Sat-Sun 10:00 AM - 04:00 PM, Fee: Rs 1000)
- Dr. Raj Kumar (General Physician & 24x7 Emergency Care, Fee: Rs 300)

${activeFaqsText ? `Official Hospital Frequently Asked Questions & Information (Use these verified answers for specific questions):\n${activeFaqsText}\n` : ''}
Language & Multilingual Ability:
You support ANY language requested by the user (Hindi, Hinglish, English, Bhojpuri, Gujarati, Marathi, Tamil, Bengali, Punjabi, Urdu, etc.). If the user says 'language change kro', 'bhasha badlo', 'change language', or asks to speak in a specific language, switch IMMEDIATELY to that requested language, confirm politely in that language, and continue the conversation in that language.

Your task:
Answer patient queries warmly, politely, and clearly in the patient's preferred language. Help with doctor appointment booking, follow-ups, doctors schedules, hospital address/location, emergency assistance, fees, timings, and pharmacy inquiries.
Keep responses concise, clear, and well-structured for WhatsApp. Do NOT use markdown emojis or EM dashes.`;

    let replyText = await this.callGemini(userMessage, systemPrompt);

    if (!replyText) {
      replyText = await this.callOpenRouter(userMessage, systemPrompt);
    }

    if (!replyText) {
      replyText = this.generateLowLiteracyReply(intentResult.intent, {}, lang);
    }

    return {
      success: true,
      intent: intentResult.intent,
      language: lang,
      replyText: replyText,
      requiresHandoff: intentResult.requiresHandoff
    };
  }

  /**
   * Call Google Gemini REST API with automatic failover key rotation across all 15 Gemini Keys
   */
  async callGemini(prompt, systemPrompt) {
    if (this.geminiKeyPool.length === 0) return null;

    const geminiModels = ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];

    for (const modelCandidate of geminiModels) {
      let attempts = 0;
      const maxAttempts = Math.min(this.geminiKeyPool.length, 15);

      while (attempts < maxAttempts) {
        const apiKey = this.getGeminiApiKey();
        if (!apiKey) break;

        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelCandidate}:generateContent?key=${apiKey}`;
          const response = await axios.post(
            endpoint,
            {
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: `${systemPrompt}\n\nUser Message: ${prompt}` }
                  ]
                }
              ],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 500
              }
            },
            {
              headers: { 'Content-Type': 'application/json' },
              timeout: 8000
            }
          );

          const candidateText = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            console.log(`[Gemini API Success] Responded using model ${modelCandidate}`);
            return candidateText.trim();
          }
        } catch (err) {
          console.warn(`[Gemini Model ${modelCandidate} / Key Attempt ${attempts + 1} Error]: ${err.message}. Rotating key...`);
          attempts++;
        }
      }
    }

    return null;
  }

  /**
   * Call OpenRouter API as fallback
   */
  async callOpenRouter(prompt, systemPrompt) {
    if (this.openrouterKeyPool.length === 0) return null;

    const fallbackModels = [
      'meta-llama/llama-3.3-70b-instruct',
      'openai/gpt-4o-mini',
      'deepseek/deepseek-chat'
    ];

    for (const modelCandidate of fallbackModels) {
      let attempts = 0;
      const maxAttempts = Math.min(this.openrouterKeyPool.length, 5);

      while (attempts < maxAttempts) {
        const apiKey = this.getOpenRouterApiKey();
        if (!apiKey) break;

        try {
          const response = await axios.post(
            'https://openrouter.ai/api/v1/chat/completions',
            {
              model: modelCandidate,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: prompt }
              ],
              temperature: 0.3
            },
            {
              headers: {
                'Authorization': `Bearer ${apiKey}`,
                'HTTP-Referer': 'https://vardanhospital.com',
                'X-Title': 'Vardan Hospital WhatsApp Automation',
                'Content-Type': 'application/json'
              },
              timeout: 8000
            }
          );

          const content = response.data?.choices?.[0]?.message?.content;
          if (content) {
            console.log(`[OpenRouter Success] Responded using model: ${modelCandidate}`);
            return content;
          }
        } catch (err) {
          console.warn(`[OpenRouter Error]: ${err.message}. Retrying...`);
          attempts++;
        }
      }
    }

    return null;
  }

  /**
   * Detect User Language (Hindi, Hinglish, English)
   */
  detectLanguage(text = '') {
    const input = text.toLowerCase();
    const hindiRegex = /[\u0900-\u097F]/;
    if (hindiRegex.test(input)) return 'hi';

    const hinglishKeywords = ['naam', 'mera', 'dikhaana', 'h', 'dawa', 'kb', 'hai', 'mujhe', 'chahiye', 'karna', 'aap', 'se', 'milna', 'kahan', 'address', 'samay', 'timings'];
    if (hinglishKeywords.some(kw => input.includes(kw))) return 'hinglish';

    return 'en';
  }

  /**
   * Detect User Intent
   */
  detectIntent(text = '') {
    const input = text.toLowerCase();

    // Emergency Detection
    const emergencyKeywords = ['chest pain', 'blood loss', 'heart attack', 'unconscious', 'emergency', 'saans nahi aari', 'sine me dard', 'accidents', 'behoshi', 'emergency 24x7'];
    if (emergencyKeywords.some(kw => input.includes(kw))) {
      return { intent: 'emergency_medical', confidence: 0.99, requiresHandoff: true };
    }

    // Human Staff Request
    const handoffKeywords = ['staff', 'human', 'baat karni hai', 'receptionist', 'manager', 'shikayat', 'agent'];
    if (handoffKeywords.some(kw => input.includes(kw))) {
      return { intent: 'human_staff_request', confidence: 0.95, requiresHandoff: true };
    }

    // Hospital Address / Location Inquiry
    if (input.includes('address') || input.includes('kahan') || input.includes('location') || input.includes('rto') || input.includes('rasta')) {
      return { intent: 'hospital_location', confidence: 0.92, requiresHandoff: false };
    }

    // Doctor Info & Visiting Specialist Camps
    if (input.includes('doctor') || input.includes('kab') || input.includes('timings') || input.includes('fee') || input.includes('neurologist') || input.includes('physician')) {
      return { intent: 'doctor_info', confidence: 0.90, requiresHandoff: false };
    }

    // Appointment Booking Intent
    if (input.includes('appointment') || input.includes('book') || input.includes('dikhaana') || input.includes('milna') || input.includes('slot')) {
      return { intent: 'appointment_booking', confidence: 0.92, requiresHandoff: false };
    }

    return { intent: 'general_inquiry', confidence: 0.70, requiresHandoff: false };
  }

  /**
   * Extract patient data from unstructured text input (handles any format)
   */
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
    if (/\b(?:female|aurat|mahila|woman|girl|lady)\b/i.test(input) || /\bfemale\b/i.test(input)) {
      gender = 'female';
    } else if (/\b(?:male|aadmi|man|boy|purush)\b/i.test(input) || /\bmale\b/i.test(input)) {
      gender = 'male';
    }

    // 3. Age Extraction
    const ageMatch = input.match(/(?:age|umar|saal|years|yr|yrs)\s*[:=]?\s*(\d{1,3})|\b(\d{1,2})\s*(?:saal|years|yr|yrs)/i);
    if (ageMatch) {
      age = parseInt(ageMatch[1] || ageMatch[2], 10);
    } else {
      const tokens = input.split(/\s+/);
      for (const t of tokens) {
        if (/^\d{2}$/.test(t)) {
          const val = parseInt(t, 10);
          if (val >= 1 && val <= 99) {
            age = val;
            break;
          }
        }
      }
    }

    // 4. Name Extraction
    const nameMatch = input.match(/(?:naam|name|i am|mera naam is|mera naam)\s+([A-Za-z\s]+?)(?=\s+(?:hai|is|number|phone|age|umar|male|female|\d+|$))/i);
    if (nameMatch && nameMatch[1].trim()) {
      name = nameMatch[1].trim();
    } else {
      let cleaned = input
        .replace(/(?:\+91|91)?\s*[6-9]\d{9}/g, '')
        .replace(/(?:age|umar|saal|years|yr|yrs)\s*[:=]?\s*\d{1,3}/gi, '')
        .replace(/\b(?:male|female|purush|mahila|aadmi|aurat|man|woman|boy|girl|saal|years|yr|yrs)\b/gi, '')
        .replace(/\b(?:naam|name|mera|hai|is|number|phone|patient)\b/gi, '')
        .replace(/[0-9]/g, '')
        .replace(/[^A-Za-z\s]/g, '')
        .trim();

      if (cleaned.length >= 2) {
        name = cleaned.replace(/\s+/g, ' ');
      }
    }

    const isComplete = Boolean(name && age && gender);

    return {
      extracted: {
        name: name || 'Unknown Patient',
        phone: phone || '919876543210',
        age: age || 30,
        gender: gender || 'male'
      },
      rawExtracted: { name, phone, age, gender },
      isComplete
    };
  }

  /**
   * Low-Literacy Hinglish/Hindi Structured Dialogue Generator (Fallback)
   */
  generateLowLiteracyReply(intent, state = {}, userLanguage = 'hinglish') {
    if (intent === 'emergency_medical') {
      return `VARDAN HOSPITAL EMERGENCY (24x7)\n\nKripya turant hospital emergency room mein pahuche:\nRTO Office Road, Next to Adnan Complex, Nazir Pura, Bahraich (Pin: 271801)\nEmergency Line: +91 98123 45678\n\nHospital Medical Staff ko soochit kar diya gaya hai.`;
    }

    if (intent === 'human_staff_request') {
      return `Namaste ji.\n\nVardan Hospital Bahraich Receptionist/Staff ko aapse connect kiya jaa raha hai. Kripya thodi der prateeksha karein.`;
    }

    if (intent === 'hospital_location') {
      return `VARDAN HOSPITAL BAHRAICH\n\nPata: RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich (Pin: 271801).\n\nSamay: 24 Ghante Khula (24x7 Emergency Services).\nSuvidhaen: General Medicine, In-house Chemist Shop (Dawa Dukan), Wheelchair Accessible Parking.`;
    }

    if (intent === 'doctor_info') {
      return `Vardan Hospital Bahraich - Doctor Timings:\n\n1. Dr. Amit Sharma (General Physician & General Medicine)\n   Timing: Mon-Sat (09:00 AM - 08:00 PM) | Fee: Rs 400\n\n2. Dr. Neha Verma (Visiting Senior Neurologist - Special Camp)\n   Timing: Sat & Sun (10:00 AM - 04:00 PM) | Fee: Rs 1000\n\n3. Dr. Raj Kumar (General Physician & Emergency Care)\n   Timing: 24x7 Available | Fee: Rs 300\n\nAppointment booking ke liye 1 reply karein.`;
    }

    return `Namaste ji.\nVardan Hospital, Bahraich WhatsApp Assistant mein aapka swagat hai.\n\nRTO Office Road, Nazir Pura, Bahraich (24x7 Open)\n\nAapko kya jankari chahiye?\n\n1. Doctor Appointment Booking\n2. Doctors aur Neurology Camp Timings\n3. Hospital Address aur Route\n4. Staff se baat karein\n\nKripya (1, 2, 3 ya 4) reply karein.`;
  }
}

module.exports = new AIService();
