const { mockDb, query } = require('../db');

class FaqService {
  /**
   * List all active or filtered FAQs for a hospital
   */
  async listFaqs(hospitalId, filters = {}) {
    let faqs = mockDb.faqs.filter(f => (f.hospital_id === hospitalId || !f.hospital_id) && f.status !== 'suggested');

    if (filters.category && filters.category !== 'All') {
      faqs = faqs.filter(f => f.category?.toLowerCase() === filters.category.toLowerCase());
    }

    if (filters.status) {
      faqs = faqs.filter(f => f.status === filters.status);
    }

    if (filters.search) {
      const q = filters.search.toLowerCase();
      faqs = faqs.filter(f =>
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
    return mockDb.faqs.find(f => f.id === id && (f.hospital_id === hospitalId || !f.hospital_id)) || null;
  }

  /**
   * Create a new FAQ (Admin)
   */
  async createFaq(hospitalId, data) {
    if (!data.question || !data.answer) {
      throw new Error('Question and Answer are required');
    }

    const newFaq = {
      id: `faq_${Date.now()}`,
      hospital_id: hospitalId,
      question: data.question.trim(),
      answer: data.answer.trim(),
      category: data.category?.trim() || 'General',
      keywords: data.keywords?.trim() || '',
      status: data.status || 'active',
      created_at: new Date()
    };

    mockDb.faqs.unshift(newFaq);

    console.log(`[FaqService] Created FAQ: ${newFaq.id} - ${newFaq.question}`);
    return newFaq;
  }

  /**
   * Update an existing FAQ
   */
  async updateFaq(hospitalId, id, data) {
    const faqIndex = mockDb.faqs.findIndex(f => f.id === id);
    if (faqIndex === -1) {
      throw new Error('FAQ not found');
    }

    const existing = mockDb.faqs[faqIndex];
    const updatedFaq = {
      ...existing,
      question: data.question !== undefined ? data.question.trim() : existing.question,
      answer: data.answer !== undefined ? data.answer.trim() : existing.answer,
      category: data.category !== undefined ? data.category.trim() : existing.category,
      keywords: data.keywords !== undefined ? data.keywords.trim() : existing.keywords,
      status: data.status !== undefined ? data.status : existing.status,
      updated_at: new Date()
    };

    mockDb.faqs[faqIndex] = updatedFaq;
    console.log(`[FaqService] Updated FAQ: ${id}`);
    return updatedFaq;
  }

  /**
   * Delete a FAQ
   */
  async deleteFaq(hospitalId, id) {
    const faqIndex = mockDb.faqs.findIndex(f => f.id === id);
    if (faqIndex === -1) {
      throw new Error('FAQ not found');
    }

    const deleted = mockDb.faqs.splice(faqIndex, 1)[0];
    console.log(`[FaqService] Deleted FAQ: ${id}`);
    return deleted;
  }

  /**
   * Get Active FAQs formatted for AI prompt
   */
  async getActiveFaqsFormatted(hospitalId) {
    const activeFaqs = mockDb.faqs.filter(f => f.status === 'active');
    if (activeFaqs.length === 0) return '';

    return activeFaqs.map((f, i) => `${i + 1}. Q: ${f.question}\n   A: ${f.answer}\n   Category: ${f.category}\n   Keywords: ${f.keywords}`).join('\n\n');
  }

  // --- SUGGESTED FAQS FOR ADMIN REVIEW ---

  /**
   * List AI Suggested FAQs requiring admin verification/approval
   */
  async listSuggestedFaqs(hospitalId) {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];
    return mockDb.suggested_faqs.filter(f => f.hospital_id === hospitalId && f.status === 'pending');
  }

  /**
   * Record a repeated/unanswered question as a candidate suggested FAQ
   * NEVER automatically publishes as active! Requires admin approval.
   */
  async recordSuggestedFaq(hospitalId, question, suggestedAnswer = '') {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];

    const existing = mockDb.suggested_faqs.find(s => s.hospital_id === hospitalId && s.question.toLowerCase() === question.toLowerCase());
    if (existing) {
      existing.frequency = (existing.frequency || 1) + 1;
      existing.updated_at = new Date();
      return existing;
    }

    const defaultSuggestedAnswer = suggestedAnswer || 'Hospital records me is prashn ka verified uttar available nahi hai. Admin edit karke approve karein.';
    const newSuggested = {
      id: `sug_faq_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      hospital_id: hospitalId,
      question: question.trim(),
      suggested_answer: defaultSuggestedAnswer,
      category: 'Suggested',
      status: 'pending',
      frequency: 1,
      created_at: new Date(),
      updated_at: new Date()
    };

    mockDb.suggested_faqs.unshift(newSuggested);
    console.log(`[FaqService] Captured Suggested FAQ for Admin Review: "${question}"`);
    return newSuggested;
  }

  /**
   * Admin approves a suggested FAQ -> converts to active FAQ!
   */
  async approveSuggestedFaq(hospitalId, suggestedId, { question, answer, category, keywords } = {}) {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];

    const sugIndex = mockDb.suggested_faqs.findIndex(s => s.id === suggestedId && s.hospital_id === hospitalId);
    if (sugIndex === -1) {
      throw new Error('Suggested FAQ not found');
    }

    const item = mockDb.suggested_faqs[sugIndex];
    item.status = 'approved';

    // Create real active FAQ
    const newActiveFaq = await this.createFaq(hospitalId, {
      question: question || item.question,
      answer: answer || item.suggested_answer,
      category: category || 'General',
      keywords: keywords || item.question.toLowerCase().split(' ').join(', '),
      status: 'active'
    });

    return newActiveFaq;
  }

  /**
   * Admin rejects a suggested FAQ
   */
  async rejectSuggestedFaq(hospitalId, suggestedId) {
    if (!mockDb.suggested_faqs) mockDb.suggested_faqs = [];

    const sugIndex = mockDb.suggested_faqs.findIndex(s => s.id === suggestedId && s.hospital_id === hospitalId);
    if (sugIndex !== -1) {
      mockDb.suggested_faqs[sugIndex].status = 'rejected';
      return mockDb.suggested_faqs[sugIndex];
    }
    return null;
  }
}

module.exports = new FaqService();
