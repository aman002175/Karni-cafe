const express = require('express');
const router = express.Router();
const fs = require('fs');
const passport = require('passport');
const { StoreSetting, Category, MenuCard, MenuItem, Order, HallBooking, Customer, Banner, sendPushNotification } = require('./database');

const checkActive = async (req, res, next) => {
    const config = await StoreSetting.findOneAndUpdate({ appId: 'karni_core' }, { $inc: { totalSiteVisits: 1 } }, { returnDocument: 'after' });
    if (config && config.developerLock === true) {
        let msg = config.maintenanceMsg || "System maintenance is being performed.";
        return res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:450px; width:100%;} h1{margin-top:0; color:#ef4444; font-size:2rem; font-weight:700;} p{color:#4b5563; line-height:1.5;}</style></head><body><div class="card"><h1>⚠️ MAINTENANCE</h1><p>' + msg + '</p></div></body></html>');
    }
    if (config && config.isServiceActive === false) {
        return res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:450px; width:100%;} h2{margin-top:0; color:#ef4444; font-size:1.8rem; font-weight:700;} p{color:#4b5563; line-height:1.5;}</style></head><body><div class="card"><h2>⚠️ We are Closed</h2><p>Our ordering service is currently inactive. Please check back later!</p></div></body></html>');
    }
    next();
};

function getDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of the earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in km
}

const headStyles = '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body { font-family: "Poppins", sans-serif; background: #f9fafb; color: #111827; margin: 0; } .nav-bar { position: fixed; top: 0; width: 100%; height: 60px; background: #ffffff; z-index: 1000; display: flex; align-items: center; justify-content: space-between; padding: 0 20px; box-sizing: border-box; border-bottom: 1px solid #e5e7eb; box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); } .side-menu { position: fixed; top: 0; left: -100%; width: 280px; height: 100%; background: #ffffff; z-index: 2001; transition: 0.3s; padding: 60px 30px; box-sizing: border-box; border-right: 1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); } .side-menu.active { left: 0; } .side-menu a { display: block; color: #374151; font-size: 1.1rem; text-decoration: none; margin-bottom: 20px; font-weight: 600; transition: 0.2s; } .side-menu a:hover { color: #4f46e5; } .hero { height: 20vh; background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%); display: flex; align-items: center; justify-content: center; flex-direction: column; position: relative; margin-top: 95px; border-bottom: 1px solid #e5e7eb; } .hero h1, .hero p { margin: 0; } .cat-slider { position: sticky; top: 95px; background: #f9fafb; z-index: 900; overflow-x: auto; white-space: nowrap; padding: 12px 15px; border-bottom: 1px solid #e5e7eb; scroll-behavior: smooth; } .cat-slider::-webkit-scrollbar { display: none; } .cat-pill { display: inline-block; padding: 8px 18px; background: #ffffff; border-radius: 25px; color: #374151; text-decoration: none; margin-right: 10px; border: 1px solid #d1d5db; font-weight: 600; font-size: 0.9rem; transition: 0.2s; } .cat-pill:hover, .cat-pill.active { background: #4f46e5; color: #ffffff; border-color: #4f46e5; } .cat-title { color: #4f46e5; font-size: 1.8rem; font-weight: 700; margin: 30px 15px 15px; border-left: 4px solid #4f46e5; padding-left: 10px; } .menu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 15px; padding: 0 15px; } .scroll-hide { opacity: 0; transform: translateY(30px); transition: opacity 0.6s ease-out, transform 0.6s ease-out; } .scroll-show { opacity: 1; transform: translateY(0); } #advRobot { position: fixed; z-index: 100; pointer-events: auto; cursor: grab; touch-action: none; width: 65px; height: 85px; transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1), top 0.6s ease-out, left 0.6s ease-out; bottom: 20px; right: 20px; } #advRobot.dragging { cursor: grabbing; transition: none !important; } .adv-struggle { animation: rbStruggle 0.1s infinite alternate; } .adv-struggle .rb-arm-l { animation: rbFlailL 0.2s infinite alternate; } .adv-struggle .rb-arm-r { animation: rbFlailR 0.2s infinite alternate; } .adv-struggle .rb-leg-l { animation: rbKick 0.15s infinite alternate; } .adv-struggle .rb-leg-r { animation: rbKick 0.15s infinite alternate reverse; } .rb-leg-l, .rb-leg-r { transition: transform 0.3s; } .rb-head { transform-origin: center bottom; animation: rbBreathe 3s infinite ease-in-out; } .rb-eyes { animation: rbBlink 4s infinite; } .rb-arm-l { transform-origin: 60px 140px; transition: transform 0.3s; } .rb-arm-r { transform-origin: 140px 140px; transition: transform 0.3s; } .rb-body { animation: rbBreathe 3s infinite ease-in-out reverse; } .rb-mouth { transition: all 0.3s; fill: none; stroke: #fbbf24; stroke-width: 6; stroke-linecap: round; } .adv-idle .rb-mouth { d: path("M 80 95 Q 100 95 120 95"); } .adv-happy .rb-mouth { d: path("M 75 90 Q 100 110 125 90"); } .adv-sad .rb-mouth { d: path("M 80 105 Q 100 90 120 105"); } .adv-happy .rb-head { animation: rbHeadDown 0.3s forwards; } .adv-happy .rb-arm-l { animation: rbHoldDiary 0.3s forwards; } .adv-happy .rb-arm-r { animation: rbWrite 0.15s infinite alternate; } .adv-sad .rb-head { transform: translateY(10px) rotate(10deg); } .adv-sad .rb-arm-l { transform: rotate(20deg); } .adv-sad .rb-arm-r { transform: rotate(-20deg); } .adv-excited { animation: rbJump 0.6s infinite alternate; } @keyframes rbHeadDown { 100% { transform: translateY(5px) rotate(-15deg); } } @keyframes rbStruggle { 0% { transform: rotate(-5deg) translateX(-2px); } 100% { transform: rotate(5deg) translateX(2px); } } @keyframes rbFlailL { 0% { transform: rotate(-60deg); } 100% { transform: rotate(20deg); } } @keyframes rbFlailR { 0% { transform: rotate(60deg); } 100% { transform: rotate(-20deg); } } @keyframes rbKick { 0% { transform: rotate(-30deg); } 100% { transform: rotate(30deg); } } @keyframes rbBreathe { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } } @keyframes rbBlink { 0%, 96%, 98%, 100% { transform: scaleY(1); } 97%, 99% { transform: scaleY(0.1); } } @keyframes rbHoldDiary { 0% { transform: rotate(0deg); } 100% { transform: rotate(30deg) translateX(10px) translateY(-5px); } } @keyframes rbWrite { 0% { transform: rotate(-25deg) translateX(-15px) translateY(-5px); } 100% { transform: rotate(-35deg) translateX(-15px) translateY(-5px); } } @keyframes rbJump { 0% { transform: translateY(0); } 100% { transform: translateY(-40px); } } .food-card { background: #ffffff; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; border: 1px solid #e5e7eb; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05); transition: transform 0.2s, box-shadow 0.2s; } .food-card:hover { transform: translateY(-3px); box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); } .food-card img { width: 100%; height: 130px; object-fit: cover; border-bottom: 1px solid #e5e7eb; } .fc-content { padding: 10px; display: flex; flex-direction: column; flex: 1; justify-content: space-between; } .qty-box { display: flex; justify-content: space-between; align-items: center; background: #f3f4f6; padding: 5px; border-radius: 8px; margin-top: 10px; border: 1px solid #e5e7eb; } .qty-btn { background: #4f46e5; color: #ffffff; border: none; width: 35px; height: 35px; border-radius: 8px; font-weight: bold; font-size: 1.2rem; cursor: pointer; transition: 0.2s; } .qty-btn:hover { background: #3730a3; } .form-input { width: 100%; padding: 14px; margin-bottom: 12px; border-radius: 8px; border: 1px solid #d1d5db; background: #ffffff; color: #111827; box-sizing: border-box; font-family: inherit; transition: 0.2s; } .form-input:focus { border-color: #4f46e5; outline: none; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1); } .btn-primary { background: #1f2937; color: #ffffff; padding: 15px; border: none; border-radius: 8px; font-weight: bold; width: 100%; cursor: pointer; font-size: 1.1rem; font-family: inherit; transition: 0.2s; } .btn-primary:hover { background: #111827; } .btn-green { background: #10b981; color: #ffffff; padding: 12px; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-family: inherit; transition: 0.2s; } .btn-green:hover { background: #059669; } .footer { text-align: center; padding: 40px 20px; color: #4b5563; font-size: 0.9rem; border-top: 1px solid #e5e7eb; margin-top: 40px; background: #ffffff; } .footer a { color: #4b5563; text-decoration: none; margin: 0 10px; font-weight: 500; } .footer a:hover { color: #4f46e5; } .modal { display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(17, 24, 39, 0.7); backdrop-filter: blur(4px); z-index:3000; overflow-y:auto; padding:20px; box-sizing:border-box; } .type-btn { flex: 1; padding: 12px; border-radius: 8px; font-weight: bold; border: 1px solid #d1d5db; cursor: pointer; background: #ffffff; color: #374151; transition: 0.2s; } .type-btn.active { background: #4f46e5; color: #ffffff; border-color: #4f46e5; }</style>';
const osScript = '<script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script><script>window.OneSignalDeferred = window.OneSignalDeferred || []; window.OneSignalDeferred.push(async function(OneSignal) { await OneSignal.init({ appId: "e712d8a9-2801-4d45-807e-02f9d613661f", safari_web_id: "web.onesignal.auto.504512c8-952a-4d80-9d02-48e16e3cc659", notifyButton: { enable: true } }); }); function promptPush() { window.OneSignalDeferred.push(function(OneSignal) { OneSignal.Notifications.requestPermission(); alert("Customer Notifications Request Sent!"); }); } function setPhoneTag(phone) { window.OneSignalDeferred.push(function(OneSignal) { OneSignal.User.addTag("phone", phone); }); }</script>';

