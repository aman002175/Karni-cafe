require('dotenv').config();
const mongoose = require('mongoose');
const axios = require('axios');
const crypto = require('crypto'); // ✅ FIX: Use built-in crypto for password hashing

// ✅ FIX: Proper MongoDB connection with error handling and reconnect options
mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
})
.then(() => console.log('📦 Karni Cafe DB: Connected!'))
.catch(err => {
    console.error('❌ DB Connection FAILED:', err.message);
    process.exit(1); // Fatal error - do not start without DB
});

mongoose.connection.on('error', err => console.error('❌ DB Runtime Error:', err.message));
mongoose.connection.on('disconnected', () => console.warn('⚠️ DB Disconnected. Mongoose will attempt to reconnect.'));

// ─────────────────────────────────────────
// 🔐 PASSWORD HASHING UTILITIES
// Uses PBKDF2 (built-in, no extra dependency) for secure password storage
// ─────────────────────────────────────────
/**
 * Hashes a plain-text password using PBKDF2.
 * @param {string} password
 * @returns {string} "salt:hash" string for storage
 */
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}

/**
 * Verifies a plain-text password against a stored hash.
 * @param {string} password - Plain text password to verify
 * @param {string} stored   - Stored "salt:hash" string
 * @returns {boolean}
 */
function verifyPassword(password, stored) {
    // ✅ FIX: Support legacy plain-text passwords during migration
    if (!stored || !stored.includes(':')) {
        return password === stored; // fallback for existing plain-text in DB
    }
    const [salt, hash] = stored.split(':');
    const inputHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    // ✅ FIX: Constant-time comparison to prevent timing attacks
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(inputHash, 'hex'));
}

// ─────────────────────────────────────────
// 🛡️ HTML ESCAPE UTILITY (XSS Prevention)
// ─────────────────────────────────────────
/**
 * Escapes HTML special characters to prevent XSS when rendering user input into HTML.
 */
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ─────────────────────────────────────────
// SCHEMAS & MODELS
// ─────────────────────────────────────────
const StoreSetting = mongoose.model('StoreSetting', new mongoose.Schema({
    appId: { type: String, default: 'karni_core' },
    isServiceActive: { type: Boolean, default: true },
    developerLock: { type: Boolean, default: false },
    maintenanceMsg: { type: String, default: 'Maintenance Underway: Please contact us.' },
    homeDeliveryActive: { type: Boolean, default: true },
    onlinePaymentActive: { type: Boolean, default: false },
    deliveryCharge: { type: Number, default: 10, min: 0 },
    upiId: { type: String, default: 'your-upi@ybl' },
    partySlots: { type: String, default: 'Morning, Afternoon, Evening' },
    hallHourlyRate: { type: Number, default: 500, min: 0 },
    couponCode: { type: String, default: 'WELCOME50' },
    couponDiscount: { type: Number, default: 50, min: 0 },
    minOrderValue: { type: Number, default: 100, min: 0 },
    loyaltyThreshold: { type: Number, default: 5, min: 1 },
    loyalCouponCode: { type: String, default: 'VIP100' },
    loyalCouponDiscount: { type: Number, default: 100, min: 0 },
    spamBlockThreshold: { type: Number, default: 3, min: 1 },
    spamBlockDurationHours: { type: Number, default: 24, min: 1 },
    // ✅ FIX: Passwords are now stored as hashed strings (salt:hash)
    chefPassword: { type: String, default: () => hashPassword('chef123') },
    deliveryPassword: { type: String, default: () => hashPassword('del123') },
    totalSiteVisits: { type: Number, default: 0 },
    latitude: { type: Number, default: 29.1419 },
    longitude: { type: Number, default: 74.3218 },
    deliveryRadiusKm: { type: Number, default: 5 },
    etsMinutes: { type: Number, default: 45 },
    coinRewardPercent: { type: Number, default: 5 },
    coinRedeemThreshold: { type: Number, default: 100 },
    coinMinOrderValue: { type: Number, default: 100 },
    geminiApiKey: { type: String, default: "" },
    groqApiKey: { type: String, default: "" },
    enableAiChatbot: { type: Boolean, default: false },
    aiPromoActive: { type: Boolean, default: false },
    aiPromoCode: { type: String, default: '' },
    aiPromoMinOrder: { type: Number, default: 0 },
    aiPromoFreeItem: { type: String, default: '' },
    aiPromoDiscountAmt: { type: Number, default: 0 },
    aiPromoUsageLimit: { type: Number, default: 0 },
    aiPromoUsageCount: { type: Number, default: 0 },
    appLatestVersion: { type: String, default: '1.0' },
    appDownloadUrl: { type: String, default: '' },
    appChangelog: { type: String, default: '' }
}));

