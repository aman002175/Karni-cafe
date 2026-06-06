const express = require('express');
const router = express.Router();
const { StoreSetting, Order, Customer, DeliveryBoy, verifyPassword, sendPushNotification } = require('./database');

const osScript = "<script src='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js' defer></script><script>window.OneSignalDeferred = window.OneSignalDeferred || []; window.OneSignalDeferred.push(async function(OneSignal) { await OneSignal.init({ appId: 'e712d8a9-2801-4d45-807e-02f9d613661f', safari_web_id: 'web.onesignal.auto.504512c8-952a-4d80-9d02-48e16e3cc659', notifyButton: { enable: true } }); OneSignal.User.addTag('role', 'delivery'); }); function promptPush() { window.OneSignalDeferred.push(function(OneSignal) { OneSignal.Notifications.requestPermission(); alert('Delivery Notifications ON!'); }); }</script>";

const navHtml = `
<div style="background:#fff; padding:15px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e5e7eb; box-shadow: 0 1px 2px rgba(0,0,0,0.05); position:sticky; top:0; z-index:100;">
    <h2 style="color:#3b82f6; margin:0; font-weight:700;">Delivery Hub 🛵</h2>
    <div style="display:flex; gap:15px; align-items:center;">
        <a href="/del/dash" style="color:#374151; font-size:1.2rem;" title="Active Orders"><i class="fa-solid fa-motorcycle"></i></a>
        <a href="/del/earnings" style="color:#10b981; font-size:1.2rem;" title="Earnings"><i class="fa-solid fa-wallet"></i></a>
        <a href="/del/history" style="color:#6b7280; font-size:1.2rem;" title="History"><i class="fa-solid fa-clock-rotate-left"></i></a>
        <a href="/del/logout" style="color:#ef4444; font-size:1.2rem;" title="Logout"><i class="fa-solid fa-power-off"></i></a>
    </div>
</div>`;

router.get('/delivery', (req, res) => res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>body{font-family:sans-serif; background:#f9fafb; color:#111827; margin:0;}.form-input{width:100%; padding:12px; margin-bottom:15px; border-radius:8px; border:1px solid #d1d5db; background:#fff; color:#111827; box-sizing:border-box;}.btn{width:100%; padding:12px; background:#3b82f6; color:#fff; border:none; border-radius:8px; font-weight:bold; cursor:pointer; transition:0.2s;}.btn:hover{background:#2563eb;}</style></head><body style="display:flex; align-items:center; justify-content:center; height:100vh;"><form action="/del/auth" method="POST" style="background:#fff; padding:30px; border-radius:12px; border:1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); width:100%; max-width:320px;"><h2 style="color:#111827; margin-top:0; font-size:1.5rem; font-weight:700; text-align:center;">RIDER LOGIN</h2><input type="hidden" name="_csrf" value="'+req.csrfToken()+'"><input type="text" name="username" placeholder="Username" class="form-input" required><input type="password" name="pin" placeholder="4-Digit PIN" class="form-input" required><button class="btn">START SHIFT</button></form></body></html>'));

router.post('/del/auth', async (req, res) => { 
    const boy = await DeliveryBoy.findOne({ username: req.body.username });
    if (boy && await verifyPassword(req.body.pin, boy.pin) && boy.isActive) {
        req.session.deliveryBoyId = boy._id.toString();
        res.redirect('/del/dash');
    } else {
        res.send('<script>alert("Invalid Credentials or Account Disabled!"); window.location="/delivery";</script>');
    }
});

router.post('/del/update-status', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');
    const boy = await DeliveryBoy.findById(req.session.deliveryBoyId);
    if(boy) {
        boy.isAvailable = !boy.isAvailable;
        await boy.save();
    }
    res.redirect('/del/dash');
});

router.post('/del/update-pref', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');
    const boy = await DeliveryBoy.findById(req.session.deliveryBoyId);
    if(boy) {
        boy.workPreference = req.body.pref;
        await boy.save();
    }
    res.redirect('/del/dash');
});

