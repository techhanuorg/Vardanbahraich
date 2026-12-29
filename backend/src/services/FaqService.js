const { mockDb, run, all, get, syncMemoryCache } = require('../db');

const DEFAULT_FAQS = [
  {
    id: 'faq_default_hours',
    hospital_id: 'hosp_techhanu_001',
    question: 'Vardan Hospital kab khulta hai?',
    answer: 'Vardan Hospital Bahraich 24x7 (24 ghante) khula rehta hai. Emergency aur Admission suvidha har samay uplabdh hai. OPD Timing: Monday se Saturday subah 9:00 AM se shaam 8:00 PM tak.',
    category: 'Timings',
    keywords: 'timing, open, hours, 24x7, khulta, opd',
    status: 'active'
  },
  {
    id: 'faq_default_address',
    hospital_id: 'hosp_techhanu_001',
    question: 'Hospital ka address aur location kya hai?',
    answer: 'RTO Office Road, Adnan Complex ke paas, Nazir Pura, Bahraich, Uttar Pradesh (Pin: 271801). Helpline: +91 83181 41915.',
    category: 'Location',
    keywords: 'address, pata, location, rto, bahraich, rasta',
    status: 'active'
  },
  {
    id: 'faq_default_lab',
    hospital_id: 'hosp_techhanu_001',
    question: 'Kya hospital me blood test aur X-ray ki suvidha hai?',
    answer: 'Haan, Vardan Hospital me 24x7 Pathology Lab (CBC, LFT, KFT, Sugar, Dengue, Typhoid, ECG) aur Digital X-Ray suvidha uplabdh hai.',
    category: 'Diagnostics',
    keywords: 'lab, pathology, blood test, x-ray, ecg, jaanch',
    status: 'active'
  },
  {
    id: 'faq_default_ayushman',
    hospital_id: 'hosp_techhanu_001',
    question: 'Kya yahan Ayushman Card ya cashless ilaaj hota hai?',
    answer: 'Ayushman Bharat aur TPA Cashless Health Insurance desk ke liye kripya reception par +91 83181 41915 par call karein ya apna card hospital desk par dikhayein.',
    category: 'Billing',
    keywords: 'ayushman, card, insurance, cashless, tpa, bill',
    status: 'active'
  },
  {
    id: 'faq_default_emergency',
    hospital_id: 'hosp_techhanu_001',
    question: 'Emergency aur Ambulance number kya hai?',
    answer: 'Vardan Hospital Emergency & Ambulance 24x7 Helpline: +91 83181 41915.',
    category: 'Emergency',
    keywords: 'emergency, ambulance, urgent, helpline, number',
    status: 'active'
  }
];

