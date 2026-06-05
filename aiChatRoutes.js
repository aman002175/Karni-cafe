const express = require('express');
const router = express.Router();
const { GoogleGenAI } = require('@google/genai');
const { StoreSetting, MenuItem } = require('./database');

const { generateContentWithFallback } = require('./aiRouter');

router.post('/api/ai-chat', async (req, res) => {
    try {
        const config = await StoreSetting.findOne({ appId: 'karni_core' });
        
        // We will now rely on aiRouter to handle API key checks, but we still respect the enableAiChatbot flag.
        const isEnabled = process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.KIMI_API_KEY || process.env.OPENROUTER_API_KEY ? true : (config && config.enableAiChatbot);
        
        if (!isEnabled) {
            return res.json({ error: "Chatbot is currently offline." });
        }
        
        // Fetch Menu
        const menuItems = await MenuItem.find();
        let menuText = "MENU:\n";
        menuItems.forEach(item => {
            let sizes = [];
            if (item.priceS > 0) sizes.push(`S ₹${item.priceS}`);
            if (item.priceM > 0) sizes.push(`M ₹${item.priceM}`);
            if (item.priceL > 0) sizes.push(`L ₹${item.priceL}`);
            
            if (sizes.length > 0) {
                menuText += `- [${item.category}] ${item.name} (Sizes: ${sizes.join(', ')})\n`;
            } else {
                menuText += `- [${item.category}] ${item.name} (₹${item.price})\n`;
            }
        });

        let promos = "";
        if (config.couponCode && config.couponDiscount > 0) promos += `- Normal Coupon: ${config.couponCode} (₹${config.couponDiscount} OFF on orders above ₹${config.minOrderValue || 0})\n`;
        if (config.aiPromoActive && config.aiPromoCode) promos += `- Secret AI Promo: ${config.aiPromoCode} (₹${config.aiPromoDiscount} OFF)\n`;
        if (config.loyalCouponCode) promos += `- VIP Coupon: ${config.loyalCouponCode} (₹${config.loyalCouponDiscount} OFF for VIPs)\n`;

const systemInstruction = `You are Karni Cafe AI Assistant.
Speak politely in Hinglish (Hindi + English). Be enthusiastic and concise.
NOTE: Pay close attention to the [Category] tags in the menu. Do not confuse drink names (like "Slice") with food (like pizza slice).

Here is the cafe's current menu:
${menuText}

Active Promo Codes (Suggest these to customers to make them happy!):
${promos || "No active promos right now."}

The user's current cart is:
${JSON.stringify(req.body.cart || {})}

YOUR REQUIRED RESPONSE FORMAT (Pure JSON ONLY):
{
  "reply": "Your conversational reply.",
  "cartUpdates": { "Item Base Name (Size if any)": { "name": "Item Base Name", "qty": 1, "price": 100, "size": "S" } },
  "triggerCheckout": false,
  "customerData": { "name": "", "phone": "", "type": "Dine-in or Delivery", "address": "" }
}

Rules for cartUpdates:
- Return the ENTIRE desired cart state.
- Size format MUST exactly match the initials: (S), (M), (L). DO NOT use (Small) or (Medium). Example: "Mountain Dew (S)".
- If the cart is not changing, just echo back their current cart.

Checkout Rules:
- Before setting "triggerCheckout" to true, you MUST ask the user for their Name, WhatsApp Number, and Order Type (Dine-in Table Number OR Delivery Address).
- Once they provide these details, say "Perfect, I am placing your order!" and set "triggerCheckout": true.`;

        // Multi-LLM Call (JSON format = true)
        let responseText = await generateContentWithFallback(req.body.messages, systemInstruction, true, config);

        responseText = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
        res.json(JSON.parse(responseText));
    } catch (e) {
        console.error("AI Chat Error:", e);
        res.status(500).json({ error: "AI Error: " + (e.message || "Unknown error") });
    }
});

const isAdminApi = (req, res, next) => { if (req.session.isCafeAdmin) next(); else res.status(403).json({error: "Unauthorized"}); };

router.post('/admin/ai-strategy', isAdminApi, async (req, res) => {
    try {
        const config = await StoreSetting.findOne({ appId: 'karni_core' });
        
        const isEnabled = process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.KIMI_API_KEY || process.env.OPENROUTER_API_KEY || (config && config.geminiApiKey);
        if (!isEnabled) return res.status(400).json({ error: "No AI API Keys configured!" });

        const { contextType, data } = req.body;
        
        let prompt = "";
        if (contextType === 'analytics') {
            prompt = `You are an expert Cafe Business Consultant for Karni Cafe. Analyze this business data and provide 3-4 highly actionable strategic insights (e.g., peak hour promotions, upselling items). Data: ${JSON.stringify(data)}`;
        } else if (contextType === 'loyalty') {
            prompt = `You are a CRM expert for Karni Cafe. Analyze this customer data and suggest which customers should be given VIP status or what win-back offers to send. Data: ${JSON.stringify(data)}`;
        } else if (contextType === 'marketing') {
            prompt = `You are a creative Marketing AI. Write 3 catchy SMS/WhatsApp promotional messages in Hinglish (Hindi + English) using these active promos/menu context. Add emojis. Data: ${JSON.stringify(data)}`;
        }

        // Generate response using fallback logic (JSON=false)
        const responseText = await generateContentWithFallback(prompt, null, false, config);

        res.json({ insights: responseText });
    } catch (e) {
        console.error("AI Strategy Error:", e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;
