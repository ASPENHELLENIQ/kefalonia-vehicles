// In-memory shim of the artifact db capability (subset) to exercise the db code path.
(() => {
  const store = {}; // path -> data
  const listeners = []; // {kind:'doc'|'coll', path, cb}
  const snapDoc = (path) => ({ id: path.split('/').pop(), exists: path in store, data: () => (path in store ? JSON.parse(JSON.stringify(store[path])) : undefined), metadata: { fromCache: false, hasPendingWrites: false } });
  const collDocs = (coll) => Object.keys(store).filter(p => p.startsWith(coll + '/') && p.split('/').length === coll.split('/').length + 1).sort().map(snapDoc);
  const notify = () => { listeners.forEach(l => { if (l.kind === 'doc') l.cb(snapDoc(l.path)); else { const docs = collDocs(l.path).filter(d => l.filter ? l.filter(d.data()) : true); l.cb({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }); } }); };
  const docRef = (path) => ({
    id: path.split('/').pop(), path,
    get: async () => snapDoc(path),
    set: async (d) => { store[path] = JSON.parse(JSON.stringify(d)); window.__dbWrites = (window.__dbWrites || 0) + 1; setTimeout(notify, 10); },
    update: async (d) => { if (!(path in store)) throw { code: 'invalid_argument', message: 'missing' }; Object.assign(store[path], d); setTimeout(notify, 10); },
    delete: async () => { delete store[path]; setTimeout(notify, 10); },
    acquire: async (o) => { window.__acquires = (window.__acquires || 0) + 1; return { acquired: true, holder: o.holder, expiresAt: new Date(Date.now() + (o.ttlMs || 30000)).toISOString() }; },
    onSnapshot: (cb, err) => { const l = { kind: 'doc', path, cb }; listeners.push(l); setTimeout(() => cb(snapDoc(path)), 30); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; },
    collection: (sub) => collRef(path + '/' + sub)
  });
  const collRef = (path, filter) => ({
    path,
    doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
    add: async (d) => { const r = docRef(path + '/' + Math.random().toString(36).slice(2)); await r.set(d); return r; },
    where: (f, op, v) => collRef(path, (d) => { const x = d[f]; return op === '==' ? x === v : op === '!=' ? x !== v : op === '<' ? x < v : op === '<=' ? x <= v : op === '>' ? x > v : op === '>=' ? x >= v : op === 'in' ? v.includes(x) : true; }),
    orderBy: () => collRef(path, filter), limit: () => collRef(path, filter),
    get: async () => { const docs = collDocs(path).filter(d => filter ? filter(d.data()) : true); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }; },
    onSnapshot: (cb, err) => { const l = { kind: 'coll', path, cb, filter }; listeners.push(l); setTimeout(() => { const docs = collDocs(path).filter(d => filter ? filter(d.data()) : true); cb({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }); }, 30); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; }
  });
  const db = { doc: docRef, collection: collRef };
  const downloads = { save: async ({ filename, data }) => { window.__saved = { filename, size: data.length }; return { status: 'saved' }; } };
  let hotFn = null;
  window.claude = { use: async (name) => { await new Promise(r => setTimeout(r, 200)); if (name === 'db') return db; if (name === 'downloads') return downloads; return null; }, hot: { snapshot: (fn) => { hotFn = fn; }, ready: (start) => setTimeout(() => start(window.__hotData || {}), 50), get data() { return window.__hotData || {}; } } };
  window.__store = store; window.__hot = () => hotFn && hotFn();
})();
