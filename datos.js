// Guardado de datos: Firebase si hay configuración; si no, este navegador (modo de prueba).
(function () {
  const TABLES = ['transactions', 'plans', 'budgets'];
  const LOCAL_KEY = 'economia-prueba';
  const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-';
  const cfg = window.FIREBASE_CONFIG;

  function normalize(raw) {
    raw = raw || {};
    const out = { settings: raw.settings || null };
    TABLES.forEach((t) => { out[t] = Object.values(raw[t] || {}); });
    return out;
  }

  // updates: { 'plans/abc': fila | null, 'settings': fila }
  function localStore(onData) {
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch (e) { raw = {}; }
    return {
      start: async () => onData(normalize(raw)),
      update: async (updates) => {
        Object.entries(updates).forEach(([path, row]) => {
          const [table, id] = path.split('/');
          if (!id) { raw[table] = row; return; }
          raw[table] = raw[table] || {};
          if (row === null) delete raw[table][id]; else raw[table][id] = row;
        });
        localStorage.setItem(LOCAL_KEY, JSON.stringify(raw));
        onData(normalize(raw));
      },
    };
  }

  const loadScript = (src) => new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Sin conexión a internet. Revisa tu red y vuelve a abrir la app.'));
    document.head.appendChild(s);
  });

  function firebaseStore(onData, onAuth, onError) {
    let ref = null;
    return {
      start: async () => {
        await loadScript(SDK + 'app-compat.js');
        await Promise.all([loadScript(SDK + 'auth-compat.js'), loadScript(SDK + 'database-compat.js')]);
        firebase.initializeApp(cfg);
        firebase.auth().onAuthStateChanged((user) => {
          if (ref) { ref.off(); ref = null; }
          onAuth(user ? user.email : null);
          if (!user) return;
          ref = firebase.database().ref('hogar');
          ref.on('value', (s) => onData(normalize(s.val())), (e) => onError(e, user.uid));
        });
      },
      update: (updates) => firebase.database().ref('hogar').update(updates),
      login: (email, pass) => firebase.auth().signInWithEmailAndPassword(email, pass),
      logout: () => firebase.auth().signOut(),
      reset: (email) => firebase.auth().sendPasswordResetEmail(email),
    };
  }

  window.Datos = {
    remote: !!cfg,
    TABLES,
    open: (onData, onAuth, onError) => (cfg ? firebaseStore(onData, onAuth, onError) : localStore(onData)),
  };
})();