router.get('/del/dash', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');
    const boy = await DeliveryBoy.findById(req.session.deliveryBoyId);
    if(!boy || !boy.isActive) { req.session.destroy(); return res.redirect('/delivery'); }

    const config = await StoreSetting.findOne({appId:'karni_core'});
    
    let typeFilter = { $in: ['Cafe', 'Delivery'] };
    if (boy.workPreference === 'Cafe') typeFilter = 'Cafe';
    if (boy.workPreference === 'Delivery') typeFilter = 'Delivery';

    let orders = await Order.find({
        workflow:'Serving',
        orderType: typeFilter,
        $or: [
            { deliveryBoyId: null },
            { deliveryBoyId: "" },
            { deliveryBoyId: boy._id.toString() }
        ]
    }).sort({ date: 1 });
    
    if (!boy.isAvailable) {
        orders = orders.filter(o => o.deliveryBoyAccepted && o.deliveryBoyId === boy._id.toString());
    }

    const settingsHtml = `
    <div style="padding:15px 15px 0 15px; background:#f9fafb;">
        <div class="card" style="margin-bottom:5px; display:flex; justify-content:space-between; align-items:center; padding:15px;">
            <div>
                <b style="color:#374151; font-size:0.9rem;">Status:</b> 
                <form action="/del/update-status" method="POST" style="display:inline-block; margin-left:5px; margin-bottom:0;">
                    <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                    <button style="background:${boy.isAvailable?'#10b981':'#ef4444'}; color:white; border:none; padding:4px 10px; border-radius:15px; cursor:pointer; font-size:0.8rem; font-weight:bold;">${boy.isAvailable?'🟢 Available':'🔴 Unavailable'}</button>
                </form>
            </div>
            <div>
                <form action="/del/update-pref" method="POST" style="margin:0;">
                    <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                    <select name="pref" onchange="this.form.submit()" style="padding:4px; border-radius:5px; border:1px solid #d1d5db; outline:none; background:#fff; font-size:0.85rem;">
                        <option value="Both" ${boy.workPreference==='Both'?'selected':''}>Pref: Both</option>
                        <option value="Delivery" ${boy.workPreference==='Delivery'?'selected':''}>Pref: Delivery</option>
                        <option value="Cafe" ${boy.workPreference==='Cafe'?'selected':''}>Pref: Dine-in</option>
                    </select>
                </form>
            </div>
        </div>
    </div>
    `;
    
    let html = settingsHtml + orders.map(x => {
        let locUI = x.tableNo.startsWith('http') ? '<a href="'+x.tableNo+'" target="_blank" style="color:#3b82f6; text-decoration:underline; font-weight:bold;"><i class="fa-solid fa-map-location-dot"></i> Open Map</a>' : '<i class="fa-solid fa-location-dot"></i> ' + x.tableNo;
        if (x.manualAddress) {
            locUI += '<br><span style="color:#4b5563; font-size:0.8rem;"><i class="fa-solid fa-house"></i> ' + x.manualAddress + '</span>';
        }

        // If order is not accepted yet
        if (!x.deliveryBoyAccepted) {
            return `
            <div style="background:#fff; padding:20px; margin:15px; border-radius:12px; border:1px solid #e5e7eb; border-left: 4px solid #f59e0b; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <b style="color:#4f46e5; font-size:1.2rem;">#${x.orderId}</b>
                    <span style="background:#fef3c7; color:#d97706; padding:2px 8px; border-radius:12px; font-size:0.75rem; font-weight:bold;">Pending Pickup</span>
                </div>
                <p style="color:#374151; margin:5px 0;"><b>Customer:</b> ${x.customerName} (${x.phone})<br><span style="color:#6b7280; font-size:0.9rem;">${locUI}</span></p>
                <div style="background:#f3f4f6; padding:10px; border-radius:8px; margin:10px 0; color:#374151; font-size:0.95rem; border:1px solid #e5e7eb;">
                    <b>Items to Pack:</b><br>${x.items.map(i => i.name + ' x' + i.qty).join('<br>')}
                </div>
                <div style="margin-bottom:10px; font-size:0.95rem; color:#4b5563;">
                    Total Price: <b style="color:#111827;">₹${x.totalPrice}</b> | Payment: <b>${x.paymentMethod}</b>
                </div>
                <form action="/del/accept/${x._id}" method="POST" style="margin:10px 0 0 0;">
                    <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                    <button style="background:#4f46e5; color:#fff; font-weight:bold; padding:12px; border:none; border-radius:8px; width:100%; cursor:pointer; transition:0.2s;">ACCEPT PARCEL 🛵</button>
                </form>
            </div>`;
        }

        // If order has been accepted by THIS delivery boy
        let itemStrForWa = (x.items && x.items.length) ? x.items.map(i => i.qty + 'x ' + i.name).join('%0A') : 'Items List Error';
        let upiLink = 'upi://pay?pa='+config.upiId+'&pn=KarniCafe&am='+x.totalPrice+'&cu=INR&tn='+x.orderId;
        let waMsg = '*🧾 KARNI CAFE BILL*%0A------------------------%0A*Order ID:* ' + x.orderId + '%0A*Customer:* ' + x.customerName + '%0A*Type:* ' + x.orderType + '%0A------------------------%0A*🍔 ITEMS:*%0A' + itemStrForWa + '%0A------------------------%0A*💰 TOTAL:* ₹' + x.totalPrice + '%0A------------------------%0A*💸 PAY ONLINE VIA UPI:*%0A' + encodeURIComponent(upiLink) + '%0A%0A_Thanks for choosing Karni Cafe! ❤️_';
        let waUrl = 'https://wa.me/91'+x.phone+'?text='+waMsg;
        let qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data='+encodeURIComponent(upiLink);

        return `
        <div style="background:#fff; padding:20px; margin:15px; border-radius:12px; border:1px solid #e5e7eb; border-left: 4px solid #10b981; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <b style="color:#3b82f6; font-size:1.2rem;">#${x.orderId}</b>
                <b style="color:#111827; font-size:1.2rem;">₹${x.totalPrice}</b>
            </div>
            <p style="color:#374151; margin:5px 0;"><b>Customer:</b> ${x.customerName} (${x.phone})<br><span style="color:#6b7280; font-size:0.9rem;">${locUI}</span></p>
            <div style="background:#f3f4f6; padding:10px; border-radius:8px; margin:10px 0; color:#374151; font-size:0.95rem; border:1px solid #e5e7eb;">
                <b>Items:</b><br>${x.items.map(i => i.name + ' x' + i.qty).join('<br>')}
            </div>
            <div style="margin-bottom:10px; font-size:0.95rem; color:#4b5563;">
                Payment Method: <b>${x.paymentMethod}</b>
            </div>
            <a href="${waUrl}" target="_blank" style="display:block; background:#25D366; color:#fff; text-align:center; padding:12px; border-radius:8px; text-decoration:none; font-weight:bold; margin-bottom:10px; transition:0.2s;"><i class="fa-brands fa-whatsapp"></i> SEND BILL ON WA</a>
            <div id="qr-${x._id}" style="display:none; background:#fff; padding:10px; text-align:center; border:1px solid #e5e7eb; border-radius:8px; margin-bottom:10px;"><img src="${qrUrl}" style="width:150px; height:150px;"><br><b style="color:#111827;">Scan to Pay ₹${x.totalPrice}</b></div>
            
            <!-- Live GPS update widget -->
            <div style="background:#f3f4f6; padding:10px; border-radius:8px; font-size:0.8rem; margin-bottom:10px; color:#4b5563; border:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:center;">
                <span>🛰️ GPS Live Tracking</span>
                <span id="gps-status-${x.orderId}" style="color:#ef4444; font-weight:bold;">Offline</span>
            </div>

            <div style="display:flex; gap:10px; margin-top:10px;">
                <button onclick="document.getElementById('qr-${x._id}').style.display='block'" style="background:#fff; color:#374151; border:1px solid #d1d5db; flex:1; padding:12px; border-radius:8px; font-weight:bold; cursor:pointer; transition:0.2s;"><i class="fa-solid fa-qrcode"></i> SHOW QR</button>
                <form action="/del/done/${x._id}" method="POST" style="flex:2; margin:0;">
                    <input type="hidden" name="_csrf" value="${req.csrfToken()}">
                    <button style="background:#3b82f6; color:#fff; font-weight:bold; padding:12px; border:none; border-radius:8px; width:100%; cursor:pointer; transition:0.2s;">DELIVERED ✅</button>
                </form>
            </div>
            
            <script>
                if (navigator.geolocation) {
                    let statusSpan = document.getElementById('gps-status-${x.orderId}');
                    navigator.geolocation.watchPosition(
                        (pos) => {
                            statusSpan.innerText = 'Live';
                            statusSpan.style.color = '#10b981';
                            fetch('/api/delivery/location', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    orderId: '${x.orderId}',
                                    lat: pos.coords.latitude,
                                    lng: pos.coords.longitude
                                })
                             });
                        },
                        (err) => {
                            statusSpan.innerText = 'GPS Error';
                        },
                        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
                    );
                }
            </script>
        </div>`;
    }).join('');
    
    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta http-equiv="refresh" content="15"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><style>body{background:#f9fafb; font-family:sans-serif; margin:0; color:#111827;}</style>' + osScript + '</head><body>' + navHtml + (html||'<p style="color:#6b7280; text-align:center; margin-top:50px; font-weight:600;">No active deliveries or pickups.</p>') + '</body></html>');
});

