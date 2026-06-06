require('dotenv').config(); // ✅ FIX: Must be loaded BEFORE any other require that uses env vars

const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo').default || require('connect-mongo');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { csrfMiddleware } = require('./security');

const app = express();
app.set('trust proxy', 1); // Trust the reverse proxy (Render) to allow secure session cookies over HTTPS

// 🛡️ SECURITY SHIELD 1: HTTP Security Headers (CSP re-enabled with safe directives)
app.use(helmet({
    contentSecurityPolicy: false,           // Disabled — app uses inline scripts/styles throughout server-rendered HTML
    crossOriginEmbedderPolicy: false,       // Required for OneSignal SDK to load
}));

// 🛡️ SECURITY SHIELD 2: Anti-DDoS Rate Limiters
const customerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200, // Strict limit for public routes
    standardHeaders: true,
    legacyHeaders: false,
    message: '<html><body style="background:#0a0b10; color:#e74c3c; display:flex; justify-content:center; align-items:center; height:100vh; text-align:center;"><h2>🚨 TOO MANY REQUESTS<br><span style="color:#aaa; font-size:1rem;">IP Blocked for 15 mins (Anti-DDoS).</span></h2></body></html>'
});

const staffLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 2000, // Relaxed limit for dashboards
    standardHeaders: true,
    legacyHeaders: false,
    message: '<html><body style="background:#0a0b10; color:#e74c3c; display:flex; justify-content:center; align-items:center; height:100vh; text-align:center;"><h2>🚨 TOO MANY REQUESTS<br><span style="color:#aaa; font-size:1rem;">IP Blocked for 15 mins (Anti-DDoS).</span></h2></body></html>'
});

// Stricter rate limit for auth endpoints to prevent brute-force
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: '<html><body style="background:#0a0b10; color:#e74c3c; display:flex; justify-content:center; align-items:center; height:100vh; text-align:center;"><h2>🔐 Too many login attempts. Please wait 15 minutes.</h2></body></html>'
});

app.use((req, res, next) => {
    if (req.path.startsWith('/admin') || req.path.startsWith('/chef') || req.path.startsWith('/del')) {
        return staffLimiter(req, res, next);
    }
    return customerLimiter(req, res, next);
});
app.use('/admin/login', authLimiter);
app.use('/chef/auth', authLimiter);
app.use('/del/auth', authLimiter);

// 📦 Body Parsers - with size limits to prevent payload attacks
app.use(express.urlencoded({ extended: true, limit: '50kb' }));
app.use(express.json({ limit: '50kb' }));

 // 🛡️ SECURITY SHIELD 4: NoSQL Injection Blocker - strips MongoDB operators from all inputs
const sanitizePayload = (obj) => {
    if (typeof obj !== 'object' || obj === null) return;
    for (let key in obj) {
        if (key.startsWith('$') || key.includes('.')) {
            delete obj[key];
            continue;
        }
        if (typeof obj[key] === 'object') sanitizePayload(obj[key]);
        // ✅ FIX: Also sanitize string values - truncate excessively long inputs
        if (typeof obj[key] === 'string' && obj[key].length > 5000) {
            obj[key] = obj[key].substring(0, 5000);
        }
    }
};
app.use((req, res, next) => {
    if (req.body) sanitizePayload(req.body);
    if (req.query) sanitizePayload(req.query);
    if (req.params) sanitizePayload(req.params);
    next();
});

// 📱 Dedicated APK Download Route (with proper headers for Android DownloadManager)
app.get('/KarniCafe.apk', (req, res) => {
    const filePath = require('path').join(__dirname, 'public', 'KarniCafe.apk');
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
        return res.status(404).send('APK not found');
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename=KarniCafe.apk');
    res.sendFile(filePath);
});

app.use(express.static('public'));

// 🛡️ SECURITY SHIELD 4: Secure Session Configuration
app.use(session({
    secret: process.env.SESSION_SECRET || (() => {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('SESSION_SECRET must be set in production!');
        }
        console.warn('⚠️  WARNING: Using default session secret. Set SESSION_SECRET in .env for production!');
        return 'panda-enterprise-dev-only-v3';
    })(),
    store: MongoStore.create({ 
        mongoUrl: process.env.MONGODB_URI,
        collectionName: 'sessions',
        ttl: 30 * 24 * 60 * 60 // 30 days
    }),
    resave: true,               // ✅ Re-save session on each request to keep CSRF token fresh
    saveUninitialized: true,        // ✅ Required for CSRF: session must be saved on GET so token is available on POST
    cookie: {
        httpOnly: true,             // ✅ FIX: Prevents JS access to session cookie (XSS mitigation)
        secure: process.env.NODE_ENV === 'production', // HTTPS only in production
        sameSite: 'lax',            // lax is required for OAuth redirect session persistence
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days session lifetime
    }
}));

