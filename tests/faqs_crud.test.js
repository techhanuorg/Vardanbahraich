const assert = require('assert');
const FaqService = require('../backend/src/services/FaqService');

async function runFaqTests() {
  console.log('🧪 Running Hospital FAQ System Automated Unit Tests...');

  const hospitalId = 'hosp_techhanu_001';

  // 1. List Initial FAQs
  const initialFaqs = await FaqService.listFaqs(hospitalId);
  assert.ok(initialFaqs.length >= 5, 'Initial FAQs should contain at least 5 default entries');
  console.log(`  ✅ 1. Initial FAQs loaded: ${initialFaqs.length} entries`);

  // 2. Create New FAQ
  const newFaqData = {
    question: 'Hospital me Canteen suvidha hai kya?',
    answer: '☕ Haan, Vardan Hospital main campus me hygienic Canteen available hai.',
    category: 'Services',
    keywords: 'canteen, khana, tea, food, breakfast, chai',
    status: 'active'
  };

  const created = await FaqService.createFaq(hospitalId, newFaqData);
  assert.ok(created.id, 'Created FAQ must have an ID');
  assert.strictEqual(created.question, newFaqData.question);
  assert.strictEqual(created.category, 'Services');
  console.log(`  ✅ 2. Create FAQ passed: ID ${created.id}`);

  // 3. Filter by Category
  const servicesFaqs = await FaqService.listFaqs(hospitalId, { category: 'Services' });
  assert.ok(servicesFaqs.some(f => f.id === created.id), 'Filter by Services should include created FAQ');
  console.log(`  ✅ 3. Filter by Category passed: ${servicesFaqs.length} items`);

  // 4. Update FAQ
  const updated = await FaqService.updateFaq(hospitalId, created.id, {
    answer: '☕ Haan, Vardan Hospital ground floor par 24x7 Canteen and Tea stall available hai.',
    status: 'inactive'
  });
  assert.strictEqual(updated.status, 'inactive');
  assert.strictEqual(updated.answer, '☕ Haan, Vardan Hospital ground floor par 24x7 Canteen and Tea stall available hai.');
  console.log('  ✅ 4. Update FAQ passed');

  // 5. Delete FAQ
  const deleted = await FaqService.deleteFaq(hospitalId, created.id);
  assert.strictEqual(deleted.id, created.id);
  
  const faqsAfterDelete = await FaqService.listFaqs(hospitalId);
  assert.ok(!faqsAfterDelete.some(f => f.id === created.id), 'Deleted FAQ should not exist');
  console.log('  ✅ 5. Delete FAQ passed');

  console.log('\n🎉 ALL FAQ SYSTEM TESTS PASSED SUCCESSFULLY!');
}

runFaqTests().catch(err => {
  console.error('❌ FAQ Test failed:', err);
  process.exit(1);
});
