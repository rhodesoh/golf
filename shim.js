// Golf, standalone: stands in for the Claude page features the game uses (your account and its saved data), using
// your own Firebase project. Sign in once with an email and password; everything then saves to that account and
// follows you to any phone. Without signing in the game still plays, keeping things on this phone only.
// (Rhodes, Dec 29: play with no connection) keep a copy of the game on the phone, see sw.js
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('sw.js').catch(() => {});
(() => {
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  let resolveReady; const ready = new Promise(r => { resolveReady = r; });
  window.claude = { use: name => ready.then(api => (api && api[name]) || null) };
  const css = `#fbAuth{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(4,10,6,.82);font-family:Fraunces,Georgia,serif}
#fbAuth .in{width:min(88vw,340px);display:grid;gap:10px;padding:20px 16px;border-radius:18px;background:#0b1710;border:1px solid #2c4433;color:#efe7d4;box-shadow:0 14px 40px rgba(0,0,0,.6)}
#fbAuth h2{margin:0;text-align:center;font:italic 800 26px Fraunces,Georgia,serif;color:#d9b45a}#fbAuth p{margin:0;text-align:center;font:italic 500 13px Fraunces,Georgia,serif;color:#a9b5a6}
#fbAuth input{padding:12px;border-radius:12px;border:1px solid #2c4433;background:#13241a;color:#efe7d4;font:500 16px system-ui}
#fbAuth button{padding:12px;border-radius:12px;border:1.5px solid #2c4433;background:#13241a;color:#efe7d4;font:600 16px Fraunces,Georgia,serif}
#fbAuth button.go{border-color:#d9b45a;background:rgba(217,180,90,.2)}#fbAuth button.skip{background:transparent;color:#a9b5a6;font-weight:500}#fbAuth .err{color:#f08a7a;font-size:13px;text-align:center;min-height:1em}`;
  function form(auth, fns) { return new Promise(res => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'fbAuth';
    el.innerHTML = `<div class="in"><h2>Striped Golf</h2><p>Sign in to keep your rounds, settings and songs on every phone</p>
      <input type="email" placeholder="Email" autocomplete="email"><input type="password" placeholder="Password (6 or more letters)" autocomplete="current-password">
      <div class="err"></div><button class="go" data-a="in">Sign in</button><button data-a="new">Make an account</button><button data-a="reset">Forgot password</button><button class="skip" data-a="skip">Play without an account</button></div>`;
    document.body.appendChild(el);
    const [em, pw] = el.querySelectorAll('input'), err = el.querySelector('.err');
    el.onclick = async e => { const b = e.target.closest('button'); if (!b) return; err.textContent = '';
      const a = b.dataset.a;
      if (a === 'skip') { try { localStorage.setItem('golf.fbGuest', '1'); } catch (x) {} el.remove(); return res(null); }
      try {
        if (a === 'reset') { await fns.sendPasswordResetEmail(auth, em.value.trim()); err.textContent = 'Check your email for a link to set a new password'; return; }
        const cr = a === 'new' ? await fns.createUserWithEmailAndPassword(auth, em.value.trim(), pw.value) : await fns.signInWithEmailAndPassword(auth, em.value.trim(), pw.value);
        el.remove(); res(cr.user);
      } catch (x) { err.textContent = (x && x.code || 'error').replace('auth/', '').replace(/-/g, ' '); } }; }); }
  (async () => {
    const cfg = window.GOLF_FIREBASE; if (!cfg) return resolveReady(null);
    try {
      const [{ initializeApp }, A, F] = await Promise.race([Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]), new Promise((_, no) => setTimeout(() => no(new Error('slow connection')), 8000))]);
      const app = initializeApp(cfg), auth = A.getAuth(app);
      let fs; try { fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }); } catch (e) { fs = F.getFirestore(app); }
      let user = await new Promise(r => { const off = A.onAuthStateChanged(auth, u => { off(); r(u); }); });
      let guest = false; try { guest = localStorage.getItem('golf.fbGuest') === '1'; } catch (e) {}
      if (!user && !guest) user = await form(auth, A);
      if (!user) return resolveReady({ db: null, user: null, room: null, downloads: null });
      // the same calls the game makes on Claude: doc(path) and collection(path), get/set/update/delete/onSnapshot
      const snapDoc = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: { fromCache: s.metadata.fromCache } });
      const snapCol = q => ({ docs: q.docs.map(snapDoc), size: q.size, empty: q.empty, metadata: { fromCache: q.metadata.fromCache } });
      const D = p => { const r = F.doc(fs, p); return { id: r.id, path: p,
        get: () => F.getDoc(r).then(snapDoc), set: (v, o) => F.setDoc(r, JSON.parse(JSON.stringify(v)), o || {}), update: v => F.updateDoc(r, JSON.parse(JSON.stringify(v))), delete: () => F.deleteDoc(r),
        onSnapshot: (ok, bad) => F.onSnapshot(r, { includeMetadataChanges: false }, s => ok(snapDoc(s)), bad) }; };
      const C = (p, q) => { const r = F.collection(fs, p), qq = q || r; return { path: p, doc: id => D(p + '/' + id),
        get: () => F.getDocs(qq).then(snapCol), onSnapshot: (ok, bad) => F.onSnapshot(qq, s => ok(snapCol(s)), bad),
        where: (f, op, v) => C(p, F.query(qq, F.where(f, op, v))), orderBy: (f, d) => C(p, F.query(qq, F.orderBy(f, d))), limit: n => C(p, F.query(qq, F.limit(n))),
        add: v => F.addDoc(r, JSON.parse(JSON.stringify(v))).then(x => D(p + '/' + x.id)) }; };
      const db = { doc: D, collection: C };
      const u = { id: async () => user.uid, name: async () => user.email, signOut: () => A.signOut(auth).then(() => location.reload()) };
      window.GOLF_ACCOUNT = { email: user.email, signOut: u.signOut };
      resolveReady({ db, user: u, room: null, downloads: null });
    } catch (e) { console.warn('account unavailable', e); resolveReady({ db: null, user: null, room: null, downloads: null }); }
  })();
})();
