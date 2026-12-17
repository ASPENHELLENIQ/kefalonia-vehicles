// In-memory mock of the supabase-js subset used by the app, with server-side behaviour (triggers, RLS, RPCs, functions).
(() => {
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DB = {
    settings: [{ id: 1, data: { orgUnit: 'Π.Ε. Κεφαλληνίας & Ιθάκης · Δ/νση Αγροτικής Οικονομίας & Κτηνιατρικής', protocolEmail: '', ccEmails: 'cc@example.gr', defaultCapacity: 6, minLeadDays: 1, horizonDays: 60, autoApprove: false, contactPhone: '26713 60530', contactNote: 'Διοικητήριο, Αργοστόλι 28100', logo: '' }, updated_at: new Date().toISOString() }],
    capacity: [], requests: [],
    admin_profiles: [{ user_id: 'u-1', email: 'aagelaris@aspen.gr', name: 'Αντώνης Αγγελάρης', created_at: new Date().toISOString(), created_by: 'init' }],
  };
  const USERS = { 'aagelaris@aspen.gr': { id: 'u-1', password: 'test-password-1' } };
  let session = null;
  const isAdmin = () => !!session && DB.admin_profiles.some(p => p.user_id === session.user.id);
  const err = (m) => ({ message: m, code: 'P0001' });
  const used = (date, exceptCode) => DB.requests.filter(r => r.arrival_date === date && ['submitted', 'approved', 'completed'].includes(r.status) && r.code !== exceptCode).reduce((a, r) => a + r.vehicles.length, 0);
  const capFor = (date) => { const c = DB.capacity.find(x => x.date === date); if (c) return c.closed ? 0 : c.capacity; return DB.settings[0].data.defaultCapacity; };
  const totals = (vs) => ({ vehicles: vs.length, sheepGoats: vs.reduce((a, v) => a + (+v.sheepGoats || 0), 0), lambsKids: vs.reduce((a, v) => a + (+v.lambsKids || 0), 0), animals: vs.reduce((a, v) => a + (+v.sheepGoats || 0) + (+v.lambsKids || 0), 0) });
  function prepareInsert(row) {
    const s = DB.settings[0].data; const td = todayISO();
    if (!isAdmin()) {
      if (!/^KEF-\d{6}-[A-Z0-9]{4}$/.test(row.code)) throw err('BAD_CODE');
      if (!/^\d{9}$/.test(row.trader?.afm || '')) throw err('BAD_AFM');
      if (row.arrival_date < addDays(td, s.minLeadDays) || row.arrival_date > addDays(td, s.horizonDays)) throw err('BAD_DATE');
      const pat = new RegExp('^' + row.code + '/[a-z0-9-]+\\.(pdf|jpg|jpeg|png|webp)$');
      const has = p => !!p && pat.test(p) && STORE.has(p);
      const files = row.files || {};
      if (!has(files.signature?.path)) throw err('MISSING_SIGNATURE');
      if (!has(files.stamp?.path)) throw err('MISSING_STAMP');
      for (const v of row.vehicles) { if (!has(v.declaration?.path) || !/\.pdf$/.test(v.declaration.path)) throw err('MISSING_DECLARATION');
        const gc = v.declaration?.govCode; if (gc && DB.requests.some(r => r.code !== row.code && ['submitted', 'approved', 'completed'].includes(r.status) && (r.vehicles || []).some(x => x.declaration?.govCode === gc))) throw err('DECLARATION_REUSED'); }
      const strip = o => { if (!o) return null; const c = { ...o }; delete c.data; return c; };
      row.files = { signature: strip(files.signature), stamp: strip(files.stamp) }; if (!row.files.stamp) delete row.files.stamp;
      row.vehicles = row.vehicles.map(v => ({ ...v, declaration: strip(v.declaration) }));
      row.status = s.autoApprove ? 'approved' : 'submitted'; row.admin_note = ''; row.reject_reason = ''; row.demo = false; row.source = 'web';
      row.protocol_email = { status: 'pending', sentAt: '', by: '' };
      row.history = [{ at: new Date().toISOString(), by: 'έμπορος', action: 'Υποβολή αίτησης', note: '' }];
      const st = { done: false, at: '', ref: '', by: '' };
      row.vehicles = row.vehicles.map(v => ({ ...v, sheepGoats: +v.sheepGoats || 0, lambsKids: +v.lambsKids || 0, total: (+v.sheepGoats || 0) + (+v.lambsKids || 0), stages: { arrival: st, loading: st, departure: st } }));
    }
    row.created_at = row.created_at || new Date().toISOString(); row.updated_at = new Date().toISOString(); row.totals = totals(row.vehicles);
    if (['submitted', 'approved', 'completed'].includes(row.status) && used(row.arrival_date, row.code) + row.vehicles.length > capFor(row.arrival_date)) throw err('CAPACITY_EXCEEDED');
    return row;
  }
  class Q {
    constructor(table) { this.table = table; this.op = 'select'; this.filters = []; this.payload = null; this.single = false; }
    select() { if (this.op === 'select') this.op = 'select'; this._sel = true; return this; }
    insert(p) { this.op = 'insert'; this.payload = p; return this; }
    update(p) { this.op = 'update'; this.payload = p; return this; }
    upsert(p) { this.op = 'upsert'; this.payload = p; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c, v) { this.filters.push(r => String(r[c]) === String(v)); return this; }
    gte(c, v) { this.filters.push(r => String(r[c]) >= String(v)); return this; }
    lte(c, v) { this.filters.push(r => String(r[c]) <= String(v)); return this; }
    order() { return this; }
    maybeSingle() { this.single = true; return this; }
    run() {
      const t = DB[this.table]; if (!t) return { data: null, error: { message: 'no table ' + this.table } };
      const match = r => this.filters.every(f => f(r));
      const canRead = this.table === 'capacity' || isAdmin();
      try {
        if (this.op === 'select') { if (!canRead) return { data: this.single ? null : [], error: null }; const rows = t.filter(match).map(clone); return { data: this.single ? (rows[0] || null) : rows, error: null }; }
        if (this.op === 'insert') { if (this.table === 'requests') { if (!isAdmin()) return { data: null, error: { message: 'new row violates row-level security policy for table "requests"' } }; const row = prepareInsert(clone(this.payload)); t.push(row); window.__sbWrites = (window.__sbWrites || 0) + 1; return { data: null, error: null }; } if (!isAdmin()) return { data: null, error: { message: 'new row violates row-level security policy' } }; t.push(clone(this.payload)); return { data: null, error: null }; }
        if (!isAdmin()) return { data: null, error: { message: 'permission denied (RLS)' } };
        if (this.op === 'update') { t.filter(match).forEach(r => { Object.assign(r, clone(this.payload)); if (this.table === 'requests') { r.updated_at = new Date().toISOString(); r.totals = totals(r.vehicles); } }); return { data: null, error: null }; }
        if (this.op === 'upsert') { const p = clone(this.payload); const key = this.table === 'capacity' ? 'date' : 'code'; const i = t.findIndex(r => r[key] === p[key]); if (i >= 0) Object.assign(t[i], p); else t.push(p); return { data: null, error: null }; }
        if (this.op === 'delete') { for (let i = t.length - 1; i >= 0; i--) if (match(t[i])) t.splice(i, 1); return { data: null, error: null }; }
      } catch (e) { return { data: null, error: e }; }
      return { data: null, error: { message: 'bad op' } };
    }
    then(res, rej) { return Promise.resolve().then(() => this.run()).then(res, rej); }
  }
  const rpc = (name, args = {}) => Promise.resolve().then(() => {
    if (name === 'public_settings') { const d = clone(DB.settings[0].data); delete d.ccEmails; return { data: d, error: null }; }
    if (name === 'get_usage') { const m = {}; DB.requests.filter(r => r.arrival_date >= args.p_from && r.arrival_date <= args.p_to && ['submitted', 'approved', 'completed'].includes(r.status)).forEach(r => { m[r.arrival_date] = (m[r.arrival_date] || 0) + r.vehicles.length; }); return { data: Object.entries(m).map(([date, used]) => ({ date, used })), error: null }; }
    if (name === 'is_admin') return { data: isAdmin(), error: null };
    if (name === 'lookup_request') { const code = String(args.p_code).toUpperCase().replace(/\s/g, ''); const r = DB.requests.find(x => x.code === code && x.trader.afm === String(args.p_afm).trim()); return { data: r ? [clone(r)] : [], error: null }; }
    if (name === 'cancel_request') { const code = String(args.p_code).toUpperCase(); const r = DB.requests.find(x => x.code === code && x.trader.afm === String(args.p_afm).trim()); if (!r) return { data: null, error: err('NOT_FOUND') }; if (!['submitted', 'approved'].includes(r.status)) return { data: null, error: err('NOT_CANCELLABLE') }; r.status = 'cancelled'; r.history.push({ at: new Date().toISOString(), by: 'έμπορος', action: 'Ακύρωση από τον έμπορο', note: '' }); return { data: [clone(r)], error: null }; }
    return { data: null, error: { message: 'no rpc ' + name } };
  });
  const auth = {
    getSession: async () => ({ data: { session }, error: null }),
    signInWithPassword: async ({ email, password }) => { const u = USERS[email]; if (!u || u.password !== password) return { data: { session: null }, error: { message: 'Invalid login credentials' } }; session = { user: { id: u.id, email }, access_token: 'tok' }; return { data: { session }, error: null }; },
    signOut: async () => { session = null; return { error: null }; },
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() { } } } }),
  };
  const functions = { invoke: async (name, { body }) => {
    window.__fnCalls = (window.__fnCalls || []); window.__fnCalls.push({ name, body });
    if (name === 'verify-request') {
      // Μίμηση της συνάρτησης: η «ανάγνωση» του PDF γίνεται από το όνομα αρχείου (yd-ok*, yd-bad*, yd-reused*)
      const verdict = (fname, expected) => {
        const n = String(fname || '').toLowerCase(); const code = 'TEST' + n.replace(/[^a-z0-9]/g, '').toUpperCase().padEnd(16, '0').slice(0, 16);
        const base = { status: 'verified', ok: true, code, checkedAt: new Date().toISOString(), govgr: { status: 'verified', http: 200 }, match: { afm: true, traderName: true, farmer: true, farmCode: true, plate: true, animals: true, date: true }, problems: [], warnings: [], pages: 1 };
        if (!n.endsWith('.pdf')) return { ...base, status: 'failed', ok: false, govgr: { status: 'skipped' }, problems: ['Το αρχείο δεν είναι PDF.'] };
        if (n.includes('yd-bad')) return { ...base, status: 'failed', ok: false, govgr: { status: 'not_found', http: 404 }, match: { ...base.match, farmCode: false }, problems: ['Ο κωδικός επαλήθευσης δεν βρέθηκε στο gov.gr. Το έγγραφο δεν είναι έγκυρο.', 'Η δήλωση δεν αναφέρει τον κωδικό εκτροφής ' + (expected?.farmCode || '') + '.'] };
        if (n.includes('yd-partial')) return { ...base, status: 'partial', match: { ...base.match, plate: false }, warnings: ['Δεν βρέθηκε ο αριθμός κυκλοφορίας του οχήματος στη δήλωση.'] };
        const used = DB.requests.some(r => ['submitted', 'approved', 'completed'].includes(r.status) && (r.vehicles || []).some(v => v.declaration?.govCode === code));
        if (used) return { ...base, status: 'failed', ok: false, problems: ['Η ίδια υπεύθυνη δήλωση έχει ήδη χρησιμοποιηθεί σε άλλη αίτηση.'] };
        return base;
      };
      if (body instanceof FormData) { const f = body.get('file'); let exp = {}; try { exp = JSON.parse(body.get('expected') || '{}'); } catch (e) { } await new Promise(r => setTimeout(r, 150)); return { data: { action: 'check', ...verdict(f && f.name, exp) }, error: null }; }
      if (body.action === 'submit') { const row = clone(body.request); const probs = []; const seen = new Set();
        row.vehicles = (row.vehicles || []).map((v, i) => { const st = STORE.get(v.declaration?.path); const ver = st ? verdict(st.blob?.name || v.declaration?.name, { farmCode: v.farmCode }) : { status: 'failed', ok: false, problems: ['Το αρχείο της δήλωσης δεν βρέθηκε.'], warnings: [] }; if (seen.has(ver.code)) { ver.ok = false; ver.status = 'failed'; ver.problems = [...ver.problems, 'Η ίδια δήλωση χρησιμοποιήθηκε για δύο οχήματα της αίτησης.']; } seen.add(ver.code); if (!ver.ok) probs.push({ vehicle: i, problems: ver.problems, warnings: ver.warnings }); return { ...v, declaration: { ...v.declaration, govCode: ver.code, sha256: 'sha-' + ver.code, verify: ver } }; });
        if (probs.length) { const e = { message: 'DECLARATION', context: { json: async () => ({ error: 'DECLARATION', problems: probs }) } }; return { data: null, error: e }; }
        try { const saved = prepareInsert(row); DB.requests.push(saved); window.__sbWrites = (window.__sbWrites || 0) + 1; return { data: { action: 'submit', row: clone(saved) }, error: null }; }
        catch (e) { return { data: null, error: { message: e.message, context: { json: async () => ({ error: 'DB', detail: e.message, code: (String(e.message).match(/[A-Z_]{6,}/) || [])[0] || '' }) } } }; }
      }
      if (body.action === 'recheck') { if (!isAdmin()) return { data: null, error: { message: 'NOT_ALLOWED' } }; const r = DB.requests.find(x => x.code === body.code); if (!r) return { data: null, error: { message: 'NOT_FOUND' } }; r.vehicles = r.vehicles.map(v => v.declaration?.path ? { ...v, declaration: { ...v.declaration, verify: verdict(STORE.get(v.declaration.path)?.blob?.name || v.declaration.name, { farmCode: v.farmCode }) } } : v); window.__rechecks = (window.__rechecks || 0) + 1; return { data: { action: 'recheck' }, error: null }; }
      return { data: null, error: { message: 'BAD_ACTION' } };
    }
    if (name === 'notify-request') { const r = DB.requests.find(x => x.code === body.code); if (!r) return { data: null, error: { message: 'NOT_FOUND' } }; r.protocol_email = { ...r.protocol_email, status: 'pending', error: 'no_mail_config' }; return { data: { sent: false, reason: 'no_mail_config' }, error: null }; }
    if (name === 'manage-admins') { if (!isAdmin()) return { data: null, error: { message: 'UNAUTHORIZED' } }; const a = body.action;
      if (a === 'create') { if (USERS[body.email]) return { data: { error: 'User already registered' }, error: null }; const id = 'u-' + (Object.keys(USERS).length + 1); USERS[body.email] = { id, password: body.password }; DB.admin_profiles.push({ user_id: id, email: body.email, name: body.name || body.email, created_at: new Date().toISOString(), created_by: session.user.email }); return { data: { ok: true, user_id: id }, error: null }; }
      if (a === 'set_password') { const p = DB.admin_profiles.find(x => x.user_id === body.user_id); if (!p) return { data: { error: 'NOT_ADMIN' }, error: null }; USERS[p.email].password = body.password; return { data: { ok: true }, error: null }; }
      if (a === 'delete') { if (body.user_id === session.user.id) return { data: { error: 'SELF' }, error: null }; if (DB.admin_profiles.length <= 1) return { data: { error: 'LAST_ADMIN' }, error: null }; const i = DB.admin_profiles.findIndex(x => x.user_id === body.user_id); if (i >= 0) { delete USERS[DB.admin_profiles[i].email]; DB.admin_profiles.splice(i, 1); } return { data: { ok: true }, error: null }; }
      return { data: { admins: clone(DB.admin_profiles) }, error: null }; }
    return { data: null, error: { message: 'no fn' } };
  } };
  const channel = () => { const c = { on: () => c, subscribe: () => c }; return c; };
  const STORE = new Map(); window.__STORE = STORE;
  const storage = { from: (bucket) => ({
    upload: async (path, blob, opts) => { if (bucket !== 'attachments') return { data: null, error: { message: 'Bucket not found', statusCode: '404' } }; if (!/^KEF-\d{6}-[A-Z0-9]{4}\/[a-z0-9-]+\.(pdf|jpg|jpeg|png|webp)$/.test(path)) return { data: null, error: { message: 'new row violates row-level security policy', statusCode: '403' } }; if (STORE.has(path)) return { data: null, error: { message: 'The resource already exists', statusCode: '409' } }; if (blob.size > 8388608) return { data: null, error: { message: 'The object exceeded the maximum allowed size', statusCode: '413' } }; STORE.set(path, { blob, type: opts?.contentType || blob.type }); return { data: { path }, error: null }; },
    createSignedUrls: async (paths, exp) => { if (!isAdmin()) return { data: paths.map(p => ({ path: p, signedUrl: null, error: 'Object not found' })), error: null }; return { data: paths.map(p => ({ path: p, signedUrl: STORE.has(p) ? URL.createObjectURL(STORE.get(p).blob) : null })), error: null }; },
    createSignedUrl: async (p, exp) => { if (!isAdmin() || !STORE.has(p)) return { data: null, error: { message: 'Object not found' } }; return { data: { signedUrl: URL.createObjectURL(STORE.get(p).blob) }, error: null }; },
    download: async (p) => STORE.has(p) ? { data: STORE.get(p).blob, error: null } : { data: null, error: { message: 'Object not found' } },
    remove: async (paths) => { if (!isAdmin()) return { data: [], error: null }; paths.forEach(p => STORE.delete(p)); return { data: paths.map(p => ({ name: p })), error: null }; },
  }) };
  window.supabase = { createClient: () => ({ from: (t) => new Q(t), rpc, auth, functions, channel, storage }) };
  window.__DB = DB;
})();
