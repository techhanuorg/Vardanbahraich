const { mockDb, query } = require('../db');

class FaqService {
  /**
   * List all FAQs for a hospital
   */
  async listFaqs(hospitalId, filters = {}) {
    let faqs = mockDb.faqs.filter(f => f.hospital_id === hospitalId || !f.hospital_id);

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
   * Create a new FAQ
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
   * Get Active FAQs for AI / Bot prompt generation
   */
  async getActiveFaqsFormatted(hospitalId) {
    const activeFaqs = mockDb.faqs.filter(f => f.status === 'active');
    if (activeFaqs.length === 0) return '';

    return activeFaqs.map((f, i) => `${i + 1}. Q: ${f.question}\n   A: ${f.answer}\n   Category: ${f.category}\n   Keywords: ${f.keywords}`).join('\n\n');
  }
}

module.exports = new FaqService();
