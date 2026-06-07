const { GoogleGenAI } = require('@google/genai');

/**
 * Multi-LLM Fallback Router
 * Tries APIs in the following order: Groq -> Gemini -> DeepSeek
 * Automatically handles JSON mapping and Chat History translation.
 */

// Helper to convert Gemini message format to OpenAI format
function convertToOpenAI(systemInstruction, geminiMessages) {
    let messages = [];
    if (systemInstruction) {
        messages.push({ role: "system", content: systemInstruction });
    }
    
    if (Array.isArray(geminiMessages)) {
        for (let m of geminiMessages) {
            let role = m.role === 'model' ? 'assistant' : 'user';
            let content = "";
            if (Array.isArray(m.parts)) {
                content = m.parts.map(p => p.text).join(' ');
            } else if (typeof m === 'string') {
                content = m;
            }
            messages.push({ role, content });
        }
    } else if (typeof geminiMessages === 'string') {
        messages.push({ role: "user", content: geminiMessages });
    }
    return messages;
}

async function callGroq(messages, systemInstruction, apiKey, isJsonFormat) {
    const url = "https://api.groq.com/openai/v1/chat/completions";
    const body = {
        model: "llama-3.3-70b-versatile",
        messages: convertToOpenAI(systemInstruction, messages)
    };
    if (isJsonFormat) body.response_format = { type: "json_object" };

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
    });
    
    if (!res.ok) throw new Error(`Groq API Error: ${res.status} ${await res.text()}`);
    const data = await res.json();
    return data.choices[0].message.content;
}

async function callKimi(messages, systemInstruction, apiKey, isJsonFormat) {
    const url = "https://api.moonshot.cn/v1/chat/completions";
    const body = {
        model: "moonshot-v1-8k",
        messages: convertToOpenAI(systemInstruction, messages)
    };
    if (isJsonFormat) body.response_format = { type: "json_object" };

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
    });
    
    if (!res.ok) throw new Error(`Kimi API Error: ${res.status} ${await res.text()}`);
    const data = await res.json();
    return data.choices[0].message.content;
}

async function callOpenRouter(messages, systemInstruction, apiKey, isJsonFormat) {
    const url = "https://openrouter.ai/api/v1/chat/completions";
    const openaiMessages = convertToOpenAI(systemInstruction, messages);

    const fallbackModels = [
        process.env.OPENROUTER_MODEL || "deepseek/deepseek-chat",
        "google/gemini-2.0-pro-exp-02-05:free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "nvidia/llama-3.1-nemotron-70b-instruct:free",
        "qwen/qwen-2.5-coder-32b-instruct:free",
        "openrouter/free"
    ];

    let lastErrorMsg = "";

    for (let model of fallbackModels) {
        let body = { model: model, messages: openaiMessages };
        if (isJsonFormat) body.response_format = { type: "json_object" };

        try {
            let res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`,
                    "HTTP-Referer": "https://karni-cafe.onrender.com", 
                    "X-Title": "Karni Cafe AI"
                },
                body: JSON.stringify(body)
            });

            let text = await res.text();
            
            if (res.ok) {
                let data = JSON.parse(text);
                if (data.error) throw new Error(JSON.stringify(data.error));
                if (data.choices && data.choices.length > 0) {
                    return data.choices[0].message.content;
                }
            } else {
                lastErrorMsg = `Status ${res.status} - ${text}`;
                console.log(`[AI Router] OpenRouter Model ${model} failed: ${res.status}`);
            }
        } catch (err) {
            lastErrorMsg = err.message;
            console.log(`[AI Router] OpenRouter Model ${model} error:`, err.message);
        }
    }

    throw new Error(`OpenRouter API Error: All fallback models failed. Last Error: ${lastErrorMsg}`);
}

async function callGemini(messages, systemInstruction, apiKey, isJsonFormat) {
    const ai = new GoogleGenAI({ apiKey: apiKey });
    const config = {};
    if (isJsonFormat) config.responseMimeType = "application/json";
    if (systemInstruction) config.systemInstruction = systemInstruction;

    const geminiModelsToTry = [
        "gemini-2.0-flash-exp",
        "gemini-2.0-flash",
        "gemini-1.5-flash",
        "gemini-1.5-flash-8b",
        "gemini-pro"
    ];

    let lastErrorMsg = "";
    for (let model of geminiModelsToTry) {
        try {
            console.log(`[AI Router] Trying Gemini model: ${model}`);
            const response = await ai.models.generateContent({
                model: model,
                contents: messages,
                config: config
            });
            return response.text;
        } catch (err) {
            console.log(`[AI Router] Gemini model ${model} failed: ${err.message}`);
            lastErrorMsg = err.message;
        }
    }
    throw new Error(`Google Gemini Error: ${lastErrorMsg}`);
}

async function generateContentWithFallback(messages, systemInstruction, isJsonFormat, dbConfig) {
    const keys = {
        groq: process.env.GROQ_API_KEY || (dbConfig && dbConfig.groqApiKey),
        gemini: (function() {
            let keyStr = process.env.GEMINI_API_KEY || (dbConfig && dbConfig.geminiApiKey) || "";
            let keysArr = keyStr.split(',').map(k => k.trim()).filter(k => k);
            return keysArr.length > 0 ? keysArr[Math.floor(Math.random() * keysArr.length)] : null;
        })(),
        kimi: process.env.KIMI_API_KEY,
        openrouter: process.env.OPENROUTER_API_KEY
    };

    const providers = [
        { name: 'Groq', key: keys.groq, fn: callGroq },
        { name: 'Gemini', key: keys.gemini, fn: callGemini },
        { name: 'Kimi (Moonshot)', key: keys.kimi, fn: callKimi },
        { name: 'OpenRouter', key: keys.openrouter, fn: callOpenRouter }
    ];

    let lastError = null;
    for (let provider of providers) {
        if (!provider.key) continue;

        try {
            console.log(`[AI Router] Attempting to generate using ${provider.name}...`);
            let rawText = await provider.fn(messages, systemInstruction, provider.key, isJsonFormat);
            
            if (isJsonFormat) rawText = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
            console.log(`[AI Router] ${provider.name} Succeeded!`);
            return rawText;

        } catch (e) {
            console.error(`[AI Router] ${provider.name} Failed: ${e.message}`);
            lastError = e;
        }
    }

    if (!lastError) throw new Error("No AI API Keys configured (Groq, Gemini, OpenRouter).");
    throw new Error(`All configured AI providers failed. Last Error: ${lastError.message}`);
}

module.exports = { generateContentWithFallback };
