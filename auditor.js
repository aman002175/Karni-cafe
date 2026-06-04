const axios = require('axios'); const mongoose = require('mongoose'); const fs = require('fs'); require('dotenv').config(); const { StoreSetting, Order, Customer } = require('./database');
const PORT = process.env.PORT || 8080; const BASE_URL = 'http://localhost:' + PORT;
async function runFullAudit() {
    console.log('🔍 [PANDA AUDITOR] Starting System Scan...');
    let retry = 0; while (mongoose.connection.readyState !== 1 && retry < 5) { console.log('⏳ Waiting for DB...'); await new Promise(r => setTimeout(r, 2000)); retry++; }
    let report = 'AUDIT REPORT - ' + new Date().toLocaleString() + '\n---------------------------\n';
    if (mongoose.connection.readyState === 1) { const config = await StoreSetting.findOne({ appId: 'karni_core' }); console.log(config ? '✅ DB: Healthy.' : '⚠️ StoreSettings not initialized.'); report += 'DB: OK\n'; } else { console.error('❌ DB: Timeout!'); report += 'DB: FAILED\n'; }
    const routesToTest = [{ name: 'Public', url: '/' }, { name: 'Admin', url: '/panda-x7' }, { name: 'Kitchen', url: '/kitchen' }, { name: 'Delivery', url: '/delivery' }];
    for (let route of routesToTest) { try { await axios.get(BASE_URL + route.url); console.log('✅ Route [' + route.name + ']: Active.'); report += 'Route [' + route.name + ']: OK\n'; } catch (e) { console.error('❌ Route [' + route.name + ']: Offline'); report += 'Route [' + route.name + ']: OFFLINE\n'; } }
    fs.appendFileSync('debug-logs.txt', report + "---------------------------\n\n"); console.log('🛡️ Audit Complete.');
}
if (require.main === module) { runFullAudit(); } module.exports = runFullAudit;