const masterLogicScript = `
<script>
let cart = {}; let oType = "Cafe"; let fee = 0; let discountAmt = 0; let coinsRedeemed = false;
window.onerror = function(msg, url, line) { fetch('/api/log-error', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({msg: msg, url: url, line: line, ua: navigator.userAgent}) }); return false; };

function animateFly(id) {
    let img = document.getElementById('img-' + id);
    let cartBtn = document.getElementById('orderBar');
    if (!img || !cartBtn) return;
    
    let clone = img.cloneNode();
    clone.style.position = 'fixed';
    clone.style.zIndex = '9999';
    clone.style.width = '60px';
    clone.style.height = '60px';
    clone.style.objectFit = 'cover';
    clone.style.borderRadius = '50%';
    clone.style.transition = 'all 0.8s cubic-bezier(0.25, 1, 0.5, 1)';
    
    let rect = img.getBoundingClientRect();
    clone.style.top = rect.top + 'px';
    clone.style.left = rect.left + 'px';
    
    document.body.appendChild(clone);
    
    setTimeout(() => {
        let cartRect = cartBtn.getBoundingClientRect();
        clone.style.top = (cartRect.top + 10) + 'px';
        clone.style.left = (cartRect.left + cartRect.width / 2 - 30) + 'px';
        clone.style.width = '10px';
        clone.style.height = '10px';
        clone.style.opacity = '0';
    }, 50);
    
    setTimeout(() => {
        clone.remove();
    }, 900);
}

function uQty(id, change) {
    try {
        let box = document.getElementById('box-' + id);
        let price = parseFloat(box.getAttribute('data-price'));
        let name = decodeURIComponent(box.getAttribute('data-name'));
        let sel = document.getElementById('size-' + id);
        if (sel) { price = parseFloat(sel.options[sel.selectedIndex].getAttribute('data-p')); name += ' (' + sel.value + ')'; }
        let key = id + (sel ? '-' + sel.value : '');
        if (!cart[key]) { cart[key] = { name: name, price: price, qty: 0, orgId: id }; }
        
        if (change === 1) { animateFly(id); const rb = document.getElementById('advRobot'); if(rb) { rb.className = 'adv-happy'; setTimeout(()=>{ if(!window.isDraggingRobot) rb.className = 'adv-idle'; }, 1500); } }
        
        cart[key].qty += change; if (cart[key].qty <= 0) { delete cart[key]; }
        let tQty = 0; for (let k in cart) { if (cart[k].orgId === id) tQty += cart[k].qty; }
        document.getElementById('qty-' + id).innerText = tQty; updateBar();
    } catch(e) { window.onerror('uQty Error: ' + e.message, window.location.href, 0); }
}

function updateBar() {
    let t = 0; let c = 0; for (let k in cart) { t += cart[k].price * cart[k].qty; c += cart[k].qty; }
    if (t === 0 || c === 0) { 
        discountAmt = 0; 
        coinsRedeemed = false;
        let cpnMsg = document.getElementById('cpnMsg'); if(cpnMsg) cpnMsg.innerHTML = ''; 
        let cpnCode = document.getElementById('cpnCode'); if(cpnCode) cpnCode.value = ''; 
        let redeemCheckbox = document.getElementById('redeemCoinsCheckbox');
        if (redeemCheckbox) redeemCheckbox.checked = false;
    }
    let f = t + (oType === 'Delivery' ? fee : 0) - discountAmt; if (f < 0) f = 0;
    let bar = document.getElementById('orderBar'); if (c > 0) { bar.style.display = 'block'; bar.innerText = '🛒 Checkout | ₹' + f; } else { bar.style.display = 'none'; }
    let mTotal = document.getElementById('modalTotal'); if(mTotal) mTotal.innerText = 'Total: ₹' + f;
    let fAmt = document.getElementById('fAmt'); if(fAmt) fAmt.value = f;
}

function setType(t) { 
    oType = t; 
    document.getElementById('tIn').value = t; 
    document.getElementById('btnC').className = t === 'Cafe' ? 'type-btn active' : 'type-btn'; 
    document.getElementById('btnD').className = t === 'Delivery' ? 'type-btn active' : 'type-btn'; 
    document.getElementById('locW').style.display = t === 'Delivery' ? 'block' : 'none'; 
    
    let locInput = document.getElementById('locIn');
    let gpsIcon = document.getElementById('gpsIconBtn');
    if (t === 'Cafe') {
        locInput.placeholder = "Table Number (e.g. Table 4)";
        if(gpsIcon) gpsIcon.style.display = 'none';
        locInput.style.paddingRight = '14px';
        if (locInput.value === window.savedUserAddress) {
            locInput.value = '';
        }
    } else {
        locInput.placeholder = "Delivery Address / Map Link";
        if(gpsIcon) gpsIcon.style.display = 'block';
        locInput.style.paddingRight = '40px';
        if (locInput.value === '' || locInput.value.startsWith('Table')) {
            locInput.value = window.savedUserAddress || '';
        }
    }
    updateBar(); 
}

function getGPS() {
    let locIn = document.getElementById('locIn'); locIn.value = 'Fetching GPS...';
    if(navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => { 
                locIn.value = 'https://maps.google.com/?q=' + pos.coords.latitude + ',' + pos.coords.longitude;
                document.getElementById('latIn').value = pos.coords.latitude;
                document.getElementById('lngIn').value = pos.coords.longitude;
            },
            (err) => { alert('Please turn on GPS or allow Location permission!'); locIn.value = ''; }
        );
    } else { alert('GPS not supported'); locIn.value = ''; }
}

function toggleCoinRedemption() {
    let chk = document.getElementById('redeemCoinsCheckbox');
    let cartTotal = 0; for(let k in cart){ cartTotal += cart[k].price * cart[k].qty; }
    if (chk && chk.checked && cartTotal < window.coinMinOrderValue) {
        alert('Minimum order value to redeem coins is ₹' + window.coinMinOrderValue);
        chk.checked = false;
        return;
    }
    coinsRedeemed = chk ? chk.checked : false;
    discountAmt = coinsRedeemed ? window.coinRedeemThreshold : 0;
    let cpnMsg = document.getElementById('cpnMsg');
    let cpnCodeField = document.getElementById('cpnCode');
    
    if (coinsRedeemed) {
        if (cpnMsg) cpnMsg.innerHTML = "<span style='color:#2ecc71;'><i class='fa-solid fa-coins'></i> Redeemed " + window.coinRedeemThreshold + " Karni Coins! (Saved ₹" + window.coinRedeemThreshold + ")</span>";
        if (cpnCodeField) cpnCodeField.value = '';
    } else {
        if (cpnMsg) cpnMsg.innerHTML = '';
    }
    updateBar();
}

function safeSubmit() { 
    try { 
        if(!document.getElementById('termsOrderCheck').checked) { alert("Please agree to the Terms & Conditions first."); return; }
        let nameIn = document.querySelector('input[name="name"]');
        let phIn = document.getElementById('phIn');
        if(!nameIn || !nameIn.value.trim()) { alert("Please enter your Full Name."); return; }
        if(!phIn || !phIn.value.trim() || phIn.value.trim().length !== 10) { alert("Please enter a valid 10-digit WhatsApp No."); return; }
        let locIn = document.getElementById('locIn');
        if(!locIn || !locIn.value.trim()) { alert("Please enter Table Number or Delivery Address."); return; }
        if(Object.keys(cart).length === 0) { alert("Cart is empty!"); return; } 
        document.getElementById('cData').value = JSON.stringify(cart); 
        document.getElementById('redeemCoinsIn').value = coinsRedeemed;
        let cpn = document.getElementById('cpnCode');
        let appIn = document.getElementById('appliedPromoIn');
        if(cpn && appIn) appIn.value = cpn.value.toUpperCase();
        setPhoneTag(phIn.value); 
        document.getElementById('mainForm').submit(); 
    } catch(e) { window.onerror('Submit Error: ' + e.message, window.location.href, 0); } 
}

async function applyCoupon() {
    // Clear coins redemption if user applies promo code
    let chk = document.getElementById('redeemCoinsCheckbox');
    if (chk && chk.checked) {
        chk.checked = false;
        coinsRedeemed = false;
    }

    let code = document.getElementById('cpnCode').value.toUpperCase(); let phone = document.getElementById('phIn').value; let msg = document.getElementById('cpnMsg');
    let cartTotal = 0; for(let k in cart){ cartTotal += cart[k].price * cart[k].qty; }
    if(cartTotal === 0) return msg.innerHTML = "<span style='color:#e74c3c;'>Cart is empty!</span>";
    msg.innerHTML = "Checking...";
    try {
        let res = await fetch('/api/apply-coupon', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrf || '' }, body: JSON.stringify({ code: code, phone: phone, total: cartTotal }) });
        let d = await res.json();
        if(d.s) { 
            discountAmt = d.disc || 0; 
            let freeMsg = d.freeItem ? (" + Free " + d.freeItem + " 🎁") : "";
            msg.innerHTML = "<span style='color:#2ecc71;'><i class='fa-solid fa-tags'></i> Coupon Applied! " + (d.disc > 0 ? "Saved ₹" + d.disc : "") + freeMsg + "</span>"; 
            updateBar(); 
        } 
        else { discountAmt = 0; msg.innerHTML = "<span style='color:#e74c3c;'>❌ " + d.err + "</span>"; updateBar(); }
    } catch(e) { window.onerror('Coupon Error: ' + e.message, window.location.href, 0); }
}

async function track() {
    let q = document.getElementById('tQ').value.toUpperCase(); let b = document.getElementById('tR'); b.innerHTML = "Searching...";
    try {
        let res = await fetch('/api/track?q=' + q); let d = await res.json();
        if(!d.s) { b.innerHTML = "<p style='color:#e74c3c;'>Not found</p>"; return; }
        if(d.type === 'Hall') { b.innerHTML = "<h3 style='color:#ff9f43;'>Hall: " + d.st + "</h3><p>" + d.msg + "</p><p>ID: " + d.id + "</p>"; } 
        else {
            let pb = (d.pay === "Online" && !d.c && d.st !== "Delivered") ? "<a href='upi://pay?pa=" + d.upi + "&pn=KarniCafe&am=" + d.amt + "&cu=INR&tn=" + d.id + "'><button class='btn-primary' style='margin-top:10px;'>PAY UPI</button></a>" : "";
            let cb = (d.canCancel) ? "<button onclick='cancelOrder(\\"" + d.id + "\\")' style='background:#e74c3c; color:#fff; width:100%; padding:10px; border:none; border-radius:8px; margin-top:10px; font-weight:bold;'>CANCEL ORDER</button>" : "";
            b.innerHTML = "<h3 style='color:" + (d.c ? "#e74c3c" : "#2ecc71") + ";'>Status: " + d.st + "</h3>" + (d.c ? "<p style='color:#e74c3c;'>Reason: " + d.rs + "</p>" : "") + "<p>ID: " + d.id + " | ₹" + d.amt + "</p>" + pb + cb;
        }
    } catch(e) { b.innerHTML = "<p style='color:#e74c3c;'>Error occurred!</p>"; window.onerror('Track Error: ' + e.message, window.location.href, 0); }
}
async function cancelOrder(id) { let r = prompt("Please enter a reason for cancellation:"); if(!r) return; document.getElementById('tR').innerHTML = "Cancelling..."; await fetch('/api/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrf || '' }, body: JSON.stringify({ id: id, reason: r }) }); track(); }
let currentTargetCard = null;
window.isDraggingRobot = false;
let dragStartX = 0, dragStartY = 0;
let initialRobotX = 0, initialRobotY = 0;
let hasMovedRobot = false;
let isAnimating = false;

document.addEventListener('scroll', () => {
    const robot = document.getElementById('advRobot');
    if(!robot || isAnimating || window.isDraggingRobot) return;
    if(window.scrollY % 15 !== 0) return; 
    const cards = document.querySelectorAll('.food-card');
    let vCards = [];
    cards.forEach(c => {
        const r = c.getBoundingClientRect();
        if(r.top >= 60 && r.bottom <= window.innerHeight) vCards.push(c);
    });
    if(vCards.length > 0) {
        const rCard = vCards[Math.floor(Math.random() * vCards.length)];
        if(currentTargetCard === rCard) return;
        currentTargetCard = rCard;
        const rect = rCard.getBoundingClientRect();
        const absoluteTop = rect.top + window.scrollY;
        const absoluteLeft = rect.left + window.scrollX;
        const absoluteRight = rect.right + window.scrollX;
        robot.style.position = 'absolute';
        robot.style.bottom = 'auto'; 
        robot.style.right = 'auto';
        if(Math.random() > 0.5) {
            robot.style.top = (absoluteTop + 30) + 'px';
            robot.style.left = (absoluteRight + 5) + 'px'; 
        } else {
            robot.style.top = (absoluteTop + 30) + 'px';
            robot.style.left = (absoluteLeft - 85) + 'px';
        }
    } else {
        robot.style.position = 'fixed';
        robot.style.top = 'auto'; robot.style.left = 'auto'; robot.style.bottom = '20px'; robot.style.right = '20px';
        currentTargetCard = null;
    }
});

document.addEventListener("DOMContentLoaded", function() {
    if(window.IntersectionObserver) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add('scroll-show'); });
        }, { threshold: 0.1 });
        setTimeout(() => {
            document.querySelectorAll('.food-card').forEach(el => { el.classList.add('scroll-hide'); observer.observe(el); });
        }, 500);
    }
    const robotEl = document.getElementById('advRobot');
    if(robotEl) {
        const startDrag = (e) => {
            if(e.type === 'touchstart') e.preventDefault();
            window.isDraggingRobot = true;
            hasMovedRobot = false;
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            dragStartX = clientX;
            dragStartY = clientY;
            const rect = robotEl.getBoundingClientRect();
            initialRobotX = rect.left;
            initialRobotY = rect.top;
            robotEl.classList.add('dragging', 'adv-struggle');
            robotEl.classList.remove('adv-idle', 'adv-happy', 'adv-sad', 'adv-excited');
            robotEl.style.position = 'fixed';
            robotEl.style.top = initialRobotY + 'px';
            robotEl.style.left = initialRobotX + 'px';
            robotEl.style.bottom = 'auto'; robotEl.style.right = 'auto';
        };
        const moveDrag = (e) => {
            if(!window.isDraggingRobot) return;
            hasMovedRobot = true;
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            const dx = clientX - dragStartX;
            const dy = clientY - dragStartY;
            robotEl.style.left = (initialRobotX + dx) + 'px';
            robotEl.style.top = (initialRobotY + dy) + 'px';
        };
        const endDrag = (e) => {
            if(!window.isDraggingRobot) return;
            window.isDraggingRobot = false;
            robotEl.classList.remove('dragging', 'adv-struggle');
            if(!hasMovedRobot) {
                const emotions = ['adv-happy', 'adv-sad', 'adv-excited', 'adv-idle'];
                const rEmotion = emotions[Math.floor(Math.random() * emotions.length)];
                robotEl.className = rEmotion;
                setTimeout(() => { if(!window.isDraggingRobot) robotEl.className = 'adv-idle'; }, 2000);
            } else {
                robotEl.className = 'adv-idle';
                currentTargetCard = null;
            }
        };
        robotEl.addEventListener('mousedown', startDrag);
        document.addEventListener('mousemove', moveDrag);
        document.addEventListener('mouseup', endDrag);
        robotEl.addEventListener('touchstart', startDrag, {passive: false});
        document.addEventListener('touchmove', moveDrag, {passive: false});
        document.addEventListener('touchend', endDrag);
    }
});
</script>`;

router.post('/api/log-error', (req, res) => { fs.appendFileSync('debug-logs.txt', '[FRONTEND BUG] ' + new Date().toLocaleString() + '\nDevice: ' + req.body.ua + '\nError: ' + req.body.msg + '\nFile: ' + req.body.url + ' | Line: ' + req.body.line + '\n---------------------------\n'); res.json({ s: true }); });

// --- GOOGLE OAUTH ROUTES ---
router.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

router.get('/auth/google/callback', 
    passport.authenticate('google', { failureRedirect: '/account' }),
    (req, res) => {
        res.redirect('/account');
    }
);

router.get('/logout', (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err);
        req.session.destroy(() => {
            res.redirect('/');
        });
    });
});