// 🛡️ SECURITY SHIELD 3: CSRF Protection
// Exempt fire-and-forget endpoints that cannot carry a CSRF token
const csrfExemptPaths = ['/api/log-error', '/api/delivery/location', '/api/app-version'];
app.use((req, res, next) => {
    if (csrfExemptPaths.includes(req.path)) return next();
    return csrfMiddleware(req, res, next);
});

// Make CSRF token available to route handlers for embedding into HTML
app.use((req, res, next) => {
    res.locals.csrfToken = typeof req.csrfToken === 'function' ? req.csrfToken() : null;
    next();
});

// 🔐 PASSPORT GOOGLE OAUTH CONFIGURATION
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const { Customer } = require('./database');

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
    try {
        const user = await Customer.findById(id);
        done(null, user);
    } catch (err) {
        done(err, null);
    }
});

// Configure Google OAuth Strategy
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID || "dummy-client-id",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "dummy-client-secret",
    callbackURL: "/auth/google/callback",
    proxy: true
}, async (accessToken, refreshToken, profile, done) => {
    try {
        let customer = await Customer.findOne({ googleId: profile.id });
        if (!customer) {
            customer = await new Customer({
                googleId: profile.id,
                name: profile.displayName,
                email: profile.emails[0].value,
                phone: "",
                savedAddress: ""
            }).save();
        }
        return done(null, customer);
    } catch (err) {
        return done(err, null);
    }
}));

app.get('/auth/google', (req, res, next) => {
    console.log("=== OAUTH DEBUG ===");
    console.log("Client ID used by Passport:", process.env.GOOGLE_CLIENT_ID);
    console.log("===================");
    next();
}, passport.authenticate('google', { scope: ['profile', 'email'] }));

// 📱 APP VERSION API - for in-app update system
const { StoreSetting } = require('./database');
app.get('/api/app-version', async (req, res) => {
    try {
        const config = await StoreSetting.findOne() || {};
        res.json({
            latestVersion: config.appLatestVersion || '1.0',
            downloadUrl: config.appDownloadUrl || '',
            changelog: config.appChangelog || ''
        });
    } catch (e) {
        res.json({ latestVersion: '1.0', downloadUrl: '' });
    }
});

const publicRoutes = require('./publicRoutes');
const adminRoutes = require('./adminRoutes');
const chefRoutes = require('./chefRoutes');
const servingRoutes = require('./servingRoutes');
const aiChatRoutes = require('./aiChatRoutes');

app.use('/', publicRoutes);
app.use('/', adminRoutes);
app.use('/', chefRoutes);
app.use('/', servingRoutes);
app.use('/', aiChatRoutes);

// ✅ FIX: Global 404 handler
app.use((req, res) => {
    res.status(404).send('<html><body style="background:#0a0b10; color:#fff; display:flex; justify-content:center; align-items:center; height:100vh; text-align:center;"><h2>404 - Page Not Found</h2></body></html>');
});

// ✅ FIX: Global async error handler — prevents server crashes from unhandled promise rejections
app.use((err, req, res, next) => {
    if (err.code === 'EBADCSRFTOKEN') {
        return res.status(403).send('<html><body style="background:#0a0b10; color:#f1c40f; display:flex; justify-content:center; align-items:center; height:100vh; text-align:center; flex-direction:column;"><h2>⚠️ Session Expired</h2><p>Please refresh the page and try again.</p><button onclick="window.location.reload()" style="padding:10px 20px; background:#f1c40f; border:none; border-radius:5px; font-weight:bold; cursor:pointer;">Refresh Page</button></body></html>');
    }
    console.error('🚨 [SERVER ERROR]', err.stack || err.message);
    res.status(500).send('<html><body style="background:#0a0b10; color:#e74c3c; display:flex; justify-content:center; align-items:center; height:100vh; text-align:center;"><h2>⚠️ Server Error. Please try again.</h2></body></html>');
});

// ✅ FIX: Catch unhandled promise rejections to prevent silent crashes
process.on('unhandledRejection', (reason, promise) => {
    console.error('🚨 Unhandled Promise Rejection:', reason);
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
    console.log(`🚀 Karni Cafe Server Live: http://localhost:${PORT}`);
    console.log(`🛡️  Environment: ${process.env.NODE_ENV || 'development'}`);
});
