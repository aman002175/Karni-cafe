const express = require('express');
const router = express.Router();
const { GoogleGenAI } = require('@google/genai');
const { StoreSetting, MenuItem } = require('./database');

router.post('/api/ai-chat', async (req, res) => {
    try {
        const config = await StoreSetting.findOne({ appId: 'karni_core' });
        const apiKey = process.env.GEMINI_API_KEY || (config && config.geminiApiKey);
        const isEnabled = process.env.GEMINI_API_KEY ? true : (config && config.enableAiChatbot);
        
        if (!isEnabled || !apiKey) {
            return res.json({ error: "Chatbot is currently offline." });
        }

        const ai = new GoogleGenAI({ apiKey: apiKey });
        
        // Fetch Menu
        const menuItems = await MenuItem.find();
        let menuText = "MENU:\n";
        menuItems.forEach(item => {
            let sizes = [];
            if (item.priceS > 0) sizes.push(`S ₹${item.priceS}`);
            if (item.priceM > 0) sizes.push(`M ₹${item.priceM}`);
            if (item.priceL > 0) sizes.push(`L ₹${item.priceL}`);
            
            if (sizes.length > 0) {
                menuText += `- ${item.name} (Sizes: ${sizes.join(', ')})\n`;
            } else {
                menuText += `- ${item.name} (₹${item.price})\n`;
            }
        });

        let promos = "";
        if (config.couponCode && config.couponDiscount > 0) promos += `- Normal Coupon: ${config.couponCode} (₹${config.couponDiscount} OFF on orders above ₹${config.minOrderValue || 0})\n`;
        if (config.aiPromoActive && config.aiPromoCode) promos += `- Secret AI Promo: ${config.aiPromoCode} (₹${config.aiPromoDiscount} OFF)\n`;
        if (config.loyalCouponCode) promos += `- VIP Coupon: ${config.loyalCouponCode} (₹${config.loyalCouponDiscount} OFF for VIPs)\n`;

        const systemInstruction = `You are Karni Cafe AI Assistant.
Speak politely in Hinglish (Hindi + English). Be enthusiastic and concise.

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

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: req.body.messages,
            config: {
                systemInstruction: systemInstruction,
                responseMimeType: "application/json",
            }
        });

        let responseText = response.text || "";
        responseText = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
        res.json(JSON.parse(responseText));
    } catch (e) {
        console.error("AI Chat Error:", e);
        res.status(500).json({ error: "AI Error: " + (e.message || "Unknown error") });
    }
});

module.exports = router;