router.get('/', checkActive, async (req, res) => {
    if (req.user && (!req.user.phone || !req.user.manualAddress)) {
        return res.send('<script>alert("Please complete your profile by providing your WhatsApp number and Manual Delivery Address before ordering."); window.location="/account";</script>');
    }
    const items = await MenuItem.find(); const categories = await Category.find();
    const menuPhotos = await MenuCard.find(); const config = await StoreSetting.findOne({ appId: 'karni_core' });
    const banners = await Banner.find();

    // Sales Popularity Counter (ordered last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentOrders = await Order.find({ date: { $gte: sevenDaysAgo } });
    const itemPopularity = {};
    recentOrders.forEach(o => {
        if (o.items) {
            o.items.forEach(it => {
                itemPopularity[it.name] = (itemPopularity[it.name] || 0) + it.qty;
            });
        }
    });

    let bannerHTML = '';
    if (banners && banners.length > 0) {
        let slides = banners.map(b => `
            <div style="background: #ffffff; border: 1px solid #e5e7eb; padding: 15px 20px; border-radius: 12px; margin: 15px; display: inline-block; min-width: 280px; text-align: left; vertical-align: top; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05);">
                <div style="color: #4f46e5; font-weight: bold; font-size: 1.1rem; margin-bottom: 5px;">🔥 ${b.title}</div>
                <div style="color: #4b5563; font-size: 0.9rem;">${b.subtitle}</div>
            </div>
        `).join('');
        bannerHTML = `<div style="overflow-x: auto; white-space: nowrap; padding: 5px 0; scrollbar-width: none; -ms-overflow-style: none;">${slides}</div>`;
    }

    const topCustomers = await Customer.find({ totalOrders: { $gt: 0 } }).sort({ totalOrders: -1 }).limit(5);
    const promoCustomers = await Customer.find({ specialPromoCode: { $ne: "" } }).sort({ totalOrders: -1 }).limit(5);

    // 📱 Detect if request is from the Karni Cafe App
    const ua = req.headers['user-agent'] || '';
    const appMatch = ua.match(/KarniCafeApp\/([\d.]+)/);
    const isApp = !!appMatch;
    const appCurrentVersion = appMatch ? appMatch[1] : '0';

    let marqueeTexts = [];
    topCustomers.forEach(c => {
        marqueeTexts.push(`⭐ ${c.name || 'User'} is a Top Foodie with ${c.totalOrders} orders!`);
    });
    promoCustomers.forEach(c => {
        marqueeTexts.push(`🎉 ${c.name || 'User'} received a VIP Promo: ${c.specialPromoDesc}!`);
    });

    if (marqueeTexts.length === 0) {
        marqueeTexts.push("🔥 Welcome to Karni Cafe! Join our VIP Club to earn Rewards, Coins & Special Promos! 🔥");
        marqueeTexts.push("🛵 Fast & Fresh Delivery right to your door! Order Now!");
    }

    let marqueeHTML = '';
    if (marqueeTexts.length > 0) {
        marqueeHTML = `<div id="topMarquee" style="position:fixed; top:60px; left:0; width:100%; background:#111827; color:#f59e0b; padding:8px 0; font-size:0.95rem; font-weight:600; z-index:999;"><marquee behavior="scroll" direction="left" scrollamount="6">${marqueeTexts.join('&nbsp;&nbsp;&nbsp;&nbsp;⭐&nbsp;&nbsp;&nbsp;&nbsp;')}</marquee></div>`;
    }

    // 📱 App Update Check Script (only injected when accessed from app)
    let appUpdateScript = '';
    if (isApp) {
        appUpdateScript = `
        <div id="appUpdatePopup" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.7); z-index:10000; justify-content:center; align-items:center;">
            <div class="card" style="background:#fff; max-width:380px; width:90%; text-align:center; box-sizing:border-box; max-height:85vh; overflow-y:auto;">
                <div style="font-size:3rem; margin-bottom:10px;">🚀</div>
                <h2 style="margin:10px 0; color:#111827; font-family:'Bebas Neue'; letter-spacing:1px; font-size:1.8rem;">New Update Available!</h2>
                <p style="color:#4b5563; font-size:0.95rem; margin-bottom:5px;">Current: v${appCurrentVersion}</p>
                <p style="color:#10b981; font-size:1.1rem; font-weight:700; margin-bottom:10px;" id="appNewVer"></p>
                <div id="appChangelog" style="display:none; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:12px 15px; margin-bottom:15px; text-align:left;">
                    <p style="color:#166534; font-weight:700; font-size:0.85rem; margin:0 0 8px 0;">✨ What's New:</p>
                    <div id="appChangelogList" style="color:#374151; font-size:0.85rem; line-height:1.7;"></div>
                </div>
                <a id="appDownloadBtn" href="#" class="btn-primary" style="display:block; width:100%; box-sizing:border-box; text-decoration:none; padding:14px; font-size:1.1rem;">⬇️ Download Update</a>
                <div onclick="document.getElementById('appUpdatePopup').style.display='none';" style="margin-top:15px; color:#6b7280; cursor:pointer; font-weight:600;">Later</div>
            </div>
        </div>
        <script>
        (function(){
            var cv = '${appCurrentVersion}';
            fetch('/api/app-version').then(r=>r.json()).then(d=>{
                if(d.latestVersion && d.latestVersion !== cv && d.downloadUrl) {
                    var sv = d.latestVersion.split('.').map(Number);
                    var cv2 = cv.split('.').map(Number);
                    var isNewer = false;
                    for(var i=0;i<Math.max(sv.length,cv2.length);i++){
                        var s=sv[i]||0, c=cv2[i]||0;
                        if(s>c){isNewer=true;break;}
                        if(s<c){break;}
                    }
                    if(isNewer){
                        document.getElementById('appNewVer').innerText='Latest: v'+d.latestVersion;
                        document.getElementById('appDownloadBtn').href=d.downloadUrl;
                        if(d.changelog && d.changelog.trim()) {
                            var lines = d.changelog.split('\\n').filter(function(l){return l.trim();});
                            var html = lines.map(function(l){return '<div style="padding:3px 0;">• '+l.trim()+'</div>';}).join('');
                            document.getElementById('appChangelogList').innerHTML = html;
                            document.getElementById('appChangelog').style.display = 'block';
                        }
                        document.getElementById('appUpdatePopup').style.display='flex';
                    }
                }
            }).catch(function(){});
        })();
        </script>`;
    }

    let loginPopupHTML = '';
    if (!req.user) {
        loginPopupHTML = `
        <div id="loginPromoPopup" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); z-index:9999; display:flex; justify-content:center; align-items:center; opacity:0; pointer-events:none; transition:opacity 0.4s;">
            <div class="card" style="background:#fff; max-width:350px; width:90%; text-align:center; transform:translateY(30px); transition:transform 0.4s; position:relative; pointer-events:auto; box-sizing:border-box;">
                <div onclick="document.getElementById('loginPromoPopup').style.opacity='0'; setTimeout(()=>document.getElementById('loginPromoPopup').style.display='none',400);" style="position:absolute; top:10px; right:15px; font-size:1.8rem; color:#9ca3af; cursor:pointer;">&times;</div>
                <div style="font-size:3rem; margin-top:-40px; background:#fff; border-radius:50%; width:80px; height:80px; line-height:80px; margin-left:auto; margin-right:auto; box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);">🎁</div>
                <h2 style="margin:10px 0; color:#111827; font-family:'Bebas Neue'; letter-spacing:1px; font-size:2rem;">Join VIP Club!</h2>
                <p style="color:#4b5563; font-size:0.95rem; line-height:1.5; margin-bottom:15px;">Create an account to unlock exclusive benefits:</p>
                <ul style="text-align:left; color:#374151; font-size:0.9rem; margin-bottom:25px; padding-left:20px; line-height:1.8;">
                    <li>🪙 <b>Earn Karni Coins</b> on every order</li>
                    <li>🎟️ Receive <b>Special Promos</b></li>
                    <li>📍 <b>Live Track</b> your food</li>
                </ul>
                <a href="/account" class="btn-primary" style="display:block; width:100%; box-sizing:border-box; text-decoration:none; padding:14px; font-size:1.1rem;">Login / Register Now</a>
            </div>
        </div>
        <script>
            setTimeout(() => {
                const pop = document.getElementById('loginPromoPopup');
                if (pop) { pop.style.opacity = '1'; pop.querySelector('.card').style.transform = 'translateY(0)'; pop.style.pointerEvents = 'auto'; }
            }, 2000);
        </script>
        `;
    }

    let catRibbonHTML = '<div class="cat-slider">' + categories.map(c => '<a href="#sec-'+c.name.replace(/\s/g,'')+'" class="cat-pill">'+c.name+'</a>').join('') + '</div>';
    let slotOptions = config.partySlots.split(',').map(s => '<option value="'+s.trim()+'">'+s.trim()+'</option>').join('');

    let menuHTML = categories.map(cat => {
        let catItems = items.filter(i => i.category === cat.name); if(catItems.length===0) return '';
        let cards = catItems.map(i => {
            let baseP = i.price || 0; let pS = i.priceS || 0; let pM = i.priceM || 0; let pL = i.priceL || 0;
            let safeName = encodeURIComponent(i.name || "Item"); 
            
            // Item details badges (Rating + Recent popularity count)
            let avgRating = i.ratingCount > 0 ? (i.ratingSum / i.ratingCount).toFixed(1) : null;
            let ratingBadge = avgRating 
                ? `<span style="color:#f59e0b; font-size:0.85rem; font-weight:bold;"><i class="fa-solid fa-star"></i> ${avgRating} <span style="color:#9ca3af; font-size:0.75rem; font-weight:normal;">(${i.ratingCount})</span></span>` 
                : `<span style="color:#d1d5db; font-size:0.8rem;"><i class="fa-regular fa-star"></i> New</span>`;
            let recentCount = itemPopularity[i.name] || 0;
            let popularityBadge = recentCount >= 2 ? `<span style="font-size: 0.75rem; color: #ff4d4d; font-weight: bold;"><i class="fa-solid fa-fire"></i> ${recentCount} sold</span>` : '';
            
            let badgesLine = (ratingBadge || popularityBadge) ? `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">${ratingBadge}${popularityBadge}</div>` : '';

            let priceUI = (pS > 0) ? '<select class="form-input" style="padding:5px; margin:5px 0;" id="size-'+i._id+'"><option value="S" data-p="'+pS+'">S - ₹'+pS+'</option><option value="M" data-p="'+pM+'">M - ₹'+pM+'</option><option value="L" data-p="'+pL+'">L - ₹'+pL+'</option></select>' : '<div style="color:#111827; font-weight:bold; font-size:1.1rem; margin:5px 0;">₹'+baseP+'</div>';
            let desc = i.desc ? '<small style="color:#888; font-size:0.75rem; display:block; margin-bottom:5px;">'+i.desc+'</small>' : '';
            return '<div class="food-card" id="card-'+i._id+'"><img src="'+i.img+'" id="img-'+i._id+'"><div class="fc-content"><b style="font-size:1.1rem;">'+i.name+'</b>'+desc+badgesLine+priceUI+'<div class="qty-box" data-name="'+safeName+'" data-price="'+baseP+'" id="box-'+i._id+'"><button class="qty-btn" onclick="uQty(\''+i._id+'\', -1)">-</button><span id="qty-'+i._id+'" style="font-weight:bold; font-size:1.2rem;">0</span><button class="qty-btn" onclick="uQty(\''+i._id+'\', 1)">+</button></div></div></div>';
        }).join('');
        return '<h2 class="cat-title" id="sec-'+cat.name.replace(/\s/g,'')+'">'+cat.name+'</h2><div class="menu-grid">'+cards+'</div>';
    }).join('');

    let physicalMenuHtml = menuPhotos.map(m => '<img src="'+m.img+'" style="width:100%; border-radius:10px; margin-bottom:15px;">').join('');

    // User details injection
    let userName = req.user ? req.user.name : '';
    let userPhone = req.user ? req.user.phone : '';
    let userAddress = req.user ? req.user.savedAddress : '';

    // Professional Profile and Coins indicators right next to Bell icon
    let navHeaderIcons = '';
    if (req.user) {
        navHeaderIcons = `
        <div style="display:flex; gap:15px; align-items:center;">
            <a href="/KarniCafe.apk" download style="background:#4f46e5; color:white; font-size:0.7rem; font-weight:bold; padding:4px 8px; border-radius:12px; text-decoration:none; display:flex; align-items:center; gap:4px;">
              <i class="fa-brands fa-android"></i> APP
            </a>
            <a href="/account" style="color:#4f46e5; font-size:1.6rem; text-decoration:none; display:flex; align-items:center; gap:8px;" title="My Profile">
                <i class="fa-solid fa-circle-user"></i>
                <span style="font-size:0.9rem; font-weight:bold; color:#4f46e5; background:#e0e7ff; padding:2px 8px; border-radius:10px;">🪙 ${req.user.coins || 0}</span>
            </a>
            <i class="fa-solid fa-bell" style="color:#374151; font-size:20px; cursor:pointer;" onclick="promptPush()"></i>
        </div>`;
    } else {
        navHeaderIcons = `
        <div style="display:flex; gap:15px; align-items:center;">
            <a href="/KarniCafe.apk" download style="background:#4f46e5; color:white; font-size:0.7rem; font-weight:bold; padding:4px 8px; border-radius:12px; text-decoration:none; display:flex; align-items:center; gap:4px;">
              <i class="fa-brands fa-android"></i> APP
            </a>
            <a href="/account" style="color:#374151; font-size:1.6rem; text-decoration:none;" title="Login / Register"><i class="fa-solid fa-circle-user" style="opacity:0.7;"></i></a>
            <i class="fa-solid fa-bell" style="color:#374151; font-size:20px; cursor:pointer;" onclick="promptPush()"></i>
        </div>`;
    }

    // Conditionally render Profile link in sidebar as well
    let accountSidebarLink = req.user 
        ? `<a href="/account"><i class="fa-solid fa-circle-user" style="color:#4f46e5;"></i> My Profile</a>`
        : `<a href="/account" style="color:#4f46e5; font-weight:bold;"><i class="fa-brands fa-google"></i> Login with Google</a>`;

    // Dynamic loyalty coin redemption UI block on checkout
    let coinsBoxHTML = '';
    if (req.user) {
        let redeemThreshold = config.coinRedeemThreshold || 100;
        coinsBoxHTML = `
        <div id="coinRedemptionBox" style="display:${req.user.coins >= redeemThreshold ? 'block' : 'none'}; background:#f3f4f6; padding:15px; border-radius:8px; border:1px solid #e5e7eb; margin-bottom:12px;">
            <label style="display:flex; align-items:center; gap:10px; cursor:pointer; color:#111827; margin:0;">
                <input type="checkbox" id="redeemCoinsCheckbox" style="transform:scale(1.3); cursor:pointer;" onchange="toggleCoinRedemption()">
                <span style="font-size:0.85rem;">Redeem ${redeemThreshold} Karni Coins for ₹${redeemThreshold} Discount! <br><small style="color:#6b7280;">(Balance: 🪙 ${req.user.coins})</small></span>
            </label>
        </div>`;
    }

    let autoRatingScript = '';
    if (req.user) {
        const unratedCompleted = await Order.findOne({ 
            phone: req.user.phone, 
            rating: 0, 
            isCancelled: false, 
            trackingStatus: { $in: ['Completed', 'Delivered'] }
        }).sort({ date: -1 });

        if (unratedCompleted) {
            let encodedItems = encodeURIComponent(JSON.stringify(unratedCompleted.items.map(i=>i.name)));
            autoRatingScript = `<script>
                window.addEventListener('DOMContentLoaded', () => {
                    setTimeout(() => {
                        if(typeof openRatingModal === 'function') {
                            openRatingModal('${unratedCompleted.orderId}', '${encodedItems}');
                        }
                    }, 1000);
                });
            </script>`;
        }
    }
    // Build app version badge for sidebar (only shown in app)
    const appVersionBadge = isApp ? `<div style="position:absolute; bottom:20px; left:30px; right:30px; text-align:center; color:#9ca3af; font-size:0.8rem; border-top:1px solid #e5e7eb; padding-top:15px;"><i class="fa-solid fa-mobile-screen"></i> Karni Cafe App v${appCurrentVersion}</div>` : '';

    let chatbotHTML = '';
    if (config.enableAiChatbot || process.env.GEMINI_API_KEY) {
        chatbotHTML = `
        <div id="aiChatBtn" onclick="toggleChat()" style="position:fixed; bottom:80px; right:20px; width:60px; height:60px; background:linear-gradient(135deg, #6366f1, #a855f7); border-radius:50%; box-shadow:0 10px 20px rgba(99,102,241,0.4); display:flex; justify-content:center; align-items:center; cursor:pointer; z-index:1000; animation: bounce 2s infinite;">
            <i class="fa-solid fa-robot" style="color:white; font-size:28px;"></i>
        </div>
        <div id="aiChatBox" style="position:fixed; bottom:150px; right:20px; width:350px; height:500px; max-height:70vh; background:white; border-radius:15px; box-shadow:0 10px 30px rgba(0,0,0,0.15); display:none; flex-direction:column; z-index:1000; border:1px solid #e5e7eb; overflow:hidden;">
            <div style="background:linear-gradient(135deg, #6366f1, #a855f7); padding:15px; color:white; font-weight:bold; display:flex; justify-content:space-between; align-items:center;">
                <span><i class="fa-solid fa-robot"></i> Karni Cafe AI Assistant</span>
                <div>
                    <i class="fa-solid fa-trash" onclick="clearChat()" style="cursor:pointer; font-size:1.1rem; margin-right:15px;" title="Clear Chat"></i>
                    <i class="fa-solid fa-times" onclick="toggleChat()" style="cursor:pointer; font-size:1.2rem;" title="Close"></i>
                </div>
            </div>
            <div id="aiChatMessages" style="flex:1; padding:15px; overflow-y:auto; display:flex; flex-direction:column; gap:10px; background:#f9fafb;">
                <div style="background:#e0e7ff; color:#3730a3; padding:10px 15px; border-radius:15px 15px 15px 0; max-width:85%; align-self:flex-start; font-size:0.9rem;">
                    Hello! Main Karni Cafe ka AI assistant hoon. Main aapka order lene mein help kar sakta hoon. Aaj kya khayenge? 😊
                </div>
            </div>
            <div style="padding:15px; background:white; border-top:1px solid #e5e7eb; display:flex; gap:10px; align-items:center;">
                <input id="aiChatInput" type="text" placeholder="Type your order..." style="flex:1; border:1px solid #e5e7eb; padding:10px 15px; border-radius:20px; outline:none; font-size:0.9rem;" onkeypress="if(event.key==='Enter') sendAiMessage()">
                <button onclick="sendAiMessage()" style="background:#4f46e5; color:white; border:none; width:40px; height:40px; border-radius:50%; cursor:pointer; display:flex; justify-content:center; align-items:center;"><i class="fa-solid fa-paper-plane"></i></button>
            </div>
        </div>
        <style>@keyframes bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }</style>
        <script>
            let chatHistory = JSON.parse(localStorage.getItem('karniAiChat')) || [];
            
            window.addEventListener('load', () => {
                chatHistory.forEach(msg => {
                    appendMsg(msg.parts[0].text, msg.role === 'user');
                });
            });

            function clearChat() {
                if(confirm("Are you sure you want to clear the chat?")) {
                    localStorage.removeItem('karniAiChat');
                    chatHistory = [];
                    const msgs = document.getElementById('aiChatMessages');
                    msgs.innerHTML = '<div style="background:#e0e7ff; color:#3730a3; padding:10px 15px; border-radius:15px 15px 15px 0; max-width:85%; align-self:flex-start; font-size:0.9rem;">Hello! Main Karni Cafe ka AI assistant hoon. Main aapka order lene mein help kar sakta hoon. Aaj kya khayenge? 😊</div>';
                }
            }

            function toggleChat() {
                const box = document.getElementById('aiChatBox');
                box.style.display = box.style.display === 'none' || box.style.display === '' ? 'flex' : 'none';
            }
            function appendMsg(text, isUser) {
                const msgs = document.getElementById('aiChatMessages');
                const div = document.createElement('div');
                div.style.padding = '10px 15px';
                div.style.borderRadius = isUser ? '15px 15px 0 15px' : '15px 15px 15px 0';
                div.style.maxWidth = '85%';
                div.style.fontSize = '0.9rem';
                div.style.marginBottom = '10px';
                if(isUser) {
                    div.style.background = '#4f46e5'; div.style.color = 'white'; div.style.alignSelf = 'flex-end';
                } else {
                    div.style.background = '#e0e7ff'; div.style.color = '#3730a3'; div.style.alignSelf = 'flex-start';
                }
                div.innerText = text;
                msgs.appendChild(div);
                msgs.scrollTop = msgs.scrollHeight;
            }
            async function sendAiMessage() {
                const input = document.getElementById('aiChatInput');
                const text = input.value.trim();
                if(!text) return;
                appendMsg(text, true);
                input.value = '';
                chatHistory.push({ role: 'user', parts: [{ text: text }] });
                localStorage.setItem('karniAiChat', JSON.stringify(chatHistory));
                
                const msgs = document.getElementById('aiChatMessages');
                const loadId = 'load-' + Date.now();
                msgs.innerHTML += '<div id="'+loadId+'" style="align-self:flex-start; color:#6b7280; font-size:0.8rem; margin-bottom:10px;"><i class="fa-solid fa-circle-notch fa-spin"></i> AI is thinking...</div>';
                msgs.scrollTop = msgs.scrollHeight;
                
                try {
                    const res = await fetch('/api/ai-chat', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrf || '' },
                        body: JSON.stringify({ messages: chatHistory, cart: cart })
                    });
                    const data = await res.json();
                    document.getElementById(loadId).remove();
                    
                    if(data.error) {
                        appendMsg(data.error, false);
                    } else {
                        if(data.reply) {
                            appendMsg(data.reply, false);
                            chatHistory.push({ role: 'model', parts: [{ text: data.reply }] });
                            localStorage.setItem('karniAiChat', JSON.stringify(chatHistory));
                        }
                        
                        if(data.cartUpdates) {
                            cart = data.cartUpdates;
                            document.querySelectorAll('.qty-box span').forEach(el => el.innerText = '0');
                            updateBar();
                        }
                        if(data.customerData) {
                            if(data.customerData.name) document.querySelector('input[name="name"]').value = data.customerData.name;
                            if(data.customerData.phone) document.getElementById('phIn').value = data.customerData.phone;
                            if(data.customerData.type) {
                                if(data.customerData.type.toLowerCase().includes('delivery')) setType('Delivery');
                                else setType('Cafe');
                            }
                            if(data.customerData.address) document.getElementById('locIn').value = data.customerData.address;
                        }
                        if(data.triggerCheckout === true) {
                            document.getElementById('orderModal').style.display = 'block';
                        }
                    }
                } catch(e) {
                    document.getElementById(loadId).remove();
                    appendMsg("Sorry, network issue!", false);
                }
            }
        </script>
        `;
    }

    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0">' + headStyles + osScript + '<script>let feeConfig = ' + (config.deliveryCharge || 0) + '; window.savedUserAddress = "' + userAddress + '"; window.coinRedeemThreshold = ' + (config.coinRedeemThreshold || 100) + '; window.coinMinOrderValue = ' + (config.coinMinOrderValue || 100) + '; window._csrf = "' + req.csrfToken() + '";</script>' + masterLogicScript + '</head><body>' + marqueeHTML + appUpdateScript +
    '<div class="nav-bar"><div onclick="document.getElementById(\'sideMenu\').classList.toggle(\'active\')" style="color:#111827; font-size:24px; cursor:pointer;"><i class="fa-solid fa-bars"></i></div><b style="color:#4f46e5; font-size:1.8rem; font-family:\'Bebas Neue\';">KARNI CAFE</b>' + navHeaderIcons + '</div>' +
    '<div id="sideMenu" class="side-menu"><div onclick="document.getElementById(\'sideMenu\').classList.remove(\'active\')" style="color:#111827; font-size:30px; cursor:pointer; margin-bottom:30px; text-align:right;">×</div><a href="/"><i class="fa-solid fa-house"></i> Home</a>' + accountSidebarLink + '<a href="javascript:void(0)" onclick="document.getElementById(\'menuModal\').style.display=\'block\'"><i class="fa-solid fa-book-open"></i> Menu Card</a><a href="javascript:void(0)" onclick="document.getElementById(\'trackModal\').style.display=\'flex\'"><i class="fa-solid fa-location-dot"></i> Track Order</a><a href="javascript:void(0)" onclick="document.getElementById(\'hallModal\').style.display=\'flex\'"><i class="fa-solid fa-champagne-glasses"></i> Party Hall</a><a href="#footer"><i class="fa-solid fa-phone"></i> Contact Us</a>' + appVersionBadge + '</div>' +
    '<div class="hero"><h1 style="font-family:\'Bebas Neue\'; font-size:4.2rem; color:#111827; letter-spacing:1px; margin:0;">KARNI CAFE</h1><p style="color:#4b5563; font-size:1.2rem; margin:5px 0 0 0; font-weight:500;">Deliciously Yours <span style="color:#ef4444;">❤️</span></p></div>' +
    bannerHTML +
    catRibbonHTML + '<div style="padding-bottom:100px;">' + menuHTML + '</div>' +
    '<button id="orderBar" class="btn-primary" style="position:fixed; bottom:20px; left:5%; width:90%; display:none; z-index:900;" onclick="document.getElementById(\'orderModal\').style.display=\'block\'">Proceed</button>' +
    '<div id="menuModal" class="modal"><div class="card" style="width:100%; max-width:600px; margin:0 auto; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);"><h2 style="color:#111827; font-weight:700; display:flex; justify-content:space-between; margin-top:0;">Menu Card <span onclick="document.getElementById(\'menuModal\').style.display=\'none\'" style="cursor:pointer; color:#6b7280;">×</span></h2>' + (physicalMenuHtml || '<p>No menu uploaded.</p>') + '</div></div>' +
    '<div id="trackModal" class="modal" style="align-items:center; justify-content:center; flex-direction:column; display:none;"><div class="card" style="width:100%; max-width:400px; margin:0; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);"><h2 style="color:#111827; font-size:1.8rem; font-weight:700; margin-top:0; text-align:center;">Track Status</h2><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Phone Number or Order ID</label><input id="tQ" class="form-input" placeholder="Enter Phone or ID"><button onclick="track()" class="btn-primary">SEARCH</button><div id="tR" style="margin-top:20px; background:#f3f4f6; padding:15px; border-radius:10px; width:100%; border:1px solid #e5e7eb; box-sizing:border-box;"></div><button onclick="document.getElementById(\'trackModal\').style.display=\'none\'" style="background:none; border:none; color:#6b7280; margin-top:20px; width:100%; cursor:pointer; font-weight:600;">Close</button></div></div>' +
    '<div id="hallModal" class="modal" style="align-items:center; justify-content:center; flex-direction:column; display:none;"><div class="card" style="width:100%; max-width:440px; margin:0; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);"><h2 style="color:#111827; font-size:1.8rem; font-weight:700; margin-top:0; text-align:center;">Book Hall 🎉</h2><p style="color:#6b7280; text-align:center; margin-top:0; margin-bottom:20px;">Hourly Rate: ₹'+config.hallHourlyRate+'</p><form action="/book-hall" method="POST" style="width:100%; margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Full Name</label><input name="name" placeholder="Full Name" class="form-input" value="'+userName+'" required><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">WhatsApp Number</label><input name="phone" placeholder="WhatsApp No" class="form-input" value="'+userPhone+'" required><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Booking Date</label><input type="date" name="date" class="form-input" required><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Select Time Slot</label><select name="slot" class="form-input" required>'+slotOptions+'</select><button type="submit" class="btn-primary">SUBMIT REQUEST</button><button type="button" onclick="document.getElementById(\'hallModal\').style.display=\'none\'" style="background:none; border:none; color:#6b7280; margin-top:15px; width:100%; cursor:pointer; font-weight:600;">Cancel</button></form></div></div>' +
    '<div id="orderModal" class="modal"><div class="card" style="width:100%; max-width:480px; margin:0 auto; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);"><h2 style="color:#111827; font-size:1.8rem; font-weight:700; margin-top:0; text-align:center;">Checkout</h2><div style="display:flex; gap:10px; margin-bottom:15px;"><button id="btnC" class="type-btn active" onclick="setType(\'Cafe\')">Dine-in</button>' + (config.homeDeliveryActive ? '<button id="btnD" class="type-btn" onclick="setType(\'Delivery\')">Delivery</button>' : '') + '</div><form id="mainForm" action="/submit-order" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="hidden" name="cart" id="cData"><input type="hidden" name="type" id="tIn" value="Cafe"><input type="hidden" name="amt" id="fAmt"><input type="hidden" name="lat" id="latIn"><input type="hidden" name="lng" id="lngIn"><input type="hidden" name="redeemCoins" id="redeemCoinsIn" value="false"><input type="hidden" name="appliedPromoCode" id="appliedPromoIn" value=""><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Full Name</label><input name="name" placeholder="Full Name" class="form-input" value="'+userName+'" required><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">WhatsApp Number</label><input name="phone" id="phIn" placeholder="WhatsApp No." class="form-input" value="'+userPhone+'" required><div id="locW" style="display:none;"><p style="color:#4b5563; font-size:0.85rem; margin-top:0;">Delivery Charge: ₹'+config.deliveryCharge+'</p></div>' + 
    '<div style="position:relative; margin-bottom:12px;"><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Manual Delivery Address</label><input name="manualAddress" id="manualLocIn" placeholder="House No., Building, Street" class="form-input" value="'+(req.user ? req.user.manualAddress || '' : '')+'" style="margin-bottom:0;" required></div>' +
    '<div style="position:relative; margin-bottom:12px;"><label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">GPS Link / Table No.</label><input name="loc" id="locIn" placeholder="Table Number (e.g. Table 4) or GPS Link" class="form-input" style="margin-bottom:0; padding-right:14px;"><i id="gpsIconBtn" class="fa-solid fa-location-crosshairs" onclick="getGPS()" style="position:absolute; right:15px; top:15px; color:#4f46e5; font-size:1.4rem; cursor:pointer; display:none;" title="Get GPS Location"></i></div>' +
    '<div style="background:#f3f4f6; padding:15px; border-radius:8px; border:1px solid #e5e7eb; margin-bottom:12px;"><label style="font-size:0.8rem; color:#4b5563; margin-bottom:5px; display:block; font-weight:600;">Have a Promo/VIP Code?</label><div style="display:flex; gap:10px;"><input id="cpnCode" placeholder="Enter Code" class="form-input" style="margin:0;"><button type="button" onclick="applyCoupon()" class="btn-green" style="width:auto; padding:0 20px;">APPLY</button></div><p id="cpnMsg" style="font-size:0.85rem; margin-top:8px; margin-bottom:0; font-weight:bold;"></p></div>' +
    coinsBoxHTML +
    '<label style="font-size:0.75rem; color:#6b7280; display:block; margin-bottom:4px; font-weight:600;">Payment Method</label><select name="pay" class="form-input"><option value="Cash">Cash / Pay at Counter</option>' + (config.onlinePaymentActive ? '<option value="Online">Online UPI</option>' : '') + '</select><h3 id="modalTotal" style="text-align:right; border-top:1px solid #e5e7eb; padding-top:15px; color:#111827;"></h3><label style="display:flex; align-items:flex-start; text-align:left; gap:10px; margin-bottom:20px; font-size:0.9rem; color:#9ca3af; cursor:pointer;"><input type="checkbox" id="termsOrderCheck" style="margin-top:4px; transform:scale(1.2);"><span>I agree to the <a href="/terms" target="_blank" style="color:#4f46e5;">Terms & Conditions</a> and <a href="/privacy" target="_blank" style="color:#4f46e5;">Privacy Policy</a>.</span></label><button type="button" onclick="safeSubmit()" class="btn-primary">CONFIRM ORDER 🚀</button><button type="button" onclick="document.getElementById(\'orderModal\').style.display=\'none\'" style="background:none; border:none; color:#6b7280; margin-top:15px; width:100%; cursor:pointer; font-weight:600;">Cancel</button></form></div></div>' +
    '<style>@keyframes bHrt { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(1.3); } }</style><footer id="footer" class="footer"><div style="margin-bottom:15px;"><a href="/terms">Terms</a> | <a href="/refund">Refunds</a> | <a href="/privacy">Privacy</a></div><div style="margin-bottom:15px; font-size:1.1rem; color:#374151;"><i class="fa-solid fa-location-dot" style="color:#4f46e5;"></i> <a href="https://www.google.com/maps/search/Karni+Cafe+Hanumangarh+Town" target="_blank" style="color:#374151; text-decoration:none; font-weight:500;">Hanumangarh Town</a></div><div style="margin: 20px 0;"><a href="tel:+919588896647" style="color:#10b981; font-size:2rem; margin:0 15px;"><i class="fa-solid fa-phone"></i></a><a href="https://wa.me/919588896647" style="color:#25D366; font-size:2rem; margin:0 15px;"><i class="fa-brands fa-whatsapp"></i></a><a href="https://instagram.com/karnicafe" style="color:#E1306C; font-size:2rem; margin:0 15px;"><i class="fa-brands fa-instagram"></i></a></div><div style="color:#6b7280;">© 2026 Karni Cafe. Designed & Developed by <span style="color:#ef4444; display:inline-block; animation: bHrt 1s infinite;">♥</span> <a href="https://aman-bishnoi-wrold.oneapp.dev" target="_blank" style="color:#4f46e5; font-weight:bold; text-decoration:none;">29 Dev\'s</a>.</div></footer><div id="advRobot" class="adv-idle"><svg viewBox="0 0 200 250" width="100%" height="100%"><defs><linearGradient id="bodyGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ffffff" /><stop offset="100%" stop-color="#cbd5e1" /></linearGradient><linearGradient id="faceGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#312e81" /><stop offset="100%" stop-color="#1e1b4b" /></linearGradient><filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="6" flood-opacity="0.15" /></filter><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs><g class="rb-leg-l" transform-origin="70 210"><rect x="60" y="210" width="12" height="30" rx="6" fill="#312e81" /><rect x="55" y="230" width="20" height="15" rx="5" fill="#1e293b" /></g><g class="rb-leg-r" transform-origin="140 210"><rect x="130" y="210" width="12" height="30" rx="6" fill="#312e81" /><rect x="125" y="230" width="20" height="15" rx="5" fill="#1e293b" /></g><g class="rb-arm-l" transform-origin="60 140"><path d="M 60 140 Q 20 180 40 210" fill="none" stroke="#312e81" stroke-width="12" stroke-linecap="round" /><rect x="15" y="190" width="40" height="50" rx="4" fill="#3b82f6" transform="rotate(-15 35 215)" /><line x1="25" y1="200" x2="45" y2="200" stroke="#fff" stroke-width="3" transform="rotate(-15 35 215)" /><line x1="25" y1="210" x2="40" y2="210" stroke="#fff" stroke-width="3" transform="rotate(-15 35 215)" /><circle cx="40" cy="210" r="8" fill="#cbd5e1" /></g><g class="rb-arm-r" transform-origin="140 140"><path d="M 140 140 Q 180 180 160 210" fill="none" stroke="#312e81" stroke-width="12" stroke-linecap="round" /><rect x="155" y="190" width="6" height="35" rx="3" fill="#fbbf24" transform="rotate(30 158 207)" /><polygon points="155,225 161,225 158,235" fill="#1e293b" transform="rotate(30 158 207)" /><circle cx="160" cy="210" r="8" fill="#cbd5e1" /></g><rect x="50" y="120" width="100" height="110" rx="40" fill="url(#bodyGrad)" filter="url(#shadow)" class="rb-body" /><g class="rb-body" transform="translate(100, 135)"><path d="M -15 -10 L -15 10 L 0 0 Z" fill="#fbbf24" /><path d="M 15 -10 L 15 10 L 0 0 Z" fill="#fbbf24" /><circle cx="0" cy="0" r="4" fill="#f59e0b" /></g><g class="rb-head"><rect x="95" y="10" width="10" height="30" fill="#94a3b8" /><rect x="60" y="5" width="80" height="25" rx="5" fill="#312e81" /><text x="100" y="22" fill="#fbbf24" font-size="12" font-family="sans-serif" font-weight="bold" text-anchor="middle">WELCOME</text><rect x="30" y="35" width="140" height="90" rx="40" fill="url(#bodyGrad)" filter="url(#shadow)" /><rect x="45" y="45" width="110" height="70" rx="25" fill="url(#faceGrad)" /><g class="rb-eyes" filter="url(#glow)"><rect x="65" y="65" width="14" height="22" rx="7" fill="#fbbf24" /><rect x="120" y="65" width="14" height="22" rx="7" fill="#fbbf24" /></g><path class="rb-mouth" filter="url(#glow)" /></g></svg></div>' +
    chatbotHTML +
    loginPopupHTML + autoRatingScript + '<script>fee = feeConfig;</script>' +
    '<div id="roomkhojoAd" style="position:fixed; bottom:20px; left:50%; transform:translateX(-50%); width:90%; max-width:400px; background:#f0fdf4; border:1px solid #dcfce7; border-radius:15px; padding:15px; display:flex; align-items:center; gap:15px; box-shadow:0 10px 25px -5px rgba(0,0,0,0.1); z-index:9999; animation: slideUp 0.5s ease-out;">' +
    '  <div style="position:absolute; top:-10px; right:-10px; background:white; border-radius:50%; width:24px; height:24px; display:flex; justify-content:center; align-items:center; box-shadow:0 2px 5px rgba(0,0,0,0.2); cursor:pointer; font-weight:bold; color:#666;" onclick="document.getElementById(\'roomkhojoAd\').style.display=\'none\'">×</div>' +
    '  <div style="background:#dcfce7; padding:10px; border-radius:50%; color:#059669; font-size:1.5rem; display:flex; align-items:center; justify-content:center; width:45px; height:45px; box-sizing:border-box;">' +
    '    <i class="fa-solid fa-house"></i>' +
    '  </div>' +
    '  <div style="flex:1;">' +
    '    <span style="background:#a7f3d0; color:#065f46; font-size:0.6rem; font-weight:bold; padding:2px 6px; border-radius:10px; margin-bottom:5px; display:inline-block;">✨ FEATURED AD</span>' +
    '    <h4 style="margin:0; font-size:0.9rem; color:#111827;">Need a Room? <span style="color:#059669;">RoomKhojo</span> पर खोजना आसान! 🏠</h4>' +
    '    <p style="margin:2px 0 0 0; font-size:0.75rem; color:#6b7280;">Premium rooms & roommates with zero brokerage! 🚀</p>' +
    '  </div>' +
    '  <a href="https://roomkhojoo.netlify.app/" target="_blank" onclick="document.getElementById(\'roomkhojoAd\').style.display=\'none\'" style="background:#059669; color:white; width:40px; height:40px; border-radius:12px; display:flex; justify-content:center; align-items:center; text-decoration:none; flex-shrink:0;">' +
    '    <i class="fa-solid fa-arrow-right"></i>' +
    '  </a>' +
    '</div>' +
    '<style>@keyframes slideUp { from { bottom:-100px; opacity:0; } to { bottom:20px; opacity:1; } }</style>' +
    '<script>' +
    'let ptrStartY = 0; let ptrSpinner = document.createElement("div");' +
    'ptrSpinner.innerHTML = \'<i class="fa-solid fa-rotate" style="font-size:24px; color:#4f46e5;"></i>\';' +
    'ptrSpinner.style.cssText = "position:fixed; top:-50px; left:50%; transform:translateX(-50%); z-index:9999; transition:top 0.2s; background:white; padding:8px 10px; border-radius:50%; box-shadow:0 4px 6px rgba(0,0,0,0.1); display:flex; justify-content:center; align-items:center;";' +
    'document.body.appendChild(ptrSpinner);' +
    'window.addEventListener("touchstart", e => { if(window.scrollY === 0) ptrStartY = e.touches[0].clientY; }, {passive: true});' +
    'window.addEventListener("touchmove", e => { if(ptrStartY > 0 && window.scrollY <= 0) { let d = e.touches[0].clientY - ptrStartY; if(d > 0 && d < 150) { ptrSpinner.style.transition = "none"; ptrSpinner.style.top = (d - 50) + "px"; ptrSpinner.children[0].style.transform = "rotate("+(d*3)+"deg)"; } } }, {passive: false});' +
    'window.addEventListener("touchend", e => { if(ptrStartY > 0) { let d = e.changedTouches[0].clientY - ptrStartY; ptrSpinner.style.transition = "top 0.3s"; if(d > 80 && window.scrollY <= 0) { ptrSpinner.style.top = "20px"; ptrSpinner.innerHTML = \'<i class="fa-solid fa-spinner fa-spin" style="font-size:24px; color:#4f46e5;"></i>\'; setTimeout(() => location.reload(), 500); } else { ptrSpinner.style.top = "-50px"; } ptrStartY = 0; } });' +
    '</script>' +
    '</body></html>');
});