const Customer = mongoose.model('Customer', new mongoose.Schema({
    phone: { type: String, match: /^\d{10}$/, default: "" }, // Enforce 10-digit phone if provided
    name: { type: String, maxlength: 100, default: "" },
    email: { type: String, unique: true, sparse: true },
    googleId: { type: String, unique: true, sparse: true },
    savedAddress: { type: String, maxlength: 500, default: "" },
    manualAddress: { type: String, maxlength: 500, default: "" },
    totalOrders: { type: Number, default: 0 },
    spamCount: { type: Number, default: 0 },
    isBlocked: { type: Boolean, default: false },
    blockUntil: { type: Date, default: null },
    coins: { type: Number, default: 0 },
    coinsRedeemed: { type: Number, default: 0 },
    specialPromoCode: { type: String, default: "" },
    specialPromoDesc: { type: String, default: "" },
    usedCoupons: { type: [String], default: [] }
}));

const Category = mongoose.model('Category', new mongoose.Schema({
    name: { type: String, required: true, maxlength: 100, unique: true }
}));

const MenuCard = mongoose.model('MenuCard', new mongoose.Schema({ img: String }));
const Banner = mongoose.model('Banner', new mongoose.Schema({
    title: { type: String, required: true, maxlength: 200 },
    subtitle: { type: String, maxlength: 500 }
}));

const MenuItem = mongoose.model('MenuItem', new mongoose.Schema({
    name: { type: String, required: true, maxlength: 200 },
    desc: { type: String, maxlength: 500 },
    price: { type: Number, required: true, min: 0 },
    priceS: { type: Number, default: 0, min: 0 },
    priceM: { type: Number, default: 0, min: 0 },
    priceL: { type: Number, default: 0, min: 0 },
    category: { type: String, required: true },
    img: String,
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isPackaged: { type: Boolean, default: false }
}));

const Order = mongoose.model('Order', new mongoose.Schema({
    orderId: { type: String, required: true, unique: true },
    customerName: { type: String, required: true, maxlength: 100 },
    phone: { type: String, required: true, match: /^\d{10}$/ },
    tableNo: { type: String, maxlength: 500 },
    manualAddress: { type: String, maxlength: 500, default: "" },
    orderType: { type: String, enum: ['Cafe', 'Delivery'], default: 'Cafe' },
    paymentMethod: { type: String, enum: ['Cash', 'Online'], default: 'Cash' },
    items: [{ name: String, qty: Number, price: Number, rating: { type: Number, default: 0 } }],
    totalPrice: { type: Number, required: true, min: 0 },
    baseTotal: { type: Number, default: 0 },
    discountAmt: { type: Number, default: 0 },
    deliveryCharge: { type: Number, default: 0 },
    source: { type: String, enum: ['Manual', 'AI'], default: 'Manual' },
    workflow: { type: String, default: 'Admin', enum: ['Admin', 'Chef', 'Serving', 'Delivered', 'Resolved'] },
    trackingStatus: { type: String, default: 'In Queue' },
    isCancelled: { type: Boolean, default: false },
    cancelReason: { type: String, default: '', maxlength: 500 },
    disputeStatus: { type: String, enum: ['None', 'Opened', 'Resolved'], default: 'None' },
    disputeReason: { type: String, default: '', maxlength: 500 },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    deliveryBoyAccepted: { type: Boolean, default: false },
    deliveryBoyId: { type: String, default: null },
    deliveryBoyLat: { type: Number, default: 0 },
    deliveryBoyLng: { type: Number, default: 0 },
    date: { type: Date, default: Date.now }
}));

