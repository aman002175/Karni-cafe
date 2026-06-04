const crypto = require('crypto');

/**
 * Escape HTML special characters to prevent XSS in string-built HTML.
 * NOTE: Only intended for routes that manually concatenate HTML strings.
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

function sanitizePhone(phone) {
  if (phone === null || phone === undefined) return '';
  const s = String(phone).trim();
  if (!/^\d{10}$/.test(s)) return null;
  return s;
}

function sanitizeBooleanString(v) {
  return v === true || v === 'true' || v === '1' || v === 1;
}

function parseNumberSafe(v, { min = -Infinity, max = Infinity } = {}) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

function parseIntSafe(v, { min = -Infinity, max = Infinity } = {}) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseInt(String(v).trim(), 10);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

/**
 * CSRF Protection Middleware (simple, session-based)
 *
 * How it works:
 * - On every request: ensures a CSRF token exists in the session
 * - Attaches req.csrfToken() helper so route handlers can embed the token in HTML
 * - On unsafe methods (POST/PUT/PATCH/DELETE): validates the submitted token
 *   against the session token (via x-csrf-token header OR _csrf body field)
 *
 * IMPORTANT: Must be mounted AFTER express-session middleware.
 */
function csrfMiddleware(req, res, next) {
  // Step 1: Ensure session exists
  if (!req.session) {
    return next(new Error('CSRF middleware requires express-session'));
  }

  // Step 2: Generate and persist token if not already in session
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    // Force session save so the cookie is sent back on the GET response
    req.session.save((err) => {
      if (err) console.error('[CSRF] Session save error:', err);
    });
    console.log('🔐 [CSRF] New token generated');
  }

  // Step 3: Expose helper for embedding token in HTML templates
  req.csrfToken = () => req.session.csrfToken;

  // Step 4: Only validate on state-changing methods
  const unsafe = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  if (!unsafe) return next();

  // Step 5: Read submitted token (header takes priority over body field)
  const submittedToken =
    req.headers['x-csrf-token'] ||
    (req.body && typeof req.body === 'object' ? req.body._csrf : undefined);

  const sessionToken = req.session.csrfToken;

  console.log('🔍 [CSRF] Check:', {
    method: req.method,
    path: req.path,
    sessionToken: sessionToken ? sessionToken.slice(-8) : 'NONE',
    submittedToken: submittedToken ? String(submittedToken).slice(-8) : 'NONE',
    match: submittedToken === sessionToken
  });

  if (!submittedToken || submittedToken !== sessionToken) {
    console.log('⛔ [CSRF] BLOCKED - token mismatch');
    return res.status(403).send(
      '<html><body style="background:#0a0b10;color:#fff;display:flex;' +
      'justify-content:center;align-items:center;height:100vh;flex-direction:column;">' +
      '<h2>403 - CSRF token invalid</h2>' +
      '<p style="color:#aaa;font-size:0.9rem;">Please go back and try again.</p>' +
      '<a href="javascript:history.back()" style="color:#ff9f43;margin-top:10px;">← Go Back</a>' +
      '</body></html>'
    );
  }

  next();
}

/**
 * Returns CSRF middleware function.
 * Usage in server.js:  app.use(csrfProtection());
 * Or directly:         app.use(csrfMiddleware);
 */
function csrfProtection() {
  return csrfMiddleware;
}

module.exports = {
  escapeHtml,
  sanitizePhone,
  sanitizeBooleanString,
  parseNumberSafe,
  parseIntSafe,
  csrfProtection,
  csrfMiddleware
};
