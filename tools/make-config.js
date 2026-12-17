// Παράγει το config.js από environment variables (τρέχει στο build του Vercel).
const fs = require('fs');
const url = process.env.SUPABASE_URL || '';
const key = process.env.SUPABASE_KEY || '';
if (!url || !key) { console.warn('SUPABASE_URL / SUPABASE_KEY δεν έχουν οριστεί: η σελίδα θα τρέξει σε λειτουργία επίδειξης.'); }
fs.writeFileSync('config.js', `window.APP_CONFIG = ${JSON.stringify({ supabaseUrl: url, supabaseKey: key, supabaseScript: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js' }, null, 2)};\n`);
console.log('config.js γράφτηκε' + (url ? ' για ' + url : ' (κενό)'));
