const express = require('express');
const router = express.Router();
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const PDFDocument = require('pdfkit'); 
const { GoogleGenAI } = require('@google/genai');
const { generateContentWithFallback } = require('./aiRouter');
const { StoreSetting, Category, Banner, MenuCard, MenuItem, Order, HallBooking, Customer, Admin, DeliveryBoy, sendPushNotification, verifyPassword, hashPassword, escapeHtml } = require('./database');

cloudinary.config({ cloud_name: process.env.CLOUD_NAME, api_key: process.env.CLOUD_API_KEY, api_secret: process.env.CLOUD_API_SECRET });
const storage = new CloudinaryStorage({ cloudinary: cloudinary, params: { folder: 'karni_cafe_v3', format: async (req, file) => 'jpeg', transformation: [{ width: 500, crop: 'limit', quality: 'auto' }] } });
const upload = multer({ storage: storage });

const ADMIN_URL  = process.env.SECRET_ADMIN_URL  || '/panda-x7';
const ADMIN_AUTH = process.env.SECRET_ADMIN_AUTH || '/admin/login';

const isAdmin = (req, res, next) => { if (req.session.isCafeAdmin) next(); else res.redirect(ADMIN_URL); };

const head = '<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><style>@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"); body { background:#f9fafb; color:#111827; font-family:"Poppins", sans-serif; margin:0; padding-bottom:50px; } .nav-bar { background:#ffffff; height:60px; display:flex; justify-content:space-between; align-items:center; padding:0 20px; border-bottom:1px solid #e5e7eb; position:sticky; top:0; z-index:100; box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); } .side-menu { position:fixed; top:0; left:-100%; width:260px; height:100%; background:#ffffff; z-index:200; transition:0.3s; padding:60px 20px; box-sizing:border-box; border-right:1px solid #e5e7eb; overflow-y:auto; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); } .side-menu.active { left:0; } .side-menu a { display:flex; align-items:center; gap:10px; color:#374151; text-decoration:none; margin-bottom:20px; font-weight:600; font-size:1rem; transition:0.2s; } .side-menu a:hover { color:#4f46e5; } .card { background:#ffffff; padding:20px; border-radius:12px; margin:15px; border:1px solid #e5e7eb; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.03); } .form-input { width:100%; padding:12px; margin-bottom:10px; border-radius:8px; border:1px solid #d1d5db; background:#ffffff; color:#111827; box-sizing:border-box; font-family:inherit; transition:0.2s; } .form-input:focus { border-color:#4f46e5; outline:none; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1); } .btn { background:#1f2937; color:#ffffff; border:none; padding:12px; border-radius:8px; font-weight:bold; width:100%; cursor:pointer; font-family:inherit; transition:0.2s; } .btn:hover { background:#111827; } .btn-red { background:#ef4444; color:#ffffff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; cursor:pointer; font-family:inherit; transition:0.2s; } .btn-red:hover { background:#dc2626; } .btn-green { background:#10b981; color:#ffffff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; cursor:pointer; font-family:inherit; transition:0.2s; } .btn-green:hover { background:#059669; } .ai-btn { background: linear-gradient(135deg, #6366f1, #a855f7); color: white; border: none; padding: 12px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; transition: 0.3s; box-shadow: 0 4px 6px rgba(99,102,241,0.3); } .ai-btn:hover { transform: translateY(-2px); box-shadow: 0 6px 8px rgba(99,102,241,0.4); }</style><script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script><script src="https://unpkg.com/@imgly/background-removal@1.4.5/dist/imgly-background-removal.js"></script><script>window.OneSignalDeferred = window.OneSignalDeferred || []; window.OneSignalDeferred.push(async function(OneSignal) { await OneSignal.init({ appId: "e712d8a9-2801-4d45-807e-02f9d613661f", safari_web_id: "web.onesignal.auto.504512c8-952a-4d80-9d02-48e16e3cc659", notifyButton: { enable: true } }); OneSignal.User.addTag("role", "admin"); }); function promptPush() { window.OneSignalDeferred.push(function(OneSignal) { OneSignal.Notifications.requestPermission(); alert("Admin Notifications ON!"); }); }</script><script>async function askAiStrategy(type, dataObj, csrf) { const btn = document.getElementById("aiBtn-"+type); const resDiv = document.getElementById("aiRes-"+type); btn.innerHTML = "<i class=\'fa-solid fa-spinner fa-spin\'></i> Analyzing..."; btn.disabled = true; try { const res = await fetch("/admin/ai-strategy", { method: "POST", headers: { "Content-Type": "application/json", "CSRF-Token": csrf }, body: JSON.stringify({ contextType: type, data: dataObj, _csrf: csrf }) }); const json = await res.json(); if(json.error) { resDiv.innerHTML = "<p style=\'color:red;\'>Error: " + json.error + "</p>"; } else { resDiv.innerHTML = "<div style=\'background:#f5f3ff; border:1px solid #c4b5fd; padding:15px; border-radius:8px; margin-top:15px; white-space:pre-wrap; font-size:0.9rem; color:#4c1d95;\'><b>🤖 AI Insights:</b><br><br>" + json.insights + "</div>"; } } catch(e){ resDiv.innerHTML = "<p style=\'color:red;\'>Network error.</p>"; } btn.innerHTML = "🧠 AI " + (type==="analytics"?"Business Insights":type==="marketing"?"Copywriter":"Customer Retention"); btn.disabled = false; }</script></head><body>';
const nav = '<div class="nav-bar"><div onclick="document.getElementById(\'sm\').classList.toggle(\'active\')" style="color:#1f2937; font-size:24px; cursor:pointer;"><i class="fa-solid fa-bars"></i></div><b style="color:#4f46e5; font-size:1.5rem; font-family:inherit; font-weight:700;">CAFE CONTROL</b><div><i class="fa-solid fa-bell" style="color:#1f2937; font-size:20px; cursor:pointer;" onclick="promptPush()"></i></div></div><div id="sm" class="side-menu"><div onclick="document.getElementById(\'sm\').classList.remove(\'active\')" style="color:#1f2937; font-size:30px; text-align:right; margin-bottom:20px; cursor:pointer;">×</div><a href="/admin/orders"><i class="fa-solid fa-bell" style="color:#f1c40f;"></i> Live Orders</a><a href="/admin/confirm"><i class="fa-solid fa-check-double" style="color:#10b981;"></i> Confirm Orders</a><a href="/admin/history"><i class="fa-solid fa-clock-rotate-left" style="color:#6b7280;"></i> Order History</a><a href="/admin/categories"><i class="fa-solid fa-folder" style="color:#f1c40f;"></i> Categories</a><a href="/admin/inventory"><i class="fa-solid fa-box" style="color:#d35400;"></i> Manage Stock</a><a href="/admin/marketing"><i class="fa-solid fa-bullhorn" style="color:#e67e22;"></i> Marketing & VIP</a><a href="/admin/customers"><i class="fa-solid fa-users" style="color:#3b82f6;"></i> Users & Leaderboard</a><a href="/admin/halls"><i class="fa-solid fa-champagne-glasses" style="color:#9b59b6;"></i> Hall Approvals</a><a href="/admin/disputes"><i class="fa-solid fa-triangle-exclamation" style="color:#e74c3c;"></i> Disputes</a><a href="/admin/loyalty"><i class="fa-solid fa-coins" style="color:#f1c40f;"></i> Loyalty Rewards</a><a href="/admin/delivery-boys"><i class="fa-solid fa-motorcycle" style="color:#10b981;"></i> Delivery Boys</a><a href="/admin/analytics"><i class="fa-solid fa-chart-line" style="color:#3b82f6;"></i> Analytics</a><a href="/admin/settings"><i class="fa-solid fa-gear" style="color:#6b7280;"></i> Settings</a><a href="/logout"><i class="fa-solid fa-door-open" style="color:#e74c3c;"></i> Logout</a></div>';