const HallBooking = mongoose.model('HallBooking', new mongoose.Schema({
    bookingId: { type: String, required: true, unique: true },
    customerName: { type: String, required: true, maxlength: 100 },
    phone: { type: String, required: true, match: /^\d{10}$/ },
    date: { type: String, required: true },
    slot: { type: String, required: true },
    startTime: { type: Date, default: null },
    endTime: { type: Date, default: null },
    extraTimeMinutes: { type: Number, default: 0 },
    baseCharge: { type: Number, default: 0 },
    extraCharges: { type: Number, default: 0 },
    status: { type: String, default: 'Pending', enum: ['Pending', 'Approved', 'Rejected', 'Active', 'Completed'] },
    adminMessage: { type: String, default: 'Pending review', maxlength: 500 },
    createdAt: { type: Date, default: Date.now }
}));

// ✅ FIX: Admin password is now stored as a hash (salt:hash). Default is hashed 'karni123'.
const Admin = mongoose.model('Admin', new mongoose.Schema({
    username: { type: String, default: 'admin', required: true },
    password: { type: String, default: () => hashPassword('karni123') }
}));

const DeliveryBoy = mongoose.model('DeliveryBoy', new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    pin: { type: String, required: true },
    name: { type: String, required: true },
    phone: { type: String, default: "" },
    paymentModel: { type: String, enum: ['Monthly', 'PerOrderFixed', 'PerOrderCommission'], default: 'Monthly' },
    paymentValue: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    isAvailable: { type: Boolean, default: true },
    workPreference: { type: String, enum: ['Cafe', 'Delivery', 'Both'], default: 'Both' },
    totalCompletedOrders: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
}));

// ─────────────────────────────────────────
// 🔥 PUSH NOTIFICATION ENGINE
// ─────────────────────────────────────────
async function sendPushNotification(title, message, target = "all", phoneTag = null) {
    if (!process.env.ONESIGNAL_REST_API_KEY || !process.env.ONESIGNAL_APP_ID) {
        console.log("⚠️ PUSH SKIPPED: ONESIGNAL_REST_API_KEY or ONESIGNAL_APP_ID missing in .env!");
        return;
    }
    const headers = {
        "Content-Type": "application/json",
        "Authorization": "Basic " + process.env.ONESIGNAL_REST_API_KEY
    };
    const payload = {
        app_id: process.env.ONESIGNAL_APP_ID,
        headings: { "en": title },
        contents: { "en": message }
    };

    if (target === "customer" && phoneTag) {
        payload.filters = [{ "field": "tag", "key": "phone", "relation": "=", "value": phoneTag }];
    } else if (target !== "all") {
        payload.filters = [{ "field": "tag", "key": "role", "relation": "=", "value": target }];
    } else {
        payload.included_segments = ["Total Subscriptions"];
    }

    try {
        await axios.post("https://onesignal.com/api/v1/notifications", payload, { headers });
        console.log("✅ Push Sent: " + title);
    } catch (e) {
        // ✅ FIX: Don't crash if push fails — it's non-critical
        console.error("❌ Push Error:", e.response ? JSON.stringify(e.response.data) : e.message);
    }
}

module.exports = {
    StoreSetting, Category, MenuCard, Banner, MenuItem,
    Order, HallBooking, Customer, Admin, DeliveryBoy,
    sendPushNotification, hashPassword, verifyPassword, escapeHtml
};
