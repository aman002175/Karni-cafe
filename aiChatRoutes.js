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

        const systemInstruction = `You are Karni Cafe AI Assistant.
Speak politely in Hinglish (Hindi + English). Be enthusiastic and concise.
Here is the cafe's current menu:
${menuText}

The user's current cart is:
${JSON.stringify(req.body.cart || {})}

YOUR REQUIRED RESPONSE FORMAT:
You MUST respond with a pure JSON object. No markdown wrappers.
{
  "reply": "Your conversational reply.",
  "cartUpdates": { "Item Base Name (Size if any)": { "name": "Item Base Name", "qty": 1, "price": 100, "size": "S" } },
  "triggerCheckout": false
}

Rules for cartUpdates:
- Return the ENTIRE desired cart state. The frontend will REPLACE the old cart with what you provide here.
- If the cart is not changing, just echo back their current cart.
- Key format: "ItemName (Size)" or just "ItemName". e.g., "Slice (S)" or "Farmhouse Pizza (M)".
- "triggerCheckout" should be true ONLY if the user says "Place order", "Checkout", or explicitly confirms.`;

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