// --- ACCOUNT / PROFILE DASHBOARD ---
router.get('/account', async (req, res) => {
    if (!req.user) {
        return res.send(`<html>
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    ${headStyles}
    <style>
        .login-container {
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 80vh;
            padding: 20px;
        }
        .login-card {
            background: #ffffff;
            border: 1px solid #e5e7eb;
            border-radius: 16px;
            padding: 40px 30px;
            width: 100%;
            max-width: 400px;
            box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05);
            text-align: center;
            animation: slideUp 0.6s ease-out;
        }
        @keyframes slideUp {
            from { opacity: 0; transform: translateY(30px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .google-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            background: #fff;
            color: #111;
            border: none;
            padding: 14px 20px;
            border-radius: 8px;
            font-weight: bold;
            font-size: 1.1rem;
            cursor: pointer;
            width: 100%;
            text-decoration: none;
            transition: all 0.3s ease;
            box-shadow: 0 4px 12px rgba(0,0,0,0.05); border: 1px solid #d1d5db;
            box-sizing: border-box; /* FIX OVERFLOW BORDER ISSUE */
        }
        .google-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(0,0,0,0.08);
            background: #f9fafb;
        }
        .logo-glow {
            font-size: 3rem;
            color: #4f46e5;
            font-family: 'Bebas Neue', sans-serif;
            margin-bottom: 20px;
        }
    </style>
</head>
<body>
    <div class="nav-bar">
        <a href="/" style="color:#111827; text-decoration:none; font-weight:bold;"><i class="fa-solid fa-arrow-left"></i> Home</a>
        <b style="color:#4f46e5; font-size:1.8rem; font-family:'Bebas Neue';">KARNI CAFE</b>
        <div></div>
    </div>
    <div class="login-container">
        <div class="login-card">
            <div class="logo-glow">KARNI CAFE</div>
            <p style="color: #4b5563; margin-bottom: 30px;">Unlock order history, profile saving, active tracking, exclusive VIP rewards and more!</p>
            <label style="display:flex; align-items:flex-start; text-align:left; gap:10px; margin-bottom:20px; font-size:0.9rem; color:#4b5563; cursor:pointer;">
                <input type="checkbox" id="termsLoginCheck" style="margin-top:4px; transform:scale(1.2);">
                <span>I agree to the <a href="/terms" target="_blank" style="color:#4f46e5;">Terms & Conditions</a> and <a href="/privacy" target="_blank" style="color:#4f46e5;">Privacy Policy</a>.</span>
            </label>
            <a href="#" onclick="if(document.getElementById('termsLoginCheck').checked){window.location.href='/auth/google'}else{alert('Please agree to the Terms & Conditions first.')}" class="google-btn">
                <img src="https://upload.wikimedia.org/wikipedia/commons/c/c1/Google_%22G%22_logo.svg" style="width:24px; height:24px;">
                Continue with Google
            </a>
        </div>
    </div>
</body>
</html>`);
    }

    const user = await Customer.findById(req.user._id) || req.user;
    
    // Fetch last 15 orders for this customer based on phone or customer ID
    let ordersQuery = [];
    if (user.phone) {
        ordersQuery = await Order.find({ phone: user.phone }).sort({ date: -1 }).limit(15);
    } else {
        ordersQuery = await Order.find({ _id: { $in: [] } }); // No phone = no orders matched
    }
    const orders = ordersQuery;
    
    let totalLifetimeSpend = 0;
    if (user.phone) {
        const allUserOrders = await Order.find({ phone: user.phone });
        totalLifetimeSpend = allUserOrders.reduce((sum, o) => sum + o.totalPrice, 0);
    }
    
    let promoCard = '';
    if (user.specialPromoCode) {
        promoCard = `
        <div class="card" style="border-left: 4px solid #f59e0b; background:#fffbeb;">
            <h3 style="color:#b45309; margin-top:0; font-size:1.2rem; font-weight:700; margin-bottom:5px;">🎁 Your VIP Promo</h3>
            <p style="color:#b45309; margin:0 0 10px 0; font-size:0.9rem;">${user.specialPromoDesc}</p>
            <div style="background:#fef3c7; border:2px dashed #f59e0b; padding:10px; text-align:center; border-radius:8px; font-weight:bold; letter-spacing:2px; font-size:1.5rem; color:#d97706;">
                ${user.specialPromoCode}
            </div>
            <p style="font-size:0.8rem; color:#92400e; margin:10px 0 0 0; text-align:center;">Copy this code and use it at checkout!</p>
        </div>`;
    }
    
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    
    let ordersHtml = orders.map(o => {
        let statusColor = '#4f46e5';
        if (o.trackingStatus === 'Completed' || o.trackingStatus === 'Delivered') statusColor = '#10b981';
        if (o.isCancelled) statusColor = '#ef4444';
        
        let disputeBtn = '';
        if (o.disputeStatus === 'None' && !o.isCancelled && (o.trackingStatus === 'Completed' || o.trackingStatus === 'Delivered' || o.trackingStatus === 'Ready')) {
            disputeBtn = `<button onclick="openDisputeModal('${o.orderId}')" style="background:#ef4444; color:white; border:none; padding:8px 12px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:0.8rem; margin-top:5px; transition:0.2s;">Dispute ⚠️</button>`;
        } else if (o.disputeStatus !== 'None') {
            disputeBtn = `<span style="background:#f3f4f6; color:#374151; border:1px solid #e5e7eb; padding:4px 8px; border-radius:4px; font-size:0.8rem; display:inline-block; margin-top:5px; font-weight:600;">Dispute: ${o.disputeStatus}</span>`;
        }

        let ratingBtn = '';
        if (o.rating === 0 && !o.isCancelled && (o.trackingStatus === 'Completed' || o.trackingStatus === 'Delivered')) {
            let encodedItems = encodeURIComponent(JSON.stringify(o.items.map(i=>i.name)));
            ratingBtn = `<button onclick="openRatingModal('${o.orderId}', '${encodedItems}')" style="background:#f59e0b; color:white; border:none; padding:8px 12px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:0.8rem; margin-top:5px; margin-left:5px; transition:0.2s;">Rate ⭐️</button>`;
        } else if (o.rating > 0) {
            ratingBtn = `<span style="color:#f59e0b; font-size:0.9rem; margin-top:5px; display:inline-block; margin-left:5px;">Your Rating: ${'★'.repeat(o.rating)}${'☆'.repeat(5 - o.rating)}</span>`;
        }

        let trackLink = '';
        if (!o.isCancelled && o.trackingStatus !== 'Completed') {
            trackLink = `<button onclick="showLiveTracking('${o.orderId}', '${o.trackingStatus}')" style="background:#3b82f6; color:white; border:none; padding:8px 12px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:0.8rem; margin-top:5px; margin-left:5px; transition:0.2s;">Track Live 📍</button>`;
        }

        let itemsList = o.items.map(it => `${it.name} x${it.qty}`).join(', ');

        return `<div class="card" style="margin-bottom:15px; border-left:4px solid ${statusColor}; background:#ffffff; padding:20px; border-radius:12px; border:1px solid #e5e7eb;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <b style="color:#4f46e5;">ID: ${o.orderId}</b>
                <span style="background:${statusColor}; color:#ffffff; padding:2px 8px; border-radius:12px; font-size:0.75rem; font-weight:bold;">${o.trackingStatus}</span>
            </div>
            <p style="margin:8px 0 4px; font-size:0.9rem; color:#374151;">${itemsList}</p>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; border-top:1px solid #e5e7eb; padding-top:8px;">
                <b style="font-size:1.1rem; color:#111827;">₹${o.totalPrice}</b>
                <div>
                    ${trackLink}
                    ${disputeBtn}
                    ${ratingBtn}
                </div>
            </div>
        </div>`;
    }).join('');

    res.send(`<html>
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    ${headStyles}
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <style>
        .card { background: #ffffff; padding: 20px; border-radius: 12px; border: 1px solid #e5e7eb; margin-bottom: 20px; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05); }
        .tab-btn { background: none; border: none; color: #6b7280; font-size: 1.1rem; font-weight: bold; cursor: pointer; padding: 10px 15px; }
        .tab-btn.active { color: #4f46e5; border-bottom: 2px solid #4f46e5; }
        
        /* Stars Styling */
        .stars { display: flex; gap: 8px; justify-content: center; margin: 15px 0; }
        .star { font-size: 2.5rem; color: #e5e7eb; cursor: pointer; transition: color 0.2s; }
        .star.selected { color: #f59e0b; }
        
        /* Timeline tracking animation styling */
        .timeline { display: flex; justify-content: space-between; position: relative; margin: 30px 0 10px; }
        .timeline::before { content: ''; position: absolute; top: 15px; left: 0; width: 100%; height: 4px; background: #e5e7eb; z-index: 1; }
        .timeline-progress { position: absolute; top: 15px; left: 0; height: 4px; background: #10b981; z-index: 2; transition: width 1s ease-in-out; }
        .timeline-step { width: 34px; height: 34px; border-radius: 50%; background: #ffffff; border: 3px solid #e5e7eb; z-index: 3; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: bold; color: #6b7280; transition: all 0.5s ease; position: relative; }
        .timeline-step.active { background: #10b981; border-color: #10b981; color: #ffffff; box-shadow: 0 0 10px rgba(16, 185, 129, 0.6); }

        /* Animation segments */
        @keyframes pulseGlow {
            0% { transform: scale(1); opacity: 0.5; }
            50% { transform: scale(1.15); opacity: 1; }
            100% { transform: scale(1); opacity: 0.5; }
        }
        .tracking-cooking-pulse { animation: pulseGlow 1.5s infinite; color: #4f46e5 !important; }
        .tracking-otw-bike { display: inline-block; animation: driveBike 3s infinite linear; }
        @keyframes driveBike {
            0% { transform: translateX(-5px); }
            50% { transform: translateX(5px); }
            100% { transform: translateX(-5px); }
        }
    </style>
    <script>window._csrf = '${req.csrfToken()}';<\/script>
</head>
<body>
    <div class="nav-bar">
        <a href="/" style="color:#4f46e5; text-decoration:none; font-weight:bold; display:flex; align-items:center; gap:5px;"><i class="fa-solid fa-arrow-left"></i> Home</a>
        <b style="color:#111827; font-size:1.5rem; font-weight:700;">MY PROFILE</b>
        <a href="/logout" style="color:#ef4444; text-decoration:none; font-weight:bold;"><i class="fa-solid fa-right-from-bracket"></i> Logout</a>
    </div>
    
    <div style="padding: 80px 15px 40px; max-width:600px; margin: 0 auto;">
        <!-- User Info Card -->
        <div class="card" style="border-left: 4px solid #4f46e5;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                <h2 style="color:#111827; margin:0; font-size:1.8rem; font-weight:700;">Profile Details</h2>
                <div style="text-align:right;">
                    <span style="background:#4f46e5; color:#ffffff; font-weight:bold; padding:4px 12px; border-radius:20px; font-size:0.9rem;">🪙 ${user.coins || 0} Coins</span>
                    <div style="margin-top:5px; font-size:0.8rem; color:#4b5563; font-weight:600;">Total Spend: ₹${totalLifetimeSpend}</div>
                </div>
            </div>
            <form action="/api/update-profile" method="POST">
                <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                <label style="font-size:0.8rem; color:#6b7280;">Full Name</label>
                <input name="name" value="${user.name}" class="form-input" required>
                
                <label style="font-size:0.8rem; color:#aaa;">Email ID</label>
                <input value="${user.email}" class="form-input" disabled style="opacity:0.6;">
                
                <label style="font-size:0.8rem; color:#aaa;">WhatsApp Number</label>
                <input name="phone" placeholder="10 Digit Number (to link order history)" value="${user.phone}" class="form-input" required>
                
                <label style="font-size:0.8rem; color:#aaa;">Manual Delivery Address (Required)</label>
                <input name="manualAddress" placeholder="House No., Building, Street Name" value="${user.manualAddress || ''}" class="form-input" required>
                
                <label style="font-size:0.8rem; color:#aaa;">GPS Delivery Map Link (Optional)</label>
                <div style="position:relative; margin-bottom:12px;">
                    <input name="address" id="profileAddressIn" placeholder="GPS Link" value="${user.savedAddress || ''}" class="form-input" style="margin-bottom:0; padding-right:40px;">
                    <i class="fa-solid fa-location-crosshairs" onclick="getProfileGPS()" style="position:absolute; right:15px; top:15px; color:#4f46e5; font-size:1.4rem; cursor:pointer;" title="Get GPS Location"></i>
                </div>
                
                <button type="submit" class="btn-primary" style="margin-top:10px;">Update Profile Details</button>
            </form>
        </div>

        <!-- Loyalty rules explanatory block -->
        <div class="card" style="border-left: 4px solid #10b981; font-size:0.85rem; line-height:1.4; color:#374151;">
            <h3 style="color:#10b981; margin-top:0; font-size:1.2rem; font-weight:700; margin-bottom:5px;">🪙 Karni Loyalty Rewards</h3>
            <p style="margin:0 0 5px 0;">Earn <b>${config.coinRewardPercent || 5}% Karni Coins</b> back on every order value (e.g. ₹200 order gets ${200 * (config.coinRewardPercent || 5)/100} coins).</p>
            <p style="margin:0;">Once you collect <b>${config.coinRedeemThreshold || 100} Coins</b> (equal to ₹${config.coinRedeemThreshold || 100}), you can redeem them on checkout for a straight flat discount of <b>₹${config.coinRedeemThreshold || 100}</b>! (Min Order to Redeem: ₹${config.coinMinOrderValue || 100})</p>
        </div>
        
        ${promoCard}
 
        <!-- Orders Section -->
        <div class="card">
            <h2 style="color:#111827; margin-top:0; font-size:1.8rem; font-weight:700; margin-bottom:15px;">My Orders</h2>
            ${ordersHtml || '<p style="color:#6b7280; text-align:center;">You have not placed any orders yet or please fill WhatsApp number to load past orders.</p>'}
        </div>
    </div>
 
    <!-- Dispute Modal -->
    <div id="disputeModal" class="modal" style="align-items:center; justify-content:center; flex-direction:column; display:none;">
        <div class="card" style="width:100%; max-width:440px; margin:0; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);">
            <h2 style="color:#ef4444; font-size:1.8rem; font-weight:700; margin-top:0; margin-bottom:5px; text-align:center;">Raise Dispute ⚠️</h2>
            <p style="color:#111827; font-size:1.1rem; font-weight:bold; text-align:center; margin-top:0;">Order ID: <span id="dispOrderIdText" style="color:#ef4444;"></span></p>
            <p style="color:#6b7280; text-align:center; margin-top:0; font-size:0.9rem; margin-bottom:20px;">Please select the problem type and provide details.</p>
            <input type="hidden" id="dispOrderId">
            
            <label style="font-size:0.8rem; color:#4b5563; text-align:left; margin-bottom:5px; display:block;">Select Issue Type</label>
            <select id="dispCategory" class="form-input" style="margin-bottom:15px; cursor:pointer;">
                <option value="Cold or stale food">Cold or Stale Food 🍔</option>
                <option value="Items missing in order">Items Missing in Order 📦</option>
                <option value="Delayed delivery">Delayed Delivery ⏳</option>
                <option value="Spill or Damaged packaging">Spill or Damaged Packaging 🥤</option>
                <option value="Incorrect items received">Incorrect Items Received ❌</option>
                <option value="Other issues">Other Issues 💬</option>
            </select>
            
            <label style="font-size:0.8rem; color:#4b5563; text-align:left; margin-bottom:5px; display:block;">Additional Details</label>
            <textarea id="dispReason" class="form-input" placeholder="Explain the issue in detail..." style="height:100px; resize:none; margin-bottom:20px;" required></textarea>
            
            <button onclick="submitDispute()" class="btn-primary">SUBMIT COMPLAINT</button>
            <button onclick="document.getElementById('disputeModal').style.display='none'" style="background:none; border:none; color:#6b7280; margin-top:15px; width:100%; cursor:pointer; font-weight:600;">Cancel</button>
        </div>
    </div>
 
    <!-- Rating Modal -->
    <div id="ratingModal" class="modal" style="align-items:center; justify-content:center; flex-direction:column; display:none;">
        <div class="card" style="width:100%; max-width:440px; margin:0; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);">
            <h2 style="color:#f59e0b; font-size:1.8rem; font-weight:700; margin-top:0; margin-bottom:5px; text-align:center;">Rate Order ⭐️</h2>
            <p style="color:#6b7280; text-align:center; margin-top:0; margin-bottom:20px;">Your feedback helps us serve you better!</p>
            <input type="hidden" id="rateOrderId">
            <div id="ratingItemsContainer" style="margin-bottom:15px; display:flex; flex-direction:column; gap:10px; max-height:40vh; overflow-y:auto; padding-right:5px;">
            </div>
            <button onclick="submitRating()" class="btn-primary" style="margin-top:15px;">SUBMIT RATINGS</button>
            <button onclick="document.getElementById('ratingModal').style.display='none'" style="background:none; border:none; color:#6b7280; margin-top:15px; width:100%; cursor:pointer; font-weight:600;">Cancel</button>
        </div>
    </div>
 
    <!-- Live Tracking Modal -->
    <div id="trackingModal" class="modal" style="align-items:center; justify-content:center; flex-direction:column; display:none;">
        <div class="card" style="width:100%; max-width:500px; margin:0; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);">
            <h2 style="color:#4f46e5; font-size:1.8rem; font-weight:700; margin-top:0; margin-bottom:10px; text-align:center;">Live Tracker</h2>
            <p id="trackTitle" style="color:#111827; font-size:1.1rem; font-weight:bold; margin-bottom:15px; text-align:center;"></p>
            
            <!-- Live ETS Display -->
            <div id="etsDiv" style="display:none; background:#f3f4f6; border:1px solid #e5e7eb; padding:12px; border-radius:8px; text-align:center; margin-bottom:15px; font-weight:bold; color:#4f46e5;">
                 ⏳ <span id="etsText">Calculating...</span>
            </div>
 
            <!-- Live Destination & Customer Info -->
            <div id="trackInfo" style="display:none; background:#f3f4f6; border:1px solid #e5e7eb; padding:12px; border-radius:8px; text-align:center; margin-bottom:15px; font-size:0.9rem; color:#374151; line-height:1.4;">
            </div>
 
            <div class="timeline">
                <div id="timelineProgress" class="timeline-progress"></div>
                <div class="timeline-step" id="step-queue" title="In Queue">1</div>
                <div class="timeline-step" id="step-confirmed" title="Confirmed">2</div>
                <div class="timeline-step" id="step-cooking" title="Cooking">3</div>
                <div class="timeline-step" id="step-ready" title="Ready">4</div>
                <div class="timeline-step" id="step-ontheway" title="On the Way">5</div>
                <div class="timeline-step" id="step-delivered" title="Delivered">6</div>
            </div>
            <div style="display:flex; justify-content:space-between; color:#6b7280; font-size:0.65rem; margin-top:5px; text-align:center;">
                <div style="width:16%;">Queue</div>
                <div style="width:16%;">Confirmed</div>
                <div style="width:16%;">Cooking</div>
                <div style="width:16%;">Ready</div>
                <div style="width:16%;">On OTW</div>
                <div style="width:16%;">Delivered</div>
            </div>
 
            <div id="map" style="width: 100%; height: 250px; border-radius: 12px; margin-top: 25px; display: none; border: 1px solid #e5e7eb;"></div>
 
            <button onclick="closeTrackingModal()" style="background:none; border:none; color:#6b7280; margin-top:20px; width:100%; cursor:pointer; font-weight:600;">Close</button>
        </div>
    </div>

    <script>
        function getProfileGPS() {
            let addrIn = document.getElementById('profileAddressIn'); 
            addrIn.value = 'Fetching GPS...';
            if(navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (pos) => { 
                        addrIn.value = 'https://maps.google.com/?q=' + pos.coords.latitude + ',' + pos.coords.longitude; 
                    },
                    (err) => { alert('Please turn on GPS or allow Location permission!'); addrIn.value = ''; }
                );
            } else { alert('GPS not supported'); addrIn.value = ''; }
        }

        let currentRating = 0;
        let map = null;
        let cafeMarker = null;
        let deliveryMarker = null;
        let trackingInterval = null;

        function closeTrackingModal() {
            if (trackingInterval) clearInterval(trackingInterval);
            if (map) {
                map.remove();
                map = null;
            }
            document.getElementById('trackingModal').style.display = 'none';
        }
        
        function openDisputeModal(id) {
            document.getElementById('dispOrderId').value = id;
            document.getElementById('dispOrderIdText').innerText = id;
            document.getElementById('dispReason').value = '';
            document.getElementById('disputeModal').style.display = 'flex';
        }
        
        async function submitDispute() {
            let id = document.getElementById('dispOrderId').value;
            let category = document.getElementById('dispCategory').value;
            let details = document.getElementById('dispReason').value.trim();
            if(!details) return alert('Please enter details of the issue');
            
            let combinedReason = "[" + category + "] " + details;
            
            let res = await fetch('/api/dispute', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrf || '' },
                body: JSON.stringify({ orderId: id, reason: combinedReason })
            });
            let d = await res.json();
            if(d.s) {
                alert('Complaint registered successfully! The support team will resolve it.');
                window.location.reload();
            } else {
                alert(d.err || 'Failed to submit dispute');
            }
        }
        
        let itemRatings = {};

        function openRatingModal(id, itemsStr) {
            document.getElementById('rateOrderId').value = id;
            itemRatings = {};
            try {
                let items = JSON.parse(decodeURIComponent(itemsStr));
                let html = items.map((itemName, index) => {
                    itemRatings[itemName] = 0;
                    return \`
                        <div style="background:#f9fafb; padding:10px; border-radius:8px; border:1px solid #e5e7eb; display:flex; flex-direction:column; align-items:center;">
                            <b style="color:#374151; font-size:1rem; margin-bottom:5px;">\${itemName}</b>
                            <div class="stars" style="display:flex; gap:5px; flex-direction:row; color:#d1d5db; font-size:2rem; cursor:pointer;" data-item="\${itemName}">
                                <span class="star" onclick="setStar('\${itemName}', 1)">★</span>
                                <span class="star" onclick="setStar('\${itemName}', 2)">★</span>
                                <span class="star" onclick="setStar('\${itemName}', 3)">★</span>
                                <span class="star" onclick="setStar('\${itemName}', 4)">★</span>
                                <span class="star" onclick="setStar('\${itemName}', 5)">★</span>
                            </div>
                        </div>
                    \`;
                }).join('');
                document.getElementById('ratingItemsContainer').innerHTML = html;
            } catch(e) { console.error(e); }
            document.getElementById('ratingModal').style.display = 'flex';
        }
        
        function setStar(itemName, val) {
            itemRatings[itemName] = val;
            let container = document.querySelector(\`.stars[data-item="\${itemName}"]\`);
            if(container) {
                let stars = container.querySelectorAll('.star');
                stars.forEach((s, index) => {
                    if(index < val) s.style.color = '#f59e0b';
                    else s.style.color = '#d1d5db';
                });
            }
        }
        
        async function submitRating() {
            let id = document.getElementById('rateOrderId').value;
            for (let key in itemRatings) {
                if (itemRatings[key] === 0) return alert('Please rate all items!');
            }
            
            let res = await fetch('/api/rate-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrf || '' },
                body: JSON.stringify({ orderId: id, itemRatings: itemRatings })
            });
            let d = await res.json();
            if(d.s) {
                alert('Thank you for rating your order!');
                window.location.reload();
            } else {
                alert(d.err || 'Failed to submit rating');
            }
        }

        let activeTrackingId = null;

        function showLiveTracking(id, status) {
            activeTrackingId = id;
            document.getElementById('trackTitle').innerText = 'Order ID: ' + id;
            
            if (trackingInterval) clearInterval(trackingInterval);
            if (map) {
                map.remove();
                map = null;
            }
            document.getElementById('map').style.display = 'none';
            document.getElementById('etsDiv').style.display = 'none';
            document.getElementById('trackInfo').style.display = 'none';
            document.getElementById('trackInfo').innerHTML = '';

            updateTimeline(status);
            
            trackCoords(id);
            trackingInterval = setInterval(() => trackCoords(id), 5000);
            
            document.getElementById('trackingModal').style.display = 'flex';
        }

        function updateTimeline(status) {
            let progress = 0;
            document.querySelectorAll('.timeline-step').forEach(s => {
                s.classList.remove('active');
                s.classList.remove('tracking-cooking-pulse');
            });
            
            if(status === 'In Queue' || status === 'Admin') {
                progress = 8.3;
                document.getElementById('step-queue').classList.add('active');
            } else if(status === 'Confirmed') {
                progress = 25;
                document.getElementById('step-queue').classList.add('active');
                document.getElementById('step-confirmed').classList.add('active');
            } else if(status === 'Cooking') {
                progress = 41.6;
                document.getElementById('step-queue').classList.add('active');
                document.getElementById('step-confirmed').classList.add('active');
                document.getElementById('step-cooking').classList.add('active');
                document.getElementById('step-cooking').classList.add('tracking-cooking-pulse');
            } else if(status === 'Ready' || status === 'Serving' || status === 'Ready to Serve') {
                progress = 58.3;
                document.getElementById('step-queue').classList.add('active');
                document.getElementById('step-confirmed').classList.add('active');
                document.getElementById('step-cooking').classList.add('active');
                document.getElementById('step-ready').classList.add('active');
            } else if(status === 'On the Way' || status === 'Out for Delivery') {
                progress = 75;
                document.getElementById('step-queue').classList.add('active');
                document.getElementById('step-confirmed').classList.add('active');
                document.getElementById('step-cooking').classList.add('active');
                document.getElementById('step-ready').classList.add('active');
                document.getElementById('step-ontheway').classList.add('active');
            } else if(status === 'Delivered' || status === 'Completed' || status === 'Resolved') {
                progress = 100;
                document.getElementById('step-queue').classList.add('active');
                document.getElementById('step-confirmed').classList.add('active');
                document.getElementById('step-cooking').classList.add('active');
                document.getElementById('step-ready').classList.add('active');
                document.getElementById('step-ontheway').classList.add('active');
                document.getElementById('step-delivered').classList.add('active');
            }
            
            document.getElementById('timelineProgress').style.width = progress + '%';
        }

        async function trackCoords(id) {
            if (activeTrackingId !== id) return;
            try {
                let res = await fetch('/api/track/coords?id=' + id);
                let d = await res.json();
                if (!d.s || activeTrackingId !== id) return;
                
                updateTimeline(d.status);

                let trackInfo = document.getElementById('trackInfo');
                if (trackInfo) {
                    let locDisplay = d.loc;
                    if (d.loc && d.loc.startsWith('http')) {
                        locDisplay = '<a href="' + d.loc + '" target="_blank" style="color:#4f46e5; text-decoration:underline;">Google Maps Location 📍</a>';
                    }
                    trackInfo.innerHTML = '<b>Customer:</b> ' + d.name + '<br><b>Destination:</b> ' + locDisplay;
                    trackInfo.style.display = 'block';
                }
 
                let etsDiv = document.getElementById('etsDiv');
                let etsText = document.getElementById('etsText');
                etsDiv.style.display = 'block';
                
                if (d.status === 'Delivered' || d.status === 'Completed') {
                    etsText.innerText = 'Order Delivered! 🎉';
                } else if (d.status === 'Cancelled') {
                    etsText.innerText = 'Order Cancelled! ❌';
                } else {
                    let orderDate = new Date(d.orderDate);
                    let etsLimitDate = new Date(orderDate.getTime() + d.ets * 60 * 1000);
                    let diffMs = etsLimitDate - new Date();
                    let diffMins = Math.round(diffMs / 60000);
                    
                    if (diffMins > 0) {
                        etsText.innerText = 'Estimated delivery in ' + diffMins + ' minutes';
                    } else {
                        etsText.innerText = 'Delivering any minute now!';
                    }
                }

                if (d.type === 'Delivery' && d.status === 'On the Way' && d.lat && d.lng) {
                    document.getElementById('map').style.display = 'block';
                    
                    if (!map) {
                        map = L.map('map').setView([d.lat, d.lng], 14);
                        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                            maxZoom: 19
                        }).addTo(map);
                        
                        let cafeIcon = L.icon({
                            iconUrl: 'https://cdn-icons-png.flaticon.com/512/609/609803.png',
                            iconSize: [32, 32]
                        });
                        let deliveryIcon = L.icon({
                            iconUrl: 'https://cdn-icons-png.flaticon.com/512/2972/2972185.png',
                            iconSize: [32, 32]
                        });

                        cafeMarker = L.marker([d.cafeLat, d.cafeLng], {icon: cafeIcon}).addTo(map).bindPopup('Karni Cafe 🍔').openPopup();
                        deliveryMarker = L.marker([d.lat, d.lng], {icon: deliveryIcon}).addTo(map).bindPopup('Delivery Boy 🛵').openPopup();
                    } else {
                        deliveryMarker.setLatLng([d.lat, d.lng]);
                        map.panTo([d.lat, d.lng]);
                    }
                }
            } catch(err) {
                console.error(err);
            }
        }
    </script>
</body>
</html>`);
});

