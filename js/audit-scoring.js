// One deterministic scoring implementation for browser results and email copies.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.N8iVAuditScore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
const CATEGORY_NAMES = ['Source capture', 'CRM connection', 'Attribution confidence', 'Revenue reconciliation', 'Decision readiness'];
function scoreAudit(answers) {
  if (!Array.isArray(answers) || answers.length !== 15 || answers.some(value => !Number.isInteger(value) || value < 0 || value > 3)) throw new Error('Please answer all 15 audit questions.');
  const categories = CATEGORY_NAMES.map((name, index) => ({ name, score: Math.round(answers.slice(index * 3, index * 3 + 3).reduce((sum, value) => sum + value, 0) / 9 * 100) }));
  const score = Math.round(answers.reduce((sum, value) => sum + value, 0) / 45 * 100);
  // Keep the original band identifiers for analytics. Labels and guidance describe the self-assessment.
  if (score >= 80) return { score, categories, band: 'Decision-ready visibility', label: 'Strong reported coverage', summary: 'Before your next budget review, pick a recent client payment and trace it back to a deal and campaign to check your answers.' };
  if (score >= 60) return { score, categories, band: 'Connected, with material gaps', label: 'Moderate reported coverage', summary: 'Choose a practice you would like to improve. Check one recent client record to see how that practice works today.' };
  if (score >= 35) return { score, categories, band: 'Partial revenue visibility', label: 'Partial reported coverage', summary: 'Pick a recent lead from this account. Look for its campaign source on the deal and note where the trail ends.' };
  return { score, categories, band: 'Revenue receipt at risk', label: 'Limited reported coverage', summary: 'Start with one client deal. Look for its original source and check whether you can match the deal to a payment.' };
}

return scoreAudit;
});
