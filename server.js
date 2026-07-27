const express = require('express');
const app = express();

app.use(express.json());

// In-Memory Context Store (Stores payload per merchant_id)
const contextStore = new Map();

// ==========================================
// 1. GET /v1/healthz - Warmup & Health Check
// ==========================================
app.get('/v1/healthz', (req, res) => {
  return res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// 2. GET /v1/metadata - Capabilities
// ==========================================
app.get('/v1/metadata', (req, res) => {
  return res.status(200).json({
    bot_name: 'magicpin-merchant-copilot',
    version: '1.0.0',
    supported_categories: ['restaurant', 'pharmacy', 'salon'],
    capabilities: [
      'context_ingestion',
      'proactive_tick_processing',
      'taboo_term_filtering',
      'grounded_customer_reply'
    ]
  });
});

// ==========================================
// 3. POST /v1/context - Dynamic Ingestion
// ==========================================
app.post('/v1/context', (req, res) => {
  const payload = req.body;
  const merchantId = payload.merchant_id || (payload.merchant && payload.merchant.id) || 'default_merchant';

  contextStore.set(merchantId, {
    merchant: payload.merchant || {},
    category_context: payload.category_context || {},
    triggers: payload.triggers || [],
    customers: payload.customers || [],
    updatedAt: Date.now()
  });

  return res.status(200).json({
    status: 'success',
    merchant_id: merchantId,
    message: 'Context ingested successfully'
  });
});

// ==========================================
// 4. POST /v1/tick - Proactive Trigger Engine
// ==========================================
app.post('/v1/tick', (req, res) => {
  const { merchant_id, trigger_id } = req.body;
  const ctx = contextStore.get(merchant_id || 'default_merchant') || getFallbackContext();

  const { merchant, category_context } = ctx;
  const category = (category_context.category || 'general').toLowerCase();

  // Deterministic digest generation based on merchant context
  const digest = buildDeterministicDigest(category, merchant, trigger_id);

  return res.status(200).json({
    status: 'processed',
    trigger_id: trigger_id || 'tick_event',
    action_taken: true,
    message: digest
  });
});

// ==========================================
// 5. POST /v1/reply - Grounded Interaction Engine
// ==========================================
app.post('/v1/reply', (req, res) => {
  const { merchant_id, message, conversation_history } = req.body;
  const ctx = contextStore.get(merchant_id || 'default_merchant') || getFallbackContext();

  const { merchant, category_context } = ctx;
  const rawReply = generateGroundedReply(message, merchant, category_context);
  
  // Guardrail Filter: Strip/Block Taboo Terms dynamically
  const sanitizedReply = sanitizeResponse(rawReply, category_context.taboo_terms || []);

  return res.status(200).json({
    reply: sanitizedReply,
    timestamp: new Date().toISOString()
  });
});

// --- Helper Functions ---

function buildDeterministicDigest(category, merchant, triggerId) {
  const name = merchant.name || 'Merchant';
  const metrics = merchant.metrics || {};

  switch (category) {
    case 'restaurant':
      return `[${name} Update] Current footfall is ${metrics.footfall || 'steady'} with an AOV of ${metrics.aov || 'N/A'}. Suggest promoting active lunch/dinner slots on magicpin.`;
    case 'pharmacy':
      return `[${name} Update] Inventory stock verified. Active orders processing normally. No unverified claims allowed.`;
    case 'salon':
      return `[${name} Update] Peak slot utilization at ${metrics.slot_utilization || '80%'}. Off-peak appointment offers recommended.`;
    default:
      return `[${name} Summary] Performance metrics updated for trigger ${triggerId || 'general'}.`;
  }
}

function generateGroundedReply(userMsg, merchant, categoryCtx) {
  const query = (userMsg || '').toLowerCase();
  const name = merchant.name || 'our store';

  if (query.includes('hour') || query.includes('open') || query.includes('timing')) {
    return merchant.hours 
      ? `${name} is open during the following hours: ${merchant.hours}.` 
      : `${name} is open today. How can we assist you?`;
  }

  if (query.includes('offer') || query.includes('discount') || query.includes('deal')) {
    const offers = merchant.active_offers ? merchant.active_offers.join(', ') : 'exclusive magicpin discounts';
    return `We currently have these offers available on magicpin: ${offers}. Would you like to claim one?`;
  }

  if (query.includes('location') || query.includes('address') || query.includes('where')) {
    return merchant.address 
      ? `${name} is located at ${merchant.address}.`
      : `${name} address is listed on our magicpin store page.`;
  }

  return `Thank you for reaching out to ${name}. How can we help you today? Check our magicpin page for active deals!`;
}

function sanitizeResponse(text, tabooTerms) {
  let cleanedText = text;
  tabooTerms.forEach((term) => {
    const regex = new RegExp(term, 'gi');
    cleanedText = cleanedText.replace(regex, '[restricted]');
  });
  return cleanedText;
}

function getFallbackContext() {
  return {
    merchant: { name: 'Partner Store', hours: '9:00 AM - 10:00 PM' },
    category_context: { category: 'general', taboo_terms: [] },
    triggers: [],
    customers: []
  };
}
// --- Start Local Server if run directly ---
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 Bot server running locally on http://localhost:${PORT}`);
  });
}

module.exports = app;