router.post('/api/update-profile', async (req, res) => {
    if (!req.user) return res.status(401).send("Unauthorized");
    const { name, phone, address, manualAddress } = req.body;
    if (phone && !/^\d{10}$/.test(phone)) {
        return res.send("<script>alert('Invalid 10-digit phone number'); window.location='/account';</script>");
    }
    if (!manualAddress || manualAddress.trim() === '') {
        return res.send("<script>alert('Please provide a manual address'); window.location='/account';</script>");
    }
    
    // Check if another customer already has this phone number registered
    const otherUser = await Customer.findOne({ phone: phone, _id: { $ne: req.user._id } });
    if (otherUser) {
        // Remove duplicate guest record first to prevent E11000 key violations
        await Customer.findByIdAndDelete(otherUser._id);

        // Merge order history and loyalty coins from duplicate guest document into the Google user account
        const user = await Customer.findById(req.user._id);
        user.name = name || user.name;
        user.phone = phone;
        user.savedAddress = address || user.savedAddress;
        user.manualAddress = manualAddress || user.manualAddress;
        user.coins = (user.coins || 0) + (otherUser.coins || 0);
        user.totalOrders = (user.totalOrders || 0) + (otherUser.totalOrders || 0);
        await user.save();
    } else {
        const user = await Customer.findById(req.user._id);
        user.name = name || user.name;
        user.phone = phone;
        user.savedAddress = address || user.savedAddress;
        user.manualAddress = manualAddress || user.manualAddress;
        await user.save();
    }
    
    res.redirect('/account');
});

