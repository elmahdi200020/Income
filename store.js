"use strict";
/* Where the data lives: on this device, or in your Firebase account when sync is on and you are signed in.
   Both offer collection(name).onSnapshot() and collection(name).doc(id).set()/delete(). */
var Store = (function () {
  var PREFIX = "teaching-income:";
  var subs = {}, mem = {};

  function read(c) {
    if (!mem[c]) mem[c] = JSON.parse(localStorage.getItem(PREFIX + c) || "{}");
    return mem[c];
  }
  function snap(c) {
    var d = read(c);
    return { docs: Object.keys(d).map(function (id) { return { id: id, data: function () { return d[id]; } }; }) };
  }
  function change(c, edit) {
    var next = Object.assign({}, read(c));
    edit(next);
    try { localStorage.setItem(PREFIX + c, JSON.stringify(next)); }
    catch (e) { fail({ code: "device storage full or blocked" }); return Promise.resolve(); }
    mem[c] = next;
    if (subs[c]) subs[c](snap(c));
    return Promise.resolve();
  }
  var local = {
    collection: function (c) {
      return {
        onSnapshot: function (next) {
          subs[c] = next; next(snap(c));
          return function () { delete subs[c]; };
        },
        doc: function (id) {
          return {
            set: function (d) { return change(c, function (all) { all[id] = d; }); },
            delete: function () { return change(c, function (all) { delete all[id]; }); }
          };
        }
      };
    }
  };
  addEventListener("storage", function (e) {
    if (!e.key || e.key.indexOf(PREFIX) !== 0) return;
    var c = e.key.slice(PREFIX.length); delete mem[c];
    if (subs[c]) subs[c](snap(c));
  });

  /* Firestore only confirms a write once online, so do not wait for it. */
  function cloud(fs, uid) {
    var base = fs.collection("users").doc(uid);
    return {
      collection: function (c) {
        var col = base.collection(c);
        return {
          onSnapshot: function (next, error) { return col.onSnapshot(next, error); },
          doc: function (id) {
            var ref = col.doc(id);
            return {
              set: function (d) { ref.set(d).catch(fail); return Promise.resolve(); },
              delete: function () { ref.delete().catch(fail); return Promise.resolve(); }
            };
          }
        };
      }
    };
  }

  var auth = null, user = null, stops = [];
  function use(store) {
    stops.forEach(function (stop) { stop(); });
    stops = start(store);
  }
  function localItems() {
    var items = [];
    NAMES.forEach(function (c) { var d = read(c); Object.keys(d).forEach(function (id) { items.push([c, id, d[id]]); }); });
    return items;
  }
  /* The first time an account is used on a device, offer to copy what was entered here. */
  function offerCopy(uid) {
    var key = PREFIX + "copied:" + uid, items = localItems();
    if (localStorage.getItem(key) || !items.length) return;
    var store = db;
    ask("Copy the " + items.length + " records saved on this device into your synced account?", "Copy them", function () {
      items.forEach(function (i) { store.collection(i[0]).doc(i[1]).set(i[2]); });
      localStorage.setItem(key, "yes");
      toast("Copied. They will sync when you are online.");
    });
  }

  function loadScript(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
  }
  async function boot() {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register("sw.js");
    var config = window.FIREBASE_CONFIG;
    if (!config) return use(local);
    try {
      await loadScript("vendor/firebase-app-compat.js");
      await loadScript("vendor/firebase-auth-compat.js");
      await loadScript("vendor/firebase-firestore-compat.js");
      firebase.initializeApp(config);
      auth = firebase.auth();
      var fs = firebase.firestore();
      if (window.FIREBASE_EMULATOR) {
        auth.useEmulator("http://127.0.0.1:9099", { disableWarnings: true });
        fs.useEmulator("127.0.0.1", 8080);
      }
      await fs.enablePersistence({ synchronizeTabs: true }).catch(function () {
        toast("This browser cannot keep synced data offline.");
      });
      auth.onAuthStateChanged(function (u) {
        user = u;
        use(u ? cloud(fs, u.uid) : local);
        if (u) offerCopy(u.uid);
      });
    } catch (e) {
      toast("Sync could not start. Using the data on this device.");
      use(local);
    }
  }

  return {
    boot: boot,
    enabled: function () { return !!auth; },
    email: function () { return user && user.email; },
    signIn: function (email, pass, create) {
      return create ? auth.createUserWithEmailAndPassword(email, pass) : auth.signInWithEmailAndPassword(email, pass);
    },
    signOut: function () { auth.signOut(); }
  };
})();

function syncCard() {
  var h = '<div class="card"><h2>Sync</h2>';
  if (!Store.enabled()) return h + '<p class="soft">Sync is off. Your data is saved on this device only, so save a backup often.</p></div>';
  if (Store.email()) return h + "<p>Signed in as " + esc(Store.email()) + '. Changes made offline sync when you are back online.</p>' + btn("Sign out", "signOut") + "</div>";
  return h + '<p class="soft">Sign in to see the same data on all your devices.</p>' + btn("Sign in", "signIn", "", "primary") + "</div>";
}
function signInSheet() {
  sheet("Sign in to sync", field("aEmail", "Email", "", 'type="email" autocomplete="username" required') +
    field("aPass", "Password (at least 6 characters)", "", 'type="password" autocomplete="current-password" required') +
    '<label><input type="checkbox" id="aNew" style="width:auto;min-height:0"> Create a new account</label>',
    function () {
      Store.signIn(val("aEmail"), val("aPass"), $("#aNew").checked).then(function () { if ($("#aEmail")) close_(); render(); })
        .catch(function (e) { toast("Could not sign in. Check the email and password and your connection. (" + e.code + ")"); });
      return false;
    });
}
Store.boot();