router.post('/del/accept/:id', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');
    
    const o = await Order.findById(req.params.id);
    if (!o) return res.redirect('/del/dash');
    
    // Check if another driver already took it
    if (o.deliveryBoyId && o.deliveryBoyId !== req.session.deliveryBoyId) {
        return res.send('<script>alert("Order already accepted by another rider!"); window.location="/del/dash";</script>');
    }

    await Order.findByIdAndUpdate(req.params.id, {
        deliveryBoyAccepted: true,
        deliveryBoyId: req.session.deliveryBoyId,
        trackingStatus: o.orderType === 'Delivery' ? 'On the Way' : 'Serving'
    });
    sendPushNotification("🛵 Order Dispatched!", "Your order " + o.orderId + " is on the way.", "customer", o.phone);
    res.redirect('/del/dash');
});

router.post('/del/done/:id', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');

    const o = await Order.findByIdAndUpdate(req.params.id, {workflow:'Delivered', trackingStatus:'Delivered'});
    
    // Increment completed orders for this boy ONLY if order is Delivery
    if (o.orderType === 'Delivery') {
        await DeliveryBoy.findByIdAndUpdate(req.session.deliveryBoyId, { $inc: { totalCompletedOrders: 1 } });
    }
    
    // Reward configured % of order value as Karni Coins
    const config = await StoreSetting.findOne({ appId: 'karni_core' });
    const rewardPercent = config.coinRewardPercent !== undefined ? config.coinRewardPercent : 5;
    let coinsEarned = Math.round(o.totalPrice * (rewardPercent / 100));
    if (coinsEarned > 0) {
        await Customer.updateOne({ phone: o.phone }, { $inc: { coins: coinsEarned } });
    }
    
    sendPushNotification("✅ Order Delivered!", "ID: " + o.orderId + " is completed.", "admin");
    sendPushNotification("🎉 Order Delivered!", "Your food is here. Enjoy your meal!", "customer", o.phone);
    res.redirect('/del/dash');
});