router.post('/api/dispute', async (req, res) => {
    if (!req.user) return res.status(401).json({ s: false, err: "Unauthorized" });
    const { orderId, reason } = req.body;
    const order = await Order.findOne({ orderId: orderId, phone: req.user.phone });
    if (!order) return res.status(404).json({ s: false, err: "Order not found" });
    if (order.disputeStatus !== 'None') return res.status(400).json({ s: false, err: "Dispute already raised" });
    
    order.disputeStatus = 'Opened';
    order.disputeReason = reason;
    await order.save();
    
    sendPushNotification("🚨 Dispute Raised!", `Order ${orderId}: ${reason}`, "admin");
    res.json({ s: true });
});

router.post('/api/rate-order', async (req, res) => {
    if (!req.user) return res.status(401).json({ s: false, err: "Unauthorized" });
    const { orderId, itemRatings } = req.body;
    const order = await Order.findOne({ orderId: orderId, phone: req.user.phone });
    if (!order) return res.status(404).json({ s: false, err: "Order not found" });
    if (order.rating > 0) return res.status(400).json({ s: false, err: "Already rated" });
    
    let totalRating = 0;
    let numItems = 0;
    
    for (let item of order.items) {
        if (itemRatings[item.name]) {
            item.rating = itemRatings[item.name];
            totalRating += item.rating;
            numItems++;
            const baseName = (item.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
            // Handle cases where DB name has trailing spaces
            const safeBaseName = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            await MenuItem.updateOne(
                { name: { $regex: new RegExp("^\\s*" + safeBaseName + "\\s*$", "i") } },
                { $inc: { ratingSum: item.rating, ratingCount: 1 } }
            );
        }
    }
    
    order.rating = numItems > 0 ? Math.round(totalRating / numItems) : 5;
    order.markModified('items');
    await order.save();
    
    res.json({ s: true });
});

router.post('/api/apply-coupon', async (req, res) => {
    const { code, phone, total } = req.body; 
    const c = await StoreSetting.findOne({appId:'karni_core'});
    
    if (!phone) return res.json({s:false, err: "Please enter your Phone Number first to apply coupons!"});
    const cust = await Customer.findOne({phone: phone});
    
    // Check if coupon is already used by this customer
    if (cust && cust.usedCoupons && cust.usedCoupons.includes(code.toUpperCase())) {
        return res.json({s:false, err: "You have already used this coupon code!"});
    }

    if (code === c.couponCode) {
        if (total < c.minOrderValue) return res.json({s:false, err: `Min order value is ₹${c.minOrderValue}`});
        return res.json({s:true, disc: c.couponDiscount});
    }
    if (c.aiPromoActive && code === c.aiPromoCode) {
        if (c.aiPromoUsageLimit > 0 && c.aiPromoUsageCount >= c.aiPromoUsageLimit) return res.json({s:false, err: "Promo code usage limit reached!"});
        if (total < c.aiPromoMinOrder) return res.json({s:false, err: `Min order value is ₹${c.aiPromoMinOrder}`});
        return res.json({s:true, disc: c.aiPromoDiscountAmt, freeItem: c.aiPromoFreeItem});
    }
    if (code === c.loyalCouponCode) {
        if(cust && cust.totalOrders >= c.loyaltyThreshold) return res.json({s:true, disc: c.loyalCouponDiscount});
        else return res.json({s:false, err: `You need ${c.loyaltyThreshold - (cust ? cust.totalOrders : 0)} more orders to unlock VIP!`});
    }
    res.json({s:false, err: "Invalid Code"});
});

router.get('/api/track', async (req, res) => {
    const c = await StoreSetting.findOne({appId:'karni_core'}); const q = req.query.q;
    const h = await HallBooking.findOne({$or:[{phone:q},{bookingId:q}]}).sort({ createdAt: -1 });
    const o = await Order.findOne({$or:[{phone:q},{orderId:q}], workflow:{$ne:'Resolved'}}).sort({ date: -1 });

    if (q.startsWith('ORD-') && o) return res.json({s:true, type:'Order', st:o.trackingStatus, c:o.isCancelled, rs:o.cancelReason, id:o.orderId, amt:o.totalPrice, pay:o.paymentMethod, upi:c.upiId, canCancel: (!o.isCancelled && o.trackingStatus === 'In Queue')});
    if (q.startsWith('HB-') && h) return res.json({s:true, type:'Hall', st:h.status, msg:h.adminMessage, id:h.bookingId});

    if (h && o) {
        if (h.createdAt > o.date) {
            return res.json({s:true, type:'Hall', st:h.status, msg:h.adminMessage, id:h.bookingId});
        } else {
            return res.json({s:true, type:'Order', st:o.trackingStatus, c:o.isCancelled, rs:o.cancelReason, id:o.orderId, amt:o.totalPrice, pay:o.paymentMethod, upi:c.upiId, canCancel: (!o.isCancelled && o.trackingStatus === 'In Queue')});
        }
    } else if (o) {
        return res.json({s:true, type:'Order', st:o.trackingStatus, c:o.isCancelled, rs:o.cancelReason, id:o.orderId, amt:o.totalPrice, pay:o.paymentMethod, upi:c.upiId, canCancel: (!o.isCancelled && o.trackingStatus === 'In Queue')});
    } else if (h) {
        return res.json({s:true, type:'Hall', st:h.status, msg:h.adminMessage, id:h.bookingId});
    }

    res.json({s:false});
});

router.get('/api/track/coords', async (req, res) => {
    const o = await Order.findOne({ orderId: req.query.id });
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    if (o) {
        res.json({
            s: true,
            status: o.isCancelled ? 'Cancelled' : o.trackingStatus,
            type: o.orderType,
            lat: o.deliveryBoyLat,
            lng: o.deliveryBoyLng,
            cafeLat: config.latitude,
            cafeLng: config.longitude,
            ets: config.etsMinutes,
            orderDate: o.date,
            loc: o.tableNo,
            name: o.customerName
        });
    } else {
        res.json({ s: false });
    }
});

router.post('/api/cancel', async (req, res) => {
    const o = await Order.findOne({orderId: req.body.id});
    if(o && !o.isCancelled) {
        o.isCancelled = true; o.cancelReason = "Customer Cancelled: " + req.body.reason; o.trackingStatus = "Cancelled"; await o.save();
        const conf = await StoreSetting.findOne({appId:'karni_core'}); let c = await Customer.findOne({phone: o.phone});
        if(c) { c.spamCount += 1; if(c.spamCount >= conf.spamBlockThreshold) { c.isBlocked = true; c.blockUntil = new Date(Date.now() + conf.spamBlockDurationHours * 3600000); } await c.save(); }
        sendPushNotification("❌ Order Cancelled", "ID: " + o.orderId + "\nReason: " + req.body.reason, "admin"); sendPushNotification("🚨 STOP COOKING", "Order " + o.orderId + " Cancelled!", "chef");
    }
    res.json({s:true});
});

router.post('/submit-order', async (req, res) => {
    try {
        if (!req.body.name || req.body.name.trim() === '' || !req.body.phone || req.body.phone.trim().length !== 10 || isNaN(Number(req.body.phone))) {
            return res.send('<script>alert("Invalid details provided. Please fill out all fields correctly."); window.location="/";</script>');
        }
        if (!req.body.loc || req.body.loc.trim() === '') {
            return res.send('<script>alert("Table Number or Location is required!"); window.location="/";</script>');
        }
        if (!req.body.cart || req.body.cart === '{}') {
            return res.send('<script>alert("Cart is empty!"); window.location="/";</script>');
        }
        const existing = await Customer.findOne({phone: req.body.phone});
        if(existing && existing.isBlocked && existing.blockUntil > new Date()) return res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:450px; width:100%;} h2{margin-top:0; color:#ef4444;} p{color:#4b5563; line-height:1.5; margin-bottom:25px;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; display:inline-block; transition:0.2s;} .btn:hover{background:#3730a3;}</style></head><body><div class="card"><h2>🚫 Account Blocked</h2><p>Your account has been temporarily blocked due to excessive cancellations.</p><a href="/" class="btn">Back to Menu</a></div></body></html>');
        
        // Check Delivery Radius limit bounds
        const config = await StoreSetting.findOne({appId:'karni_core'});
        if (req.body.type === 'Delivery') {
            let lat = req.body.lat ? parseFloat(req.body.lat) : null;
            let lng = req.body.lng ? parseFloat(req.body.lng) : null;
            if (!lat || !lng) {
                // parse from maps query url
                const match = (req.body.loc || '').match(/q=(-?\d+\.\d+),(-?\d+\.\d+)/) || (req.body.loc || '').match(/place\/(-?\d+\.\d+),(-?\d+\.\d+)/);
                if (match) {
                    lat = parseFloat(match[1]);
                    lng = parseFloat(match[2]);
                }
            }
            if (lat && lng && config.latitude && config.longitude) {
                const dist = getDistanceKm(lat, lng, config.latitude, config.longitude);
                if (dist > config.deliveryRadiusKm) {
                    return res.send(`<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:500px; width:100%;} h1{margin-top:0; color:#ef4444; font-size:2rem;} p{color:#4b5563; line-height:1.6; margin-bottom:25px;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; display:inline-block; transition:0.2s;} .btn:hover{background:#3730a3;}</style></head><body><div class="card"><h1>We Apologize! 🙏</h1><p>Karni Cafe home delivery service is currently limited within a <b>${config.deliveryRadiusKm} Km</b> radius.<br>Your address is approximately <b>${dist.toFixed(2)} Km</b> away, which is outside our active delivery zone.</p><a href="/" class="btn">⬅ Back to Menu</a></div></body></html>`);
                }
            }
        }

        // Validate Cart and Calculate Actual Total Price from DB
        let cartData;
        try {
            cartData = JSON.parse(req.body.cart);
        } catch (e) {
            return res.status(400).send("Invalid cart format");
        }
        
        let items = [];
        let actualBaseTotal = 0;
        const allMenu = await MenuItem.find(); // Fetch all menu items for verification
        const menuMap = new Map();
        allMenu.forEach(i => {
            if (i.name) menuMap.set(i.name.trim().toLowerCase(), i);
        });

        for (let k in cartData) {
            let item = cartData[k];
            if (!item || !item.name || typeof item.qty !== 'number' || item.qty <= 0) {
                 return res.status(400).send("Invalid item or negative quantity detected!");
            }
            
            // Extract base name to handle "Item (S)", "Item (M)", "Item (L)" format
            let itemName = item.name;
            let size = 'Regular';
            if (item.size === 'S' || itemName.endsWith(' (S)')) { size = 'Small'; itemName = itemName.replace(' (S)', ''); if (!item.name.endsWith(' (S)')) item.name += ' (S)'; }
            else if (item.size === 'M' || itemName.endsWith(' (M)')) { size = 'Medium'; itemName = itemName.replace(' (M)', ''); if (!item.name.endsWith(' (M)')) item.name += ' (M)'; }
            else if (item.size === 'L' || itemName.endsWith(' (L)')) { size = 'Large'; itemName = itemName.replace(' (L)', ''); if (!item.name.endsWith(' (L)')) item.name += ' (L)'; }
            
            let lookupName = itemName.trim().toLowerCase();
            const dbItem = menuMap.get(lookupName);
            if (!dbItem) {
                return res.status(400).send(`Item not found in menu: ${itemName}`);
            }

            // Verify price
            let correctPrice = dbItem.price;
            if (size === 'Small' && dbItem.priceS) correctPrice = dbItem.priceS;
            if (size === 'Medium' && dbItem.priceM) correctPrice = dbItem.priceM;
            
            actualBaseTotal += correctPrice * item.qty;
            items.push({ name: item.name, price: correctPrice, qty: item.qty });
        }

        let finalAmt = actualBaseTotal;
        let deliveryChargeApplied = 0;
        let discountApplied = 0;
        
        // Add Delivery Charge if applicable
        if (req.body.type === 'Delivery' && finalAmt < (config.freeDeliveryThreshold || 0)) {
            deliveryChargeApplied = (config.deliveryCharge || 0);
            finalAmt += deliveryChargeApplied;
        }

        // Apply Promo code logic
        let validCouponApplied = false;
        let codeUsed = '';

        if (req.body.appliedPromoCode) {
            codeUsed = req.body.appliedPromoCode.toUpperCase();
            
            if (existing && existing.usedCoupons && existing.usedCoupons.includes(codeUsed)) {
                 return res.send('<script>alert("You have already used this coupon code!"); window.location="/";</script>');
            }

            if (config.couponCode === codeUsed) {
                if (actualBaseTotal >= config.minOrderValue) {
                    discountApplied += config.couponDiscount;
                    finalAmt -= config.couponDiscount;
                    validCouponApplied = true;
                }
            } else if (config.aiPromoActive && config.aiPromoCode === codeUsed) {
                if (config.aiPromoUsageLimit === 0 || config.aiPromoUsageCount < config.aiPromoUsageLimit) {
                    if (actualBaseTotal >= config.aiPromoMinOrder) {
                        if (config.aiPromoDiscountAmt) {
                            discountApplied += config.aiPromoDiscountAmt;
                            finalAmt -= config.aiPromoDiscountAmt;
                        }
                        if (config.aiPromoFreeItem) items.push({ name: "🎁 FREE " + config.aiPromoFreeItem, price: 0, qty: 1 });
                        await StoreSetting.updateOne({appId:'karni_core'}, { $inc: { aiPromoUsageCount: 1 } });
                        validCouponApplied = true;
                    }
                }
            } else if (config.loyalCouponCode === codeUsed && req.body.phone) {
                if(existing && existing.totalOrders >= config.loyaltyThreshold) {
                    discountApplied += config.loyalCouponDiscount;
                    finalAmt -= config.loyalCouponDiscount;
                    validCouponApplied = true;
                }
            }
        }

        // Process coins redemption
        if (req.body.redeemCoins === 'true' && req.user) {
            const cust = await Customer.findOne({ googleId: req.user.googleId });
            const redeemThreshold = config.coinRedeemThreshold || 100;
            if (cust && cust.coins >= redeemThreshold) {
                cust.coins -= redeemThreshold;
                cust.coinsRedeemed = (cust.coinsRedeemed || 0) + redeemThreshold;
                await cust.save();
                finalAmt = Math.max(0, finalAmt - redeemThreshold);
            }
        }

        finalAmt = Math.max(0, finalAmt); // Ensure final amount is never negative

        const oId = 'ORD-' + Math.random().toString(36).substring(2,8).toUpperCase();
        
        let usedCouponsArray = [];
        if (validCouponApplied && codeUsed) usedCouponsArray.push(codeUsed);

        if(existing) {
            existing.totalOrders += 1; 
            if (req.user && !existing.googleId) {
                existing.googleId = req.user.googleId;
                existing.email = req.user.email;
            }
            if (validCouponApplied && codeUsed) {
                if (!existing.usedCoupons) existing.usedCoupons = [];
                existing.usedCoupons.push(codeUsed);
            }
            await existing.save();
        } else {
            if (req.user) {
                await new Customer({phone: req.body.phone, name: req.body.name, totalOrders: 1, googleId: req.user.googleId, email: req.user.email, usedCoupons: usedCouponsArray}).save();
            } else {
                await new Customer({phone: req.body.phone, name: req.body.name, totalOrders: 1, usedCoupons: usedCouponsArray}).save();
            }
        }
        let finalLoc = req.body.loc;
        if (req.body.type === 'Cafe' && finalLoc && !finalLoc.toLowerCase().includes('table')) {
            finalLoc = 'Table ' + finalLoc;
        }
        
        await new Order({ 
            orderId: oId, 
            customerName: req.body.name, 
            phone: req.body.phone, 
            tableNo: finalLoc, 
            manualAddress: req.body.manualAddress,
            orderType: req.body.type, 
            paymentMethod: req.body.pay, 
            items, 
            baseTotal: actualBaseTotal,
            discountAmt: discountApplied,
            deliveryCharge: deliveryChargeApplied,
            totalPrice: finalAmt,
            source: 'Manual'
        }).save();
        sendPushNotification("🍔 New Order!", "ID: " + oId + " received.", "admin");
        res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:450px; width:100%;} h2{margin-top:0; color:#10b981;} p{color:#4b5563; line-height:1.5; margin-bottom:20px;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; display:inline-block; transition:0.2s;} .btn:hover{background:#3730a3;}</style></head><body><div class="card"><h2>Order Placed! ✅</h2><p>Your Order ID is</p><h1 style="color:#111827; margin:10px 0; font-family:\'Bebas Neue\', sans-serif; font-size:3rem; letter-spacing:1px;">' + oId + '</h1><p>Use this ID to track your order status in the app.</p><a href="/" class="btn">⬅ Back to Home</a></div></body></html>');
    } catch(err) {
        console.error("Order submission error:", err);
        res.status(500).send("An error occurred while processing your order. Please try again.");
    }
});

router.get('/terms', (req, res) => res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; padding:30px; display:flex; justify-content:center; align-items:center; min-height:100vh; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); max-width:600px; width:100%;} h1{margin-top:0; color:#111827;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:10px 20px; border-radius:8px; font-weight:600; display:inline-block; margin-top:20px;}</style></head><body><div class="card"><h1>Terms of Service</h1><p>Welcome to Karni Cafe. By placing orders through our website, you agree to our terms. All payments must be made at the counter or via online UPI during order confirmation. Cancellation is only allowed when order is "In Queue".</p><a href="/" class="btn">⬅ Back</a></div></body></html>'));
router.get('/refund', (req, res) => res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; padding:30px; display:flex; justify-content:center; align-items:center; min-height:100vh; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); max-width:600px; width:100%;} h1{margin-top:0; color:#111827;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:10px 20px; border-radius:8px; font-weight:600; display:inline-block; margin-top:20px;}</style></head><body><div class="card"><h1>Refund & Cancellation Policy</h1><p>We prepare fresh food items for your order. If your order is already confirmed or prepared, refunds cannot be processed. In case of issues, you can raise a dispute from your Profile page within the app.</p><a href="/" class="btn">⬅ Back</a></div></body></html>'));
router.get('/privacy', (req, res) => res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; padding:30px; display:flex; justify-content:center; align-items:center; min-height:100vh; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); max-width:600px; width:100%;} h1{margin-top:0; color:#111827;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:10px 20px; border-radius:8px; font-weight:600; display:inline-block; margin-top:20px;}</style></head><body><div class="card"><h1>Privacy Policy</h1><p>Karni Cafe values your privacy. We collect your name, phone number, Google account email, and location details only for order processing, delivery, and loyalty coin management. We do not share your information with third parties.</p><a href="/" class="btn">⬅ Back</a></div></body></html>'));

router.post('/book-hall', async (req, res) => {
    const existing = await HallBooking.findOne({ date: req.body.date, slot: req.body.slot, status: { $in: ['Pending', 'Approved'] } });
    
    if(existing) {
        return res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:450px; width:100%;} h2{margin-top:0; color:#ef4444;} p{color:#4b5563; line-height:1.5; margin-bottom:25px;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; display:inline-block; transition:0.2s;} .btn:hover{background:#3730a3;}</style></head><body><div class="card"><h2>Oops! Slot Unavailable 🚫</h2><p>This slot is already booked for this date. Please choose a different date or time slot.</p><a href="/" class="btn">⬅ Go Back</a></div></body></html>');
    }
    
    const bId = 'HALL-' + Math.random().toString(36).substring(2,7).toUpperCase();
    await new HallBooking({ bookingId: bId, customerName: req.body.name, phone: req.body.phone, date: req.body.date, slot: req.body.slot }).save();
    
    sendPushNotification("🎪 New Hall Request!", "Review Booking ID: " + bId, "admin");
    
    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body{background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; display:flex; justify-content:center; align-items:center; height:100vh; margin:0; padding:20px; box-sizing:border-box;} .card{background:#ffffff; padding:40px; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); text-align:center; max-width:450px; width:100%;} h2{margin-top:0; color:#10b981;} p{color:#4b5563; line-height:1.5; margin-bottom:20px;} .btn{background:#4f46e5; color:#fff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; display:inline-block; transition:0.2s;} .btn:hover{background:#3730a3;}</style></head><body><div class="card"><h2>Request Sent! 🎉</h2><p>Your Booking ID is</p><h1 style="color:#111827; margin:10px 0; font-family:\'Bebas Neue\', sans-serif; font-size:3rem; letter-spacing:1px;">' + bId + '</h1><p>Track status from the sidebar menu.</p><a href="/" class="btn">⬅ Back to Home</a></div></body></html>');
});

router.get('/api/repair-ratings', async (req, res) => {
    // Reset all menu items
    await MenuItem.updateMany({}, { $set: { ratingSum: 0, ratingCount: 0 } });
    
    const ratedOrders = await Order.find({ rating: { $gt: 0 } });
    let fixed = 0;
    
    for (const order of ratedOrders) {
        if (!order.items) continue;
        for (const item of order.items) {
            if (item.rating && item.rating > 0) {
                const baseName = (item.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
                const safeBaseName = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                await MenuItem.updateOne(
                    { name: { $regex: new RegExp("^\\s*" + safeBaseName + "\\s*$", "i") } },
                    { $inc: { ratingSum: item.rating, ratingCount: 1 } }
                );
                fixed++;
            }
        }
    }
    res.send(`Repaired ratings! ${fixed} individual item ratings restored.`);
});

module.exports = router;