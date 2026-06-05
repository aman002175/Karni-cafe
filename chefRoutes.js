const express = require('express');
const router = express.Router();
const { StoreSetting, Order, MenuItem, sendPushNotification } = require('./database');

const osScript = "<script src='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js' defer></script><script>window.OneSignalDeferred = window.OneSignalDeferred || []; window.OneSignalDeferred.push(async function(OneSignal) { await OneSignal.init({ appId: 'e712d8a9-2801-4d45-807e-02f9d613661f', safari_web_id: 'web.onesignal.auto.504512c8-952a-4d80-9d02-48e16e3cc659', notifyButton: { enable: true } }); OneSignal.User.addTag('role', 'chef'); }); function promptPush() { window.OneSignalDeferred.push(function(OneSignal) { OneSignal.Notifications.requestPermission(); alert('Chef Notifications ON!'); }); }</script>";

router.get('/kitchen', (req, res) => res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>body{font-family:sans-serif; background:#f9fafb; color:#111827; margin:0;}.form-input{width:100%; padding:12px; margin-bottom:15px; border-radius:8px; border:1px solid #d1d5db; background:#fff; color:#111827; box-sizing:border-box;}.btn{width:100%; padding:12px; background:#4f46e5; color:#fff; border:none; border-radius:8px; font-weight:bold; cursor:pointer; transition:0.2s;}.btn:hover{background:#3730a3;}</style></head><body style="display:flex; align-items:center; justify-content:center; height:100vh;"><form action="/chef/auth" method="POST" style="background:#fff; padding:30px; border-radius:12px; border:1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); width:100%; max-width:320px;"><h2 style="color:#111827; margin-top:0; font-size:1.5rem; font-weight:700; text-align:center;">KITCHEN LOGIN</h2><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="password" name="p" placeholder="Chef Password" class="form-input" required><button class="btn">ENTER KITCHEN</button></form></body></html>'));
router.post('/chef/auth', async (req, res) => { const c = await StoreSetting.findOne(); if(req.body.p === c.chefPassword) { req.session.c = true; res.redirect('/chef/dash'); } else res.redirect('/kitchen'); });

router.get('/chef/dash', async (req, res) => {
    if(!req.session.c) return res.redirect('/kitchen');
    
    // Get list of packaged item names
    const packagedItemsDb = await MenuItem.find({ isPackaged: true }).select('name');
    const packagedNames = packagedItemsDb.map(i => (i.name || '').trim().toLowerCase());
    
    const allOrders = await Order.find({workflow:'Chef'}).sort({ date: 1 });
    
    // Filter: only show orders that have at least one NON-packaged item
    const o = allOrders.filter(x => {
        if (!x.items || x.items.length === 0) return true;
        return x.items.some(item => !packagedNames.includes((item.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()));
    });
    
    let html = o.map(x => {
        if(x.isCancelled) return '<div style="background:rgba(239,68,68,0.05); border:1px solid #ef4444; padding:20px; margin:15px; border-radius:12px;"><h2 style="color:#ef4444; margin-top:0; font-size:1.2rem; font-weight:700;">🚨 CANCELLED - STOP COOKING!</h2><b style="font-size:1.2rem; color:#111827;">#'+x.orderId+'</b><p style="color:#4f46e5; margin:5px 0;">Reason: '+x.cancelReason+'</p><form action="/chef/clear/'+x._id+'" method="POST" style="margin-top:15px;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button style="background:#ef4444; color:#fff; font-weight:bold; padding:12px; border:none; border-radius:8px; width:100%; cursor:pointer;">CLEAR FROM SCREEN</button></form></div>';
        
        // Only show non-packaged items to chef, mark packaged ones as auto-ready
        let itemList = (x.items && x.items.length) ? x.items.map(i => {
            let isPackaged = packagedNames.includes((i.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase());
            if (isPackaged) {
                return '<div style="display:flex; justify-content:space-between; border-bottom:1px dashed #e5e7eb; padding:10px 0; color:#9ca3af; font-size:1rem;"><span>'+i.name+' <span style="font-size:0.7rem; background:#d1fae5; color:#065f46; padding:2px 6px; border-radius:10px;">📦 Packed</span></span><b style="color:#9ca3af;">x'+i.qty+'</b></div>';
            }
            return '<div style="display:flex; justify-content:space-between; border-bottom:1px dashed #e5e7eb; padding:10px 0; color:#374151; font-size:1.1rem;"><span>'+i.name+'</span><b style="color:#4f46e5;">x'+i.qty+'</b></div>';
        }).join('') : '<p>No items found.</p>';
        
        let locUI = x.tableNo.startsWith('http') ? '<a href="'+x.tableNo+'" target="_blank" style="color:#3b82f6; text-decoration:underline; font-weight:bold;"><i class="fa-solid fa-map-location-dot"></i> Open Map</a>' : 'Loc: ' + x.tableNo;
        
        // Check if ALL items in this order are packaged
        let allItemsPackaged = x.items && x.items.length > 0 && x.items.every(i => packagedNames.includes((i.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()));

        let actionBtn = '';
        if (allItemsPackaged) {
            // All items are packaged - show direct ready button
            actionBtn = '<form action="/chef/ready/'+x._id+'" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button style="background:#10b981; color:#fff; font-weight:bold; padding:15px; border:none; border-radius:8px; width:100%; font-size:1.1rem; cursor:pointer; margin-top:15px;">MARK READY ✅ (All Packed)</button></form>';
        } else if (x.trackingStatus === 'Confirmed' || x.trackingStatus === 'In Queue') {
            actionBtn = '<form action="/chef/start/'+x._id+'" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button style="background:#4f46e5; color:#fff; font-weight:bold; padding:15px; border:none; border-radius:8px; width:100%; font-size:1.1rem; cursor:pointer; margin-top:15px;">START COOKING 🍳</button></form>';
        } else {
            actionBtn = '<form action="/chef/ready/'+x._id+'" method="POST" style="margin:0;"><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><button style="background:#10b981; color:#fff; font-weight:bold; padding:15px; border:none; border-radius:8px; width:100%; font-size:1.1rem; cursor:pointer; margin-top:15px;">MARK READY ✅</button></form>';
        }

        return '<div style="background:#fff; padding:20px; margin:15px; border-radius:12px; border:1px solid #e5e7eb; box-shadow: 0 1px 3px rgba(0,0,0,0.05);"><div style="display:flex; justify-content:space-between; border-bottom:1px solid #e5e7eb; padding-bottom:10px; margin-bottom:10px;"><b style="color:#4f46e5; font-size:1.4rem;">#'+x.orderId+'</b><span style="background:'+(x.orderType==='Delivery'?'#8b5cf6':'#f59e0b')+'; color:#fff; padding:5px 10px; border-radius:5px; font-size:0.8rem; font-weight:bold;">'+(x.orderType==='Delivery'?'🛵 Delivery':'🍽️ Dine-In')+' ('+x.trackingStatus+')</span></div><div style="margin-bottom:15px;">'+itemList+'</div><p style="color:#4b5563; font-size:0.9rem; margin-bottom:0;">'+locUI+'</p>'+actionBtn+'</div>';
    }).join('');

    const newOrdersCount = o.filter(x => !x.isCancelled && (x.trackingStatus === 'Confirmed' || x.trackingStatus === 'In Queue')).length;
    const alarmScript = newOrdersCount > 0 ? `
    <audio id="orderAlarm" src="https://actions.google.com/sounds/v1/alarms/phone_ring.ogg" preload="auto" loop></audio>
    <script>
        document.addEventListener("DOMContentLoaded", function() {
            let alarm = document.getElementById("orderAlarm");
            let alarmEnabled = localStorage.getItem("karniChefAlarmEnabled");

            function tryPlay() {
                let p = alarm.play();
                if (p !== undefined) {
                    p.then(() => { localStorage.setItem("karniChefAlarmEnabled", "true"); }).catch(() => { showBtn(); });
                }
            }

            function showBtn() {
                if (document.getElementById("alarmBtn")) return;
                let btn = document.createElement("button");
                btn.id = "alarmBtn";
                btn.innerHTML = "🔊 Alarm";
                btn.style.cssText = "position:fixed;top:12px;right:100px;z-index:9999;background:#f59e0b;color:white;font-size:0.75rem;font-weight:bold;border:none;cursor:pointer;padding:6px 12px;border-radius:20px;box-shadow:0 2px 8px rgba(245,158,11,0.5);";
                btn.onclick = function() {
                    alarm.play();
                    localStorage.setItem("karniChefAlarmEnabled", "true");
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
    </script>` : `<script>localStorage.removeItem("karniChefAlarmEnabled");</script>`;

    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta http-equiv="refresh" content="15"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><style>body{background:#f9fafb; font-family:sans-serif; margin:0; color:#111827;}</style>' + osScript + '</head><body><div style="background:#fff; padding:15px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e5e7eb; box-shadow: 0 1px 2px rgba(0,0,0,0.05);"><h2 style="color:#4f46e5; margin:0; font-weight:700;">Live Kitchen 👨‍🍳</h2><div style="display:flex; gap:15px; align-items:center;"><a href="/chef/history" style="color:#6b7280; font-size:1.2rem;" title="History"><i class="fa-solid fa-clock-rotate-left"></i></a><i class="fa-solid fa-bell" style="color:#1f2937; font-size:24px; cursor:pointer;" onclick="promptPush()"></i></div></div>' + (html||'<p style="color:#6b7280; text-align:center; margin-top:50px; font-weight:600;">No pending orders.</p>') + alarmScript + '</body></html>');
});

router.get('/chef/history', async (req, res) => {
    if(!req.session.c) return res.redirect('/kitchen');
    const packagedItemsDb = await MenuItem.find({ isPackaged: true }).select('name');
    const packagedNames = packagedItemsDb.map(i => i.name);
    const oRaw = await Order.find({ workflow: { $in: ['Serving', 'Delivered', 'Resolved'] } }).sort({ date: -1 }).limit(150);
    const o = oRaw.filter(x => {
        if (!x.items || x.items.length === 0) return true;
        let allPackaged = true;
        for (let item of x.items) {
            if (!packagedNames.includes((item.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase())) {
                allPackaged = false;
                break;
            }
        }
        return !allPackaged;
    }).slice(0, 50);

    let html = o.map(x => {
        let itemList = (x.items && x.items.length) ? x.items.map(i => `<div style="display:flex; justify-content:space-between; border-bottom:1px dashed #e5e7eb; padding:5px 0; color:#374151; font-size:0.95rem;"><span>${i.name}</span><b style="color:#6b7280;">x${i.qty}</b></div>`).join('') : '';
        return `<div style="background:#fff; padding:15px; margin:15px; border-radius:12px; border:1px solid #e5e7eb;">
            <div style="display:flex; justify-content:space-between; border-bottom:1px solid #e5e7eb; padding-bottom:5px; margin-bottom:5px;">
                <b style="color:#374151;">#${x.orderId}</b>
                <span style="background:${x.orderType==='Delivery'?'#8b5cf6':'#f59e0b'}; color:#fff; padding:3px 8px; border-radius:12px; font-size:0.7rem; font-weight:bold;">${x.orderType==='Delivery'?'🛵 Delivery':'🍽️ Dine-In'}</span>
            </div>
            ${itemList}
        </div>`;
    }).join('');
    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><style>body{background:#f9fafb; font-family:sans-serif; margin:0; color:#111827;}</style></head><body><div style="background:#fff; padding:15px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e5e7eb; box-shadow: 0 1px 2px rgba(0,0,0,0.05);"><h2 style="color:#4f46e5; margin:0; font-weight:700;">Kitchen History</h2><a href="/chef/dash" style="color:#4f46e5; text-decoration:none; font-weight:bold;">⬅ Back</a></div>' + (html||'<p style="color:#6b7280; text-align:center; margin-top:50px;">No history.</p>') + '</body></html>');
});

router.post('/chef/start/:id', async (req, res) => {
    const o = await Order.findByIdAndUpdate(req.params.id, { trackingStatus: 'Cooking' });
    sendPushNotification("🍳 Cooking Started", "Your order " + o.orderId + " is now being prepared.", "customer", o.phone);
    res.redirect('/chef/dash');
});

router.post('/chef/ready/:id', async (req, res) => {
    const o = await Order.findById(req.params.id);
    if(o) {
        if (o.orderType === 'Delivery') {
            await Order.findByIdAndUpdate(o._id, { workflow: 'Serving', trackingStatus: 'Ready' });
            sendPushNotification("🛵 Parcel Ready!", "Pick up order: " + o.orderId, "delivery");
        } else {
            await Order.findByIdAndUpdate(o._id, { workflow: 'Serving', trackingStatus: 'Ready to Serve' });
        }
        sendPushNotification("🍕 Food is Ready!", "Your order is prepared.", "customer", o.phone);
    }
    res.redirect('/chef/dash');
});

router.post('/chef/clear/:id', async (req, res) => { await Order.findByIdAndDelete(req.params.id); res.redirect('/chef/dash'); });

module.exports = router;
