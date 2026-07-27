const express = require('express');
const app = express();

app.use(express.json());

const db = {
  customers: [],
  merchants: new Map(),
  triggers: [],
  processedTriggers: new Set(),
  suppressedKeys: new Set()
};

const CATEGORY_TEMPLATES = {
  restaurants: { body: "Hi {name}! Your weekend food deal on magicpin is trending. Activate a 20% cashback campaign now!", cta: "Launch Food Promo" },
  gyms: { body: "Hey {name}! High workout activity detected nearby. Boost your gym membership conversions on magicpin today!", cta: "Boost Gym Deals" },
  salons: { body: "Hello {name}! Demand for pampering & salon bookings is spiking this week. Highlight your top services now!", cta: "Promote Salon Offer" },
  pharmacies: { body: "Hi {name}! Drive higher order volume for daily health essentials. Set up your quick delivery discount!", cta: "Activate Health Deal" },
  dentists: { body: "Hello Dr. {name}! Increase local patient bookings for checkups & cleaning with a targeted magicpin promo.", cta: "Promote Dental Checkup" },
  default: { body: "Hi {name}! You have a high-traffic window active on magicpin. Boost your store visibility today!", cta: "View Insights" }
};

app.get('/v1/healthz', (req, res) => {
  return res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/v1/metadata', (req, res) => {
  return res.status(200).json({
    name: "Magicpin Growth Agent",
    version: "1.0.0",
    author: "Surbhi Rajput",
    description: "Proactive engagement & intent processing agent."
  });
});

app.post('/v1/context', (req, res) => {
  const payload = req.body || {};
  
  if (payload.customers) db.customers = payload.customers;
  if (payload.triggers) db.triggers = payload.triggers;
  if (payload.merchants) {
    payload.merchants.forEach(m => db.merchants.set(m.id || m.merchant_id, m));
  }

  return res.status(200).json({ status: 'success' });
});

app.post('/v1/tick', (req, res) => {
  const actions = [];
  for (const trigger of db.triggers) {
    if (actions.length >= 20) break;

    const triggerId = trigger.id || trigger.trigger_id;
    const merchantId = trigger.merchant_id;
    const suppressionKey = `suppress:${merchantId}`;

    if (db.processedTriggers.has(triggerId) || db.suppressedKeys.has(suppressionKey)) continue;

    const merchant = db.merchants.get(merchantId) || {};
    const category = (merchant.category || "default").toLowerCase();
    const template = CATEGORY_TEMPLATES[category] || CATEGORY_TEMPLATES.default;
    const merchantName = merchant.name || "Partner";

    actions.push({
      trigger_id: triggerId,
      body: template.body.replace("{name}", merchantName),
      cta: template.cta,
      send_as: "whatsapp",
      suppression_key: suppressionKey
    });

    db.processedTriggers.add(triggerId);
  }
  return res.status(200).json({ actions });
});

app.post('/v1/reply', (req, res) => {
  const { merchant_id, message = "" } = req.body || {};
  const lowerMsg = message.toLowerCase().trim();

  // Handle Hostile / Opt-out
  const optOutKeywords = ["stop", "unsubscribe", "no", "useless spam", "remove"];
  if (optOutKeywords.some(kw => lowerMsg.includes(kw))) {
    if (merchant_id) db.suppressedKeys.add(`suppress:${merchant_id}`);
    return res.status(200).json({
      action: "end",
      reply: "Understood! We have updated your preferences and paused further notifications." // Changed body -> reply
    });
  }

  // Handle Positive / Intent Transition
  const positiveKeywords = ["yes", "ok lets do it", "start", "agree", "whats next", "activate"];
  if (positiveKeywords.some(kw => lowerMsg.includes(kw))) {
    return res.status(200).json({
      action: "send",
      reply: "Fantastic! Your promo campaign is now active on magicpin." // Changed body -> reply
    });
  }

  return res.status(200).json({
    action: "wait",
    reply: "Thanks for reaching out! A magicpin growth specialist will get in touch shortly." // Changed body -> reply
  });
});

app.get('/debug', (req, res) => {
  return res.json({
    customers: db.customers,
    merchants: Array.from(db.merchants.entries()),
    triggers: db.triggers,
    processedTriggers: Array.from(db.processedTriggers),
    suppressedKeys: Array.from(db.suppressedKeys)
  });
});

// Run on 8080 to match Python simulator default
const PORT = 8080;
app.listen(PORT, () => {
  console.log(`Magicpin AI Growth Bot listening on http://localhost:${PORT}`);
});