router.get(ADMIN_URL, (req, res) => res.send(
  head +
  '<div style="display:flex; height:100vh; align-items:center; justify-content:center;">' +
  '<form action="' + ADMIN_AUTH + '" method="POST" class="card" style="width:90%; max-width:350px; background:#ffffff; border:1px solid #e5e7eb; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1);">' +
  '<input type="hidden" name="_csrf" value="' + req.csrfToken() + '">' +
  '<h2 style="color:#4f46e5; text-align:center; font-size:1.8rem; font-weight:700; margin-top:0; margin-bottom:20px;">SECURE LOGIN</h2>' +
  '<input name="u" placeholder="Admin Username" class="form-input" required>' +
  '<input type="password" name="p" placeholder="Admin Password" class="form-input" required>' +
  '<button class="btn">ENTER</button>' +
  '</form>' +
  '</div></body></html>'
));
router.post(ADMIN_AUTH, async (req, res) => { try { const a = await Admin.findOne({username: req.body.u}); if(a && verifyPassword(req.body.p, a.password)){ req.session.isCafeAdmin=true; res.redirect('/admin/orders'); } else { res.redirect(ADMIN_URL); } } catch(e){ console.error('Login error:', e); res.redirect(ADMIN_URL); } });
router.get('/admin/rescue', isAdmin, async (req, res) => {
    const packagedItemsDb = await MenuItem.find({ isPackaged: true }).select('name');
    const packagedNames = packagedItemsDb.map(i => (i.name || '').trim().toLowerCase());
    
    const chefOrders = await Order.find({ workflow: 'Chef' });
    let rescued = 0;
    for (const o of chefOrders) {
        let allPackaged = true;
        for (const item of o.items) {
            const baseName = (item.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
            if (!packagedNames.includes(baseName)) {
                allPackaged = false;
                break;
            }
        }
        if (allPackaged) {
            if (o.orderType === 'Delivery') {
                await Order.findByIdAndUpdate(o._id, { workflow: 'Serving', trackingStatus: 'Ready' });
            } else {
                await Order.findByIdAndUpdate(o._id, { workflow: 'Serving', trackingStatus: 'Ready to Serve' });
            }
            rescued++;
        }
    }
    res.send("<h2 style='font-family:sans-serif;'>Rescued " + rescued + " stuck orders!</h2><a href='/admin/orders'>Back to Orders</a>");
});

router.get('/admin/orders', isAdmin, async (req, res) => {
    const orders = await Order.find({ workflow: 'Admin' });
    const packagedItemsDb = await MenuItem.find({ isPackaged: true }).select('name');
    const packagedNames = packagedItemsDb.map(i => (i.name || '').trim().toLowerCase());

    const renderOrders = (list) => list.map(o => {
        let locUI = o.tableNo.startsWith('http')
            ? '<a href="'+o.tableNo+'" target="_blank" style="color:#3b82f6; text-decoration:underline; font-weight:bold;"><i class="fa-solid fa-map-location-dot"></i> Open Map</a>'
            : 'Loc: ' + o.tableNo;
        if (o.manualAddress) {
            locUI += '<br><span style="color:#4b5563; font-size:0.8rem;"><i class="fa-solid fa-house"></i> ' + o.manualAddress + '</span>';
        }

        let allPackaged = o.items.length > 0 && o.items.every(i => packagedNames.includes((i.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()));
        let btnHtml = allPackaged ? '<button class="btn-green" style="background:#8b5cf6;">Dispatch 📦</button>' : '<button class="btn-green">Chef 👨‍🍳</button>';

        let itemsHtml = o.items.map(i => {
            let pFlag = packagedNames.includes((i.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()) ? ' <span style="font-size:0.7rem; background:#e0e7ff; color:#4338ca; padding:2px 6px; border-radius:10px; font-weight:bold;">📦 Packed</span>' : '';
            return i.name + pFlag + ' x' + i.qty;
        }).join('<br>');

        let billBreakdown = `<div style="font-size:0.75rem; color:#6b7280; text-align:right; margin-bottom:5px;">`;
        if (o.baseTotal) billBreakdown += `Base: ₹${o.baseTotal} `;
        if (o.deliveryCharge > 0) billBreakdown += `| Del: +₹${o.deliveryCharge} `;
        if (o.discountAmt > 0) billBreakdown += `| Disc: -₹${o.discountAmt} `;
        billBreakdown += `</div>`;

        let sourceBadge = o.source === 'AI' ? `<span style="background:#8b5cf6; color:white; padding:2px 6px; border-radius:4px; font-size:0.7rem; font-weight:bold; margin-left:10px;">🤖 AI Order</span>` : '';

        return '<div class="card"><div style="display:flex; justify-content:space-between; color:#6b7280; font-size:0.8rem;"><span>'+o.orderId+sourceBadge+'</span></div><h3 style="margin:5px 0;">'+o.customerName+' ('+o.phone+')</h3><p style="margin:5px 0; color:#4b5563;">'+locUI+'</p><div style="background:#f3f4f6; padding:10px; border-radius:8px; margin-bottom:10px; color:#374151; border:1px solid #e5e7eb; line-height:1.6;">'+itemsHtml+'</div>'+billBreakdown+'<div style="display:flex; justify-content:space-between; align-items:center;"><b style="color:#111827; font-size:1.2rem;">₹'+o.totalPrice+'</b><div style="display:flex; gap:10px;">' +
            '<form action="/admin/cancel/'+o._id+'" method="POST" id="cf-'+o._id+'" style="margin:0;">' +
                '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
                '<input type="hidden" name="reason" id="cr-'+o._id+'">' +
                '<button type="button" class="btn-red" onclick="let r=prompt(\'Cancellation Reason:\'); if(r){document.getElementById(\'cr-'+o._id+'\').value=r; document.getElementById(\'cf-'+o._id+'\').submit();}">X Cancel</button>' +
            '</form>' +
            '<form action="/admin/push/'+o._id+'" method="POST" style="margin:0;">' +
                '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
                btnHtml +
            '</form>' +
            '</div></div></div></div>';
    }).join('');

    const cafeHtml = renderOrders(orders.filter(o => o.orderType !== 'Delivery'));
    const delHtml = renderOrders(orders.filter(o => o.orderType === 'Delivery'));

    const alarmScript = orders.length > 0 ? `
    <audio id="orderAlarm" src="https://actions.google.com/sounds/v1/alarms/phone_ring.ogg" preload="auto" loop></audio>
    <script>
        document.addEventListener("DOMContentLoaded", function() {
            let alarm = document.getElementById("orderAlarm");
            let alarmEnabled = localStorage.getItem("karniAlarmEnabled");

            function tryPlay() {
                let p = alarm.play();
                if (p !== undefined) {
                    p.then(() => { localStorage.setItem("karniAlarmEnabled", "true"); }).catch(() => { showBtn(); });
                }
            }

            function showBtn() {
                if (document.getElementById("alarmBtn")) return;
                let btn = document.createElement("button");
                btn.id = "alarmBtn";
                btn.innerHTML = "🔊 Alarm";
                btn.style.cssText = "position:fixed;top:12px;right:60px;z-index:9999;background:#ef4444;color:white;font-size:0.75rem;font-weight:bold;border:none;cursor:pointer;padding:6px 12px;border-radius:20px;box-shadow:0 2px 8px rgba(239,68,68,0.5);";
                btn.onclick = function() {
                    alarm.play();
                    localStorage.setItem("karniAlarmEnabled", "true");
                    btn.remove();
                };
                document.body.appendChild(btn);
            }

            if (alarmEnabled === "true") {
                tryPlay();
            } else {
                showBtn();
            }
        });
    </script>` : `<script>localStorage.removeItem("karniAlarmEnabled");</script>`;

    const noOrderAlarmClear = orders.length === 0 ? '' : '';

    res.send(head.replace('</head>', '<meta http-equiv="refresh" content="15"></head>') + nav + '<h2 style="padding:0 20px; color:#4f46e5;"><i class="fa-solid fa-utensils"></i> Live Inquiries - Dine-In</h2>' + (cafeHtml || '<p style="padding:0 20px; color:#666;">No dine-in orders.</p>') + '<h2 style="padding:0 20px; color:#10b981; margin-top:30px;"><i class="fa-solid fa-motorcycle"></i> Live Inquiries - Delivery</h2>' + (delHtml || '<p style="padding:0 20px; color:#666;">No delivery orders.</p>') + alarmScript + '<br><br></body></html>');
});
router.post('/admin/push/:id', isAdmin, async (req, res) => { 
    const o = await Order.findById(req.params.id);
    if (!o) return res.redirect('/admin/orders');
    
    // Check if all items are packaged (strip size suffix like '(S)' from order item names)
    const packagedItemsDb = await MenuItem.find({ isPackaged: true }).select('name');
    const packagedNames = packagedItemsDb.map(i => (i.name || '').trim().toLowerCase());

    let allPackaged = true;
    for (const item of o.items) {
        const baseName = (item.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
        if (!packagedNames.includes(baseName)) {
            allPackaged = false;
            break;
        }
    }

    if (allPackaged) {
        // Skip Chef -> Go to Serving / Delivered
        if (o.orderType === 'Delivery') {
            await Order.findByIdAndUpdate(o._id, { workflow: 'Serving', trackingStatus: 'Ready' });
            sendPushNotification("🛵 New Delivery (Packaged Only)", "Order ID: " + o.orderId, "delivery");
        } else {
            await Order.findByIdAndUpdate(o._id, { workflow: 'Serving', trackingStatus: 'Ready to Serve' });
        }
        sendPushNotification("✅ Order Confirmed", "Your order will be ready shortly!", "customer", o.phone);
    } else {
        // Normal workflow
        await Order.findByIdAndUpdate(o._id, { workflow: 'Chef', trackingStatus: 'Confirmed' }); 
        sendPushNotification("👨‍🍳 Start Cooking!", "Order ID: " + o.orderId, "chef"); 
    }
    
    res.redirect('/admin/orders'); 
});
router.post('/admin/cancel/:id', isAdmin, async (req, res) => { const o = await Order.findByIdAndUpdate(req.params.id, {isCancelled:true, workflow:'Cancelled', trackingStatus:'Cancelled', cancelReason:'Admin: '+req.body.reason}); sendPushNotification("❌ Order Cancelled", "Reason: " + req.body.reason, "customer", o.phone); sendPushNotification("🚨 STOP COOKING", "Order " + o.orderId + " Cancelled!", "chef"); res.redirect('/admin/orders'); });

router.get('/admin/confirm', isAdmin, async (req, res) => {
    const orders = await Order.find({workflow:'Delivered'});
    const renderConfirm = (list) => list.map(o => '<div class="card"><b>'+o.orderId+'</b> | '+o.customerName+'<br><span style="color:#6b7280; font-size:0.8rem;">Base: ₹'+o.baseTotal+' | Discount: ₹'+o.discountAmt+' | Delivery: ₹'+o.deliveryCharge+'</span><br><b style="color:#10b981;">Total: ₹'+o.totalPrice+'</b><form action="/admin/resolve/'+o._id+'" method="POST" style="margin-top:10px;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button class="btn-green" style="width:100%;">FINAL CONFIRM ✅</button></form></div>').join('');
    
    const cafeHtml = renderConfirm(orders.filter(o => o.orderType !== 'Delivery'));
    const delHtml = renderConfirm(orders.filter(o => o.orderType === 'Delivery'));

    res.send(head + nav + '<h2 style="padding:0 20px; color:#4f46e5;"><i class="fa-solid fa-utensils"></i> Confirmations - Dine-In</h2>' + (cafeHtml || '<p style="padding:0 20px; color:#666;">Clean.</p>') + '<h2 style="padding:0 20px; color:#10b981; margin-top:30px;"><i class="fa-solid fa-motorcycle"></i> Confirmations - Delivery</h2>' + (delHtml || '<p style="padding:0 20px; color:#666;">Clean.</p>') + '<br><br></body></html>');
});
router.post('/admin/resolve/:id', isAdmin, async (req, res) => {
    const o = await Order.findByIdAndUpdate(req.params.id, {workflow:'Resolved', trackingStatus:'Completed'});
    if (o) {
        const config = await StoreSetting.findOne({ appId: 'karni_core' });
        const rewardPercent = config.coinRewardPercent !== undefined ? config.coinRewardPercent : 5;
        let coinsEarned = Math.round(o.totalPrice * (rewardPercent / 100));
        if (coinsEarned > 0) {
            await Customer.updateOne({ phone: o.phone }, { $inc: { coins: coinsEarned } });
        }
    }
    res.redirect('/admin/confirm');
});

router.get('/admin/history', isAdmin, async (req, res) => {
    try {
        const q = req.query.q ? req.query.q.trim() : '';
        let queryObj = {
            $or: [
                { workflow: 'Resolved' },
                { isCancelled: true },
                { trackingStatus: 'Cancelled' }
            ]
        };

        if (q) {
            queryObj = {
                $and: [
                    queryObj,
                    {
                        $or: [
                            { orderId: new RegExp(q, 'i') },
                            { customerName: new RegExp(q, 'i') },
                            { phone: new RegExp(q, 'i') }
                        ]
                    }
                ]
            };
        }

        const orders = await Order.find(queryObj).sort({ date: -1 }).limit(100);

        let orderCards = orders.map(o => {
            let statusColor = '#10b981'; 
            let statusText = 'Completed';
            if (o.isCancelled) {
                statusColor = '#ef4444'; 
                statusText = 'Cancelled';
            }

            let itemsList = o.items.map(i => `${i.name} x${i.qty}`).join('<br>');
            let dateStr = new Date(o.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

            let cancelReasonHTML = o.cancelReason ? `<p style="margin:5px 0 0; color:#ef4444; font-size:0.9rem;"><b>Cancel Reason:</b> ${o.cancelReason}</p>` : '';

            return `
            <div class="card" style="border-left: 4px solid ${statusColor}; margin-bottom: 15px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <div>
                        <span style="color:#6b7280; font-size:0.85rem;">ID: ${o.orderId}</span>
                        <h3 style="margin:5px 0; color:#111827;">${o.customerName} (${o.phone})</h3>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:5px;">
                        <span style="background:${statusColor}; color:#ffffff; padding:4px 10px; border-radius:20px; font-size:0.75rem; font-weight:bold;">${statusText}</span>
                        <span style="background:${o.orderType === 'Delivery' ? '#8b5cf6' : '#f59e0b'}; color:#fff; padding:3px 8px; border-radius:12px; font-size:0.7rem; font-weight:bold;">${o.orderType === 'Delivery' ? '🛵 Delivery' : '🍽️ Dine-In'}</span>
                    </div>
                </div>
                <div style="background:#f3f4f6; padding:12px; border-radius:8px; margin:10px 0; color:#374151; font-size:0.95rem;">
                    <b>Items:</b><br>${itemsList}
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.9rem; color:#4b5563;">
                    <span><b>Date:</b> ${dateStr}</span>
                    <b style="font-size:1.1rem; color:#111827;">₹${o.totalPrice}</b>
                </div>
                ${cancelReasonHTML}
            </div>`;
        }).join('');

        let searchForm = `
        <div class="card" style="margin-bottom: 15px;">
            <form method="GET" action="/admin/history" style="display:flex; gap:10px; margin:0;">
                <input name="q" value="${escapeHtml(q)}" placeholder="Search by Order ID, Name, or Phone..." class="form-input" style="margin:0; flex:1;">
                <button class="btn" style="width:auto; padding:0 25px;">Search</button>
            </form>
        </div>`;

        res.send(head + nav + '<div style="padding:0 20px;"><h2>Order History (Completed & Cancelled)</h2>' + searchForm + (orderCards || '<p style="padding:20px; text-align:center; color:#6b7280;">No orders found in history.</p>') + '</div></body></html>');
    } catch(err) {
        console.error('History fetch error:', err);
        res.status(500).send('Server error');
    }
});

router.get('/admin/categories', isAdmin, async (req, res) => {
    const cats = await Category.find();
    let html = cats.map(c => '<div class="card" style="display:flex; justify-content:space-between; align-items:center;"><b>'+c.name+'</b><div style="display:flex; gap:10px;">' +
        '<form action="/admin/edit-cat/'+c._id+'" method="POST" id="ec-'+c._id+'" style="margin:0;">' +
            '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
            '<input type="hidden" name="newName" id="ec-val-'+c._id+'">' +
            '<button type="button" class="btn" style="background:#f1c40f; padding:10px; width:45px;" onclick="let n=prompt(\'Edit Category Name:\', \''+c.name+'\'); if(n){document.getElementById(\'ec-val-'+c._id+'\').value=n; document.getElementById(\'ec-'+c._id+'\').submit();}">✏️</button>' +
        '</form>' +
        '<form action="/admin/del-cat/'+c._id+'" method="POST" style="margin:0;">' +
            '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
            '<button class="btn-red" style="padding:10px; width:45px;">🗑️</button>' +
        '</form>' +
        '</div></div>'
    ).join('');
    res.send(head + nav + '<div style="padding:20px;"><h2>Categories</h2>' +
        '<form action="/admin/add-cat" method="POST" class="card">' +
            '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
            '<input name="name" placeholder="New Category Name" class="form-input" required>' +
            '<button class="btn">+ Add Category</button>' +
        '</form>' +
        html +
        '</div></body></html>');
});
router.post('/admin/add-cat', isAdmin, async(req,res)=>{await new Category({name:req.body.name}).save(); res.redirect('/admin/categories');});
router.post('/admin/del-cat/:id', isAdmin, async (req, res) => { await Category.findByIdAndDelete(req.params.id); res.redirect('/admin/categories'); });
router.post('/admin/edit-cat/:id', isAdmin, async (req, res) => { const oldCat = await Category.findById(req.params.id); if(oldCat && req.body.newName) { await MenuItem.updateMany({category: oldCat.name}, {category: req.body.newName}); oldCat.name = req.body.newName; await oldCat.save(); } res.redirect('/admin/categories'); });

router.get('/admin/inventory', isAdmin, async (req, res) => {
    const items = await MenuItem.find(); const cats = await Category.find();
    let html = items.map(i => {
        let avgRating = i.ratingCount > 0 ? (i.ratingSum / i.ratingCount).toFixed(1) : 'No reviews';
        let starsStr = i.ratingCount > 0 ? `⭐️ ${avgRating} (${i.ratingCount} reviews)` : 'No reviews yet';
        let pColor = i.isPackaged ? '#10b981' : '#9ca3af';
        let pLabel = i.isPackaged ? '📦 ON' : '📦 OFF';
        let pForm = '<form action="/admin/toggle-pkg/'+i._id+'" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button class="btn" style="background:'+pColor+'; padding:8px 12px; font-size:0.75rem; font-weight:bold;" title="Toggle Packaged (Skip Chef)">'+pLabel+'</button></form>';
        return '<div class="card"><div style="display:flex; align-items:center; gap:15px;"><img src="'+(i.img||'')+'" style="width:60px; height:60px; border-radius:8px; object-fit:cover; border:1px solid #e5e7eb;"><div style="flex:1;"><b>'+i.name+'</b><br><small style="color:#6b7280;">₹'+i.price+' | '+i.category+'</small><br><small style="color:#888;">Rating: '+starsStr+'</small><br><small style="color:#888;">'+(i.desc||'')+'</small></div><div style="display:flex; gap:10px;">'+pForm+'<form action="/admin/del-item/'+i._id+'" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button class="btn-red" style="padding:10px; width:45px;">🗑️</button></form></div></div></div>';
    }).join('');
    res.send(head + nav + '<div style="padding:20px;"><h2>Stock Management</h2>' +
        '<form action="/admin/add-item" method="POST" enctype="multipart/form-data" class="card" id="addForm">' +
            '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
            '<input name="name" placeholder="Item Name" class="form-input" required>' +
            '<input name="desc" placeholder="Description (Optional)" class="form-input">' +
            '<input type="number" name="price" placeholder="Base Price" class="form-input" required>' +
            '<select name="category" class="form-input">'+cats.map(c=>'<option>'+c.name+'</option>').join('')+'</select>' +
            '<div style="display:flex; gap:5px;">' +
                '<input type="number" name="pS" placeholder="Small ₹" class="form-input">' +
                '<input type="number" name="pM" placeholder="Med ₹" class="form-input">' +
                '<input type="number" name="pL" placeholder="Large ₹" class="form-input">' +
            '</div>' +
            '<div style="margin-bottom:15px; display:flex; align-items:center; gap:10px;">' +
                '<input type="checkbox" name="isPackaged" id="pkgCheck" style="width:20px; height:20px;">' +
                '<label for="pkgCheck" style="color:#4b5563; font-size:0.9rem; font-weight:bold;">Is Packaged Item? (Skips Chef)</label>' +
            '</div>' +
            '<label style="font-size:0.8rem; color:#4b5563;">Upload Image (AI will remove background)</label>' +
            '<input type="file" id="rawImage" class="form-input" style="background:none; padding:0;" accept="image/*">' +
            '<p id="aiStatus" style="font-size:0.8rem; color:#f59e0b; font-weight:bold;"></p>' +
            '<button type="button" class="btn" onclick="processAndSubmit()" id="subBtn">+ Add Item</button>' +
        '</form>' +
        html +
        '</div>' +
        '<script>async function processAndSubmit() { const fileInput=document.getElementById("rawImage"); const form=document.getElementById("addForm"); const btn=document.getElementById("subBtn"); const status=document.getElementById("aiStatus"); if(!form.checkValidity()){ form.reportValidity(); return; } const formData=new FormData(form); if(fileInput.files && fileInput.files[0]) { btn.disabled=true; status.innerText="⏳ AI Background Removal in progress (might take a moment on first run)..."; try { const file=fileInput.files[0]; const imageBlob=await imglyRemoveBackground(file); formData.append("image", imageBlob, file.name.replace(/\\.[^/.]+$/, "")+".png"); status.innerText="✅ Background removed!"; } catch(e) { console.error(e); status.innerText="❌ Background removal failed, uploading original..."; formData.append("image", fileInput.files[0]); } } status.innerText="🚀 Uploading to server..."; fetch("/admin/add-item", { method:"POST", body:formData }).then(res=>{ if(res.redirected) window.location.href=res.url; else window.location.reload(); }).catch(e=>{ status.innerText="❌ Upload failed!"; btn.disabled=false; }); }</script>' +
        '</body></html>');
});
router.post('/admin/add-item', isAdmin, upload.single('image'), async (req, res) => { let img = req.file ? req.file.path : ''; await new MenuItem({ name:req.body.name, desc:req.body.desc, price:req.body.price, priceS:req.body.pS||0, priceM:req.body.pM||0, priceL:req.body.pL||0, category:req.body.category, isPackaged: req.body.isPackaged === 'on', img }).save(); res.redirect('/admin/inventory'); });
router.post('/admin/del-item/:id', isAdmin, async (req, res) => { await MenuItem.findByIdAndDelete(req.params.id); res.redirect('/admin/inventory'); });
router.post('/admin/toggle-pkg/:id', isAdmin, async (req, res) => { const it = await MenuItem.findById(req.params.id); if(it){ it.isPackaged = !it.isPackaged; await it.save(); } res.redirect('/admin/inventory'); });


router.get('/admin/marketing', isAdmin, async (req, res) => {
    const c = await StoreSetting.findOne({appId:'karni_core'}); const banners = await Banner.find();
    let bHtml = banners.map(b => '<div class="card"><b>'+b.title+'</b><p style="color:#4b5563; font-size:0.9rem;">'+b.subtitle+'</p><form action="/admin/del-banner/'+b._id+'" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button class="btn-red">🗑️ Delete Banner</button></form></div>').join('');
    const vips = await Customer.find({ totalOrders: { $gte: c.loyaltyThreshold } });
    let vipHtml = vips.map(v => '<div style="border-bottom:1px solid #e5e7eb; padding:10px 0;"><b>'+v.phone+'</b><br><small style="color:#6b7280;">'+v.name+' | Orders: '+v.totalOrders+'</small></div>').join('');
    let serializedData = Buffer.from(JSON.stringify({ activeCoupon: c.couponCode, activeDiscount: c.couponDiscount, vipCoupon: c.loyalCouponCode, vipDiscount: c.loyalCouponDiscount })).toString('base64');
    res.send(head + nav + '<div style="padding:20px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">' +
        '<h2 style="margin:0;">📢 Marketing Central</h2>' +
        `<button id="aiBtn-marketing" class="ai-btn" onclick="askAiStrategy('marketing', JSON.parse(atob('${serializedData}')), '${req.csrfToken()}')">🧠 AI Copywriter</button>` +
        '</div>' +
        '<div id="aiRes-marketing"></div>' +
        '<div class="card" style="border-left:5px solid #9b59b6;"><h3 style="color:#9b59b6; margin-top:0;">🔔 Push Custom Alert</h3><form action="/admin/custom-push" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input name="t" placeholder="Notification Title" class="form-input" required><input name="m" placeholder="Notification Message" class="form-input" required><button class="btn" style="background:#9b59b6; color:#fff;">BLAST TO ALL 🚀</button></form></div>' +
        '<div class="card" style="border-left:5px solid #2ecc71;"><h3 style="color:#10b981; margin-top:0;">🏷️ Normal Coupon (For All Customers)</h3><form action="/admin/normal-coupon" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><label style="font-size:0.8rem; color:#4b5563;">Coupon Code (e.g. WELCOME50)</label><input name="code" value="'+c.couponCode+'" class="form-input" required><label style="font-size:0.8rem; color:#4b5563;">Discount Amount (₹)</label><input type="number" name="disc" value="'+c.couponDiscount+'" class="form-input" required><label style="font-size:0.8rem; color:#4b5563;">Minimum Order Value (₹)</label><input type="number" name="minVal" value="'+c.minOrderValue+'" class="form-input" required><button class="btn" style="background:#2ecc71; color:#000;">SAVE NORMAL COUPON</button></form></div>' +
        '<div class="card" style="border-left:5px solid #e74c3c;"><h3 style="color:#e74c3c; margin-top:0;">🚫 Spam Control</h3><form action="/admin/spam" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><label style="font-size:0.8rem; color:#4b5563;">Cancellations to Block</label><input type="number" name="th" value="'+c.spamBlockThreshold+'" class="form-input"><label style="font-size:0.8rem; color:#4b5563;">Block Duration (Hours)</label><input type="number" name="dur" value="'+c.spamBlockDurationHours+'" class="form-input"><button class="btn-red">SAVE LOGIC</button></form></div>' +
        '<div class="card" style="border-left:5px solid #f1c40f;"><h3 style="color:#f1c40f; margin-top:0;">👑 VIP Program & List</h3><div style="background:#f9fafb; max-height:150px; overflow-y:auto; padding:10px; border-radius:8px; margin-bottom:15px; border:1px solid #e5e7eb; color:#111827;">'+(vipHtml||'<p style="color:#666; font-size:0.8rem;">No VIPs yet.</p>')+'</div><form action="/admin/vip" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><label style="font-size:0.8rem; color:#4b5563; display:block; margin-bottom:3px;">Orders Needed (for VIP status)</label><input type="number" name="th" value="'+c.loyaltyThreshold+'" class="form-input" placeholder="e.g. 10"><label style="font-size:0.8rem; color:#4b5563; display:block; margin-bottom:3px;">VIP Coupon Code</label><input name="code" value="'+c.loyalCouponCode+'" class="form-input" placeholder="e.g. VIP50"><label style="font-size:0.8rem; color:#4b5563; display:block; margin-bottom:3px;">Discount Amount (₹)</label><input type="number" name="disc" value="'+c.loyalCouponDiscount+'" class="form-input" placeholder="e.g. 50"><button class="btn" style="background:#f1c40f; color:#000;">SAVE VIP LOGIC</button></form></div>' +
        '<div class="card" style="border-left:5px solid #3498db;"><h3 style="color:#3b82f6; margin-top:0;">🖼️ App Offer Banners</h3><form action="/admin/add-banner" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><label style="font-size:0.8rem; color:#4b5563; display:block; margin-bottom:3px;">Banner Title</label><input name="t" placeholder="e.g. Weekend Special!" class="form-input" required><label style="font-size:0.8rem; color:#4b5563; display:block; margin-bottom:3px;">Banner Subtitle</label><input name="s" placeholder="e.g. Flat 20% OFF on all items" class="form-input" required><button class="btn" style="background:#3498db; color:#fff;">+ Add Banner</button></form>'+bHtml+'</div>' +
    '</div></body></html>');
});
router.post('/admin/custom-push', isAdmin, async (req, res) => { sendPushNotification(req.body.t, req.body.m, "all"); res.redirect('/admin/marketing'); });
router.post('/admin/spam', isAdmin, async (req, res) => { await StoreSetting.findOneAndUpdate({appId:'karni_core'}, {spamBlockThreshold:req.body.th, spamBlockDurationHours:req.body.dur}); res.redirect('/admin/marketing'); });
router.post('/admin/vip', isAdmin, async (req, res) => { await StoreSetting.findOneAndUpdate({appId:'karni_core'}, {loyaltyThreshold:req.body.th, loyalCouponCode:req.body.code, loyalCouponDiscount:req.body.disc}); res.redirect('/admin/marketing'); });
router.post('/admin/normal-coupon', isAdmin, async (req, res) => { await StoreSetting.findOneAndUpdate({appId:'karni_core'}, {couponCode:req.body.code.toUpperCase(), couponDiscount:req.body.disc, minOrderValue:req.body.minVal}); res.redirect('/admin/marketing'); });
router.post('/admin/add-banner', isAdmin, async (req, res) => { await new Banner({title:req.body.t, subtitle:req.body.s}).save(); res.redirect('/admin/marketing'); });
router.post('/admin/del-banner/:id', isAdmin, async (req, res) => { await Banner.findByIdAndDelete(req.params.id); res.redirect('/admin/marketing'); });

router.get('/admin/halls', isAdmin, async (req, res) => {
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    const hourlyRate = config.hallHourlyRate || 500;
    
    const requests = await HallBooking.find({ status: { $in: ['Pending', 'Approved', 'Active'] } });
    
    let html = requests.map(b => {
        let controls = '';
        if (b.status === 'Pending') {
            controls = `<form action="/admin/hall-decide/${b._id}" method="POST" style="margin-top:10px;"><input type="hidden" name="_csrf" value="${req.csrfToken()}"><input name="msg" placeholder="Message to customer" class="form-input" required><div style="display:flex; gap:10px;"><button name="st" value="Approved" class="btn-green" style="flex:1;">Approve</button><button name="st" value="Rejected" class="btn-red" style="flex:1;">Reject</button></div></form>`;
        } else if (b.status === 'Approved') {
            controls = `<form action="/admin/hall-start/${b._id}" method="POST" style="margin-top:10px;"><input type="hidden" name="_csrf" value="${req.csrfToken()}"><button class="btn-primary" style="width:100%; background:#8b5cf6;">🚀 Start Party (Timer)</button></form>`;
        } else if (b.status === 'Active') {
            let sTime = b.startTime.getTime();
            let eTime = b.endTime.getTime();
            controls = `<div style="background:#e0e7ff; padding:15px; border-radius:8px; margin-top:15px; border:1px solid #c7d2fe;">
                <h4 style="margin:0 0 10px; color:#4338ca;">⏳ Live Timer</h4>
                <div class="hall-timer" data-start="${sTime}" data-end="${eTime}" data-id="${b._id}" style="font-size:1.5rem; font-weight:bold; color:#111827; text-align:center; font-family:monospace; margin-bottom:10px;">00:00:00</div>
                <div style="font-size:0.8rem; color:#4b5563; text-align:center; margin-bottom:15px;">Base Charge: ₹${b.baseCharge} | Extra: ₹${b.extraCharges}</div>
                <div style="display:flex; gap:10px;">
                    <button onclick="extendHall('${b._id}')" class="btn-green" style="flex:1; background:#f59e0b;">+ Extend Time</button>
                    <form action="/admin/hall-end/${b._id}" method="POST" style="flex:1; margin:0;"><input type="hidden" name="_csrf" value="${req.csrfToken()}"><button class="btn-red" style="width:100%; background:#ef4444;">End Party</button></form>
                </div>
            </div>`;
        }

        return `<div class="card" style="border-left:5px solid ${b.status==='Active'?'#8b5cf6':(b.status==='Approved'?'#10b981':'#f59e0b')};">
            <div style="display:flex; justify-content:space-between;"><b style="color:#4f46e5;">${b.bookingId}</b><span style="background:#f3f4f6; padding:2px 6px; border-radius:4px; font-size:0.7rem;">${b.status}</span></div>
            <h3 style="margin:5px 0;">${b.customerName} (${b.phone})</h3>
            <p style="margin:5px 0; color:#4b5563;">Slot: ${b.date} ${b.slot}</p>
            ${controls}
            <a href="https://wa.me/91${b.phone}?text=Your%20Hall%20Booking%20${b.bookingId}%20status%20is%20${b.status}" target="_blank" style="display:block; text-align:center; background:#25D366; color:#fff; padding:10px; border-radius:8px; text-decoration:none; margin-top:10px; font-weight:bold;">Message via WA</a>
        </div>`;
    }).join('');

    let timerScript = `
    <script>
    setInterval(() => {
        document.querySelectorAll('.hall-timer').forEach(el => {
            let eTime = parseInt(el.getAttribute('data-end'));
            let now = new Date().getTime();
            let diff = eTime - now;
            if (diff <= 0) {
                el.innerHTML = "TIME UP!";
                el.style.color = "#ef4444";
                if(!el.dataset.alerted) {
                    alert("Party Time is UP for a Hall Booking! Ask them to extend or end the party.");
                    el.dataset.alerted = "true";
                }
            } else {
                let h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                let m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                let s = Math.floor((diff % (1000 * 60)) / 1000);
                el.innerHTML = (h<10?"0"+h:h) + ":" + (m<10?"0"+m:m) + ":" + (s<10?"0"+s:s);
            }
        });
    }, 1000);

    function extendHall(id) {
        let mins = prompt("How many EXTRA minutes to extend? (Hourly Rate: ₹${hourlyRate})\\n(e.g., 30 or 60)");
        if(mins && !isNaN(mins) && parseInt(mins) > 0) {
            let form = document.createElement('form');
            form.method = 'POST';
            form.action = '/admin/hall-extend/' + id;
            let mInput = document.createElement('input'); mInput.type = 'hidden'; mInput.name = 'mins'; mInput.value = parseInt(mins);
            let csrf = document.createElement('input'); csrf.type = 'hidden'; csrf.name = '_csrf'; csrf.value = '${req.csrfToken()}';
            form.appendChild(mInput); form.appendChild(csrf);
            document.body.appendChild(form);
            form.submit();
        }
    }
    </script>
    `;

    res.send(head + nav + '<h2 style="padding:0 20px;">Live Hall Approvals & Timers</h2><div style="padding:0 20px;">' + (html || '<p>No active/pending requests.</p>') + '</div>' + timerScript + '</body></html>');
});

router.post('/admin/hall-decide/:id', isAdmin, async (req, res) => { const b = await HallBooking.findByIdAndUpdate(req.params.id, {status:req.body.st, adminMessage:req.body.msg}); sendPushNotification("🎪 Hall Booking Status", "Your booking is " + req.body.st, "customer", b.phone); res.redirect('/admin/halls'); });

router.post('/admin/hall-start/:id', isAdmin, async (req, res) => {
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    const hourlyRate = config.hallHourlyRate || 500;
    
    let now = new Date();
    let endTime = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour base
    await HallBooking.findByIdAndUpdate(req.params.id, {
        status: 'Active',
        startTime: now,
        endTime: endTime,
        baseCharge: hourlyRate,
        extraCharges: 0,
        extraTimeMinutes: 0
    });
    res.redirect('/admin/halls');
});

router.post('/admin/hall-extend/:id', isAdmin, async (req, res) => {
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    const hourlyRate = config.hallHourlyRate || 500;
    let mins = parseInt(req.body.mins) || 0;
    
    if (mins > 0) {
        const b = await HallBooking.findById(req.params.id);
        if(b) {
            let newEnd = new Date(b.endTime.getTime() + mins * 60 * 1000);
            let extraCost = Math.round((mins / 60) * hourlyRate);
            b.endTime = newEnd;
            b.extraTimeMinutes += mins;
            b.extraCharges += extraCost;
            await b.save();
        }
    }
    res.redirect('/admin/halls');
});

router.post('/admin/hall-end/:id', isAdmin, async (req, res) => {
    const b = await HallBooking.findById(req.params.id);
    if(b) {
        b.status = 'Completed';
        await b.save();
        
        let totalBill = b.baseCharge + b.extraCharges;
        // Optionally, we could create an 'Order' document here for accounting, but keeping it simple.
        sendPushNotification("🎪 Party Completed!", "Your final hall bill is ₹" + totalBill, "customer", b.phone);
    }
    res.redirect('/admin/halls');
});

router.get('/admin/disputes', isAdmin, async (req, res) => {
    const disputes = await Order.find({ disputeStatus: { $ne: 'None' }, disputeReason: { $exists: true, $ne: '' } }).sort({ date: -1 });
    let html = disputes.map(o => {
        let itemsStr = o.items.map(i => `${i.name} x${i.qty}`).join(', ');
        let resolveBtn = o.disputeStatus === 'Opened'
            ? `<form action="/admin/disputes/${o._id}/resolve" method="POST" style="margin:10px 0 0 0;">
                <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                <button class="btn-green" style="width:100%;">Resolve & Notify Customer ✅</button>
               </form>`
            : `<span style="color:#10b981; font-weight:bold; font-size:0.9rem;"><i class="fa-solid fa-check-circle"></i> Resolved</span>`;
            
        return `<div class="card" style="border-left:5px solid #e74c3c;">
            <div style="display:flex; justify-content:space-between; color:#6b7280; font-size:0.8rem;">
                <span>ID: ${o.orderId}</span>
                <span>Date: ${new Date(o.date).toLocaleString()}</span>
            </div>
            <h3 style="margin:5px 0;">Customer: ${o.customerName} (${o.phone})</h3>
            <p style="margin:5px 0; color:#ff4d4d; background:rgba(231,76,60,0.1); padding:10px; border-radius:6px; border:1px solid rgba(231,76,60,0.2);">
                <strong>Dispute Reason:</strong> ${o.disputeReason}
            </p>
            <p style="margin:5px 0; color:#4b5563;"><strong>Order Items:</strong> ${itemsStr}</p>
            <p style="margin:5px 0; color:#111827;"><strong>Total Price:</strong> ₹${o.totalPrice}</p>
            ${resolveBtn}
        </div>`;
    }).join('');
    res.send(head + nav + '<h2 style="padding:0 20px;">Customer Disputes</h2>' + (html || '<p style="padding:0 20px; color:#666;">No customer disputes reported.</p>') + '</body></html>');
});

router.post('/admin/disputes/:id/resolve', isAdmin, async (req, res) => {
    const o = await Order.findByIdAndUpdate(req.params.id, { disputeStatus: 'Resolved', workflow: 'Resolved' });
    if(o) {
        sendPushNotification("✅ Dispute Resolved", "Your dispute request has been resolved.", "customer", o.phone);
    }
    res.redirect('/admin/disputes');
});

router.get('/admin/loyalty', isAdmin, async (req, res) => {
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    const customers = await Customer.find({}).sort({ totalOrders: -1 });
    
    let totalDistributed = 0;
    let totalRedeemed = 0;
    let redeemedCount = 0;
    
    customers.forEach(c => {
        totalDistributed += (c.coins || 0) + (c.coinsRedeemed || 0);
        totalRedeemed += (c.coinsRedeemed || 0);
        if ((c.coinsRedeemed || 0) > 0) redeemedCount++;
    });
    
    let customersListHtml = customers.map(c => {
        return `<tr style="border-bottom: 1px solid #e5e7eb; text-align: left;">
            <td style="padding: 10px;">${c.name || 'N/A'}</td>
            <td style="padding: 10px;">${c.phone || 'N/A'}</td>
            <td style="padding: 10px; color: #4f46e5; font-weight: bold;">🪙 ${c.coins || 0}</td>
            <td style="padding: 10px; color: #10b981; font-weight: bold;">🪙 ${c.coinsRedeemed || 0}</td>
            <td style="padding: 10px; color: #111827;">${c.totalOrders || 0}</td>
        </tr>`;
    }).join('');

    let topCustomers = customers.slice(0, 10).map(c => ({ name: c.name, phone: c.phone, orders: c.totalOrders, coins: c.coins }));
    let serializedData = Buffer.from(JSON.stringify({ topCustomers, totalDistributed, totalRedeemed })).toString('base64');
    
    let bodyHTML = `
    <div style="padding: 20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
            <h2 style="font-family:'Bebas Neue'; font-size: 2.5rem; color: #111827; margin:0;">🪙 Karni Coins Loyalty Analytics</h2>
            <button id="aiBtn-loyalty" class="ai-btn" onclick="askAiStrategy('loyalty', JSON.parse(atob('${serializedData}')), '${req.csrfToken()}')">🧠 AI Customer Retention</button>
        </div>
        <div id="aiRes-loyalty"></div>
        
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; margin-bottom: 30px;">
            <div class="card" style="margin: 0; border-left: 5px solid #4f46e5; background: #ffffff;">
                <span style="font-size: 0.85rem; color: #4b5563;">Total Coins Distributed</span>
                <h1 style="color: #4f46e5; font-family:'Bebas Neue'; margin: 5px 0 0; font-size: 2.2rem;">🪙 ${totalDistributed}</h1>
            </div>
            
            <div class="card" style="margin: 0; border-left: 5px solid #10b981; background: #ffffff;">
                <span style="font-size: 0.85rem; color: #4b5563;">Total Coins Redeemed</span>
                <h1 style="color: #10b981; font-family:'Bebas Neue'; margin: 5px 0 0; font-size: 2.2rem;">🪙 ${totalRedeemed}</h1>
            </div>

            <div class="card" style="margin: 0; border-left: 5px solid #ef4444; background: #ffffff;">
                <span style="font-size: 0.85rem; color: #4b5563;">Total Cost (Discounts Given)</span>
                <h1 style="color: #ef4444; font-family:'Bebas Neue'; margin: 5px 0 0; font-size: 2.2rem;">₹${totalRedeemed}</h1>
            </div>

            <div class="card" style="margin: 0; border-left: 5px solid #3b82f6; background: #ffffff;">
                <span style="font-size: 0.85rem; color: #4b5563;">Loyal Customers Engaged</span>
                <h1 style="color: #3b82f6; font-family:'Bebas Neue'; margin: 5px 0 0; font-size: 2.2rem;">${redeemedCount} Users</h1>
            </div>
        </div>

        <div class="card" style="margin: 0 0 30px 0; background: #ffffff; border-left: 5px solid #9b59b6;">
            <h3 style="color:#9b59b6; margin-top:0; font-family:'Bebas Neue'; font-size: 1.5rem; margin-bottom:10px;">⚙️ Current Rewards Configurations</h3>
            <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:15px; font-size:0.9rem; color:#374151;">
                <div>Reward Percentage: <b>${config.coinRewardPercent || 5}%</b></div>
                <div>Min Coins to Redeem: <b>🪙 ${config.coinRedeemThreshold || 100}</b></div>
                <div>Min Order Value to Redeem: <b>₹${config.coinMinOrderValue || 100}</b></div>
            </div>
            <a href="/admin/settings" style="display:inline-block; color:#4f46e5; font-weight:bold; font-size:0.85rem; margin-top:15px; text-decoration:none;"><i class="fa-solid fa-gear"></i> Change Configurations in Settings</a>
        </div>

        <div class="card" style="margin: 0; background: #ffffff; padding: 20px; overflow-x: auto;">
            <h3 style="color:#111827; margin-top:0; font-family:'Bebas Neue'; font-size: 1.6rem; margin-bottom:15px;">👤 Loyalty Customers Ledger</h3>
            <table style="width: 100%; border-collapse: collapse; min-width: 500px;">
                <thead>
                    <tr style="border-bottom: 2px solid #e5e7eb; text-align: left; font-size: 0.9rem; color: #4b5563;">
                        <th style="padding: 10px;">Name</th>
                        <th style="padding: 10px;">WhatsApp No</th>
                        <th style="padding: 10px;">Current Balance</th>
                        <th style="padding: 10px;">Total Redeemed</th>
                        <th style="padding: 10px;">Total Orders</th>
                    </tr>
                </thead>
                <tbody>
                    ${customersListHtml || 'tr style="text-align: center;"><td colspan="5" style="padding: 20px; color:#6b7280;">No loyalty records found.</td></tr>'}
                </tbody>
            </table>
        </div>
    </div>
    `;
    
    res.send(head + nav + bodyHTML + '</body></html>');
});

router.get('/admin/analytics', isAdmin, async (req, res) => { 
    const c = await StoreSetting.findOne(); 
    const o = await Order.find(); 
    const menuItems = await MenuItem.find();
    let rev = 0; 
    
    // Hour slots mapping (0 to 23 hours)
    let hourlyCounts = Array(24).fill(0);
    let itemPopularity = {};
    
    o.forEach(x => { 
        if(x.workflow==='Resolved') {
            rev += x.totalPrice; 
        }
        if (x.date) {
            let hour = new Date(x.date).getHours();
            hourlyCounts[hour] = (hourlyCounts[hour] || 0) + 1;
        }
        if (x.items) {
            x.items.forEach(it => {
                itemPopularity[it.name] = (itemPopularity[it.name] || 0) + it.qty;
            });
        }
    });

    // Peak Hour Extraction
    let peakHour = 0;
    let maxHourOrders = 0;
    for(let h=0; h<24; h++) {
        if(hourlyCounts[h] > maxHourOrders) {
            maxHourOrders = hourlyCounts[h];
            peakHour = h;
        }
    }

    // Top Selling Items Sort
    let sortedItems = Object.keys(itemPopularity).map(k => {
        return { name: k, qty: itemPopularity[k] };
    }).sort((a,b) => b.qty - a.qty).slice(0, 3);

    // Order Status Breakdown
    let cancelledCount = o.filter(x => x.isCancelled).length;
    let resolvedCount = o.filter(x => x.workflow === 'Resolved').length;
    let inProgressCount = o.length - cancelledCount - resolvedCount;
    let completionRate = o.length > 0 ? Math.round((resolvedCount / o.length) * 100) : 0;
    
    // Customer Insights
    let uniqueCustomers = new Set(o.map(x => x.phone)).size;
    let repeatCustomers = o.length > 0 ? Math.round(((o.length - uniqueCustomers) / o.length) * 100) : 0;
    if (repeatCustomers < 0) repeatCustomers = 0;

    // Dynamic cost & recovery calculation based on top-selling items prices
    let marginEst = 0.60; // Assuming 60% gross profit margin on cafe items
    let freebieCost = 40; // Estimated cost price of free item (e.g. mocktail/coffee/burger)
    let sampleFreebieName = "Beverage/Mocktail";
    
    if (sortedItems.length > 0) {
        // Find price of the most popular item to calculate true values
        let popItem = menuItems.find(mi => mi.name === sortedItems[0].name);
        if (popItem) {
            freebieCost = Math.round(popItem.price * 0.40); // 40% is food cost (cost price)
            sampleFreebieName = popItem.name;
        }
    }

    // Recovery calculation formulas:
    // Profit of normal order: Order Size * Margin
    // Profit of promo order: (Order Size * Margin) - Freebie Cost
    // Break-even order value to cover freebie cost:
    let minOrderSizeToRecover = Math.round(freebieCost / marginEst);

    // Enhanced AI Strategy recommendation generation logic based on critical metrics
    let strategyTitle = "";
    let strategyText = "";
    let strategyPromoCode = "";
    let recoveryPlan = "";
    let recommendedMinOrder = 0;
    let recommendedFreeItem = "";
    let recommendedDiscount = 0;
    
    let cancellationPercent = o.length > 0 ? (cancelledCount / o.length) * 100 : 0;
    let avgOrderValue = resolvedCount > 0 ? (rev / resolvedCount) : 0;

    let aiSuccess = false;
    const isAiEnabled = process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.KIMI_API_KEY || process.env.OPENROUTER_API_KEY || (c && c.geminiApiKey) || (c && c.groqApiKey);
    
    // Cache logic: 30 minutes (1800000 ms) for success, 5 minutes (300000 ms) for failure
    if (isAiEnabled) {
        try {
            let timeSinceLastCall = global.lastAiStrategyTime ? (Date.now() - global.lastAiStrategyTime) : 9999999;
            
            if (global.cachedAiStrategy && timeSinceLastCall < 1800000) {
                // Use cached data
                let aiData = global.cachedAiStrategy;
                strategyTitle = "🤖 [AI Cached] " + aiData.strategyTitle;
                strategyText = aiData.strategyText;
                recoveryPlan = aiData.recoveryPlan;
                strategyPromoCode = aiData.strategyPromoCode;
                recommendedMinOrder = parseInt(aiData.recommendedMinOrder) || 0;
                recommendedDiscount = parseInt(aiData.recommendedDiscount) || 0;
                recommendedFreeItem = aiData.recommendedFreeItem || "";
                aiSuccess = true;
            } else if (timeSinceLastCall >= 300000) {
                // Fetch fresh data only if 5 minutes have passed since last attempt
                global.lastAiStrategyTime = Date.now(); // Set immediately to prevent concurrent spam
                
                let prompt = `You are a strategic cafe business consultant for Karni Cafe. 
Analyze the following live data:
- Orders: ${resolvedCount}
- Average Order Value: ₹${Math.round(avgOrderValue)}
- Cancellation Rate: ${Math.round(cancellationPercent)}%
- Repeat Customers: ${repeatCustomers}%
- Peak Hour: ${peakHour}:00
- Top Item: ${sortedItems.length > 0 ? sortedItems[0].name : 'N/A'}

Provide a highly actionable strategy in Hinglish (Hindi + English).
You MUST return a PURE JSON object with NO markdown wrappers (\`\`\`) and exactly these keys:
{
  "strategyTitle": "e.g. 🌙 Dinner Feast Upsell Strategy",
  "strategyText": "Aapke orders ka peak...",
  "recoveryPlan": "...",
  "strategyPromoCode": "e.g. DINNERVIP",
  "recommendedMinOrder": integer value,
  "recommendedDiscount": integer value,
  "recommendedFreeItem": "name of free item or empty string"
}
Ensure strategyPromoCode is a single uppercase word with no spaces (e.g. SUMMER20).`;

                let jsonText = await generateContentWithFallback(prompt, null, true, c);
                let aiData = JSON.parse(jsonText);
                
                // Save to cache
                global.cachedAiStrategy = aiData;
                global.lastAiStrategyTime = Date.now();

                strategyTitle = "🤖 [AI Generated] " + aiData.strategyTitle;
                strategyText = aiData.strategyText;
                recoveryPlan = aiData.recoveryPlan;
                strategyPromoCode = aiData.strategyPromoCode;
                recommendedMinOrder = parseInt(aiData.recommendedMinOrder) || 0;
                recommendedDiscount = parseInt(aiData.recommendedDiscount) || 0;
                recommendedFreeItem = aiData.recommendedFreeItem || "";
                
                aiSuccess = true;
            }
        } catch (e) {
            console.error("Analytics AI Strategy Error:", e);
        }
    }

    if (!aiSuccess) {
        if (cancellationPercent > 10) {
            strategyTitle = "🚨 Operations & Fulfillment Alert";
            strategyText = "Aapka cancellation rate " + Math.round(cancellationPercent) + "% hai jo ki industry standard (2-3%) se kaafi high hai. Customers items add kar rahe hain par orders reject ya cancel ho rahe hain.";
            strategyPromoCode = "NO PROMO - FOCUS ON OPERATIONS";
            recoveryPlan = `**Action Required:** Kitchen aur delivery staff ki efficiency check karein. Agar koi item frequently cancel ho raha hai (out of stock ki wajah se), toh usko menu management se temporarily disable karein. Customer trust tootne se long-term revenue loss hota hai.`;
        } else if (repeatCustomers < 20 && uniqueCustomers > 5) {
            strategyTitle = "❤️ Customer Loyalty & Retention Strategy";
            strategyText = "Aapke paas nayi footfall toh aa rahi hai par Repeat Order Rate sirf " + repeatCustomers + "% hai. Puraane customers ko wapas laana naye laane se sasta hota hai.";
            strategyPromoCode = "COMEBACK20 (Flat 20% off for returning users)";
            recommendedMinOrder = 200;
            recommendedDiscount = 20; // 20%
            recoveryPlan = `Aapne loyalty coins distribute kiye hain. Push Notification dashboard se pichle 15 din se inactive customers ko notify karein ki unke coins expire hone wale hain. Ek flat discount code (jaise COMEBACK20) broadcast karein jisse customer ko wapas aane ka reason mile.`;
        } else if (avgOrderValue < 250 && resolvedCount > 5) {
            strategyTitle = "🍟 Average Ticket Size Upsell Strategy";
            strategyText = "Customer orders place kar rahe hain, par Average Order Value (AOV) sirf ₹" + Math.round(avgOrderValue) + " hai. Iska matlab customer sirf 1 ya 2 items (like tea/snacks) le raha hai.";
            recommendedMinOrder = Math.round(minOrderSizeToRecover * 1.8);
            recommendedFreeItem = sampleFreebieName;
            strategyPromoCode = "COMBOVIP (Get free " + sampleFreebieName + " on ₹" + recommendedMinOrder + "+ spend)";
            recoveryPlan = `Net profit margin (approx 60%) maximize karne ke liye AOV badhana zaruri hai. Agar aap "Min Order Value" par freebie (cost ₹${freebieCost}) dete hain, toh customer cart value increase karega. Minimum target threshold ₹${recommendedMinOrder} rakhiye taaki margin effectively cost absorb kar le.`;
        } else {
            // Fallback to Peak Hour Growth Strategy
            if (peakHour >= 12 && peakHour < 16) {
                strategyTitle = "🌞 Lunch Hour combo target Strategy";
                strategyText = "Aapke cafe mein orders ka flow **Lunch Time** mein acha hai. Ise aur scale karne ka waqt hai.";
                recommendedMinOrder = Math.round(minOrderSizeToRecover * 1.5);
                recommendedDiscount = 20; // 20%
                strategyPromoCode = "LUNCH20 (20% Off on orders above ₹" + recommendedMinOrder + ")";
                recoveryPlan = `Lunch combo offers create karein. Free offer cost ₹${freebieCost} hai. Profit margins offset this cost completely if the customer spends a minimum of **₹${recommendedMinOrder}**. We enforce this dynamically on checkout.`;
            } else if (peakHour >= 16 && peakHour < 19) {
                strategyTitle = "☕ Evening Snacking Boost Strategy";
                strategyText = "Aapka traffic **Evening Tea-Time** par peak karta hai. Snacking time par fast moving items ko bundle karein.";
                recommendedMinOrder = Math.round(minOrderSizeToRecover * 1.8);
                recommendedDiscount = 50; // Flat ₹50
                strategyPromoCode = "EVENING50 (Get ₹50 discount on minimum spent of ₹" + recommendedMinOrder + ")";
                recoveryPlan = `₹${freebieCost} cost discount ko recover karne ke liye hum customer ko combos sell karenge. **Minimum cart limit ₹${recommendedMinOrder}** rakhne par net profit margins safely cost absorb kar lenge.`;
            } else {
                strategyTitle = "🌙 Dinner Feast Upsell Strategy";
                strategyText = "Aapke orders ka peak **Dinner / Late Night** timings par hai. Dinner orders bade ticket sizes ke hote hain.";
                recommendedMinOrder = Math.round(minOrderSizeToRecover * 2);
                recommendedFreeItem = sampleFreebieName;
                strategyPromoCode = "DINNERVIP (Get free " + sampleFreebieName + " on orders above ₹" + recommendedMinOrder + ")";
                recoveryPlan = `Dinner orders easily high value touch karte hain. Free item cost (₹${freebieCost}) easily recover ho jayegi jab customer **₹${recommendedMinOrder}** minimum spending bar touch karega.`;
            }
        }
    }

    let peakFormatted = peakHour === 0 ? "12 AM" : (peakHour > 12 ? (peakHour - 12) + " PM" : peakHour + " AM");
    
    // Build hourly chart preview list
    let chartHtml = '';
    for(let h=8; h<=23; h++) { // focus on operational hours
        let displayHour = h > 12 ? (h - 12) + " PM" : h + " AM";
        let count = hourlyCounts[h] || 0;
        let percentage = o.length > 0 ? Math.round((count / o.length) * 100) : 0;
        chartHtml += `
            <div style="margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:4px;">
                    <span><b>${displayHour}</b> (${count} Orders)</span>
                    <span>${percentage}%</span>
                </div>
                <div style="width:100%; background:#e5e7eb; border-radius:5px; height:8px; overflow:hidden; border:1px solid #d1d5db;">
                    <div style="background:${h === peakHour ? '#10b981' : '#3b82f6'}; width:${percentage || 2}%; height:100%;"></div>
                </div>
            </div>
        `;
    }

    let serializedData = Buffer.from(JSON.stringify({ hourlyCounts, topItems: sortedItems, revenue: rev, repeatCustomers })).toString('base64');
    
    res.send(head + nav + '<div style="padding:20px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
        '<h2>📈 Cafe Analytics & Strategy</h2>' +
        `<button id="aiBtn-analytics" class="ai-btn" onclick="askAiStrategy('analytics', JSON.parse(atob('${serializedData}')), '${req.csrfToken()}')">🧠 AI Business Insights</button>` +
        '</div>' +
        '<div id="aiRes-analytics"></div>' +
        // --- 1. Footsteps & Conversion Stats Panel ---
        '<div class="card" style="border-left:5px solid #3498db; margin-bottom:15px;">' +
            '<h3 style="color:#3b82f6; margin-top:0; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-users"></i> Footsteps & Conversions</h3>' +
            '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">' +
                '<div style="background:#f3f4f6; padding:10px; border-radius:8px; border:1px solid #e5e7eb; text-align:center;">' +
                    '<span style="font-size:0.8rem; color:#6b7280; display:block;">Total Digital Footsteps</span>' +
                    '<b style="font-size:1.6rem; color:#3b82f6; font-family:\'Bebas Neue\';">'+c.totalSiteVisits+' Visits</b>' +
                '</div>' +
                '<div style="background:#f3f4f6; padding:10px; border-radius:8px; border:1px solid #e5e7eb; text-align:center;">' +
                    '<span style="font-size:0.8rem; color:#6b7280; display:block;">Conversion Rate (Orders)</span>' +
                    '<b style="font-size:1.6rem; color:#10b981; font-family:\'Bebas Neue\';">'+(c.totalSiteVisits > 0 ? Math.round((o.length / c.totalSiteVisits) * 100) : 0)+'%</b>' +
                '</div>' +
            '</div>' +
            '<p style="color:#4b5563; font-size:0.85rem; margin:0; line-height:1.3;">Footsteps high hone par system automatic menu views trigger karta hai. Agar conversion low ho, toh customer page par popups trigger karne chahiye.</p>' +
        '</div>' +

        // --- 2. Order Types & Value Analysis Panel ---
        '<div class="card" style="border-left:5px solid #2ecc71; margin-bottom:15px;">' +
            '<h3 style="color:#10b981; margin-top:0; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-calculator"></i> Order Types & Value Analysis</h3>' +
            '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-bottom:12px;">' +
                '<div style="background:#f3f4f6; padding:8px; border-radius:8px; border:1px solid #e5e7eb; text-align:center;">' +
                    '<span style="font-size:0.75rem; color:#6b7280; display:block;">Dine-in Orders</span>' +
                    '<b style="font-size:1.3rem; color:#111827;">'+o.filter(x=>x.orderType==='Cafe').length+'</b>' +
                '</div>' +
                '<div style="background:#f3f4f6; padding:8px; border-radius:8px; border:1px solid #e5e7eb; text-align:center;">' +
                    '<span style="font-size:0.75rem; color:#6b7280; display:block;">Delivery Orders</span>' +
                    '<b style="font-size:1.3rem; color:#3b82f6;">'+o.filter(x=>x.orderType==='Delivery').length+'</b>' +
                '</div>' +
                '<div style="background:#f3f4f6; padding:8px; border-radius:8px; border:1px solid #e5e7eb; text-align:center;">' +
                    '<span style="font-size:0.75rem; color:#6b7280; display:block;">Average Ticket (₹)</span>' +
                    '<b style="font-size:1.3rem; color:#10b981;">₹'+(o.length > 0 ? Math.round(rev / o.length) : 0)+'</b>' +
                '</div>' +
            '</div>' +
            '<div style="background:#f9fafb; padding:10px; border-radius:6px; border:1px solid #e5e7eb; font-size:0.85rem; color:#4b5563;">' +
                '<b>Revenue Analysis:</b> Dine-in shares <b>'+(o.length > 0 ? Math.round((o.filter(x=>x.orderType==='Cafe').length/o.length)*100) : 0)+'%</b> of your total sales volume.' +
            '</div>' +
        '</div>' +

        // --- 3. Financial overview ---
        '<div class="card" style="border-left:5px solid #e74c3c; margin-bottom:15px; display:flex; justify-content:space-between; align-items:center;">' +
            '<div><b>Resolved Gross Revenue:</b></div>' +
            '<div style="font-size:2rem; color:#10b981; font-weight:bold; font-family:\'Bebas Neue\';">₹'+rev+'</div>' +
        '</div>' +

        // --- 4. AI Strategy Panel ---
        '<div class="card" style="border-left:5px solid #4f46e5; margin-bottom:15px;">' +
            '<h3 style="color:#111827; margin-top:0; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-brain"></i> AI Smart Strategy Planner</h3>' +
            '<p style="font-size:1.1rem; color:#111827; font-weight:bold; margin-bottom:5px;">'+strategyTitle+'</p>' +
            '<p style="color:#4b5563; font-size:0.9rem; line-height:1.4;">'+strategyText+'</p>' +
            '<div style="background:#f3f4f6; padding:12px; border-radius:8px; border:1px solid #e5e7eb; margin-top:10px; display:block; margin-bottom:10px;">' +
                '<span style="font-size:0.85rem; color:#e67e22; display:block; font-weight:bold; margin-bottom:4px;">📊 Cost & Margin Recovery Plan:</span>' +
                '<span style="color:#4b5563; font-size:0.85rem; line-height:1.3; display:block;">'+recoveryPlan+'</span>' +
            '</div>' +
            '<div style="background:#f3f4f6; padding:10px; border-radius:8px; border:1px solid #e5e7eb; display:inline-block;">' +
                '<span style="font-size:0.8rem; color:#6b7280; display:block;">Recommended Promo Code:</span>' +
                '<b style="color:#111827; font-size:1.1rem;">'+strategyPromoCode+'</b>' +
            '</div>' +
            (c.aiPromoActive ? 
                '<div style="margin-top:15px; padding:10px; background:#dcfce7; border:1px solid #22c55e; border-radius:8px;">' +
                    '<h4 style="margin:0; color:#15803d;">✅ Currently Active Strategy</h4>' +
                    '<p style="margin:5px 0 10px 0; font-size:0.9rem; color:#166534;">Promo Code: <b>' + c.aiPromoCode + '</b> | Min Order: ₹' + c.aiPromoMinOrder + ' | Free: ' + (c.aiPromoFreeItem || 'No Free Item') + ' | Discount: ' + c.aiPromoDiscountAmt + ' | Usage: ' + c.aiPromoUsageCount + '/' + (c.aiPromoUsageLimit === 0 ? 'Unlimited' : c.aiPromoUsageLimit) + '</p>' +
                    '<form action="/admin/deactivate-strategy" method="POST" style="margin:0;">' +
                        '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
                        '<button type="submit" style="background:#ef4444; color:white; border:none; padding:8px 15px; border-radius:5px; cursor:pointer; font-weight:bold;">⏹ Deactivate Strategy</button>' +
                    '</form>' +
                '</div>' 
            : 
                (strategyPromoCode !== "NO PROMO - FOCUS ON OPERATIONS" ? 
                '<form action="/admin/activate-strategy" method="POST" style="margin-top:15px;">' +
                    '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
                    '<input type="hidden" name="aiPromoCode" value="'+strategyPromoCode.split(' ')[0]+'">' +
                    '<input type="hidden" name="aiPromoMinOrder" value="'+recommendedMinOrder+'">' +
                    '<input type="hidden" name="aiPromoFreeItem" value="'+recommendedFreeItem+'">' +
                    '<input type="hidden" name="aiPromoDiscountAmt" value="'+recommendedDiscount+'">' +
                    '<label style="display:block; margin-bottom:5px; font-size:0.85rem; color:#4b5563; font-weight:bold;">Usage Limit (0 for Unlimited)</label>' +
                    '<input type="number" name="aiPromoUsageLimit" value="0" class="form-input" style="padding:8px; border-radius:5px; border:1px solid #d1d5db; width:100%; box-sizing:border-box; margin-bottom:10px;" min="0">' +
                    '<button type="submit" style="background:#10b981; color:white; border:none; padding:10px 20px; border-radius:5px; cursor:pointer; font-weight:bold; font-size:1rem; width:100%;">🚀 Activate This Strategy</button>' +
                '</form>' : '')
            ) +
        '</div>' +

        // --- 5. Hourly Distribution Heatmap ---
        '<div class="card" style="margin-bottom:15px;">' +
            '<h3 style="margin-top:0; color:#3b82f6; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-clock"></i> Hourly Order Distribution</h3>' +
            '<p style="color:#4b5563; font-size:0.85rem; margin-top:0;">Peak hour is <b>'+peakFormatted+'</b> with '+maxHourOrders+' orders</p>' +
            '<div style="margin-top:15px;">'+chartHtml+'</div>' +
        '</div>' +

        // --- 6. Order Status & Operations ---
        '<div class="card" style="margin-bottom:15px; border-left:5px solid #8b5cf6;">' +
            '<h3 style="margin-top:0; color:#8b5cf6; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-tasks"></i> Operational Status</h3>' +
            '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">' +
                '<div style="background:#f3f4f6; padding:8px; border-radius:8px; text-align:center;">' +
                    '<span style="font-size:0.75rem; color:#6b7280; display:block;">Completed</span>' +
                    '<b style="font-size:1.3rem; color:#10b981;">'+resolvedCount+'</b>' +
                '</div>' +
                '<div style="background:#f3f4f6; padding:8px; border-radius:8px; text-align:center;">' +
                    '<span style="font-size:0.75rem; color:#6b7280; display:block;">In Progress</span>' +
                    '<b style="font-size:1.3rem; color:#f59e0b;">'+inProgressCount+'</b>' +
                '</div>' +
                '<div style="background:#f3f4f6; padding:8px; border-radius:8px; text-align:center;">' +
                    '<span style="font-size:0.75rem; color:#6b7280; display:block;">Cancelled</span>' +
                    '<b style="font-size:1.3rem; color:#ef4444;">'+cancelledCount+'</b>' +
                '</div>' +
            '</div>' +
            '<div style="margin-top:10px; font-size:0.85rem; color:#4b5563;">Overall Completion Rate: <b>'+completionRate+'%</b></div>' +
        '</div>' +

        // --- 7. Customer Insights ---
        '<div class="card" style="margin-bottom:15px; border-left:5px solid #ec4899;">' +
            '<h3 style="margin-top:0; color:#ec4899; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-heart"></i> Customer Retention</h3>' +
            '<div style="display:flex; justify-content:space-between; background:#f9fafb; padding:10px; border-radius:6px; border:1px solid #e5e7eb;">' +
                '<div>' +
                    '<span style="font-size:0.8rem; color:#6b7280; display:block;">Unique Customers</span>' +
                    '<b style="font-size:1.2rem; color:#111827;">'+uniqueCustomers+'</b>' +
                '</div>' +
                '<div style="text-align:right;">' +
                    '<span style="font-size:0.8rem; color:#6b7280; display:block;">Repeat Order Rate</span>' +
                    '<b style="font-size:1.2rem; color:#ec4899;">'+repeatCustomers+'%</b>' +
                '</div>' +
            '</div>' +
        '</div>' +

        // --- 8. Top Selling Items ---
        '<div class="card" style="margin-bottom:15px; border-left:5px solid #f1c40f;">' +
            '<h3 style="margin-top:0; color:#f1c40f; font-family:\'Bebas Neue\'; font-size:1.6rem;"><i class="fa-solid fa-star"></i> Top Selling Items</h3>' +
            sortedItems.map((it, idx) => `<div style="padding:8px 0; border-bottom:1px solid #e5e7eb; color:#374151;"><b>#${idx+1} ${it.name}</b> (${it.qty} Items sold)</div>`).join('') +
    '</div></body></html>');
});

router.get('/admin/settings', isAdmin, async (req, res) => {
    const c = await StoreSetting.findOne({appId:'karni_core'});
    const menuPhotos = await MenuCard.find();
    
    let menuPreviewUI = '';
    if(menuPhotos && menuPhotos.length > 0) {
        menuPreviewUI = '<div style="margin-top:15px; border-top:1px solid #e5e7eb; padding-top:15px;">' +
            '<p style="color:#4b5563; font-size:0.85rem; margin-bottom:10px;">Current Active Menu Card:</p>' +
            menuPhotos.map(m => '<img src="'+m.img+'" style="width:100%; max-width:250px; border-radius:8px; border:1px solid #e5e7eb; margin-bottom:10px; display:block;">').join('') +
            '</div>';
    } else {
        menuPreviewUI = '<p style="color:#888; font-size:0.85rem; margin-top:15px;">No Menu Card uploaded yet.</p>';
    }
    
    // 🔥 THE FIX: Yahan Toggles section ko ekdum proper split kiya hai taaki koi option miss na ho
    let togglesUI = `
        <div class="card" style="border-left:5px solid #3498db;">
            <h3>💳 Toggles & Setup</h3>
            <form action="/admin/toggles" method="POST">
                <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                <input type="password" name="adminKey" placeholder="Current Admin Password (Required)" class="form-input" required>
                
                <label style="color:#4b5563; font-size:0.9rem;">Site Status (Admin Toggle)</label>
                <select name="live" class="form-input" style="border:1px solid #e74c3c;">
                    <option value="true" ${c.isServiceActive ? 'selected' : ''}>🟢 SITE IS LIVE</option>
                    <option value="false" ${!c.isServiceActive ? 'selected' : ''}>🔴 SHUTDOWN (CLOSED)</option>
                </select>
                
                <label style="color:#4b5563; font-size:0.9rem;">UPI ID</label>
                <input name="upi" value="${c.upiId}" class="form-input">
                
                <label style="color:#4b5563; font-size:0.9rem;">Home Delivery?</label>
                <select name="del" class="form-input">
                    <option value="true" ${c.homeDeliveryActive ? 'selected' : ''}>ON</option>
                    <option value="false" ${!c.homeDeliveryActive ? 'selected' : ''}>OFF</option>
                </select>

                <label style="color:#4b5563; font-size:0.9rem;">Online Payment?</label>
                <select name="pay" class="form-input">
                    <option value="true" ${c.onlinePaymentActive ? 'selected' : ''}>ON</option>
                    <option value="false" ${!c.onlinePaymentActive ? 'selected' : ''}>OFF</option>
                </select>
                
                <label style="color:#4b5563; font-size:0.9rem;">Delivery Charge (₹)</label>
                <input type="number" name="fee" value="${c.deliveryCharge}" class="form-input">

                <label style="color:#4b5563; font-size:0.9rem;">Cafe Latitude</label>
                <input type="number" step="any" name="lat" id="cafeLat" value="${c.latitude || 29.1419}" class="form-input">

                <label style="color:#4b5563; font-size:0.9rem;">Cafe Longitude</label>
                <input type="number" step="any" name="lng" id="cafeLng" value="${c.longitude || 74.3218}" class="form-input">
                
                <button type="button" onclick="if(navigator.geolocation){navigator.geolocation.getCurrentPosition(p=>{document.getElementById('cafeLat').value=p.coords.latitude;document.getElementById('cafeLng').value=p.coords.longitude;alert('GPS Location Fetched!');}, e=>alert('GPS Error: '+e.message))}else{alert('GPS not supported');}" class="btn-green" style="margin-bottom:15px; width:100%;"><i class="fa-solid fa-location-crosshairs"></i> Fetch Location from GPS</button>

                <label style="color:#4b5563; font-size:0.9rem;">Delivery Radius (Km)</label>
                <input type="number" step="any" name="radius" value="${c.deliveryRadiusKm || 5}" class="form-input">
                
                <h4 style="margin: 15px 0 5px 0; color:#4f46e5;"><i class="fa-solid fa-robot"></i> AI Chatbot Setup</h4>
                <label style="color:#4b5563; font-size:0.9rem;">Gemini API Key</label>
                <input type="password" name="geminiKey" value="${c.geminiApiKey || ''}" placeholder="AI Studio Key (Google Gemini)" class="form-input">
                <input type="password" name="groqKey" value="${c.groqApiKey || ''}" placeholder="Groq API Key (Fastest)" class="form-input" style="margin-top: 5px;">
                
                <label style="color:#4b5563; font-size:0.9rem;">Enable AI Chatbot?</label>
                <select name="aiChatbot" class="form-input">
                    <option value="true" ${c.enableAiChatbot ? 'selected' : ''}>ON</option>
                    <option value="false" ${!c.enableAiChatbot ? 'selected' : ''}>OFF</option>
                </select>

                <label style="color:#4b5563; font-size:0.9rem;">Estimated Time of Service (ETS Minutes)</label>
                <input type="number" name="ets" value="${c.etsMinutes || 45}" class="form-input">
                
                <button class="btn" style="background:#3498db; color:#fff;">Save Setup</button>
            </form>
        </div>
    `;

    let slotScript = `<script>
    let slots = document.getElementById('slotsHidden').value.split(',').map(s=>s.trim()).filter(Boolean);
    function renderSlots() {
        let c = document.getElementById('slotsContainer');
        c.innerHTML = '';
        slots.forEach((s, i) => {
            c.innerHTML += '<div style="background:#f1c40f; padding:5px 10px; border-radius:20px; font-size:0.8rem; font-weight:bold; display:flex; align-items:center; gap:5px;">'+s+' <span style="cursor:pointer; color:#e74c3c;" onclick="removeSlot('+i+')">✖</span></div>';
        });
        document.getElementById('slotsHidden').value = slots.join(', ');
    }
    function t212(t) {
        let [h, m] = t.split(':'); h=parseInt(h);
        let ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12 || 12;
        return h+':'+m+' '+ampm;
    }
    function addSlot() {
        let st = document.getElementById('sTime').value;
        let et = document.getElementById('eTime').value;
        if(st && et) {
            slots.push(t212(st) + ' - ' + t212(et));
            renderSlots();
        } else { alert("Please select both Start and End time"); }
    }
    function removeSlot(i) { slots.splice(i, 1); renderSlots(); }
    renderSlots();
    </script>`;

    res.send(head + nav + '<div style="padding:20px;">' +
        '<details class="card" style="margin-bottom:15px; border-left:5px solid #2ecc71;" open>' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>📸 Menu Photo Setup</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;"><form action="/admin/add-menu-photo" method="POST" enctype="multipart/form-data"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="file" name="image" class="form-input" required><button class="btn-green" style="width:100%; margin-bottom:10px;">Upload New Menu</button></form><form action="/admin/del-menu-photo" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button class="btn-red" style="width:100%;">Delete Current Photo</button></form>' + menuPreviewUI + '</div>' +
        '</details>' +
        
        '<details class="card" style="margin-bottom:15px; border-left:5px solid #3498db;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>💳 Core Toggles & Setup</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;">' + togglesUI + '</div>' +
        '</details>' +
        
        '<details class="card" style="margin-bottom:15px; border-left:5px solid #f1c40f;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>🎪 Hall Slot Booking Setup</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;"><form action="/admin/hall-setup" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="password" name="adminKey" placeholder="Current Admin Password (Required)" class="form-input" required><label style="color:#4b5563; font-size:0.9rem; display:block; margin-bottom:10px;">Select Active Booking Slots:</label>' +
        '  <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:15px;" id="slotsContainer"></div>' +
        '  <input type="hidden" name="slotsOpt" id="slotsHidden" value="'+c.partySlots+'">' +
        '  <div style="display:flex; gap:10px; align-items:center; margin-bottom:15px; background:#f9fafb; padding:10px; border-radius:8px;">' +
        '    <div><label style="font-size:0.7rem; color:#666; display:block;">Start</label><input type="time" id="sTime" class="form-input" style="margin:0; padding:5px;"></div>' +
        '    <div style="font-weight:bold;">TO</div>' +
        '    <div><label style="font-size:0.7rem; color:#666; display:block;">End</label><input type="time" id="eTime" class="form-input" style="margin:0; padding:5px;"></div>' +
        '    <button type="button" onclick="addSlot()" class="btn" style="background:#2ecc71; color:white; margin:auto 0 0 0; padding:6px 12px;">+ Add Slot</button>' +
        '  </div>' +
        '  <label style="color:#4b5563; font-size:0.9rem;">Hourly Rate (₹)</label><input type="number" name="rate" value="'+c.hallHourlyRate+'" class="form-input"><button class="btn" style="background:#f1c40f; color:#000;">Save Hall Setup</button></form></div>' +
        '</details>' +
        
        '<details class="card" style="margin-bottom:15px; border-left:5px solid #9b59b6;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>🔑 System Passwords Update</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;"><form action="/admin/update-passwords" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="password" name="adminKey" placeholder="Current Admin Password (Required)" class="form-input" required><input name="newAdmin" placeholder="New Admin Pass" class="form-input"><input name="newChef" placeholder="New Chef Pass" class="form-input"><input name="newDel" placeholder="New Delivery Pass" class="form-input"><button class="btn" style="background:#9b59b6; color:#fff;">Update Passwords</button></form></div>' +
        '</details>' +

        '<details class="card" style="margin-bottom:15px; border-left:5px solid #e67e22;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>🪙 Karni Coins Reward Setup</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;"><form action="/admin/coins-setup" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="password" name="adminKey" placeholder="Current Admin Password (Required)" class="form-input" required>' +
        '  <label style="color:#4b5563; font-size:0.9rem;">Coin Reward Percentage (%)</label><input type="number" name="coinPercent" value="'+(c.coinRewardPercent !== undefined ? c.coinRewardPercent : 5)+'" class="form-input" min="0" max="100">' +
        '  <label style="color:#4b5563; font-size:0.9rem;">Minimum Coins to Redeem</label><input type="number" name="coinRedeem" value="'+(c.coinRedeemThreshold || 100)+'" class="form-input" min="0">' +
        '  <label style="color:#4b5563; font-size:0.9rem;">Minimum Order Value to Redeem (₹)</label><input type="number" name="coinMinOrder" value="'+(c.coinMinOrderValue || 100)+'" class="form-input" min="0">' +
        '  <button class="btn" style="background:#e67e22; color:#fff;">Save Coins Setup</button></form></div>' +
        '</details>' +
        
        '<details class="card" style="margin-bottom:15px; border-left:5px solid #1abc9c;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>📊 Analytics & PDF Reports</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;"><form action="/admin/pdf" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="password" name="key" placeholder="Admin Pass" class="form-input" required><button class="btn-green" style="width:100%;">Download PDF Report 🧾</button></form></div>' +
        '</details>' +
        
        '<details class="card" style="margin-bottom:15px; border-left:5px solid #8b5cf6;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>📱 App Version Management</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;">' +
        '    <p style="color:#4b5563; font-size:0.85rem; margin-bottom:15px;">Jab bhi naya APK banaoge, yahan version number aur download link update karo. Purane app users ko automatically update popup dikhega.</p>' +
        '    <form action="/admin/app-version" method="POST"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
        '    <input type="password" name="adminKey" placeholder="Current Admin Password (Required)" class="form-input" required>' +
        '    <label style="color:#4b5563; font-size:0.9rem;">Latest App Version</label>' +
        '    <input name="appVersion" value="'+(c.appLatestVersion || '1.0')+'" class="form-input" placeholder="e.g. 1.1">' +
        '    <label style="color:#4b5563; font-size:0.9rem;">APK Download URL</label>' +
        '    <input name="appUrl" value="'+(c.appDownloadUrl || '')+'" class="form-input" placeholder="https://karni-cafe.onrender.com/KarniCafe.apk">' +
        '    <label style="color:#4b5563; font-size:0.9rem;">What\'s New? (Changelog - har line ek point)</label>' +
        '    <textarea name="appChangelog" class="form-input" rows="4" placeholder="e.g.\n🔔 Push Notifications fixed\n📍 Live Location added\n🐛 Bug fixes">'+(c.appChangelog || '')+'</textarea>' +
        '    <button class="btn" style="background:#8b5cf6; color:#fff;">Save App Version</button>' +
        '    </form>' +
        '  </div>' +
        '</details>' +

        '<details class="card" style="margin-bottom:15px; border-left:5px solid #e74c3c;">' +
        '  <summary style="font-size:1.2rem; font-weight:bold; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;"><span>💀 Danger Zone Control</span><span style="font-size:0.9rem; color:#888;">▼</span></summary>' +
        '  <div style="margin-top:15px;"><form action="/admin/wipe" method="POST" onsubmit="return confirm(\'🚨 WARNING 1: Do you want to delete all reports?\') && confirm(\'💀 WARNING 2: THIS IS PERMANENT. Are you 100% sure?\');"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="password" name="key" placeholder="Admin Pass to Wipe" class="form-input" required><button class="btn-red" style="width:100%;">WIPE ALL RESOLVED DATA FOREVER</button></form></div>' +
        '</details>' +
    '</div>' + slotScript +
    '<style>' +
    'details summary::-webkit-details-marker { display: none; }' +
    'details[open] summary span:last-child { transform: rotate(180deg); }' +
    'details summary span:last-child { transition: transform 0.2s ease; }' +
    '</style></body></html>');
});

// 📱 App Version Update Handler
router.post('/admin/app-version', isAdmin, async (req, res) => {
    const admin = await Admin.findOne();
    const isValid = verifyPassword(req.body.adminKey, admin.password);
    if (!isValid && req.body.adminKey !== admin.password) {
        return res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/settings";</script>');
    }
    await StoreSetting.findOneAndUpdate({appId:'karni_core'}, {
        appLatestVersion: req.body.appVersion || '1.0',
        appDownloadUrl: req.body.appUrl || '',
        appChangelog: req.body.appChangelog || ''
    });
    res.send('<script>alert("✅ App Version Updated Successfully!"); window.location="/admin/settings";</script>');
});

router.post('/admin/activate-strategy', isAdmin, async (req, res) => {
    let { aiPromoCode, aiPromoMinOrder, aiPromoFreeItem, aiPromoDiscountAmt, aiPromoUsageLimit } = req.body;
    await StoreSetting.findOneAndUpdate({appId:'karni_core'}, {
        aiPromoActive: true,
        aiPromoCode: aiPromoCode,
        aiPromoMinOrder: Number(aiPromoMinOrder) || 0,
        aiPromoFreeItem: aiPromoFreeItem || '',
        aiPromoDiscountAmt: Number(aiPromoDiscountAmt) || 0,
        aiPromoUsageLimit: Number(aiPromoUsageLimit) || 0,
        aiPromoUsageCount: 0
    });
    res.redirect('/admin/analytics');
});

router.post('/admin/deactivate-strategy', isAdmin, async (req, res) => {
    await StoreSetting.findOneAndUpdate({appId:'karni_core'}, { aiPromoActive: false });
    res.redirect('/admin/analytics');
});

router.post('/admin/add-menu-photo', isAdmin, upload.single('image'), async (req, res) => { if(req.file) { await MenuCard.deleteMany({}); await new MenuCard({img: req.file.path}).save(); } res.redirect('/admin/settings'); });

router.post('/admin/del-menu-photo', isAdmin, async (req, res) => { await MenuCard.deleteMany({}); res.redirect('/admin/settings'); });

// 🔥 LOGIC FIX: Ab backend properly onlinePaymentActive ko true/false set karega
router.post('/admin/toggles', isAdmin, async (req, res) => { 
    const a = await Admin.findOne({password:req.body.adminKey}); 
    if(a) { 
        await StoreSetting.findOneAndUpdate(
            {appId:'karni_core'}, 
            { 
                isServiceActive: req.body.live === 'true', 
                homeDeliveryActive: req.body.del === 'true', 
                onlinePaymentActive: req.body.pay === 'true', 
                deliveryCharge: req.body.fee, 
                upiId: req.body.upi,
                latitude: parseFloat(req.body.lat),
                longitude: parseFloat(req.body.lng),
                deliveryRadiusKm: parseFloat(req.body.radius),
                etsMinutes: parseInt(req.body.ets),
                geminiApiKey: req.body.geminiKey,
                groqApiKey: req.body.groqKey,
                enableAiChatbot: req.body.aiChatbot === 'true'
            }
        ); 
        res.redirect('/admin/settings');
    } else { res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/settings";</script>'); } 
});

router.post('/admin/hall-setup', isAdmin, async (req, res) => { 
    const a = await Admin.findOne({password:req.body.adminKey}); 
    if(a){ 
        let parsedSlots = req.body.slotsOpt || '10:00 AM - 02:00 PM';
        await StoreSetting.findOneAndUpdate({appId:'karni_core'}, {partySlots: parsedSlots, hallHourlyRate: req.body.rate}); 
        res.redirect('/admin/settings');
    } else {
        res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/settings";</script>'); 
    }
});

router.post('/admin/update-passwords', isAdmin, async (req, res) => { const a = await Admin.findOne({password:req.body.adminKey}); if(a) { let updates = {}; if(req.body.newChef) updates.chefPassword = req.body.newChef; if(req.body.newDel) updates.deliveryPassword = req.body.newDel; await StoreSetting.findOneAndUpdate({appId:'karni_core'}, updates); if(req.body.newAdmin) { a.password = req.body.newAdmin; await a.save(); } res.redirect('/admin/settings'); } else res.send('<script>alert("Wrong Current Admin Password!"); window.location="/admin/settings";</script>'); });

router.post('/admin/pdf', isAdmin, async (req, res) => { 
    try {
        const a = await Admin.findOne({password:req.body.key}); 
        if(!a) return res.send('Wrong Pass'); 
        
        const resolved = await Order.find({workflow:'Resolved'}).sort({date: 1}); 
        const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true }); 
        
        res.setHeader('Content-disposition', 'attachment; filename=Karni_Cafe_Financial_Report.pdf'); 
        res.setHeader('Content-type', 'application/pdf'); 
        doc.pipe(res); 
        
        let totalRevenue = 0, cashTotal = 0, onlineTotal = 0, dineInTotal = 0, deliveryTotal = 0;
        resolved.forEach(o => {
            let p = o.totalPrice || 0;
            totalRevenue += p;
            if(o.paymentMethod === 'Cash') cashTotal += p;
            if(o.paymentMethod === 'Online') onlineTotal += p;
            if(o.orderType === 'Cafe') dineInTotal += p;
            if(o.orderType === 'Delivery') deliveryTotal += p;
        });

        const generateHeader = () => {
            doc.font('Helvetica-Bold').fontSize(24).fillColor('#111827').text('KARNI CAFE', {align:'center'});
            doc.font('Helvetica').fontSize(10).fillColor('#4b5563').text('Hanumangarh Town, Rajasthan', {align:'center'});
            doc.moveDown(0.5);
            doc.font('Helvetica-Bold').fontSize(16).fillColor('#4f46e5').text('FINANCIAL REPORT', {align:'center'});
            doc.font('Helvetica').fontSize(10).fillColor('#6b7280').text('Generated on: ' + new Date().toLocaleString('en-IN'), {align:'center'});
            doc.moveDown(1);
            doc.moveTo(50, doc.y).lineTo(545, doc.y).lineWidth(1).strokeColor('#e5e7eb').stroke();
            doc.moveDown(1);
        };

        generateHeader();

        doc.font('Helvetica-Bold').fontSize(14).fillColor('#111827').text('Executive Summary');
        doc.moveDown(0.5);
        
        let startY = doc.y;
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#4b5563');
        doc.text(`Total Orders: ${resolved.length}`, 50, startY);
        doc.text(`Gross Revenue: Rs. ${totalRevenue.toFixed(2)}`, 50, startY + 15);
        
        doc.text(`Cash Collection: Rs. ${cashTotal.toFixed(2)}`, 220, startY);
        doc.text(`Online (UPI): Rs. ${onlineTotal.toFixed(2)}`, 220, startY + 15);
        
        doc.text(`Dine-in Sales: Rs. ${dineInTotal.toFixed(2)}`, 390, startY);
        doc.text(`Delivery Sales: Rs. ${deliveryTotal.toFixed(2)}`, 390, startY + 15);
        
        doc.moveDown(2);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#e5e7eb').stroke();
        doc.moveDown(1);

        doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827');
        let tableTop = doc.y;
        doc.text('S.No', 50, tableTop);
        doc.text('Order ID', 90, tableTop);
        doc.text('Date', 190, tableTop);
        doc.text('Type', 300, tableTop);
        doc.text('Pay Mode', 380, tableTop);
        doc.text('Amount', 470, tableTop, {width: 75, align: 'right'});
        
        doc.moveTo(50, tableTop + 15).lineTo(545, tableTop + 15).strokeColor('#000000').stroke();
        
        let y = tableTop + 25;
        doc.font('Helvetica').fontSize(9).fillColor('#374151');
        
        resolved.forEach((o, i) => {
            if (y > 750) {
                doc.addPage();
                generateHeader();
                y = doc.y;
                doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827');
                doc.text('S.No', 50, y);
                doc.text('Order ID', 90, y);
                doc.text('Date', 190, y);
                doc.text('Type', 300, y);
                doc.text('Pay Mode', 380, y);
                doc.text('Amount', 470, y, {width: 75, align: 'right'});
                doc.moveTo(50, y + 15).lineTo(545, y + 15).strokeColor('#000000').stroke();
                y += 25;
                doc.font('Helvetica').fontSize(9).fillColor('#374151');
            }
            
            doc.text((i+1).toString(), 50, y);
            doc.text(o.orderId, 90, y);
            doc.text(new Date(o.date).toLocaleDateString('en-IN'), 190, y);
            doc.text(o.orderType || 'Cafe', 300, y);
            doc.text(o.paymentMethod || 'Cash', 380, y);
            doc.text('Rs. ' + (o.totalPrice || 0).toFixed(2), 470, y, {width: 75, align: 'right'});
            
            doc.moveTo(50, y + 12).lineTo(545, y + 12).strokeColor('#f3f4f6').stroke();
            y += 20;
        });
        
        const pages = doc.bufferedPageRange();
        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);
            doc.font('Helvetica').fontSize(8).fillColor('#9ca3af');
            doc.text(
                `Page ${i + 1} of ${pages.count} | Karni Cafe Automated System`,
                50,
                800,
                { align: 'center', width: 495 }
            );
        }
        doc.end(); 
    } catch(err) {
        console.error("PDF Gen Error: ", err);
        res.status(500).send("Error generating report");
    }
});

router.post('/admin/wipe', isAdmin, async (req, res) => { const a = await Admin.findOne({password:req.body.key}); if(a){ await Order.deleteMany({workflow:'Resolved'}); res.send('<script>alert("Wiped!"); window.location="/admin/settings";</script>');} else res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/settings";</script>'); });

router.post('/admin/coins-setup', isAdmin, async (req, res) => { 
    const a = await Admin.findOne({password:req.body.adminKey}); 
    if(a){ 
        await StoreSetting.findOneAndUpdate(
            {appId:'karni_core'}, 
            {
                coinRewardPercent: parseFloat(req.body.coinPercent), 
                coinRedeemThreshold: parseInt(req.body.coinRedeem),
                coinMinOrderValue: parseFloat(req.body.coinMinOrder)
            }
        ); 
        res.redirect('/admin/settings');
    } else {
        res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/settings";</script>'); 
    }
});

router.get('/admin/delivery-boys', isAdmin, async (req, res) => {
    const boys = await DeliveryBoy.find();
    let boysHtml = boys.map(b => `
        <div class="card" style="margin-bottom:15px; border-left:5px solid #3b82f6;">
            <h3 style="margin-top:0; color:#111827;">${b.name} <span style="font-size:0.8rem; background:${b.isActive?'#10b981':'#ef4444'}; color:#fff; padding:2px 8px; border-radius:10px;">${b.isActive?'Active':'Disabled'}</span></h3>
            <p style="margin:5px 0; color:#4b5563;"><b>Username:</b> ${b.username}</p>
            <form action="/admin/edit-boy-pin" method="POST" style="margin:5px 0; display:flex; gap:10px; align-items:center;">
                <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                <input type="hidden" name="id" value="${b._id}">
                <input type="password" name="newPin" placeholder="New PIN" class="form-input" style="width:100px; margin:0; padding:6px;" required>
                <input type="password" name="adminKey" placeholder="Admin Pass" class="form-input" style="width:120px; margin:0; padding:6px;" required>
                <button type="submit" style="background:#3b82f6; color:white; border:none; padding:8px 12px; border-radius:5px; cursor:pointer; font-weight:bold;">Update PIN</button>
            </form>
            <p style="margin:5px 0; color:#4b5563;"><b>Payment Model:</b> ${b.paymentModel} (₹${b.paymentValue})</p>
            <p style="margin:5px 0 15px 0; color:#10b981; font-weight:bold;">Total Delivered: ${b.totalCompletedOrders} Orders</p>
            <form action="/admin/del-boy" method="POST" style="margin:0;" onsubmit="return confirm('Delete this delivery boy?');">
                <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                <input type="hidden" name="id" value="${b._id}">
                <input type="password" name="adminKey" placeholder="Admin Pass to Delete" class="form-input" style="display:inline-block; width:calc(100% - 100px); margin-bottom:0;" required>
                <button type="submit" style="background:#ef4444; color:white; border:none; padding:12px; border-radius:5px; cursor:pointer; font-weight:bold; width:90px; float:right;">Delete</button>
            </form>
            <div style="clear:both;"></div>
        </div>
    `).join('');

    res.send(head + nav + '<div style="padding:20px; max-width:600px; margin:0 auto;">' +
        '<h2 style="font-family:\'Bebas Neue\'; font-size:2rem; color:#111827;">🛵 Delivery Boys Management</h2>' +
        '<div class="card" style="margin-bottom:20px; border-left:5px solid #10b981; background:#f9fafb;">' +
            '<h3 style="margin-top:0; color:#10b981;">💡 AI Payment Suggestion</h3>' +
            '<p style="font-size:0.9rem; color:#4b5563; margin-bottom:0;">If your cafe handles > 150 deliveries per month, a <b>Monthly Fixed Payment</b> (e.g., ₹5000) is usually cheaper. For low volume (< 50/month), use <b>Per Order Fixed</b> (e.g., ₹20/order).</p>' +
        '</div>' +
        '<div class="card" style="margin-bottom:20px;">' +
            '<h3 style="margin-top:0;">Add New Delivery Boy</h3>' +
            '<form action="/admin/add-boy" method="POST" style="margin:0;">' +
                '<input type="hidden" name="_csrf" value="'+req.csrfToken()+'">' +
                '<input name="name" placeholder="Full Name" class="form-input" required>' +
                '<input name="phone" placeholder="Phone Number" class="form-input" required>' +
                '<input name="username" placeholder="Login Username" class="form-input" required>' +
                '<input type="password" name="pin" placeholder="Login PIN (e.g. 1234)" class="form-input" required>' +
                '<select name="paymentModel" class="form-input">' +
                    '<option value="Monthly">Monthly Fixed Salary</option>' +
                    '<option value="PerOrderFixed">Per Order Fixed Amount</option>' +
                    '<option value="PerOrderCommission">Per Order Commission %</option>' +
                '</select>' +
                '<input type="number" name="paymentValue" placeholder="Payment Value (₹ or %)" class="form-input" required>' +
                '<input type="password" name="adminKey" placeholder="Admin Password" class="form-input" required>' +
                '<button type="submit" class="btn-primary" style="width:100%;">Create Delivery Boy</button>' +
            '</form>' +
        '</div>' +
        boysHtml +
    '</div></body></html>');
});

router.post('/admin/add-boy', isAdmin, async (req, res) => {
    const a = await Admin.findOne({password:req.body.adminKey}); 
    if(!a) return res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/delivery-boys";</script>');
    await new DeliveryBoy({
        name: req.body.name,
        phone: req.body.phone,
        username: req.body.username,
        pin: await hashPassword(req.body.pin),
        paymentModel: req.body.paymentModel,
        paymentValue: Number(req.body.paymentValue)
    }).save();
    res.redirect('/admin/delivery-boys');
});

router.post('/admin/edit-boy-pin', isAdmin, async (req, res) => {
    const a = await Admin.findOne({password:req.body.adminKey}); 
    if(!a) return res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/delivery-boys";</script>');
    await DeliveryBoy.findByIdAndUpdate(req.body.id, { pin: await hashPassword(req.body.newPin) });
    res.redirect('/admin/delivery-boys');
});

router.post('/admin/del-boy', isAdmin, async (req, res) => {
    const a = await Admin.findOne({password:req.body.adminKey}); 
    if(!a) return res.send('<script>alert("Wrong Admin Password!"); window.location="/admin/delivery-boys";</script>');
    await DeliveryBoy.findByIdAndDelete(req.body.id);
    res.redirect('/admin/delivery-boys');
});

router.get('/admin/customers', isAdmin, async (req, res) => {
    const totalUsers = await Customer.countDocuments();
    const customers = await Customer.find({ totalOrders: { $gt: 0 } }).sort({ totalOrders: -1 }).limit(100);

    let html = `
    <div style="padding:20px; max-width:800px; margin:0 auto;">
        <h2 style="font-family:'Bebas Neue'; font-size:2rem; color:#111827;"><i class="fa-solid fa-users"></i> Users & Leaderboard</h2>
        <div class="card" style="border-left:5px solid #4f46e5; margin-bottom:20px; background:#f9fafb;">
            <h3 style="margin:0; color:#4f46e5; font-size:1.5rem;">Total Registered Users: ${totalUsers}</h3>
        </div>
    `;

    customers.forEach((c, index) => {
        let rankBadge = '';
        if (index === 0) rankBadge = '🥇';
        else if (index === 1) rankBadge = '🥈';
        else if (index === 2) rankBadge = '🥉';
        else rankBadge = `#${index + 1}`;

        html += `
        <div class="card" style="margin-bottom:15px; display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <h3 style="margin:0; color:#111827;">${rankBadge} ${c.name || 'Unknown User'}</h3>
                    <p style="margin:2px 0; color:#6b7280; font-size:0.9rem;">${c.phone} | <span style="color:#f59e0b; font-weight:bold;">${c.coins} Coins</span></p>
                </div>
                <div style="text-align:right;">
                    <b style="font-size:1.5rem; color:#10b981;">${c.totalOrders}</b><br>
                    <span style="font-size:0.8rem; color:#6b7280;">Orders</span>
                </div>
            </div>
            
            <div style="background:#f3f4f6; padding:10px; border-radius:8px; border:1px solid #e5e7eb;">
                <p style="margin:0 0 10px 0; font-size:0.85rem; color:#374151;"><b>Current Promo:</b> ${c.specialPromoCode ? c.specialPromoCode + ' (' + c.specialPromoDesc + ')' : '<i>None</i>'}</p>
                <form action="/admin/grant-promo" method="POST" style="display:flex; gap:10px; margin:0; flex-wrap:wrap;">
                    <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                    <input type="hidden" name="id" value="${c._id}">
                    <input type="text" name="promoCode" placeholder="Promo Code (e.g. VIP50)" class="form-input" style="flex:1; margin:0; min-width:120px;" value="${c.specialPromoCode || ''}" required>
                    <input type="text" name="promoDesc" placeholder="Description (e.g. ₹50 Off)" class="form-input" style="flex:2; margin:0; min-width:150px;" value="${c.specialPromoDesc || ''}" required>
                    <button type="submit" class="btn-primary" style="flex:1; min-width:100px;">Assign Promo</button>
                </form>
            </div>
        </div>`;
    });

    html += '</div>';
    res.send(head + nav + html + '</body></html>');
});

router.post('/admin/grant-promo', isAdmin, async (req, res) => {
    await Customer.findByIdAndUpdate(req.body.id, {
        specialPromoCode: req.body.promoCode.toUpperCase().trim(),
        specialPromoDesc: req.body.promoDesc.trim()
    });
    res.redirect('/admin/customers');
});

router.get('/logout', (req, res) => { req.session.destroy(); res.redirect('/'); });

module.exports = router;