class FaqService {
  async ensureDefaultFaqs(hospitalId) {
    try {
      const existing = await all('SELECT * FROM faqs WHERE hospital_id = ?', [hospitalId]);
      if (existing && existing.length > 0) return existing;

      if (mockDb.faqs.length > 0) return mockDb.faqs;

      for (const f of DEFAULT_FAQS) {
        await run(
          `INSERT OR IGNORE INTO faqs (id, hospital_id, category, question, answer, keywords, status)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [f.id, hospitalId, f.category, f.question, f.answer, f.keywords, f.status]
        );
      }
      mockDb.faqs = [...DEFAULT_FAQS];
      return DEFAULT_FAQS;
    } catch (e) {
      if (mockDb.faqs.length === 0) mockDb.faqs = [...DEFAULT_FAQS];
      return mockDb.faqs;
    }
  }

  /**
   * List all active or filtered FAQs for a hospital
   */
  async listFaqs(hospitalId, filters = {}) {
    let faqs = [];
    try {
      faqs = await all('SELECT * FROM faqs WHERE (hospital_id = ? OR hospital_id IS NULL)', [hospitalId]);
      if (!faqs || faqs.length === 0) {
        faqs = await this.ensureDefaultFaqs(hospitalId);
      }
    } catch (e) {
      faqs = mockDb.faqs.filter((f) => f.hospital_id === hospitalId || !f.hospital_id);
      if (faqs.length === 0) faqs = [...DEFAULT_FAQS];
    }

    faqs = faqs.filter((f) => f.status !== 'suggested');

    if (filters.category && filters.category !== 'All') {
      faqs = faqs.filter((f) => f.category?.toLowerCase() === filters.category.toLowerCase());
    }

    if (filters.status) {
      faqs = faqs.filter((f) => f.status === filters.status);
    }

    if (filters.search) {
      const q = filters.search.toLowerCase();
      faqs = faqs.filter((f) =>
        f.question?.toLowerCase().includes(q) ||
        f.answer?.toLowerCase().includes(q) ||
        f.keywords?.toLowerCase().includes(q) ||
        f.category?.toLowerCase().includes(q)
      );
    }

    return faqs;
  }

  /**
   * Get FAQ by ID
   */
  async getFaqById(hospitalId, id) {
    try {
      const row = await get('SELECT * FROM faqs WHERE id = ? AND (hospital_id = ? OR hospital_id IS NULL)', [id, hospitalId]);
      if (row) return row;
    } catch (e) {}
    return mockDb.faqs.find((f) => f.id === id && (f.hospital_id === hospitalId || !f.hospital_id)) || null;
  }

  /**
   * Create a new FAQ (Admin)
   */
  async createFaq(hospitalId, data) {
    if (!data.question || !data.answer) {
      throw new Error('Question and Answer are required');
    }

    const newFaq = {
      id: `faq_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      hospital_id: hospitalId,
      question: data.question.trim(),
      answer: data.answer.trim(),
      category: data.category?.trim() || 'General',
      keywords: data.keywords?.trim() || '',
      status: data.status || 'active',
      created_at: new Date().toISOString()
    };

    try {
      await run(
        `INSERT INTO faqs (id, hospital_id, category, question, answer, keywords, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [newFaq.id, hospitalId, newFaq.category, newFaq.question, newFaq.answer, newFaq.keywords, newFaq.status]
      );
      syncMemoryCache('faqs');
    } catch (e) {}

    mockDb.faqs.unshift(newFaq);
    console.log(`[FaqService] Created FAQ: ${newFaq.id} - ${newFaq.question}`);
    return newFaq;
  }

  /**
   * Update an existing FAQ
   */
  async updateFaq(hospitalId, id, data) {
    let existing = await this.getFaqById(hospitalId, id);
    if (!existing) {
      throw new Error('FAQ not found');
    }

    const updatedFaq = {
      ...existing,
      question: data.question !== undefined ? data.question.trim() : existing.question,
      answer: data.answer !== undefined ? data.answer.trim() : existing.answer,
      category: data.category !== undefined ? data.category.trim() : existing.category,
      keywords: data.keywords !== undefined ? data.keywords.trim() : existing.keywords,
      status: data.status !== undefined ? data.status : existing.status,
      updated_at: new Date().toISOString()
    };

    try {
      await run(
        `UPDATE faqs SET question = ?, answer = ?, category = ?, keywords = ?, status = ? WHERE id = ?`,
        [updatedFaq.question, updatedFaq.answer, updatedFaq.category, updatedFaq.keywords, updatedFaq.status, id]
      );
      syncMemoryCache('faqs');
    } catch (e) {}

    const faqIndex = mockDb.faqs.findIndex((f) => f.id === id);
    if (faqIndex !== -1) mockDb.faqs[faqIndex] = updatedFaq;
    console.log(`[FaqService] Updated FAQ: ${id}`);
    return updatedFaq;
  }

  /**
   * Delete a FAQ
   */
  async deleteFaq(hospitalId, id) {
    const existing = await this.getFaqById(hospitalId, id);
    if (!existing) {
      throw new Error('FAQ not found');
    }

    try {
      await run('DELETE FROM faqs WHERE id = ?', [id]);
      syncMemoryCache('faqs');
    } catch (e) {}

    const faqIndex = mockDb.faqs.findIndex((f) => f.id === id);
    if (faqIndex !== -1) mockDb.faqs.splice(faqIndex, 1);
    console.log(`[FaqService] Deleted FAQ: ${id}`);
    return existing;
  }

  /**
   * Get Active FAQs formatted for AI prompt
   */
  async getActiveFaqsFormatted(hospitalId) {
    const activeFaqs = await this.listFaqs(hospitalId, { status: 'active' });
    if (activeFaqs.length === 0) return '';

    return activeFaqs.map((f, i) => `${i + 1}. Q: ${f.question}\n   A: ${f.answer}\n   Category: ${f.category}\n   Keywords: ${f.keywords}`).join('\n\n');
  }

  // --- SUGGESTED FAQS FOR ADMIN REVIEW ---

  async listSuggestedFaqs(hospitalId) {
    try {
      const rows = await all(
        `SELECT * FROM suggested_faqs WHERE hospital_id = ? AND status = 'pending' ORDER BY frequency DESC, created_at DESC`,
        [hospitalId]
      );
      if (rows) return rows;
    } catch (e) {}

    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];
    return mockDb.suggested_faqs.filter((f) => f.hospital_id === hospitalId && f.status === 'pending');
  }

  async recordSuggestedFaq(hospitalId, question, suggestedAnswer = '') {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];
    const trimmed = String(question || '').trim();
    if (!trimmed) return null;

    try {
      const rows = await all(
        `SELECT * FROM suggested_faqs WHERE hospital_id = ? AND LOWER(question) = LOWER(?) LIMIT 1`,
        [hospitalId, trimmed]
      );
      if (rows && rows.length > 0) {
        const existing = rows[0];
        const nextFreq = (existing.frequency || 1) + 1;
        await run(`UPDATE suggested_faqs SET frequency = ?, updated_at = ? WHERE id = ?`, [nextFreq, new Date().toISOString(), existing.id]);
        syncMemoryCache('suggested_faqs');
        return { ...existing, frequency: nextFreq };
      }
    } catch (e) {}

    const existingMem = mockDb.suggested_faqs.find((s) => s.hospital_id === hospitalId && s.question.toLowerCase() === trimmed.toLowerCase());
    if (existingMem) {
      existingMem.frequency = (existingMem.frequency || 1) + 1;
      existingMem.updated_at = new Date().toISOString();
      return existingMem;
    }

    const defaultSuggestedAnswer = suggestedAnswer || 'Hospital records me is prashn ka verified uttar available nahi hai. Admin edit karke approve karein.';
    const nowIso = new Date().toISOString();
    const newSuggested = {
      id: `sug_faq_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      hospital_id: hospitalId,
      question: trimmed,
      suggested_answer: defaultSuggestedAnswer,
      category: 'Suggested',
      status: 'pending',
      frequency: 1,
      created_at: nowIso,
      updated_at: nowIso
    };

    try {
      await run(
        `INSERT INTO suggested_faqs (id, hospital_id, question, suggested_answer, category, status, frequency, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'Suggested', 'pending', 1, ?, ?)`,
        [newSuggested.id, hospitalId, newSuggested.question, newSuggested.suggested_answer, nowIso, nowIso]
      );
      syncMemoryCache('suggested_faqs');
    } catch (e) {}

    mockDb.suggested_faqs.unshift(newSuggested);
    console.log(`[FaqService] Captured Suggested FAQ for Admin Review: "${trimmed}"`);
    return newSuggested;
  }

  async approveSuggestedFaq(hospitalId, suggestedId, { question, answer, category, keywords } = {}) {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];

    let item = null;
    try {
      item = await get('SELECT * FROM suggested_faqs WHERE id = ? AND hospital_id = ?', [suggestedId, hospitalId]);
    } catch (e) {}
    if (!item) {
      item = mockDb.suggested_faqs.find((s) => s.id === suggestedId && s.hospital_id === hospitalId);
    }
    if (!item) {
      throw new Error('Suggested FAQ not found');
    }

    try {
      await run(`UPDATE suggested_faqs SET status = 'approved', updated_at = ? WHERE id = ?`, [new Date().toISOString(), suggestedId]);
      syncMemoryCache('suggested_faqs');
    } catch (e) {}

    const sugIndex = mockDb.suggested_faqs.findIndex((s) => s.id === suggestedId);
    if (sugIndex !== -1) mockDb.suggested_faqs[sugIndex].status = 'approved';

    const newActiveFaq = await this.createFaq(hospitalId, {
      question: question || item.question,
      answer: answer || item.suggested_answer,
      category: category || 'General',
      keywords: keywords || item.question.toLowerCase().split(' ').join(', '),
      status: 'active'
    });

    return newActiveFaq;
  }

  async rejectSuggestedFaq(hospitalId, suggestedId) {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];

    try {
      await run(`UPDATE suggested_faqs SET status = 'rejected', updated_at = ? WHERE id = ? AND hospital_id = ?`, [new Date().toISOString(), suggestedId, hospitalId]);
      syncMemoryCache('suggested_faqs');
    } catch (e) {}

    const sugIndex = mockDb.suggested_faqs.findIndex((s) => s.id === suggestedId && s.hospital_id === hospitalId);
    if (sugIndex !== -1) {
      mockDb.suggested_faqs[sugIndex].status = 'rejected';
      return mockDb.suggested_faqs[sugIndex];
    }
    return { id: suggestedId, status: 'rejected' };
  }
}

module.exports = new FaqService();