router.get('/del/earnings', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');
    const boy = await DeliveryBoy.findById(req.session.deliveryBoyId);
    if(!boy) return res.redirect('/delivery');

    const delivered = await Order.find({ deliveryBoyId: boy._id.toString(), workflow: { $in: ['Delivered', 'Resolved'] } });
    
    let totalEarnings = 0;
    if (boy.paymentModel === 'Monthly') {
        totalEarnings = boy.paymentValue; // Flat salary
    } else if (boy.paymentModel === 'PerOrderFixed') {
        totalEarnings = boy.paymentValue * boy.totalCompletedOrders;
    } else if (boy.paymentModel === 'PerOrderCommission') {
        delivered.forEach(o => totalEarnings += o.totalPrice * (boy.paymentValue / 100));
    }

    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><style>body{background:#f9fafb; font-family:sans-serif; margin:0; color:#111827;}</style></head><body>' + navHtml + 
    '<div style="padding:20px;">' +
        '<div class="card" style="background:#fff; padding:25px; border-radius:12px; border:1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); text-align:center;">' +
            '<h3 style="margin-top:0; color:#6b7280; font-size:1.1rem;">Total Earnings</h3>' +
            '<div style="font-size:3rem; color:#10b981; font-weight:bold; font-family:\'Bebas Neue\';">₹' + Math.round(totalEarnings) + '</div>' +
            '<p style="color:#4b5563; font-size:0.95rem; margin-bottom:0;"><b>Payment Model:</b> ' + boy.paymentModel + ' (' + boy.paymentValue + ')</p>' +
            '<p style="color:#4b5563; font-size:0.95rem; margin-top:5px;"><b>Total Deliveries:</b> ' + boy.totalCompletedOrders + '</p>' +
        '</div>' +
    '</div></body></html>');
});

