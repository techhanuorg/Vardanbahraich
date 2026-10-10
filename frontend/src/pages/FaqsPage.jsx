import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  HelpCircle, Plus, Search, Edit2, Trash2, CheckCircle, XCircle, 
  Tag, AlertCircle, RefreshCw, Sparkles, Check, X, ShieldAlert, FolderPlus
} from 'lucide-react';

const DEFAULT_CATEGORIES = ['All', 'Location', 'Timings', 'Fees', 'Services', 'Emergency', 'General'];

const CATEGORY_STYLES = {
  Location: 'bg-blue-50 text-blue-700 border-blue-200',
  Timings: 'bg-amber-50 text-amber-700 border-amber-200',
  Fees: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Services: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Emergency: 'bg-rose-50 text-rose-700 border-rose-200',
  General: 'bg-gray-50 text-gray-700 border-gray-200'
};

export default function FaqsPage() {
  const [activeTab, setActiveTab] = useState('all'); // 'all' or 'suggested'
  const [faqs, setFaqs] = useState([]);
  const [suggestedFaqs, setSuggestedFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  
  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState(null);
  const [formData, setFormData] = useState({
    question: '',
    answer: '',
    category: 'Location',
    customCategory: '',
    keywords: '',
    status: 'active'
  });
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [modalError, setModalError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete Confirmation State
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  useEffect(() => {
    fetchFaqs();
    fetchSuggestedFaqs();
  }, []);

  const fetchFaqs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/faqs');
      if (res.data && res.data.success) {
        setFaqs(res.data.data || []);
      } else {
        setError(res.data?.message || 'Failed to load FAQs');
      }
    } catch (err) {
      console.error('[FaqsPage Fetch Error]', err);
      setError('Failed to load FAQs. Please check network connection.');
    } finally {
      setLoading(false);
    }
  };

  const fetchSuggestedFaqs = async () => {
    try {
      const res = await api.get('/faqs/suggested');
      if (res.data && res.data.success) {
        setSuggestedFaqs(res.data.data || []);
      }
    } catch (err) {
      console.warn('[FaqsPage Suggested Fetch Error]', err.message);
    }
  };

  const handleOpenAddModal = () => {
    setEditingFaq(null);
    setFormData({
      question: '',
      answer: '',
      category: 'Location',
      customCategory: '',
      keywords: '',
      status: 'active'
    });
    setIsCustomCategory(false);
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (faq) => {
    setEditingFaq(faq);
    const isStandard = ['Location', 'Timings', 'Fees', 'Services', 'Emergency', 'General'].includes(faq.category);
    setFormData({
      question: faq.question || '',
      answer: faq.answer || '',
      category: isStandard ? faq.category : 'Custom',
      customCategory: isStandard ? '' : (faq.category || ''),
      keywords: faq.keywords || '',
      status: faq.status || 'active'
    });
    setIsCustomCategory(!isStandard);
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.question.trim() || !formData.answer.trim()) {
      setModalError('Question and Answer fields are required');
      return;
    }

    const finalCategory = isCustomCategory
      ? (formData.customCategory.trim() || 'General')
      : formData.category;

    setSubmitting(true);
    setModalError(null);

    try {
      const payload = {
        question: formData.question.trim(),
        answer: formData.answer.trim(),
        category: finalCategory,
        keywords: formData.keywords.trim(),
        status: formData.status
      };

      let res;
      if (editingFaq) {
        res = await api.put(`/faqs/${editingFaq.id}`, payload);
      } else {
        res = await api.post('/faqs', payload);
      }

      if (res.data && res.data.success) {
        setIsModalOpen(false);
        fetchFaqs();
      } else {
        setModalError(res.data?.message || 'Error saving FAQ');
      }
    } catch (err) {
      console.error('[FaqsPage Submit Error]', err);
      setModalError(err.response?.data?.message || 'Error saving FAQ. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (faq) => {
    const newStatus = faq.status === 'active' ? 'inactive' : 'active';
    try {
      const res = await api.put(`/faqs/${faq.id}`, { status: newStatus });
      if (res.data && res.data.success) {
        setFaqs(faqs.map(f => f.id === faq.id ? { ...f, status: newStatus } : f));
      }
    } catch (err) {
      console.error('Error toggling status:', err);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await api.delete(`/faqs/${id}`);
      if (res.data && res.data.success) {
        setFaqs(faqs.filter(f => f.id !== id));
        setDeleteConfirmId(null);
      }
    } catch (err) {
      console.error('Error deleting FAQ:', err);
    }
  };

  const handleApproveSuggested = async (suggestedItem) => {
    try {
      const res = await api.post(`/faqs/suggested/${suggestedItem.id}/approve`, {
        question: suggestedItem.question,
        answer: suggestedItem.suggested_answer || 'Hospital records me iska verified response available hai.',
        category: 'General',
        keywords: suggestedItem.question.toLowerCase().split(' ').join(', ')
      });
      if (res.data && res.data.success) {
        setSuggestedFaqs(suggestedFaqs.filter(s => s.id !== suggestedItem.id));
        fetchFaqs();
      }
    } catch (err) {
      console.error('Error approving suggested FAQ:', err);
    }
  };

  const handleRejectSuggested = async (suggestedId) => {
    try {
      const res = await api.delete(`/faqs/suggested/${suggestedId}`);
      if (res.data && res.data.success) {
        setSuggestedFaqs(suggestedFaqs.filter(s => s.id !== suggestedId));
      }
    } catch (err) {
      console.error('Error rejecting suggested FAQ:', err);
    }
  };

  // Dynamic Categories from existing FAQs
  const customCategoriesInUse = Array.from(new Set(faqs.map(f => f.category).filter(Boolean)));
  const allCategoriesList = Array.from(new Set(['All', ...DEFAULT_CATEGORIES, ...customCategoriesInUse]));

  // Filtered FAQs
  const filteredFaqs = faqs.filter(faq => {
    const matchesCategory = selectedCategory === 'All' || (faq.category && faq.category.toLowerCase() === selectedCategory.toLowerCase());
    const matchesSearch = !searchTerm || (
      faq.question?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.answer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.keywords?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.category?.toLowerCase().includes(searchTerm.toLowerCase())
    );
    return matchesCategory && matchesSearch;
  });

  const activeCount = faqs.filter(f => f.status === 'active').length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">Hospital FAQs & Custom Knowledge System</h1>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Add custom FAQs, edit verified answers, manage categories, and review AI-suggested patient questions. Changes sync to WhatsApp bot in real-time.
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="inline-flex items-center justify-center space-x-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Custom FAQ</span>
        </button>
      </div>

      {/* Main Tabs (Active FAQs vs AI Suggested FAQs) */}
      <div className="flex items-center space-x-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('all')}
          className={`pb-3 px-4 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'all'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Verified FAQs ({faqs.length})
        </button>

        <button
          onClick={() => setActiveTab('suggested')}
          className={`pb-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center space-x-1.5 cursor-pointer ${
            activeTab === 'suggested'
              ? 'border-amber-500 text-amber-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>AI Suggested Patient FAQs</span>
          {suggestedFaqs.length > 0 && (
            <span className="ml-1 px-2 py-0.5 text-[10px] bg-amber-100 text-amber-800 rounded-full font-bold">
              {suggestedFaqs.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'suggested' ? (
        /* AI SUGGESTED FAQS SECTION */
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl text-xs text-amber-900 flex items-start space-x-3">
            <Sparkles className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">AI Patient Question Candidate Queue</p>
              <p className="text-[11px] mt-0.5 text-amber-800">
                These questions were repeatedly asked by WhatsApp patients. AI does NOT publish them automatically. Review and approve to add as official verified FAQs!
              </p>
            </div>
          </div>

          {suggestedFaqs.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200 space-y-2">
              <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-gray-800">No Pending Suggested FAQs</p>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                All patient questions are currently answered by active verified FAQs.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {suggestedFaqs.map(sug => (
                <div key={sug.id} className="bg-white p-5 rounded-xl border border-amber-200 shadow-2xs flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-md">
                        Asked {sug.frequency || 1} time(s)
                      </span>
                      <span className="text-[10px] text-gray-400">Requires Admin Approval</span>
                    </div>

                    <h3 className="text-sm font-bold text-gray-900">
                      ❓ {sug.question}
                    </h3>

                    <div className="mt-3 p-3 bg-gray-50 rounded-lg border border-gray-100 text-xs text-gray-600">
                      <span className="font-semibold text-gray-700 block mb-1">Suggested Response Draft:</span>
                      {sug.suggested_answer}
                    </div>
                  </div>

                  <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-100">
                    <button
                      onClick={() => handleRejectSuggested(sug.id)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>

                    <button
                      onClick={() => handleApproveSuggested(sug)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve & Add FAQ</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* VERIFIED FAQS TAB */
        <div className="space-y-6">
          {/* Stats Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <p className="text-xs font-medium text-gray-500">Total FAQs</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{faqs.length}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <p className="text-xs font-medium text-gray-500">Active Live FAQs</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{activeCount}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <p className="text-xs font-medium text-gray-500">Categories</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{customCategoriesInUse.length}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <p className="text-xs font-medium text-gray-500">Inactive FAQs</p>
              <p className="text-2xl font-bold text-gray-400 mt-1">{faqs.length - activeCount}</p>
            </div>
          </div>

          {/* Search & Category Filter Controls */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by question, answer, category, or keywords..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <button
                onClick={fetchFaqs}
                className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 transition-colors"
                title="Refresh FAQs"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Category Pills */}
            <div className="flex flex-wrap gap-2 pt-1 border-t border-gray-100">
              {allCategoriesList.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-blue-600 text-white shadow-2xs font-semibold'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Error state */}
          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Loading state */}
          {loading ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              <p className="text-xs text-gray-500 mt-2 font-medium">Loading hospital FAQs...</p>
            </div>
          ) : filteredFaqs.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200 space-y-3">
              <HelpCircle className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-sm font-semibold text-gray-800">No FAQs found</p>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                {searchTerm || selectedCategory !== 'All'
                  ? 'Try adjusting your search terms or category filters.'
                  : 'Add your first custom FAQ to power the WhatsApp AI assistant.'}
              </p>
              <button
                onClick={handleOpenAddModal}
                className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors"
              >
                + Add New Custom FAQ
              </button>
            </div>
          ) : (
            /* FAQ List Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredFaqs.map(faq => {
                const badgeClass = CATEGORY_STYLES[faq.category] || 'bg-purple-50 text-purple-700 border-purple-200';
                const isLive = faq.status === 'active';

                return (
                  <div
                    key={faq.id}
                    className={`bg-white p-5 rounded-xl border transition-all flex flex-col justify-between space-y-4 ${
                      isLive ? 'border-gray-200 shadow-2xs hover:border-blue-300' : 'border-gray-200 bg-gray-50/50 opacity-75'
                    }`}
                  >
                    <div>
                      {/* Category & Status Header */}
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${badgeClass}`}>
                          {faq.category || 'General'}
                        </span>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handleToggleStatus(faq)}
                            className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                              isLive
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                            }`}
                            title="Click to toggle Active / Inactive"
                          >
                            {isLive ? <CheckCircle className="w-3 h-3 text-emerald-600" /> : <XCircle className="w-3 h-3 text-gray-500" />}
                            <span>{isLive ? 'Active' : 'Inactive'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Question */}
                      <h3 className="text-sm font-bold text-gray-900 leading-snug">
                        {faq.question}
                      </h3>

                      {/* Answer */}
                      <p className="text-xs text-gray-600 mt-2 whitespace-pre-line leading-relaxed bg-gray-50 p-3 rounded-lg border border-gray-100 font-normal">
                        {faq.answer}
                      </p>

                      {/* Keywords Tag Cloud */}
                      {faq.keywords && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-3">
                          <Tag className="w-3 h-3 text-gray-400 shrink-0" />
                          {faq.keywords.split(',').map((kw, i) => (
                            <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[10px] font-medium rounded-md">
                              {kw.trim()}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer Controls */}
                    <div className="flex items-center justify-end space-x-2 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => handleOpenEditModal(faq)}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        onClick={() => setDeleteConfirmId(faq.id)}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-gray-200 max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h2 className="text-base font-bold text-gray-900">
                {editingFaq ? 'Edit Hospital FAQ' : 'Add New Custom Hospital FAQ'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Category Choice */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Category</label>
                <select
                  value={isCustomCategory ? 'Custom' : formData.category}
                  onChange={(e) => {
                    if (e.target.value === 'Custom') {
                      setIsCustomCategory(true);
                      setFormData({ ...formData, category: 'Custom' });
                    } else {
                      setIsCustomCategory(false);
                      setFormData({ ...formData, category: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="Location">Location & Address</option>
                  <option value="Timings">Timings & Open Hours</option>
                  <option value="Fees">Doctor Fees & Consultation Charges</option>
                  <option value="Services">Diagnostics, Lab & Services</option>
                  <option value="Emergency">Emergency & Helpline</option>
                  <option value="General">General Inquiries</option>
                  <option value="Custom">+ Custom Category / Department</option>
                </select>

                {isCustomCategory && (
                  <div className="mt-2">
                    <input
                      type="text"
                      placeholder="Enter custom category name (e.g. Neurologist Camp, OPD, Surgery)"
                      value={formData.customCategory}
                      onChange={(e) => setFormData({ ...formData, customCategory: e.target.value })}
                      className="w-full px-3 py-2 border border-blue-300 bg-blue-50/20 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    />
                  </div>
                )}
              </div>

              {/* Question */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Question <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Arjun sir ki timing / Hospital Sunday ko open hai?"
                  value={formData.question}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required
                />
              </div>

              {/* Answer */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Verified Answer (Sent on WhatsApp) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="Enter detailed, verified response to send to patients on WhatsApp..."
                  value={formData.answer}
                  onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required
                />
              </div>

              {/* Keywords */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Keywords (Comma Separated for AI Bot Matching)
                </label>
                <input
                  type="text"
                  placeholder="e.g. arjun doctor, arjun sir, timing, 11 bje"
                  value={formData.keywords}
                  onChange={(e) => setFormData({ ...formData, keywords: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[10px] text-gray-400 mt-1">
                  Adding relevant Hinglish/Hindi keywords helps the AI bot immediately match patient queries.
                </p>
              </div>

              {/* Status */}
              <div className="flex items-center justify-between pt-2">
                <label className="text-xs font-semibold text-gray-700">Status</label>
                <div className="flex items-center space-x-3">
                  <label className="flex items-center space-x-1.5 text-xs text-gray-600 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="active"
                      checked={formData.status === 'active'}
                      onChange={() => setFormData({ ...formData, status: 'active' })}
                      className="text-blue-600"
                    />
                    <span>Active (Live)</span>
                  </label>
                  <label className="flex items-center space-x-1.5 text-xs text-gray-600 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="inactive"
                      checked={formData.status === 'inactive'}
                      onChange={() => setFormData({ ...formData, status: 'inactive' })}
                      className="text-blue-600"
                    />
                    <span>Inactive</span>
                  </label>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-200 text-gray-600 text-xs font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingFaq ? 'Update FAQ' : 'Save FAQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-gray-200 max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center space-x-3 text-rose-600">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-gray-900">Delete FAQ?</h3>
            </div>
            <p className="text-xs text-gray-600">
              Are you sure you want to delete this FAQ? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 border border-gray-200 text-gray-600 text-xs font-semibold rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                className="px-4 py-2 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
