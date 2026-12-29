/* GreenTings: shared core for the storefront and the seller side.
   PRACTICE MODE: everything is kept in this browser (IndexedDB). No server, no payments.
   The GT.shop functions are the only place that reads or writes shop data, so a live
   backend can replace this file's storage later without touching the pages. */
(function () {
  'use strict';
  var GT = window.GT = window.GT || {};
  var me = document.currentScript;
  GT.base = new URL('../../', me.src).href;
  GT.url = function (p) { return new URL(p, GT.base).href; };
  GT.$ = function (s, r) { return (r || document).querySelector(s); };
  GT.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  GT.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  GT.money = function (n) { n = Number(n) || 0; var a = Math.abs(n); return (n < 0 ? '-' : '') + '$' + (Math.round(a * 100) % 100 === 0 ? Math.round(a) : a.toFixed(2)); };
  GT.day = 86400000;
  /* True while the shop runs from this browser alone. The pages use it to say that nothing is emailed or charged. */
  GT.practice = true;

  GT.CATS = [['women', 'Women'], ['men', 'Men'], ['kids', 'Kids'], ['shoes', 'Shoes'], ['accessories', 'Accessories'], ['home', 'Home']];
  GT.catLabel = function (k) { var c = GT.CATS.filter(function (x) { return x[0] === k; })[0]; return c ? c[1] : 'Shop'; };

  GT.TYPES = {
    top: { label: 'Top or sweater', fields: ['Pit to pit', 'Length', 'Sleeve'] },
    dress: { label: 'Dress', fields: ['Pit to pit', 'Waist', 'Length'] },
    jacket: { label: 'Jacket or coat', fields: ['Pit to pit', 'Length', 'Sleeve'] },
    bottom: { label: 'Pants, shorts or skirt', fields: ['Waist', 'Rise', 'Inseam', 'Length'] },
    set: { label: 'Matching set', fields: ['Pit to pit', 'Top length', 'Waist', 'Inseam'] },
    shoes: { label: 'Shoes', fields: ['Insole length'] },
    bag: { label: 'Bag or accessory', fields: ['Width', 'Height', 'Handle drop'] },
    home: { label: 'Home piece', fields: ['Width', 'Height'] },
    plant: { label: 'Plant or pot', fields: ['Pot width', 'Height'] }
  };

  /* Condition grades. A grade says how worn a piece is. It never says whether there is a flaw: the Flaws line on the tag does that. */
  GT.COND = [
    ['new-with-tags', 'New with tags', 'Never worn or used, with the store tags still attached.'],
    ['like-new', 'Like new', 'Barely used. Hard to tell from new.'],
    ['very-good', 'Very good', "Light wear you would not notice from arm's length."],
    ['good', 'Good', 'Wear you can see. Nothing that gets in the way of using it.'],
    ['well-loved', 'Well loved', 'Plenty of wear and plenty of life left. Priced to match.']
  ];
  /* Clothes have a fabric. Shoes, bags, home pieces and plants have a material. */
  GT.fabricLabel = function (type) { return { shoes: 1, bag: 1, home: 1, plant: 1 }[type] ? 'Material' : 'Fabric'; };
  GT.condLabel = function (k) { var c = GT.COND.filter(function (x) { return x[0] === k; })[0]; return c ? c[1] : ''; };

  /* One email rule for the sign-up list, the contact form and checkout. Plain addresses only: no spaces, commas or quotes. */
  GT.emailOk = function (e) {
    e = String(e == null ? '' : e).trim();
    return e.length <= 254 && /^[a-z0-9][a-z0-9._%+-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(e);
  };
  /* A piece's photos as a list, whatever shape a restored file left behind. */
  GT.photosOf = function (it) { return it && Array.isArray(it.photos) ? it.photos : []; };

  GT.isSale = function (it) { return it.compareAt && Number(it.compareAt) > Number(it.price); };
  GT.isLive = function (it) { return it.status === 'live'; };

  /* ---------- storage ---------- */
  var DB = 'greentings-practice', STORES = ['items', 'orders', 'subs', 'msgs', 'kv', 'photos'];
  var keyOf = function (s) { return s === 'kv' ? 'k' : 'id'; };
  var mem = null, dbp = null;

  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r;
      try { r = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () {
        STORES.forEach(function (s) { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: keyOf(s) }); });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
      r.onblocked = function () { rej(new Error('Storage is busy in another tab')); };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return openDb().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction([store], mode), box = {};
        t.oncomplete = function () { res(box.v); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('Storage error')); };
        fn(t.objectStore(store), box);
      });
    });
  }
  var idb = {
    all: function (s) { return tx(s, 'readonly', function (o, b) { o.getAll().onsuccess = function (e) { b.v = e.target.result; }; }); },
    keys: function (s) { return tx(s, 'readonly', function (o, b) { o.getAllKeys().onsuccess = function (e) { b.v = e.target.result; }; }); },
    get: function (s, k) { return tx(s, 'readonly', function (o, b) { o.get(k).onsuccess = function (e) { b.v = e.target.result; }; }); },
    put: function (s, v) { return tx(s, 'readwrite', function (o) { o.put(v); }).then(function () { return v; }); },
    del: function (s, k) { return tx(s, 'readwrite', function (o) { o.delete(k); }); },
    clear: function (s) { return tx(s, 'readwrite', function (o) { o.clear(); }); },
    /* One read-and-write step over several stores. A check and the write that depends on it cannot be split by another tab. */
    atomic: function (stores, work) {
      return openDb().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction(stores, 'readwrite'), out;
          t.oncomplete = function () { res(out); };
          t.onerror = t.onabort = function () { rej(t.error || new Error('Storage error')); };
          work({
            get: function (s, k, cb) { t.objectStore(s).get(k).onsuccess = function (e) { cb(e.target.result); }; },
            put: function (s, v) { t.objectStore(s).put(v); },
            del: function (s, k) { t.objectStore(s).delete(k); }
          }, function (v) { out = v; });
        });
      });
    }
  };
  /* Used only when the browser refuses IndexedDB (some private windows). Nothing is kept after the tab closes. */
  function memDb() {
    var m = {}; STORES.forEach(function (s) { m[s] = new Map(); });
    var ok = function (v) { return Promise.resolve(v); };
    return {
      all: function (s) { return ok(Array.from(m[s].values())); },
      keys: function (s) { return ok(Array.from(m[s].keys())); },
      get: function (s, k) { return ok(m[s].get(k)); },
      put: function (s, v) { m[s].set(v[keyOf(s)], v); return ok(v); },
      del: function (s, k) { m[s].delete(k); return ok(); },
      clear: function (s) { m[s].clear(); return ok(); },
      atomic: function (stores, work) {
        var out;
        work({ get: function (s, k, cb) { cb(m[s].get(k)); }, put: function (s, v) { m[s].set(v[keyOf(s)], v); }, del: function (s, k) { m[s].delete(k); } }, function (v) { out = v; });
        return ok(out);
      }
    };
  }
  /* Reads several records inside an atomic step, then hands them over in the order asked. */
  function getMany(a, store, keys, cb) {
    var out = [], left = keys.length;
    if (!left) return cb(out);
    keys.forEach(function (k, i) { a.get(store, k, function (v) { out[i] = v; if (!--left) cb(out); }); });
  }
  var db = {};
  ['all', 'keys', 'get', 'put', 'del', 'clear', 'atomic'].forEach(function (fn) {
    db[fn] = function () { var a = arguments; return (mem || idb)[fn].apply(null, a); };
  });
  GT.db = db;

  function seedItems() {
    var now = Date.now(), seed = window.GT_SEED;
    return seed.items.map(function (it, i) {
      var o = Object.assign({ status: 'live', sample: true, upcycled: false, pickupOnly: false, compareAt: null }, it);
      o.createdAt = now - (it.daysAgo || 0) * GT.day - i * 60000;
      o.updatedAt = o.createdAt;
      o.listedAt = o.createdAt;
      delete o.daysAgo;
      return o;
    });
  }
  function seed() {
    var V = window.GT_SEED.version;
    return db.get('kv', 'seed').then(function (s) {
      if (s && s.v === V) return;
      if (!s) {
        return Promise.all(seedItems().map(function (it) { return db.put('items', it); }))
          .then(function () { return db.put('kv', { k: 'settings', v: Object.assign({}, window.GT_SEED.settings) }); })
          .then(function () { return db.put('kv', { k: 'seed', v: V }); });
      }
      /* The sample listings changed since this browser was set up: refresh the ones nobody has touched. */
      return Promise.all([db.all('items'), db.get('kv', 'noSamples'), db.get('kv', 'settings')]).then(function (r) {
        /* A starting line that was reworded is updated too, but only if nobody changed it. */
        var st = r[2] && r[2].v, was = window.GT_SEED.reworded || {}, patch = {};
        if (st) Object.keys(was).forEach(function (k) { if ([].concat(was[k]).indexOf(st[k]) >= 0) patch[k] = window.GT_SEED.settings[k]; });
        var fix = Object.keys(patch).length ? db.put('kv', { k: 'settings', v: Object.assign({}, st, patch) }) : Promise.resolve();
        return fix.then(function () { return r; });
      }).then(function (r) {
        if (r[1] && r[1].v) return;
        var stale = r[0].filter(function (it) { return it.sample && it.status === 'live' && it.updatedAt === it.createdAt; });
        var kept = r[0].filter(function (it) { return stale.indexOf(it) < 0; }).map(function (it) { return it.id; });
        return Promise.all(stale.map(function (it) { return db.del('items', it.id); })).then(function () {
          return Promise.all(seedItems().filter(function (it) { return kept.indexOf(it.id) < 0; }).map(function (it) { return db.put('items', it); }));
        });
      }).then(function () { return db.put('kv', { k: 'seed', v: V }); });
    });
  }
  /* Undoes an order: its pieces leave "sold" and the order is filed as cancelled or returned.
     Only pieces still tied to this order are touched, so a piece that was deleted or sold again is left alone. */
  function undoOrder(id, orderStatus, pieceStatus, stamp) {
    return db.get('orders', id).then(function (o) {
      if (!o) return null;
      var now = Date.now();
      return Promise.all((o.items || []).map(function (l) { return db.get('items', l.id); })).then(function (recs) {
        var back = recs.filter(function (it) { return it && it.orderId === id; });
        return Promise.all(back.map(function (it) {
          var c = Object.assign({}, it, { status: pieceStatus, updatedAt: now });
          delete c.soldAt; delete c.soldVia; delete c.soldPrice; delete c.orderId;
          return db.put('items', c);
        })).then(function () { o.status = orderStatus; o[stamp] = now; o.restored = back.length; return db.put('orders', o); });
      }).then(function () { changed(); return o; });
    });
  }

  var ready = openDb().then(seed).catch(function (err) {
    console.warn('GreenTings: browser storage is off, using a temporary copy.', err);
    mem = memDb(); GT.temporary = true;
    return seed();
  });
  GT.ready = ready;

  /* ---------- change notices (this tab and other tabs) ---------- */
  var chan = null;
  try { chan = new BroadcastChannel('greentings'); chan.onmessage = function () { document.dispatchEvent(new CustomEvent('gt:changed', { detail: { remote: true } })); }; } catch (e) { /* older browsers */ }
  function changed() {
    document.dispatchEvent(new CustomEvent('gt:changed', { detail: {} }));
    if (chan) try { chan.postMessage('changed'); } catch (e) { /* ignore */ }
  }
  GT.changed = changed;

  /* ---------- photos ---------- */
  /* Photos are stored as plain bytes, not Blobs: Safari's private windows refuse Blobs in storage. */
  var urls = new Map();
  function asBlob(v, type) { return v instanceof Blob ? v : new Blob([v], { type: type || 'image/jpeg' }); }
  function asBytes(b) { return b instanceof Blob ? b.arrayBuffer() : Promise.resolve(b); }
  function photoOut(r) { return r ? { id: r.id, type: r.type || 'image/jpeg', full: asBlob(r.full, r.type), thumb: asBlob(r.thumb || r.full, r.type) } : null; }
  function hydrate(items) {
    var need = [];
    items.forEach(function (it) { it.photos = GT.photosOf(it).filter(function (p) { return p && typeof p === 'object'; }); });
    items.forEach(function (it) { it.photos.forEach(function (p) { if (p.pid && !urls.has(p.pid) && need.indexOf(p.pid) < 0) need.push(p.pid); }); });
    return Promise.all(need.map(function (id) { return db.get('photos', id); })).then(function (recs) {
      recs.map(photoOut).forEach(function (r) { if (r) urls.set(r.id, { url: URL.createObjectURL(r.full), thumb: URL.createObjectURL(r.thumb) }); });
      items.forEach(function (it) {
        it.photos.forEach(function (p) {
          if (p.pid) { var u = urls.get(p.pid); p.url = u ? u.url : ''; p.thumbUrl = u ? u.thumb : ''; }
          else if (typeof p.src === 'string') { p.url = GT.url(p.src); p.thumbUrl = GT.url(typeof p.thumb === 'string' ? p.thumb : p.src); }
          else { p.url = ''; p.thumbUrl = ''; }
        });
      });
      return items;
    });
  }
  function strip(it) {
    var c = Object.assign({}, it);
    c.photos = GT.photosOf(it).map(function (p) { var q = Object.assign({}, p); delete q.url; delete q.thumbUrl; return q; });
    return c;
  }
  /* Every save stamps the time. The first time a piece goes on the rack is kept too: "time to sell" counts from there. */
  var lastStamp = 0;
  function stamp(c) {
    /* A stamp is how an open screen knows a piece changed under it, so two saves in the same millisecond still get different ones. */
    lastStamp = c.updatedAt = Math.max(Date.now(), lastStamp + 1);
    if (!c.createdAt) c.createdAt = c.updatedAt;
    if (c.status === 'live' && !c.listedAt) c.listedAt = c.updatedAt;
    return c;
  }
  GT.cover = function (it) { return (it.photos && it.photos[0]) || { url: '', thumbUrl: '', alt: '' }; };

  /* ---------- the shop ---------- */
  var DEFAULTS = (window.GT_SEED && window.GT_SEED.settings) || {};
  GT.shop = {
    items: function () { return ready.then(function () { return db.all('items'); }).then(hydrate).then(function (a) { return a.sort(function (x, y) { return y.createdAt - x.createdAt; }); }); },
    item: function (id) { return ready.then(function () { return db.get('items', id); }).then(function (it) { return it ? hydrate([it]).then(function (a) { return a[0]; }) : null; }); },
    saveItem: function (it) {
      var c = stamp(strip(it));
      return ready.then(function () { return db.put('items', c); }).then(function () { changed(); return c; });
    },
    /* Saves a change to a piece that is already in the shop, but only if nobody changed it since `since` (the updatedAt
       this screen opened with). A piece that sold, or was changed in another tab, comes back as { ok: false, current }. */
    updateItem: function (it, since) {
      var c = stamp(strip(it));
      return ready.then(function () {
        return db.atomic(['items'], function (a, done) {
          a.get('items', c.id, function (cur) {
            if (!cur || cur.updatedAt !== since) return done({ ok: false, current: cur || null });
            a.put('items', c); done({ ok: true, item: c });
          });
        });
      }).then(function (r) { if (r.ok) changed(); return r; });
    },
    /* A piece that is part of an order stays: the order and the numbers both read from it.
       Comes back as { ok: false, order: 'GT-1001' } when it is held, { ok: true } when it is gone. */
    removeItem: function (id) {
      return ready.then(function () { return db.get('items', id); }).then(function (it) {
        if (!it) return { ok: true };
        return (it.orderId ? db.get('orders', it.orderId) : Promise.resolve(null)).then(function (o) {
          if (o && o.status !== 'cancelled' && o.status !== 'returned') return { ok: false, order: o.id };
          var dels = GT.photosOf(it).filter(function (p) { return p.pid; }).map(function (p) { urls.delete(p.pid); return db.del('photos', p.pid); });
          return Promise.all(dels).then(function () { return db.del('items', id); }).then(function () { changed(); return { ok: true }; });
        });
      });
    },
    /* rec = { id, full: Blob, thumb: Blob } */
    savePhoto: function (rec) {
      return ready.then(function () { return Promise.all([asBytes(rec.full), asBytes(rec.thumb || rec.full)]); })
        .then(function (b) { return db.put('photos', { id: rec.id, type: rec.full.type || 'image/jpeg', full: b[0], thumb: b[1] }); });
    },
    photo: function (id) { return ready.then(function () { return db.get('photos', id); }).then(photoOut); },
    photos: function () { return ready.then(function () { return db.all('photos'); }).then(function (a) { return a.map(photoOut); }); },
    removePhoto: function (id) { urls.delete(id); return ready.then(function () { return db.del('photos', id); }); },
    /* Clears out photos nothing points to any more: a change that was never saved, a tab that was closed part way.
       A photo is kept if a piece uses it, if the piece being written uses it, or if it is under a day old (another tab may be about to save it). */
    sweepPhotos: function () {
      return ready.then(function () { return Promise.all([db.keys('photos'), db.all('items')]); }).then(function (r) {
        var used = {}, old = Date.now() - GT.day;
        r[1].forEach(function (it) { GT.photosOf(it).forEach(function (p) { if (p && p.pid) used[p.pid] = 1; }); });
        try { ((JSON.parse(localStorage.getItem('gt-draft') || 'null') || {}).photos || []).forEach(function (p) { if (p && p.pid) used[p.pid] = 1; }); } catch (e) { /* no draft */ }
        var gone = r[0].filter(function (id) { return !used[id] && !(parseInt(String(id).slice(2, -4), 36) > old); });
        return Promise.all(gone.map(function (id) { urls.delete(id); return db.del('photos', id); })).then(function () { return gone.length; });
      });
    },
    settings: function () { return ready.then(function () { return db.get('kv', 'settings'); }).then(function (r) { return Object.assign({}, DEFAULTS, r ? r.v : {}); }); },
    saveSettings: function (patch) {
      return GT.shop.settings().then(function (cur) { var v = Object.assign({}, cur, patch); return db.put('kv', { k: 'settings', v: v }).then(function () { changed(); return v; }); });
    },
    orders: function () { return ready.then(function () { return db.all('orders'); }).then(function (a) { return a.sort(function (x, y) { return y.createdAt - x.createdAt; }); }); },
    order: function (id) { return ready.then(function () { return db.get('orders', id); }); },
    saveOrder: function (o) { return ready.then(function () { return db.put('orders', o); }).then(function () { changed(); return o; }); },
    /* Checks every piece is still on the rack at the price the buyer saw, marks them sold and files the order.
       All of it is one step, so two buyers pressing at the same moment can never both get the same piece or the same order number.
       Comes back as { ok: true, order } or { ok: false, gone: [ids], repriced: [ids] }. */
    placeOrder: function (draft) {
      var lines = Array.isArray(draft.items) ? draft.items : [];
      return ready.then(function () {
        if (!lines.length) return { ok: false, gone: [], repriced: [] };
        return db.atomic(['items', 'orders', 'kv'], function (a, done) {
          getMany(a, 'items', lines.map(function (l) { return l.id; }), function (recs) {
            var gone = [], repriced = [];
            lines.forEach(function (l, i) {
              var it = recs[i];
              if (!it || it.status !== 'live') gone.push(l.id);
              else if (l.price != null && Number(l.price) !== Number(it.price)) repriced.push(l.id);
            });
            if (gone.length || repriced.length) return done({ ok: false, gone: gone, repriced: repriced });
            a.get('kv', 'orderSeq', function (s) {
              var start = s && typeof s.v === 'number' && isFinite(s.v) ? s.v : 1000;
              /* An order number is never used twice. If the counter is behind (a backup can bring back orders without it), it steps past any number already taken. */
              (function take(n) {
                var id = 'GT-' + n;
                a.get('orders', id, function (used) {
                  if (used) return take(n + 1);
                  var now = Date.now(), order = Object.assign({}, draft, { id: id, createdAt: now, status: 'new', practice: true });
                  a.put('kv', { k: 'orderSeq', v: n });
                  recs.forEach(function (it) { a.put('items', Object.assign({}, it, { status: 'sold', soldAt: now, soldVia: 'shop', soldPrice: it.price, orderId: id, updatedAt: now })); });
                  a.put('orders', order);
                  done({ ok: true, order: order });
                });
              })(start + 1);
            });
          });
        });
      }).then(function (r) { if (r.ok) changed(); return r; });
    },
    /* Cancels an order and puts its pieces back on the rack. The order that comes back says how many went back (restored). */
    /* Only an order that has not gone out can be cancelled: a shipped piece must never land back on the rack. */
    cancelOrder: function (id) { return ready.then(function () { return db.get('orders', id); }).then(function (o) { return o && o.status === 'new' ? undoOrder(id, 'cancelled', 'live', 'cancelledAt') : o; }); },
    /* A buyer sent an order back. Its pieces wait in Hidden until the owner has checked them. */
    returnOrder: function (id) { return ready.then(function () { return db.get('orders', id); }).then(function (o) { return o && (o.status === 'shipped' || o.status === 'done') ? undoOrder(id, 'returned', 'hidden', 'returnedAt') : o; }); },
    subscribe: function (email, source) {
      email = String(email || '').trim().toLowerCase();
      if (!GT.emailOk(email)) return Promise.reject(new Error('That email does not look right. Check it and try again.'));
      return ready.then(function () { return db.get('subs', email); }).then(function (old) {
        if (old) return { email: email, already: true };
        return db.put('subs', { id: email, email: email, source: source || 'site', createdAt: Date.now() }).then(function () { changed(); return { email: email }; });
      });
    },
    subscribers: function () { return ready.then(function () { return db.all('subs'); }).then(function (a) { return a.sort(function (x, y) { return y.createdAt - x.createdAt; }); }); },
    sendMessage: function (m) {
      var rec = Object.assign({ id: 'm' + Date.now().toString(36), createdAt: Date.now(), read: false }, m);
      return ready.then(function () { return db.put('msgs', rec); }).then(function () { changed(); return rec; });
    },
    messages: function () { return ready.then(function () { return db.all('msgs'); }).then(function (a) { return a.sort(function (x, y) { return y.createdAt - x.createdAt; }); }); },
    saveMessage: function (m) { return ready.then(function () { return db.put('msgs', m); }).then(function () { changed(); return m; }); },
    /* Wipes the practice shop and loads the sample listings again. */
    reset: function () {
      return ready.then(function () { return Promise.all(STORES.map(function (s) { return db.clear(s); })); })
        .then(function () { urls.clear(); try { localStorage.removeItem('gt-bag'); localStorage.removeItem('gt-draft'); } catch (e) { /* ignore */ } return seed(); })
        .then(function () { changed(); });
    },
    /* Takes out the sample pieces, and the practice orders that held nothing but sample pieces. */
    clearSamples: function () {
      return ready.then(function () { return Promise.all([db.all('items'), db.all('orders')]); }).then(function (r) {
        var samples = r[0].filter(function (it) { return it.sample; }), ids = {};
        samples.forEach(function (it) { ids[it.id] = 1; });
        var orders = r[1].filter(function (o) { var l = o.items || []; return l.length && l.every(function (x) { return ids[x.id]; }); });
        var dels = orders.map(function (o) { return db.del('orders', o.id); });
        samples.forEach(function (it) {
          GT.photosOf(it).forEach(function (p) { if (p && p.pid) { urls.delete(p.pid); dels.push(db.del('photos', p.pid)); } });
          dels.push(db.del('items', it.id));
        });
        return Promise.all(dels).then(function () { return db.put('kv', { k: 'noSamples', v: true }); })
          .then(function () { changed(); return { pieces: samples.length, orders: orders.length }; });
      });
    }
  };

  /* ---------- shipping maths (one place, used by bag, checkout and seller) ---------- */
  GT.shipping = function (subtotal, method, s) {
    if (method === 'pickup') return 0;
    if (s.shipFreeOver && subtotal >= Number(s.shipFreeOver)) return 0;
    return Number(s.shipFlat) || 0;
  };

  /* ---------- bag (ids only, one of each) ---------- */
  function readBag() { try { var a = JSON.parse(localStorage.getItem('gt-bag') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function writeBag(a) { try { localStorage.setItem('gt-bag', JSON.stringify(a)); } catch (e) { /* ignore */ } document.dispatchEvent(new CustomEvent('gt:bag')); }
  GT.bag = {
    ids: readBag,
    has: function (id) { return readBag().indexOf(id) >= 0; },
    add: function (id) { var a = readBag(); if (a.indexOf(id) < 0) { a.push(id); writeBag(a); } },
    remove: function (id) { writeBag(readBag().filter(function (x) { return x !== id; })); },
    clear: function () { writeBag([]); }
  };
  window.addEventListener('storage', function (e) { if (e.key === 'gt-bag') document.dispatchEvent(new CustomEvent('gt:bag')); });

  /* ---------- small UI helpers ---------- */
  var toastBox, toastTimer, toastAt = 0;
  function toastOff() { clearTimeout(toastTimer); if (toastBox) toastBox.classList.remove('is-on'); }
  GT.toast = function (msg) {
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toast'; toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite'); document.body.appendChild(toastBox); }
    toastBox.textContent = msg; toastBox.classList.add('is-on'); toastAt = Date.now();
    clearTimeout(toastTimer); toastTimer = setTimeout(toastOff, Math.min(6000, Math.max(3200, 1200 + String(msg).length * 55)));
  };
  /* Takes a message down early, once it no longer fits what is on screen. One that only just appeared is left alone. */
  GT.toast.clear = function (olderThan) { if (Date.now() - toastAt >= (olderThan || 0)) toastOff(); };
  GT.fmtDate = function (t) { return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  GT.fmtDateTime = function (t) { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  GT.icon = function (name) {
    var p = {
      search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
      bag: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      close: '<path d="m6 6 12 12M18 6 6 18"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      chev: '<path d="m6 9 6 6 6-6"/>'
    }[name] || '';
    return '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  };
})();