router.get('/del/history', async (req, res) => {
    if(!req.session.deliveryBoyId) return res.redirect('/delivery');
    const boy = await DeliveryBoy.findById(req.session.deliveryBoyId);
    if(!boy) return res.redirect('/delivery');

    const delivered = await Order.find({ deliveryBoyId: boy._id.toString(), workflow: { $in: ['Delivered', 'Resolved'] } }).sort({ date: -1 });

    let hHtml = delivered.map(x => `
        <div style="background:#fff; padding:15px; margin-bottom:12px; border-radius:10px; border:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:center;">
            <div style="flex:1;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <b style="color:#374151;">#${x.orderId}</b>
                    <span style="background:${x.orderType==='Delivery'?'#8b5cf6':'#f59e0b'}; color:#fff; padding:3px 8px; border-radius:12px; font-size:0.7rem; font-weight:bold;">${x.orderType==='Delivery'?'🛵 Delivery':'🍽️ Dine-In'}</span>
                </div>
                <small style="color:#6b7280;">${new Date(x.date).toLocaleDateString()} - ${x.customerName}</small>
                <div style="background:#f9fafb; padding:8px; margin-top:8px; border-radius:5px; font-size:0.85rem; color:#4b5563;">
                    ${x.items.map(i => i.name + ' x' + i.qty).join('<br>')}
                </div>
            </div>
            <b style="color:#10b981; margin-left:15px;">₹${x.totalPrice}</b>
        </div>
    `).join('');

    res.send('<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css"><style>body{background:#f9fafb; font-family:sans-serif; margin:0; color:#111827;}</style></head><body>' + navHtml + 
    '<div style="padding:20px;">' +
        '<h3 style="margin-top:0; color:#111827;">Past Deliveries</h3>' +
        (hHtml || '<p style="color:#6b7280; text-align:center;">No history yet.</p>') +
    '</div></body></html>');
});

router.post('/api/delivery/location', async (req, res) => {
    const { orderId, lat, lng } = req.body;
    await Order.updateOne({ orderId: orderId }, { deliveryBoyLat: lat, deliveryBoyLng: lng });
    res.json({ s: true });
});

router.get('/del/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/delivery');
});

module.exports = router;
