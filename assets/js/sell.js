/* GreenTings seller side. Practice mode: gt.js keeps everything in this browser. */
(function () {
  'use strict';
  var GT = window.GT, $ = GT.$, $$ = GT.$$, esc = GT.esc, money = GT.money;
  var view = $('#view');
  var S = {}, ITEMS = [], ORDERS = [], MSGS = [], SUBS = [];
  var F = null, F0 = null, dirty = false, saving = false, lastHash = '', wantHash = '', wantHref = '', shown = '', rackQ = '', shareFile = null, pendingRestore = null, pendingStamp = 0;
  var SHOP = GT.url('index.html');
  /* The words follow the device: a finger taps, a mouse clicks. */
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches), Tap = coarse ? 'Tap' : 'Click', tap = coarse ? 'tap' : 'click';

  var PATHS = {
    chev: '<path d="m9 6 6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    cam: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>', out: '<path d="M14 5h5v5M19 5l-8 8M11 6H5v13h13v-6"/>'
  };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PATHS[n] + '</svg>'; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isFinite(n) ? n : 0; }
  function cents(v) { return Math.round(num(v) * 100) / 100; }
  /* A money box takes a plain amount: 28, 28.5 or $28.50. Nothing else counts as a price. */
  function moneyOk(v) { return /^\$?\d{1,6}(\.\d{1,2})?$/.test(String(v == null ? '' : v).trim()); }
  /* A measurement starts with a number. "19", "19.5 in" and "14, stretches to 18" all do. */
  function measureOk(v) { return /^\.?\d/.test(String(v == null ? '' : v).trim()); }
  /* An address inside a mail link, safe whatever a restored file holds. */
  function mailAddr(e) { return encodeURIComponent(String(e == null ? '' : e).trim()).replace(/%40/g, '@'); }
  /* One cell of a spreadsheet file. Quotes are doubled, and a cell that starts like a formula gets a leading mark so no spreadsheet runs it. */
  function csvCell(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function size(bytes) { return bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0) + ' MB'; }
  function sum(a, fn) { return a.reduce(function (t, x) { return t + fn(x); }, 0); }
  function monthStart() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
  function find(id) { return ITEMS.filter(function (it) { return it.id === id; })[0] || null; }
  function metaLine(it) { return [it.sizeTag, GT.condLabel(it.condition)].filter(Boolean).join(' · '); }
  function soldFor(it) { return num(it.soldPrice != null ? it.soldPrice : it.price); }
  function back(href, label) { return '<a class="back" href="' + href + '">' + ic('back') + esc(label) + '</a>'; }
  function row(href, title, sub, end, img) {
    return '<a class="row" href="' + esc(href) + '">' + (img != null ? '<img src="' + esc(img) + '" alt="" width="48" height="60" loading="lazy" decoding="async">' : '') +
      '<span class="row__main"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (end || '') + ic('chev') + '</a>';
  }
  var STATUS = { live: 'On the rack', draft: 'Draft', sold: 'Sold', hidden: 'Hidden' };
  function orderState(o) { return o.status === 'new' ? (o.method === 'pickup' ? 'To hand over' : 'To pack') : o.status === 'shipped' ? 'Shipped' : o.status === 'done' ? 'Picked up' : o.status === 'returned' ? 'Returned' : 'Cancelled'; }

  function worn(grade) { return grade === 'good' || grade === 'well-loved'; }
  /* What a piece needs before it can go on the rack. This is the owner's own listing rule. */
  function missing(it) {
    var m = [], txt = function (v) { return String(v || '').trim(); };
    if (!(it.photos || []).length) m.push(['photos', 'Add at least one photo']);
    if (!txt(it.title)) m.push(['title', 'Give it a name']);
    if (!txt(it.sizeTag)) m.push(['sizeTag', 'Add the size on the tag']);
    if (!(it.measures || []).length) m.push(['measures', 'Add at least one real measurement']);
    if (!it.condition) m.push(['condition', 'Pick a condition grade']);
    /* "Good" and "Well loved" both mean wear a buyer can see, so the tag has to say what that wear is. */
    if (worn(it.condition) && !txt(it.flaws)) m.push(['flaws', 'Say what the wear is, since the grade is ' + GT.condLabel(it.condition)]);
    /* The cover is the whole piece, so the flaw close-up has to be a photo of its own. */
    if (txt(it.flaws) && !(it.photos || []).some(function (p, i) { return p.flaw && i > 0; })) m.push(['flawphoto', 'Add a close-up of the flaw and mark it as the flaw photo']);
    if (!txt(it.brand)) m.push(['brand', 'Add the brand, or type "No label"']);
    if (!txt(it.fabric)) m.push(['fabric', GT.fabricLabel(it.type) === 'Fabric' ? 'Add the fabric' : 'Say what it is made of']);
    if (!(Number(it.price) > 0)) m.push(['price', 'Set a price']);
    return m;
  }

  /* An order brought back from a backup can be missing parts. It is filled in here once, so no screen has to check and none goes blank. */
  function whole(o) {
    var b = o.buyer || {};
    return Object.assign({}, o, { buyer: { name: String(b.name || 'No name'), email: String(b.email || ''), phone: String(b.phone || '') }, items: Array.isArray(o.items) ? o.items : [] });
  }
  /* The piece being written on the Add screen, before it is saved even as a draft. Kept in this browser as it is typed. */
  function peek() {
    try { var d = JSON.parse(localStorage.getItem('gt-draft') || 'null'); return d && d.isNew && !find(d.id) && (String(d.title || '').trim() || (d.photos || []).length) ? d : null; } catch (e) { return null; }
  }
  function load() {
    return Promise.all([GT.shop.settings(), GT.shop.items(), GT.shop.orders(), GT.shop.messages(), GT.shop.subscribers()]).then(function (r) {
      S = r[0]; ITEMS = r[1]; ORDERS = r[2].map(whole); MSGS = r[3]; SUBS = r[4];
      var o = ORDERS.filter(function (x) { return x.status === 'new'; }).length, m = MSGS.filter(function (x) { return !x.read; }).length;
      var bo = $('[data-badge=orders]'), bm = $('[data-badge=more]');
      bo.textContent = o; bo.hidden = !o; bm.textContent = m; bm.hidden = !m;
      /* The count is read out with the tab's name, not as a loose number after it. */
      bo.parentNode.setAttribute('aria-label', o ? 'Orders, ' + o + ' waiting' : 'Orders');
      bm.parentNode.setAttribute('aria-label', m ? 'More, ' + plural(m, 'message', 'messages') + ' to answer' : 'More');
    });
  }

  /* ---------- routes ---------- */
  function parse() {
    var h = location.hash.replace(/^#\/?/, ''), parts = h.split('?'), seg = parts[0].split('/');
    var arg = seg.slice(1).join('/') || '';
    /* A mangled link is used as typed. Its screen then says the piece or the order is not there. */
    try { arg = decodeURIComponent(arg); } catch (e) { /* keep it as typed */ }
    return { name: seg[0] || 'today', arg: arg, q: new URLSearchParams(parts[1] || '') };
  }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  var TAB = { today: 'today', rack: 'rack', edit: 'rack', share: 'rack', add: 'add', orders: 'orders', order: 'orders' };
  function render(keepScroll) {
    var r = parse(), fn = SCREENS[r.name] || SCREENS.today, tab = TAB[r.name] || (SCREENS[r.name] ? 'more' : 'today');
    lastHash = location.hash;
    document.body.classList.toggle('is-form', r.name === 'add' || r.name === 'edit');
    $$('.tabs a').forEach(function (a) { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    return Promise.resolve(fn(r)).then(function (html) {
      view.innerHTML = html;
      var key = r.name + '/' + r.arg;
      if (key !== shown) GT.toast.clear(600);
      if (key !== shown && keepScroll !== true) { window.scrollTo(0, 0); var h = $('.h1', view); if (h && shown) h.focus({ preventScroll: true }); }
      shown = key;
      if (AFTER[r.name]) AFTER[r.name](r);
    });
  }
  /* Screens that are not redrawn when the data changes under them, so typing and status lines are not wiped. */
  var FORMS = { add: 1, edit: 1, settings: 1, share: 1, backup: 1, checklist: 1 };
  function refresh() {
    return load().then(function () {
      var at = parse();
      if (at.name === 'edit' && F && !F.isNew && !saving) { var cur = find(F.id); if (!cur || cur.updatedAt !== F.updatedAt) return moved(cur); }
      if (FORMS[at.name]) return;
      /* A tracking number being typed survives the redraw. */
      var t = $('#o-track'), keep = t ? { v: t.value, on: document.activeElement === t } : null;
      return render(true).then(function () { var n = $('#o-track'); if (keep && n) { n.value = keep.v; if (keep.on) n.focus({ preventScroll: true }); } });
    });
  }

  /* The piece on the Change screen was changed somewhere else: it sold in the shop, or another tab saved it.
     With nothing typed here the screen just catches up. Otherwise a note says so, and nothing is saved over the newer version. */
  function movedWords(cur) { return !cur ? 'This piece was deleted somewhere else.' : cur.status === 'sold' ? 'This piece just sold' + (cur.orderId ? ' in order ' + cur.orderId : '') + '.' : 'This piece was changed somewhere else.'; }
  function moved(cur) {
    if (!dirty) return render(true).then(function () { GT.toast(movedWords(cur) + ' This is how it stands now.'); });
    if ($('[data-moved]')) return;
    var note = document.createElement('div'); note.className = 'note note--bad'; note.setAttribute('data-moved', ''); note.setAttribute('role', 'alert'); note.style.marginTop = '12px';
    note.innerHTML = '<p><b>' + esc(movedWords(cur)) + '</b> What you changed on this screen is not saved, and it cannot be saved over the newer version.</p><p style="margin-top:10px"><button class="btn btn--sm" type="button" data-act="edit-reload">Show it as it is now</button></p>';
    var g = $('.formgrid', view); if (g) g.parentNode.insertBefore(note, g);
  }
  /* The newest change to anything worth keeping: her own pieces, orders, sign-ups and messages. */
  function lastWork() {
    var t = 0, up = function (v) { v = Number(v) || 0; if (v > t) t = v; };
    ITEMS.forEach(function (i) { if (!i.sample) up(i.updatedAt); });
    ORDERS.forEach(function (o) { up(o.createdAt); up(o.doneAt); up(o.cancelledAt); up(o.returnedAt); });
    SUBS.forEach(function (x) { up(x.createdAt); });
    MSGS.forEach(function (m) { up(m.createdAt); });
    return t;
  }
  function ownPieces() { return ITEMS.filter(function (i) { return !i.sample; }).length; }
  function notBackedUp() { return lastWork() > num(S.lastBackupAt); }
  /* The next drop, as the owner set it: whether its day has passed, and the day in words. */
  function dropInfo() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(S.dropDate || '')); if (!m) return { set: false, passed: false, say: '' };
    var d = new Date(+m[1], +m[2] - 1, +m[3]), t = new Date(); t.setHours(0, 0, 0, 0);
    return { set: true, passed: d < t, say: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) };
  }
  /* ---------- today ---------- */
  function today() {
    var newOrders = ORDERS.filter(function (o) { return o.status === 'new'; }), unread = MSGS.filter(function (m) { return !m.read; });
    var by = function (s) { return ITEMS.filter(function (i) { return i.status === s; }); };
    var live = by('live'), drafts = by('draft'), sold = by('sold'), ms = monthStart();
    var mSold = sold.filter(function (i) { return i.soldAt >= ms; }), sales = sum(mSold, soldFor), goal = num(S.goal);
    var mine = ITEMS.filter(function (i) { return !i.sample; }).length, smp = mSold.filter(function (i) { return i.sample; }).length;
    var soFar = plural(mSold.length, 'piece', 'pieces') + ' sold so far.' + (smp ? ' That includes ' + plural(smp, 'sample piece', 'sample pieces') + '.' : '');
    var todo = [], half = peek(), drop = dropInfo();
    if (newOrders.length) todo.push(row('#/orders', plural(newOrders.length, 'order', 'orders') + ' waiting on you', 'Pack it or hand it over, then mark it done'));
    if (half) todo.push(row('#/add', 'Finish the piece you started', (String(half.title || '').trim() ? half.title.trim() + ' · ' : '') + 'Kept for you under Add'));
    if (drop.passed) todo.push(row('#/settings', 'Set your next drop date', 'The last one was ' + drop.say + ', so the shop stopped showing it'));
    if (unread.length) todo.push(row('#/messages', plural(unread.length, 'message', 'messages') + ' to answer', 'From the Contact page'));
    if (drafts.length) todo.push(row('#/rack?f=draft', plural(drafts.length, 'draft', 'drafts') + ' to finish', 'Buyers cannot see these until you finish'));
    /* Practice mode keeps everything on one device, so a copy is the only safety net. */
    if (mine && notBackedUp()) todo.push(row('#/backup', 'Save a backup copy', S.lastBackupAt ? 'You changed things since your last backup on ' + GT.fmtDate(S.lastBackupAt) : plural(mine, 'piece of yours lives', 'pieces of yours live') + ' on this device only'));
    var left = checks().filter(function (c) { return !(S.done || {})[c[0]]; }).length;
    var date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    return '<h1 class="h1" tabindex="-1">Today</h1><p class="sub">' + esc(date) + '</p>' +
      '<div class="cols"><div><h2 class="h2">To do</h2>' + (todo.length ? '<div class="list">' + todo.join('') + '</div>' : '<div class="card"><h2>Nothing is waiting on you.</h2><p>New orders and messages show up here.</p></div>') +
      '<p class="today__add"><a class="btn btn--block" href="#/add">' + ic('plus') + 'Add a piece</a></p>' +
      '<h2 class="h2">This month</h2><div class="card"><p class="big">' + money(sales) + ' sold</p>' +
      (goal ? '<div class="meter" role="img" aria-label="' + Math.round(Math.min(1, sales / goal) * 100) + ' percent of the goal"><i style="width:' + Math.min(100, sales / goal * 100).toFixed(1) + '%"></i></div><p class="muted">Your goal for the month is ' + money(goal) + '. ' + soFar + '</p>' : '<p class="muted">' + soFar + ' Set a monthly goal in shop settings and a bar here shows how close you are.</p>') +
      '<p style="margin:8px 0 0 -7px"><a class="btn btn--plain" href="#/numbers?p=month">See all your numbers</a></p></div></div><div>' +
      '<h2 class="h2">Your rack</h2><div class="list">' +
      row('#/rack', plural(live.length, 'piece', 'pieces') + ' on the rack', 'Buyers can see and buy these') +
      (drafts.length ? row('#/rack?f=draft', plural(drafts.length, 'draft', 'drafts'), 'Only you can see these') : '') +
      row('#/rack?f=sold', plural(sold.length, 'piece', 'pieces') + ' sold', 'Kept here for your records') + '</div>' +
      (left ? '<h2 class="h2">Before you open</h2><div class="list">' + row('#/checklist', plural(left, 'thing', 'things') + ' to check', 'Placeholders that need your okay') + '</div>' : '') + '</div></div>';
  }

  /* ---------- rack ---------- */
  function rackRows(f) {
    var q = rackQ.trim().toLowerCase();
    var list = ITEMS.filter(function (i) { return i.status === f; }).filter(function (i) { return !q || [i.title, i.brand, i.sizeTag, GT.catLabel(i.category)].join(' ').toLowerCase().indexOf(q) >= 0; });
    var half = f === 'draft' && !q ? peek() : null;
    var first = half ? row('#/add', String(half.title || '').trim() || 'No name yet', 'The piece you started under Add', '<span class="row__end"><small class="is-hot">Not saved yet</small></span>', '') : '';
    if (!list.length && half) return '<div class="list">' + first + '</div>';
    if (!list.length) {
      if (q) return '<div class="empty"><h2>Nothing matches "' + esc(rackQ) + '".</h2><p>Try a shorter word.</p></div>';
      var words = { live: ['Nothing on the rack yet.', 'Add your first piece and it shows up here and in the shop.'], draft: ['No drafts.', 'A draft is a piece you started and have not put in the shop yet.'], sold: ['Nothing sold yet.', 'Sold pieces move here on their own.'], hidden: ['Nothing hidden.', 'Hide a piece to take it out of the shop without deleting it.'] }[f];
      return '<div class="empty"><h2>' + words[0] + '</h2><p>' + words[1] + '</p>' + (f === 'live' || f === 'draft' ? '<a class="btn" href="#/add">' + ic('plus') + 'Add a piece</a>' : '') + '</div>';
    }
    return '<div class="list">' + first + list.map(function (it) {
      var left = f === 'draft' ? missing(it).length : 0;
      var end = '<span class="row__end"><span class="price">' + money(f === 'sold' ? soldFor(it) : it.price) + '</span>' + (it.sample ? '<small>Sample</small>' : (f === 'draft' ? '<small class="is-hot">' + (left ? left + ' left to do' : 'Ready for the rack') + '</small>' : '')) + '</span>';
      return row('#/edit/' + encodeURIComponent(it.id), it.title || 'No name yet', f === 'sold' ? 'Sold ' + GT.fmtDate(it.soldAt || it.updatedAt) + (it.orderId ? ' · ' + it.orderId : it.soldVia ? ' · ' + it.soldVia : '') : metaLine(it) || 'No size yet', end, GT.cover(it).thumbUrl || '');
    }).join('') + '</div>';
  }
  function rack(r) {
    var f = STATUS[r.q.get('f')] ? r.q.get('f') : 'live';
    var n = function (s) { return ITEMS.filter(function (i) { return i.status === s; }).length + (s === 'draft' && peek() ? 1 : 0); };
    return '<h1 class="h1" tabindex="-1">Your rack</h1><p class="sub">Pick a piece to change it.</p>' +
      '<div class="rackbar"><nav class="seg" aria-label="Show">' + ['live', 'draft', 'sold', 'hidden'].map(function (s) { return '<a href="#/rack' + (s === 'live' ? '' : '?f=' + s) + '"' + (s === f ? ' aria-current="true"' : '') + '>' + (s === 'live' ? 'On the rack' : s === 'draft' ? 'Drafts' : STATUS[s]) + ' <small>' + n(s) + '</small></a>'; }).join('') + '</nav>' +
      '<div class="field rackbar__q"><label for="rack-q">Find a piece</label><input id="rack-q" type="search" placeholder="A name, a brand or a size" value="' + esc(rackQ) + '" data-rack-q="' + f + '" autocomplete="off"></div></div>' +
      (f === 'draft' && readyDrafts().length > 1 ? '<p class="rackall"><button class="btn btn--line btn--sm" type="button" data-act="rack-all">Put all ' + readyDrafts().length + ' finished drafts on the rack</button></p>' : '') +
      '<div data-rack-list>' + rackRows(f) + '</div>';
  }
  function readyDrafts() { return ITEMS.filter(function (i) { return i.status === 'draft' && !missing(i).length; }); }

  /* ---------- add or edit a piece ---------- */
  function newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function blank() { return { isNew: true, id: newId(), title: '', category: 'women', type: 'top', brand: '', fabric: '', sizeTag: '', measures: {}, condition: '', flaws: '', photos: [], price: '', compareAt: '', cost: '', notes: '', upcycled: false, pickupOnly: false, featured: false, status: 'draft', sample: false }; }
  function fromItem(it) {
    var m = {}; (it.measures || []).forEach(function (p) { m[p[0]] = p[1]; });
    return { isNew: false, id: it.id, title: it.title || '', category: it.category || 'women', type: it.type || 'top', typeTouched: true, brand: it.brand || '', fabric: it.fabric || '', sizeTag: it.sizeTag || '', measures: m,
      condition: it.condition || '', flaws: it.flaws || '', photos: (it.photos || []).map(function (p) { return Object.assign({}, p); }), price: it.price != null ? String(it.price) : '', compareAt: it.compareAt ? String(it.compareAt) : '', cost: it.cost != null ? String(it.cost) : '',
      notes: it.notes || '', upcycled: !!it.upcycled, pickupOnly: !!it.pickupOnly, featured: !!it.featured, status: it.status, sample: !!it.sample, createdAt: it.createdAt, updatedAt: it.updatedAt };
  }
  function altFor(p) { return (F.title.trim() || 'Piece') + (p.flaw ? ', close view of the flaw' : ''); }
  function toItem() {
    var f = F, t = GT.TYPES[f.type] || { fields: [] }, old = f.isNew ? {} : (find(f.id) || {});
    var labels = t.fields.concat(Object.keys(f.measures).filter(function (k) { return t.fields.indexOf(k) < 0; }));
    /* A bare number gets "in" after it. Anything that does not start with a number is not a measurement and is left off the tag. */
    var measures = labels.map(function (l) { var v = String(f.measures[l] || '').trim(); return [l, /^\d+(\.\d+)?$/.test(v) ? v + ' in' : v]; }).filter(function (m) { return measureOk(m[1]); });
    /* A price that is not a plain amount counts as no price, so the tag check asks for one. */
    var price = moneyOk(f.price) ? cents(f.price) : 0, was = moneyOk(f.compareAt) ? cents(f.compareAt) : 0;
    return Object.assign({}, old, {
      id: f.id, title: f.title.trim(), category: f.category, type: f.type, brand: f.brand.trim(), fabric: f.fabric.trim(), sizeTag: f.sizeTag.trim(), measures: measures, condition: f.condition, flaws: f.flaws.trim(),
      photos: f.photos.map(function (p) { return p.pid ? { pid: p.pid, flaw: !!p.flaw, alt: altFor(p) } : { src: p.src, thumb: p.thumb, flaw: !!p.flaw, alt: p.alt || altFor(p) }; }),
      price: price, compareAt: was > price ? was : null, cost: String(f.cost).trim() === '' ? null : cents(f.cost), notes: f.notes.trim(),
      upcycled: !!f.upcycled, pickupOnly: !!f.pickupOnly, featured: !!f.featured, status: f.status, sample: !!f.sample && f.photos.some(function (p) { return !p.pid; }), createdAt: f.createdAt || Date.now()
    });
  }
  /* A new piece is kept as you type, so a closed tab loses nothing.
     Once it is saved for real it stops being a draft here: a saved piece must never come back as "the piece you started earlier". */
  function owned(pid) { return ITEMS.some(function (it) { return (it.photos || []).some(function (p) { return p.pid === pid; }); }); }
  function saveDraft() {
    if (!F || !F.isNew || find(F.id)) return;
    try { localStorage.setItem('gt-draft', JSON.stringify(Object.assign({}, F, { photos: F.photos.map(function (p) { return { pid: p.pid, flaw: !!p.flaw }; }) }))); } catch (e) { /* storage full or off */ }
  }
  var draftTimer = 0;
  function touch() { if (F.isNew) { clearTimeout(draftTimer); draftTimer = setTimeout(function () { draftTimer = 0; saveDraft(); }, 350); } else dirty = true; drawCheck(); }
  function readDraft() {
    var d = null; try { d = JSON.parse(localStorage.getItem('gt-draft') || 'null'); } catch (e) { d = null; }
    if (!d || !d.isNew || find(d.id)) { try { localStorage.removeItem('gt-draft'); } catch (e) { /* ignore */ } return Promise.resolve(null); }
    return Promise.all((d.photos || []).map(function (p) { return GT.shop.photo(p.pid).then(function (rec) { return rec ? { pid: p.pid, flaw: !!p.flaw, url: URL.createObjectURL(rec.full), thumbUrl: URL.createObjectURL(rec.thumb) } : null; }); })).then(function (ph) {
      d.photos = ph.filter(Boolean); d.measures = d.measures || {}; return Object.assign(blank(), d);
    });
  }
  /* Photos that belong to a saved piece are never deleted from here. */
  function dropDraft(alsoPhotos) {
    var pids = alsoPhotos && F ? F.photos.filter(function (p) { return p.pid && !owned(p.pid); }).map(function (p) { return p.pid; }) : [];
    clearTimeout(draftTimer); draftTimer = 0;
    try { localStorage.removeItem('gt-draft'); } catch (e) { /* ignore */ }
    return Promise.all(pids.map(function (id) { return GT.shop.removePhoto(id); }));
  }
  /* Asks the browser to keep this site's data. Asked once, after the owner saves a piece of their own. */
  var askedKeep = false;
  function keepData() {
    if (askedKeep || !navigator.storage || !navigator.storage.persist) return;
    askedKeep = true;
    try { navigator.storage.persist().catch(function () { /* the browser said no */ }); } catch (e) { /* not offered here */ }
  }
  /* Whether the browser has promised to keep this site's data. true, false, or null when it will not say. */
  function keptHere() {
    if (GT.temporary) return Promise.resolve(false);
    try { return navigator.storage && navigator.storage.persisted ? navigator.storage.persisted().catch(function () { return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); }
  }
  function field(key, label, control, hint) { return '<div class="field" data-key="' + key + '"><label for="f-' + key + '">' + label + '</label>' + control + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>'; }
  function input(key, attrs) { return '<input id="f-' + key + '" name="' + key + '" value="' + esc(F[key]) + '" autocomplete="off" ' + (attrs || '') + '>'; }
  function photosHtml() {
    return F.photos.map(function (p, i) {
      /* Each button says what it will do. The cover cannot be the flaw photo, so it has no such button. */
      return '<div class="ph"><img src="' + esc(p.thumbUrl || p.url) + '" alt="Photo ' + (i + 1) + (i === 0 ? ', the cover' : p.flaw ? ', the flaw photo' : '') + '">' + (i === 0 ? '<span class="ph__tag">Cover</span>' : p.flaw ? '<span class="ph__tag ph__tag--flaw">Flaw photo</span>' : '') +
        '<div class="ph__btns">' + (i === 0 ? '<p class="ph__note">Buyers see this one first.</p>'
          : '<button type="button" data-act="photo-cover" data-i="' + i + '">Make cover</button><button type="button" data-act="photo-flaw" data-i="' + i + '">' + (p.flaw ? 'Unmark flaw' : 'Mark as flaw') + '</button>') +
        '<button type="button" class="is-plain" data-act="photo-remove" data-i="' + i + '">Remove<span class="vh"> photo ' + (i + 1) + '</span></button></div></div>';
    }).join('') + '<label class="ph__add">' + ic('cam') + '<span>Add photos</span><input class="vh" type="file" accept="image/*" multiple data-photos></label>';
  }
  function measuresHtml() {
    var t = GT.TYPES[F.type] || GT.TYPES.top, labels = t.fields.concat(Object.keys(F.measures).filter(function (k) { return t.fields.indexOf(k) < 0 && String(F.measures[k]).trim(); }));
    return '<div class="two">' + labels.map(function (l, i) { return '<div class="field"><label for="f-m' + i + '">' + esc(l) + '</label><input id="f-m' + i + '" data-m="' + esc(l) + '" value="' + esc(F.measures[l] || '') + '" placeholder="inches" inputmode="decimal" autocomplete="off"></div>'; }).join('') + '</div>';
  }
  function keepHtml() {
    var p = cents(F.price), c = String(F.cost).trim() === '' ? null : cents(F.cost), w = cents(F.compareAt);
    var s = !p ? 'Set a price to see what you keep.' : c == null ? 'Type what you paid to see what you keep.'
      : c > p ? 'You lose ' + money(c - p) + ' on this piece: you paid more than the price.'
      : 'You keep ' + money(p - c) + ' on this piece, before shipping and fees.';
    if (w > p && p) s += ' It will show in Sale, marked down from ' + money(w) + '.';
    return s;
  }
  /* The three money boxes take a plain number. A "Was" price only makes sense above the price. */
  function moneyErrs() {
    var form = $('[data-form=piece]'), bad = []; if (!form || !F) return bad;
    var ok = moneyOk, pv = String(F.price).trim(), wv = String(F.compareAt).trim(), cv = String(F.cost).trim();
    var chk = function (k, msg) { var el = form.elements[k]; if (el && !fieldErr(el, msg)) bad.push(el); };
    chk('price', pv === '' || ok(pv) ? '' : 'Type a number, like 28.');
    chk('compareAt', wv === '' ? '' : !ok(wv) ? 'Type a number, like 40, or leave it empty.' : ok(pv) && cents(wv) <= cents(pv) ? 'Type a price above ' + money(cents(pv)) + ', or leave it empty.' : '');
    chk('cost', cv === '' || ok(cv) ? '' : 'Type a number, like 6.');
    $$('[data-m]', form).forEach(function (el) { var v = el.value.trim(); if (!fieldErr(el, v === '' || measureOk(v) ? '' : 'Start with the number of inches, like 19.')) bad.push(el); });
    return bad;
  }
  /* What the line under the photos says, worked out from where the piece stands. */
  var photoSay = '';
  function photoHint() {
    var flaw = String(F.flaws || '').trim(), has = F.photos.some(function (p, i) { return p.flaw && i > 0; });
    if (!F.photos.length) return (coarse ? 'Hold the phone upright: shop photos are tall. ' : 'Tall photos fit the shop best. ') + 'The first photo is the cover.';
    if (flaw && !has) return 'You typed a flaw. Add a close-up of it, then ' + tap + ' "Mark as flaw" under it.';
    if (flaw) return 'The flaw photo is marked. Buyers see it with the words you typed.';
    return 'The first photo is the cover. If the piece has a flaw, add a close-up and ' + tap + ' "Mark as flaw" under it.';
  }
  function formHtml(note) {
    var f = F, st = f.status, old = f.isNew ? null : find(f.id);
    var opts = function (list, cur) { return list.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
    var types = Object.keys(GT.TYPES).map(function (k) { return [k, GT.TYPES[k].label]; });
    var sw = function (key, title, sub) { return '<label class="switch"><b>' + title + '</b><small>' + sub + '</small><input type="checkbox" name="' + key + '"' + (f[key] ? ' checked' : '') + '></label>'; };
    var manage = '';
    if (!f.isNew) {
      var lines = [];
      if (st === 'sold') lines.push('<p class="note"><b>Sold ' + esc(GT.fmtDate(old.soldAt || old.updatedAt)) + ' for ' + money(soldFor(old)) + '.</b> ' + (old.orderId ? 'It went in order ' + esc(old.orderId) + '. <a class="tapl" href="#/order/' + esc(old.orderId) + '">Open the order</a> to see it. An order that has not gone out yet can be cancelled there, and the piece goes back on the rack.' : 'Sold ' + esc(old.soldVia || 'outside the shop') + '.') + '</p>');
      if (st === 'live') lines.push('<div class="btns"><button class="btn btn--line btn--sm" type="button" data-act="toggle" data-for="soldbox">Mark as sold</button><button class="btn btn--line btn--sm" type="button" data-act="hide">Hide from the shop</button><a class="btn btn--line btn--sm" href="#/share/' + encodeURIComponent(f.id) + '">Make a share picture</a><a class="btn btn--line btn--sm" href="' + esc(GT.url('item.html?id=' + encodeURIComponent(f.id))) + '">See it in the shop</a></div>' +
        '<div id="soldbox" hidden><div class="two"><div class="field"><label for="sold-via">Where did it sell?</label><select id="sold-via"><option value="in person">In person</option><option value="at a pop-up">At a pop-up</option><option value="on Instagram">On Instagram</option><option value="on Poshmark">On Poshmark</option><option value="on Depop">On Depop</option><option value="somewhere else">Somewhere else</option></select></div>' +
        '<div class="field"><label for="sold-price">Sold for</label><input id="sold-price" inputmode="decimal" value="' + esc(f.price) + '"></div></div><p style="margin-top:12px"><button class="btn btn--block" type="button" data-act="sold">Mark as sold and take it off the rack</button></p></div>');
      if (st === 'sold' && !old.orderId) lines.push('<div class="btns"><button class="btn btn--line btn--sm" type="button" data-act="relist">Put it back on the rack</button></div>');
      /* A piece that went out in an order is part of that order's record, so it stays. */
      var held = st === 'sold' && old.orderId && ORDERS.some(function (o) { return o.id === old.orderId && o.status !== 'cancelled' && o.status !== 'returned'; });
      lines.push(held ? '<p class="hint" style="margin-top:12px">This piece is part of order ' + esc(old.orderId) + ', so it cannot be deleted. It stays here for your records and your numbers.</p>'
        : '<p style="margin-top:12px"><button class="btn btn--danger btn--sm" type="button" data-act="delete">Delete this piece</button></p>' + (st === 'sold' ? '<p class="hint" style="margin-top:6px">Deleting a sold piece also takes its sale out of your numbers.</p>' : ''));
      manage = '<section class="step manage"><h2>Other things you can do</h2>' + lines.join('') + '</section>';
    }
    var bar = st === 'draft' ? '<button class="btn btn--line" type="button" data-act="save" data-status="draft">Save draft</button><button class="btn" type="button" data-act="save" data-status="live" data-rack-btn>Put on the rack</button>'
      : st === 'hidden' ? '<button class="btn btn--line" type="button" data-act="save">Save, keep hidden</button><button class="btn" type="button" data-act="save" data-status="live" data-rack-btn>Put on the rack</button>'
      : '<button class="btn" type="button" data-act="save" style="grid-column:1/-1">Save changes</button>';
    return back('#/rack' + (st === 'live' || f.isNew ? '' : '?f=' + st), 'Back to your rack') +
      '<h1 class="h1" tabindex="-1">' + (f.isNew ? 'Add a piece' : 'Change this piece') + '</h1>' +
      '<p class="sub">' + (f.isNew ? 'Fill in the tag. Your work is kept as you go, so you can stop and come back.' : esc(STATUS[st]) + (f.sample ? ' · Sample piece with a stand-in photo' : '')) + '</p>' +
      (note || '') + '<div class="formgrid"><form data-form="piece" novalidate>' +
      '<section class="step" data-key="photos flawphoto"><h2><i>1</i>Photos</h2><div class="photos" data-photo-grid>' + photosHtml() + '</div><p class="hint" style="margin-top:10px" data-photo-status role="status">' + esc(photoHint()) + '</p></section>' +
      '<section class="step"><h2><i>2</i>What is it?</h2>' + field('title', 'Name', input('title', 'maxlength="70" placeholder="70s floral day dress"'), 'Short and plain: the era, color or print, and what it is.') +
      '<div class="two">' + field('category', 'Category', '<select id="f-category" name="category">' + opts(GT.CATS, f.category) + '</select>') + field('type', 'Kind of piece', '<select id="f-type" name="type">' + opts(types, f.type) + '</select>') + '</div></section>' +
      '<section class="step"><h2><i>3</i>Size</h2>' + field('sizeTag', 'Size on the tag', input('sizeTag', 'maxlength="24" placeholder="M, 8, One size"'), 'Type what the tag says. No tag? Type "No tag".') +
      '<div data-key="measures"><p class="label" style="margin-top:16px">Real measurements</p><p class="hint">Lay it flat and measure in inches. Fill in what fits the piece. <a class="tapl" href="' + esc(GT.url('size-guide.html')) + '" target="_blank" rel="noopener">How to measure</a></p><div data-measures>' + measuresHtml() + '</div></div></section>' +
      '<section class="step" data-key="condition"><h2><i>4</i>Condition</h2><div class="radio" role="radiogroup" aria-label="Condition grade">' + GT.COND.map(function (c) { return '<label><input type="radio" name="condition" value="' + c[0] + '"' + (f.condition === c[0] ? ' checked' : '') + '><b>' + esc(c[1]) + '</b><small>' + esc(c[2]) + '</small></label>'; }).join('') + '</div>' +
      field('flaws', 'Any flaws? <span class="opt">(leave empty if none)</span>', '<textarea id="f-flaws" name="flaws" rows="2" placeholder="Faint mark near the hem">' + esc(f.flaws) + '</textarea>', 'Say what it is and where. Then add a photo of it in step 1.') + '</section>' +
      '<section class="step"><h2><i>5</i>Brand and what it is made of</h2>' + field('brand', 'Brand', input('brand', 'maxlength="50" placeholder="Levi\'s, or No label"')) + '<div class="field" data-key="fabric"><label for="f-fabric" data-fabric-label>' + GT.fabricLabel(f.type) + '</label>' + input('fabric', 'maxlength="60"') + '<p class="hint" data-fabric-hint>' + fabricHint(f.type) + '</p></div></section>' +
      '<section class="step"><h2><i>6</i>Price</h2><div class="two">' + field('price', 'Price', input('price', 'inputmode="decimal" placeholder="28"')) + field('compareAt', 'Was <span class="opt">(optional)</span>', input('compareAt', 'inputmode="decimal"')) + '</div><p class="hint" style="margin-top:6px">Fill in "Was" only when you mark a piece down. It then shows in Sale.</p>' +
      field('cost', 'What you paid <span class="opt">(only you see this)</span>', input('cost', 'inputmode="decimal" placeholder="6"')) + '<p class="keep" data-keep>' + esc(keepHtml()) + '</p></section>' +
      '<section class="step"><h2><i>7</i>A few more things</h2>' + field('notes', 'A line or two about it <span class="opt">(optional)</span>', '<textarea id="f-notes" name="notes" rows="3" placeholder="Light, floaty and made for warm days.">' + esc(f.notes) + '</textarea>') +
      '<div style="margin-top:10px">' + sw('upcycled', 'Upcycled piece', 'You reworked it: dyed, cropped, patched or remade.') + sw('pickupOnly', 'Pickup only', 'For plants and anything that should not be shipped.') + sw('featured', 'Show it at the top of the home page', 'One piece at a time. If none is picked, your newest piece goes there.') + '</div></section>' +
      '<section class="step tagcheck"><h2>Tag check</h2><p data-check-count></p><div class="misslist" data-misslist></div></section>' +
      manage + '<div class="actionbar"><p class="actionbar__next" data-next hidden></p><div class="btns">' + bar + '</div></div></form>' +
      '<aside class="pv" aria-hidden="true"><p class="h2">The tag buyers will read</p><div class="pvtag" data-preview></div><p class="pv__cap">It fills in as you type.</p></aside></div>';
  }
  /* On a computer the tag fills in beside the form, the way buyers will read it. Phones have no room for it and do not show it. */
  function drawPreview() {
    var el = $('[data-preview]'); if (!el || !F) return;
    var it = toItem(), blank = '<i class="pv__blank"></i>';
    var row = function (label, html) { return '<div><dt>' + esc(label) + '</dt><dd>' + (html || blank) + '</dd></div>'; };
    var cond = GT.COND.filter(function (c) { return c[0] === it.condition; })[0];
    el.innerHTML = '<svg viewBox="0 0 40 64" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M20 62C7 45 3 26 11 12c4-7 14-7 18 0 8 14 4 33-9 50Z"/></svg>' +
      '<div class="pvtag__body"><p class="pvtag__title' + (it.title ? '' : ' is-empty') + '">' + esc(it.title || 'Name of the piece') + '</p><dl>' +
      row('Size on tag', esc(it.sizeTag)) +
      row('Measured', it.measures.map(function (m) { return esc(m[0]) + ' ' + esc(m[1]); }).join('<br>')) +
      row('Condition', cond ? esc(cond[1]) : '') +
      (it.flaws ? row('Flaws', esc(it.flaws)) : '') +
      row('Brand', esc(it.brand)) + row(GT.fabricLabel(it.type), esc(it.fabric)) +
      '</dl><div class="pvtag__foot"><span class="price">' + (it.price > 0 ? money(it.price) : '$') + (it.compareAt ? ' <s>' + money(it.compareAt) + '</s>' : '') + '</span><span class="one">1 of 1</span></div></div>';
  }
  function fabricHint(type) { return GT.fabricLabel(type) === 'Fabric' ? 'It is on the small tag sewn inside. Not there? Type your best guess, like "Feels like cotton".' : 'What it is made of: leather, canvas, ceramic, glass, a live plant.'; }
  /* The tag check sits at the end of the form. The main button carries the count, so the bar under the thumb stays one row tall. */
  function drawCheck() {
    var el = $('[data-check-count]'); if (!el || !F) return;
    var it = toItem(), miss = missing(it), btn = $('[data-rack-btn]'), st = $('[data-photo-status]'), say = photoSay || photoHint();
    el.textContent = miss.length ? plural(miss.length, 'thing', 'things') + ' left to do:' : 'Everything is filled in.' + (F.status === 'draft' || F.status === 'hidden' ? ' Ready for the rack.' : '');
    if (st && st.textContent !== say) st.textContent = say;
    el.closest('.step').classList.toggle('is-done', !miss.length);
    $('[data-misslist]').innerHTML = miss.map(function (m) { return '<button type="button" data-act="jump" data-key="' + m[0] + '">' + esc(m[1]) + ic('chev') + '</button>'; }).join('');
    if (btn) btn.textContent = 'Put on the rack';
    /* The line above the buttons says how much is left and what comes next, before anything is pressed. */
    var nx = $('[data-next]'), on = miss.length && F.status !== 'sold';
    if (nx) { nx.hidden = !on; if (on) nx.innerHTML = '<b>' + plural(miss.length, 'thing', 'things') + ' left.</b> Next: ' + esc(miss[0][1]) + '.'; }
    /* A worn grade asks for the wear in words, so the box under it stops saying "leave empty". */
    var fl = $('label[for=f-flaws]'), fh = $('[data-key=flaws] .hint'), w = worn(it.condition) ? '1' : '';
    if (fl && fl.dataset.worn !== w) {
      fl.dataset.worn = w;
      fl.innerHTML = w ? 'What wear can a buyer see?' : 'Any flaws? <span class="opt">(leave empty if none)</span>';
      if (fh) fh.textContent = w ? 'This grade means wear that shows, so say what it is and where. Then add a close-up of it in step 1.' : 'Say what it is and where. Then add a photo of it in step 1.';
    }
    /* A box that was flagged clears as soon as its own item is done. */
    $$('.is-miss', view).forEach(function (e) { var keys = (e.dataset.key || '').split(' '); if (!miss.some(function (m) { return keys.indexOf(m[0]) >= 0; })) e.classList.remove('is-miss'); });
    drawPreview();
  }
  function showMissing(miss) {
    drawCheck();
    miss.forEach(function (m) { var e = $('[data-key~="' + m[0] + '"]', view); if (e) e.classList.add('is-miss'); });
    GT.toast(plural(miss.length, 'thing', 'things') + ' left before it can go on the rack. Next: ' + miss[0][1] + '.');
    jump(miss[0][0]);
  }
  function jump(key) {
    var e = $('[data-key~="' + key + '"]', view); if (!e) return;
    e.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    /* The photo step has no box to type in, so the "Add photos" tile takes the focus. */
    var c = $('input:not([type=file]),select,textarea', e) || $('[data-photos]', e); if (c) c.focus({ preventScroll: true });
  }
  function editScreen(r) {
    dirty = false; photoSay = '';
    if (r.name === 'edit') {
      var it = find(r.arg);
      if (!it) return back('#/rack', 'Back to your rack') + '<div class="empty"><h2>That piece is gone.</h2><p>It may have been deleted.</p><a class="btn" href="#/rack">Open your rack</a></div>';
      F = fromItem(it); F0 = fromItem(it); return formHtml();
    }
    return readDraft().then(function (d) {
      F = d || blank(); F0 = null;
      return formHtml(d && (d.title || d.photos.length) ? '<div class="note" style="margin-top:12px"><p><b>This is the piece you started earlier.</b> It was kept for you.</p><p style="margin-top:10px"><button class="btn btn--danger btn--sm" type="button" data-act="draft-reset">Start a new one instead</button></p></div>' : '');
    });
  }
  function saveForm(status, extra) {
    if (saving) return Promise.resolve(false);
    var bad = moneyErrs();
    if (bad.length) { GT.toast(plural(bad.length, 'box needs', 'boxes need') + ' a fix before this can save.'); bad[0].scrollIntoView({ block: 'center' }); bad[0].focus({ preventScroll: true }); return Promise.resolve(false); }
    var it = toItem();
    if (status) it.status = status;
    if (extra) Object.assign(it, extra);
    if (it.status === 'live') { var miss = missing(it); if (miss.length) { showMissing(miss); return Promise.resolve(false); } }
    if (it.status !== 'sold') { delete it.soldAt; delete it.soldVia; delete it.soldPrice; delete it.orderId; }
    var gone = (F0 ? F0.photos : []).filter(function (p) { return p.pid && !it.photos.some(function (q) { return q.pid === p.pid; }); }).map(function (p) { return p.pid; });
    var stars = it.featured ? ITEMS.filter(function (x) { return x.featured && x.id !== it.id; }) : [];
    var wasNew = F.isNew, was = F0 ? F0.status : null;
    var say = it.status === 'live' ? (wasNew || was !== 'live' ? 'It is on the rack. Buyers can see it now.' : 'Saved. The shop is updated.')
      : it.status === 'draft' ? 'Draft saved. Finish it any time.'
      : it.status === 'sold' ? (was === 'sold' ? 'Saved.' : 'Marked as sold. It is off the rack.')
      : was === 'hidden' ? 'Saved. It is still hidden.' : 'Hidden. Buyers cannot see it. It is in your rack under Hidden.';
    if (GT.temporary) say += ' This window forgets it when it closes.';
    saving = true;
    /* A piece already in the shop is saved only if nobody changed it since this screen opened. It may have sold in the meantime. */
    var put = wasNew ? GT.shop.saveItem(it).then(function (c) { return { ok: true, item: c }; }) : GT.shop.updateItem(it, F.updatedAt);
    return put.then(function (r) {
      if (!r.ok) {
        dirty = false;
        return load().then(function () { saving = false; return render(true); }).then(function () {
          window.scrollTo(0, 0);
          GT.toast(movedWords(r.current) + ' Your change was not saved.' + (r.current ? ' This is how it stands now.' : ''));
          return false;
        });
      }
      return Promise.all(stars.map(function (x) { return GT.shop.saveItem(Object.assign({}, x, { featured: false })); }))
        .then(function () { return Promise.all(gone.map(function (id) { return GT.shop.removePhoto(id); })); })
        .then(function () {
          /* It is a saved piece now, so it stops being the draft. Without this the piece came back as "the piece you started earlier". */
          if (wasNew) { F.isNew = false; dropDraft(false); }
          if (!it.sample) keepData();
          return load();
        })
        .then(function () { dirty = false; saving = false; GT.toast(say); go('#/rack' + (it.status === 'live' ? '' : '?f=' + it.status)); return true; });
    }).catch(function (err) { saving = false; console.error(err); GT.toast('That did not save. Try again.'); return false; });
  }
  /* ---------- photos: shrink on the phone before saving ---------- */
  function viaImg(file) { return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('That file is not a photo.')); }; im.src = u; }); }
  function decode(file) { return window.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); }) : viaImg(file); }
  function draw(img, max) { var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; }
  function toBlob(c, q) { return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res(b); else rej(new Error('Could not save that photo.')); }, 'image/jpeg', q); }); }
  function addPhotos(files) {
    var list = Array.prototype.slice.call(files || []), status = $('[data-photo-status]'), notPhoto = 0, noSave = 0, room = 8 - F.photos.length;
    if (!list.length) return;
    if (list.length > room) { list = list.slice(0, Math.max(0, room)); GT.toast('A piece can have up to 8 photos.'); if (!list.length) return; }
    var before = F.photos.length, wantFlaw = before > 0 && String(F.flaws || '').trim() && !F.photos.some(function (p, i) { return p.flaw && i > 0; });
    photoSay = 'Adding ' + plural(list.length, 'photo', 'photos') + '. One moment.'; status.textContent = photoSay;
    return list.reduce(function (p, file) {
      return p.then(function () { return decode(file); }).then(function (img) { return Promise.all([toBlob(draw(img, 1600), 0.85), toBlob(draw(img, 640), 0.8)]); }).then(function (b) {
        var id = 'ph' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        return GT.shop.savePhoto({ id: id, full: b[0], thumb: b[1] }).then(function () { F.photos.push({ pid: id, flaw: false, url: URL.createObjectURL(b[0]), thumbUrl: URL.createObjectURL(b[1]) }); }, function (err) { console.error(err); noSave++; });
      }, function () { notPhoto++; });
    }, Promise.resolve()).then(function () {
      /* One photo added right after a flaw was typed is almost always the close-up, so it is marked, and the line says so. */
      var auto = wantFlaw && F.photos.length - before === 1;
      if (auto) F.photos[F.photos.length - 1].flaw = true;
      photoSay = noSave ? plural(noSave, 'photo', 'photos') + ' could not be saved on this device. It may be out of space. Remove something and try again.'
        : notPhoto ? plural(notPhoto, 'file was', 'files were') + ' not a photo this ' + (coarse ? 'phone' : 'computer') + ' could read, so ' + (notPhoto === 1 ? 'it was' : 'they were') + ' skipped.'
        : auto ? 'Added and marked as the flaw photo, because you typed a flaw. Not the flaw? ' + Tap + ' "Unmark flaw" under it.' : '';
      drawPhotos(); touch();
    });
  }
  function drawType() { $('[data-measures]').innerHTML = measuresHtml(); $('[data-fabric-label]').textContent = GT.fabricLabel(F.type); $('[data-fabric-hint]').textContent = fabricHint(F.type); }
  function drawPhotos() { var g = $('[data-photo-grid]'); if (g) g.innerHTML = photosHtml(); }

  /* ---------- orders ---------- */
  function orders(r) {
    var f = r.q.get('f') === 'done' ? 'done' : 'todo', todo = ORDERS.filter(function (o) { return o.status === 'new'; }), done = ORDERS.filter(function (o) { return o.status !== 'new'; });
    var list = f === 'done' ? done : todo;
    return '<h1 class="h1" tabindex="-1">Orders</h1><p class="sub">Each order is one buyer. Pack it or hand it over, then mark it done.</p>' +
      '<nav class="seg" aria-label="Show"><a href="#/orders"' + (f === 'todo' ? ' aria-current="true"' : '') + '>To do <small>' + todo.length + '</small></a><a href="#/orders?f=done"' + (f === 'done' ? ' aria-current="true"' : '') + '>Done <small>' + done.length + '</small></a></nav>' +
      '<div class="wide">' + (list.length ? '<div class="list list--cols">' + list.map(function (o) {
        var it0 = find((o.items[0] || {}).id);
        return row('#/order/' + encodeURIComponent(o.id), o.buyer.name, o.id + ' · ' + plural(o.items.length, 'piece', 'pieces') + ' · ' + (o.method === 'pickup' ? 'Pickup' : 'Ship') + ' · ' + GT.fmtDate(o.createdAt), '<span class="row__end"><span class="price">' + money(o.total) + '</span><small' + (o.status === 'new' ? ' class="is-hot"' : '') + '>' + orderState(o) + '</small></span>', it0 ? GT.cover(it0).thumbUrl || '' : '');
      }).join('') + '</div>' : f === 'todo' ? '<div class="empty"><h2>No orders waiting.</h2><p>When someone buys a piece, the order lands here. Want to see how it works? Buy one of your own pieces in the shop.</p><a class="btn btn--line" href="' + esc(SHOP) + '">Open my shop</a></div>' : '<div class="empty"><h2>No finished orders yet.</h2><p>Orders move here after you mark them shipped or picked up.</p></div>') + '</div>';
  }
  function order(r) {
    var o = ORDERS.filter(function (x) { return x.id === r.arg; })[0];
    if (!o) return back('#/orders', 'Back to orders') + '<div class="empty"><h2>That order is not here.</h2><a class="btn" href="#/orders">Open orders</a></div>';
    var a = o.address, addr = a ? [o.buyer.name, a.street + (a.apt ? ', ' + a.apt : ''), a.city + ', ' + a.state + ' ' + a.zip].join('\n') : '';
    var first = o.buyer.name.split(' ')[0], tel = (o.buyer.phone || '').replace(/[^\d+]/g, ''), isNew = o.status === 'new', when = esc(GT.fmtDate(o.returnedAt || o.cancelledAt || o.doneAt || o.createdAt));
    /* The shop sends nothing on its own yet, so every message to a buyer starts here, already written for where the order stands. */
    var words = 'Hi ' + first + ', ' + (isNew && o.method === 'pickup' ? 'thank you for your order ' + o.id + '. When is a good time for you to pick it up?'
      : isNew ? 'thank you for your order ' + o.id + '. I am packing it now and will send your tracking number when it ships.'
      : o.status === 'shipped' ? 'your order ' + o.id + ' is on its way.' + (o.tracking ? ' Your tracking number is ' + o.tracking + '.' : '')
      : o.status === 'done' ? 'thank you for picking up your order ' + o.id + '.'
      : o.status === 'returned' ? 'your return for order ' + o.id + ' came in.'
      : 'your order ' + o.id + ' was cancelled.') + ' GreenTings';
    var mail = 'mailto:' + mailAddr(o.buyer.email) + '?subject=' + encodeURIComponent('Your GreenTings order ' + o.id) + '&body=' + encodeURIComponent(words);
    var say = function (what) { return '<p class="hint" style="margin-top:10px">The shop does not message buyers on its own yet. ' + what + '</p>'; };
    var acts = '';
    if (isNew && o.method === 'ship') acts = '<div class="field"><label for="o-track">Tracking number <span class="opt">(optional)</span></label><input id="o-track" autocomplete="off" inputmode="text" value="' + esc(o.tracking || '') + '"></div><p style="margin-top:12px"><button class="btn btn--block" type="button" data-act="order-ship" data-id="' + esc(o.id) + '">Mark as shipped</button></p>' +
      say('After you mark it shipped, ' + tap + ' Email or Text above to send ' + esc(first) + ' the tracking number. The message is written for you.');
    else if (isNew) acts = '<p><button class="btn btn--block" type="button" data-act="order-done" data-id="' + esc(o.id) + '">Mark as picked up</button></p>' + say(Tap + ' Text or Email above to set a time and place with ' + esc(first) + '. The message is started for you.');
    else if (o.status === 'shipped' || o.status === 'done') acts = '<p class="note"><b>' + orderState(o) + ' ' + when + '.</b>' + (o.tracking ? ' Tracking: <span class="track">' + esc(o.tracking) + '</span>' : '') + '</p>' +
      (o.status === 'shipped' ? say(Tap + ' Email or Text above to tell ' + esc(first) + ' it is on the way. The message is written for you' + (o.tracking ? ', tracking number included.' : '.')) : '') +
      '<div class="btns" style="margin-top:12px"><button class="btn btn--line btn--sm" type="button" data-act="order-undo" data-id="' + esc(o.id) + '">Move it back to To do</button><button class="btn btn--line btn--sm" type="button" data-act="order-return" data-id="' + esc(o.id) + '">The buyer sent it back</button></div>' +
      '<p class="hint" style="margin-top:10px">This order went out, so it cannot be cancelled from here. Marked done by mistake? Move it back to To do first. Its tracking number is kept.</p>';
    else if (o.status === 'returned') acts = '<p class="note"><b>Returned ' + when + '.</b>' + (o.restored ? ' ' + plural(o.restored, 'piece is', 'pieces are') + ' in your rack under Hidden. Check ' + (o.restored === 1 ? 'it' : 'them') + ' over, then put ' + (o.restored === 1 ? 'it' : 'them') + ' back on the rack.' : '') + '</p>';
    else acts = '<p class="note"><b>Cancelled ' + when + '.</b>' + (o.restored ? ' ' + plural(o.restored, 'piece', 'pieces') + ' went back on the rack.' : '') + '</p>';
    return back('#/orders' + (isNew ? '' : '?f=done'), 'Back to orders') + '<h1 class="h1" tabindex="-1">Order ' + esc(o.id) + '</h1><p class="sub">' + esc(GT.fmtDateTime(o.createdAt)) + ' · ' + orderState(o) + (o.practice ? ' · Practice order' : '') + '</p>' +
      '<div class="cols"><div><h2 class="h2">What they bought</h2><div class="list">' + o.items.map(function (l) {
        var it = find(l.id), end = '<span class="row__end"><span class="price">' + money(l.price) + '</span></span>';
        return it ? row('#/edit/' + encodeURIComponent(l.id), l.title, l.sizeTag, end, GT.cover(it).thumbUrl || '') : '<div class="row"><span class="row__main"><b>' + esc(l.title) + '</b><small>No longer in your rack</small></span>' + end + '</div>';
      }).join('') + '</div>' +
      '<div class="card" style="margin-top:12px"><dl class="kv"><div><dt>Pieces</dt><dd>' + money(o.subtotal) + '</dd></div><div><dt>' + (o.method === 'pickup' ? 'Pickup in Mesquite' : 'Shipping') + '</dt><dd>' + (o.shipping ? money(o.shipping) : 'Free') + '</dd></div><div><dt><b>Total</b></dt><dd><b>' + money(o.total) + '</b></dd></div></dl></div>' +
      '</div><div><h2 class="h2">' + (o.method === 'pickup' ? 'Who is picking up' : 'Where it goes') + '</h2><div class="card"><p style="white-space:pre-line">' + esc(a ? addr : o.buyer.name) + '</p>' +
      '<div class="btns" style="margin-top:12px">' + (a ? '<button class="btn btn--line btn--sm" type="button" data-act="copy" data-copy="' + esc(addr) + '">Copy the address</button>' : '') +
      (o.buyer.email ? '<a class="btn btn--line btn--sm" href="' + esc(mail) + '">Email ' + esc(first) + '</a>' : '') + (tel ? '<a class="btn btn--line btn--sm" href="' + esc('sms:' + tel + '?&body=' + encodeURIComponent(words)) + '">Text ' + esc(first) + '</a>' : '') + '</div>' +
      '<p class="hint" style="margin-top:10px">' + esc(o.buyer.email) + (o.buyer.phone ? ' · ' + esc(o.buyer.phone) : '') + '</p></div>' +
      (o.note ? '<h2 class="h2">Their note</h2><div class="card"><p class="msg" style="margin:0">' + esc(o.note) + '</p></div>' : '') +
      '<h2 class="h2">Next step</h2><div class="card">' + acts + '</div>' +
      (isNew ? '<p style="margin-top:16px"><button class="btn btn--danger btn--sm" type="button" data-act="order-cancel" data-id="' + esc(o.id) + '">Cancel this order</button></p><p class="hint" style="margin-top:6px">Cancelling puts the pieces back on the rack. Only an order that has not gone out can be cancelled.</p>' : '') + '</div></div>';
  }
  /* ---------- more ---------- */
  /* The list is built from what the shop says right now, so it never quotes a number the owner already changed. */
  function checks() {
    var flat = num(S.shipFlat), over = num(S.shipFreeOver);
    var ship = (flat ? money(flat) + ' flat' + (over ? ', free over ' + money(over) : '') : 'shipping is free') + ', and orders go out within ' + plural(num(S.shipDays) || 3, 'business day', 'business days');
    return [
      ['samples', 'Swap the sample pieces for your own', 'The pieces in the shop right now are samples with stand-in photos. When your own pieces are in, clear the samples in More, under Practice tools.'],
      ['shipping', 'Set your shipping', 'The shop says ' + ship + '. Those numbers started as placeholders, so make them yours.', '#/settings', 'Open shop settings'],
      ['returns', 'Set your return rule', 'The shop says: no exchanges, and ' + plural(num(S.returnDays) || 7, 'day', 'days') + ' to send a piece back for a full refund if it is not what the listing said. Change the days in shop settings. The shop does not say yet who pays the postage back, how soon you refund, or what shape a piece must come back in. Add that in shop settings, under Returns. If the rule itself should read differently, tell whoever set up your shop.', '#/settings', 'Open shop settings'],
      ['pickup', 'Decide on local pickup', (S.pickup ? 'Pickup in Mesquite is turned on, and plants are pickup only.' : 'Pickup in Mesquite is turned off, so pieces marked pickup only cannot be bought.') + ' You can change that, and the note buyers see, in shop settings.', '#/settings', 'Open shop settings'],
      ['contact', 'Add your shop email, Instagram and Threads', 'They show on the Contact page and at the bottom of every page. Until you add them, the Instagram and Threads links say "link coming soon".', '#/settings', 'Open shop settings'],
      ['story', 'Put your story in your own words', 'The About page starts with your mission. Under "How we source" it says the founder curates the rack and lists what is on it. Those words are a stand-in. How you find your pieces is yours to say, so write that part in shop settings.', '#/settings', 'Open shop settings'],
      ['logo', 'Look at the small logo at the top of the shop', 'To fit a phone, the top of each page shows your plant and cup beside the name, without "Resell Shop" and the tagline. Your whole logo is at the bottom of every page. If you want it shown another way, tell whoever set up your shop.', SHOP, 'Open the shop'],
      ['grades', 'Read the five condition grades', 'New with tags, Like new, Very good, Good and Well loved. If you would word one differently, tell whoever set up your shop.', GT.url('condition-guide.html'), 'Read the condition guide'],
      ['sizes', 'Read the size guide', 'It tells buyers how each measurement is taken. Check that it matches how you measure.', GT.url('size-guide.html'), 'Read the size guide'],
      ['photos', 'Send a photo for the About page', 'The photo of the clothing rail on the home page and the About page is a stand-in.'],
      ['name', 'Confirm how the name is spelled', 'Your logo says GreenTings as one word, so the shop does too. If you would rather have two words, Green Tings, say so before the shop opens.'],
      ['tagline', 'Pick how the tagline is written', 'The shop writes it the way your logo does: "Created with the earth in mind." If you want capitals, as in "Created with The Earth in Mind", tell whoever set up your shop.'],
      ['drop', 'Set the date of your first drop', 'Put the date of your next drop in shop settings and buyers see it beside every sign-up box. The shop itself never promises a schedule.', '#/settings', 'Open shop settings'],
      ['live', 'Go live', 'Real card payments and your own sign-in are set up in your accounts before the shop opens to buyers.']
    ];
  }
  function more() {
    var unread = MSGS.filter(function (m) { return !m.read; }).length, left = checks().filter(function (c) { return !(S.done || {})[c[0]]; }).length, samples = ITEMS.filter(function (i) { return i.sample; }).length;
    var own = ownPieces(), risk = own && notBackedUp();
    return '<h1 class="h1" tabindex="-1">More</h1><div class="cols"><div><h2 class="h2">Your shop</h2><div class="list">' +
      row('#/settings', 'Shop settings', 'Shipping, pickup, returns, your story') + row('#/messages', 'Messages', unread ? plural(unread, 'message', 'messages') + ' to answer' : 'From the Contact page') +
      row('#/list', 'Email list', plural(SUBS.length, 'person', 'people') + ' signed up') + row('#/numbers', 'Your numbers', 'Sales, what you keep, how fast pieces sell') + '</div>' +
      '<h2 class="h2">Getting ready</h2><div class="list">' + row('#/checklist', 'Before you open', left ? plural(left, 'thing', 'things') + ' to check' : 'All checked') + row('#/help', 'How this works', 'Plain answers, no tech talk') + row('#/backup', 'Save a copy', 'Keep a backup file, or bring one back') + '</div>' +
      '</div><div><h2 class="h2">Practice tools</h2><div class="card"><h2>Clear the sample pieces</h2><p>Takes out the ' + plural(samples, 'sample piece', 'sample pieces') + ' and any practice orders for them. Everything you added stays.</p><p style="margin-top:12px"><button class="btn btn--danger btn--sm" type="button" data-act="clear-samples"' + (samples ? '' : ' disabled') + '>Clear the samples</button></p></div>' +
      '<div class="card"><h2>Start practice over</h2><p>Wipes everything on this device, your own pieces included, and brings the samples back.</p>' +
      (risk ? '<p class="note note--bad" style="margin-top:10px">' + plural(own, 'piece of yours is', 'pieces of yours are') + ' on this device, and ' + (S.lastBackupAt ? 'you changed things since your last backup on ' + esc(GT.fmtDate(S.lastBackupAt)) : 'you have no backup yet') + '. Starting over cannot be undone. <a class="tapl" href="#/backup">Save a backup first</a></p>' : '') +
      '<p style="margin-top:12px"><button class="btn btn--danger btn--sm" type="button" data-act="reset">Start over</button></p></div></div></div>';
  }
  function settings() {
    dirty = false;
    var f = function (key, label, attrs, hint) { return '<div class="field"><label for="s-' + key + '">' + label + '</label><input id="s-' + key + '" name="' + key + '" value="' + esc(S[key] == null ? '' : S[key]) + '" autocomplete="off" ' + (attrs || '') + '>' + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>'; };
    var ta = function (key, label, hint) { return '<div class="field"><label for="s-' + key + '">' + label + '</label><textarea id="s-' + key + '" name="' + key + '" rows="4">' + esc(S[key] || '') + '</textarea>' + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>'; };
    var only = ITEMS.filter(function (i) { return i.status === 'live' && i.pickupOnly; }).length;
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">Shop settings</h1><p class="sub">Change something, ' + tap + ' Save, and the shop updates.</p><form data-form="settings" novalidate>' +
      '<section class="step"><h2>The green bar at the top</h2>' + f('announce', 'What it says', 'maxlength="70"', 'One short line. Good for a sale or a thank you. Leave it empty and the bar shows your next drop date, or hides when there is none.') + '</section>' +
      '<section class="step"><h2>Your next drop</h2>' + f('dropDate', 'The day new pieces go on the rack <span class="opt">(optional)</span>', 'type="date"', 'Buyers see it beside every sign-up box. Once the day has passed the shop stops showing it, and Today reminds you to set the next one.') +
      /* An empty date box shows pale numbers in Safari that read like a date. This line says in words what is really set. */
      '<p class="dropsay" id="drop-say" data-drop-say role="status">' + esc(dropSay(S.dropDate)) + '</p><p data-drop-clear' + (S.dropDate ? '' : ' hidden') + '><button class="btn btn--plain" type="button" data-act="drop-clear">Clear the date</button></p></section>' +
      '<section class="step"><h2>Shipping</h2><div class="two">' + f('shipFlat', 'Shipping price', 'inputmode="decimal"', 'What every order pays. Type 0 to ship free.') + f('shipFreeOver', 'Free shipping over', 'inputmode="decimal"', 'Orders over this ship free. Type 0 to turn that off.') + '</div>' + f('shipDays', 'Business days to ship', 'inputmode="numeric" maxlength="2"') + '</section>' +
      '<section class="step"><h2>Local pickup</h2><label class="switch"><b>Offer pickup in Mesquite</b><small>Buyers can pick this at checkout. It is free.</small><input type="checkbox" name="pickup"' + (S.pickup ? ' checked' : '') + '></label>' +
      '<p class="note note--bad" data-pickup-warn data-n="' + only + '"' + (S.pickup || !only ? ' hidden' : '') + '>' + plural(only, 'piece on the rack is', 'pieces on the rack are') + ' pickup only. With pickup off, buyers cannot buy ' + (only === 1 ? 'it' : 'them') + '.</p>' +
      f('pickupNote', 'What buyers are told', 'maxlength="140"') + '</section>' +
      '<section class="step"><h2>Returns</h2>' + f('returnDays', 'Days a buyer has to send a piece back', 'inputmode="numeric" maxlength="2"', 'Only when a piece is not what the listing said.') +
      ta('returnNote', 'Anything else buyers should know about returns <span class="opt">(optional)</span>', 'Who pays the postage back, how soon you refund, what shape the piece must come back in. Shows on the Shipping &amp; Returns page. Empty means the page says nothing about these.') + '</section>' +
      '<section class="step"><h2>How buyers reach you</h2>' + f('email', 'Shop email', 'type="email" inputmode="email" placeholder="hello@example.com" autocapitalize="none"') + '<div class="two">' + f('instagram', 'Instagram name', 'placeholder="yourshop" autocapitalize="none" spellcheck="false"') + f('threads', 'Threads name', 'placeholder="yourshop" autocapitalize="none" spellcheck="false"') + '</div><p class="hint" style="margin-top:8px">Just the name. Pasting the link to your page works too.</p></section>' +
      '<section class="step"><h2>Your story</h2>' + ta('story', 'About GreenTings', 'Shows on the home page and the About page.') + ta('sourcing', 'How pieces are found', 'Shows on the About page under "How we source". Leave it empty and that part of the page is hidden.') + '</section>' +
      '<section class="step"><h2>Your goal</h2>' + f('goal', 'Sales goal for the month', 'inputmode="decimal"', 'Only you see this. It fills the bar on Today.') + '</section>' +
      '<div class="actionbar"><div class="btns" style="grid-template-columns:1fr"><button class="btn" type="button" data-act="settings-save">Save settings</button></div></div></form>';
  }
  function dropSay(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m) return 'No date is set.';
    var d = new Date(+m[1], +m[2] - 1, +m[3]), t = new Date(); t.setHours(0, 0, 0, 0);
    var day = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
    return d < t ? 'Set for ' + day + ', which has passed. Buyers do not see it.' : 'Set for ' + day + '.';
  }
  /* Shows what is wrong right under the box it belongs to, and ties the two together for screen readers. */
  function fieldErr(input, msg) {
    var f = input.closest('.field'), e = $('.err', f);
    if (!e && msg) { e = document.createElement('p'); e.className = 'err'; e.id = input.id + '-err'; input.insertAdjacentElement('afterend', e); }
    f.classList.toggle('is-bad', !!msg);
    if (e) { e.textContent = msg || ''; e.hidden = !msg; }
    if (msg) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', e.id); } else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    return !msg;
  }
  /* "@name", "name" and a pasted profile link all come out as the bare name. The shop uses the same rule. */
  function handleOf(v) { return String(v || '').trim().replace(/^https?:\/\/[^/]+\//, '').replace(/[?#].*$/, '').replace(/^@/, '').replace(/\/+$/, ''); }
  function messages() {
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">Messages</h1><p class="sub">What buyers send from the Contact page.</p><div style="margin-top:16px">' +
      (MSGS.length ? MSGS.map(function (m) {
        return '<div class="card"><h2>' + esc(m.name) + (m.read ? '' : ' <span class="flag">Needs a reply</span>') + '</h2><p>' + esc(GT.fmtDateTime(m.createdAt)) + (m.order ? ' · About order ' + esc(m.order) : '') + '</p><p class="msg">' + esc(m.message) + '</p>' +
          '<div class="btns"><a class="btn btn--sm" href="mailto:' + esc(mailAddr(m.email)) + '?subject=' + encodeURIComponent('Your message to GreenTings') + '">Reply by email</a><button class="btn btn--line btn--sm" type="button" data-act="msg-read" data-id="' + esc(m.id) + '">' + (m.read ? 'Mark as not answered' : 'Mark as answered') + '</button></div><p class="hint" style="margin-top:8px">' + esc(m.email) + '</p></div>';
      }).join('') : '<div class="empty"><h2>No messages yet.</h2><p>When a buyer writes from the Contact page, it lands here.</p></div>') + '</div>';
  }
  function list() {
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">Email list</h1><p class="sub">People who asked to hear about new pieces.</p>' +
      (SUBS.length ? '<div class="btns" style="margin:16px 0 12px"><button class="btn btn--sm" type="button" data-act="subs-csv">Download the list</button><button class="btn btn--line btn--sm" type="button" data-act="copy" data-copy="' + esc(SUBS.map(function (s) { return s.email; }).join(', ')) + '">Copy all the emails</button></div><div class="list">' + SUBS.map(function (s) { return '<div class="row"><span class="row__main"><b>' + esc(s.email) + '</b><small>Joined ' + esc(GT.fmtDate(s.createdAt)) + '</small></span></div>'; }).join('') + '</div>' +
        '<p class="hint" style="margin-top:10px">The download is a spreadsheet file you can open in Excel or Google Sheets, or load into an email service.</p>'
        : '<div class="empty" style="margin-top:16px"><h2>Nobody yet.</h2><p>The sign-up box is at the bottom of your home page.</p></div>');
  }
  /* Every number on this screen is for one stretch of time, named at the top. It opens on the last 7 days. */
  function numbers(r) {
    var p = { month: 'month', all: 'all' }[r.q.get('p')] || 'week', since = p === 'week' ? Date.now() - 7 * GT.day : p === 'month' ? monthStart() : 0;
    var name = { week: 'Last 7 days', month: 'This month', all: 'All time' }[p], inIt = { week: 'in the last 7 days', month: 'this month', all: 'since you started' }[p], from = { week: 'from the last 7 days', month: 'from this month', all: 'so far' }[p];
    var live = ITEMS.filter(GT.isLive), sold = ITEMS.filter(function (i) { return i.status === 'sold' && (i.soldAt || 0) >= since; });
    var withCost = sold.filter(function (i) { return i.cost != null; }), kept = sum(withCost, function (i) { return soldFor(i) - num(i.cost); }), took = sum(withCost, soldFor);
    var listed = live.length + sold.length, days = sold.length ? sum(sold, function (i) { return Math.max(0, (i.soldAt - (i.listedAt || i.createdAt)) / GT.day); }) / sold.length : 0;
    var good = ORDERS.filter(function (o) { return o.status !== 'cancelled'; }), per = {}, here = {};
    good.forEach(function (o) { var e = o.buyer.email || o.id; per[e] = (per[e] || 0) + 1; if (o.createdAt >= since) here[e] = 1; });
    var buyers = Object.keys(here).length, repeat = Object.keys(here).filter(function (e) { return per[e] > 1; }).length;
    var went = good.filter(function (o) { return o.status !== 'new' && o.createdAt >= since; }), back2 = went.filter(function (o) { return o.status === 'returned'; }).length, out = went.length;
    var pct = took > 0 ? Math.round(kept / took * 100) : null, smp = sold.filter(function (i) { return i.sample; }).length, joined = SUBS.filter(function (x) { return x.createdAt >= since; }).length;
    /* A number that does not exist yet is said quietly, so the real ones stand out. */
    var stat = function (big, title, sub) { return '<div class="num"><div><h2>' + title + '</h2><p>' + sub + '</p></div><p class="big' + (big === 'None yet' ? ' is-none' : '') + '">' + big + '</p></div>'; };
    var tab = function (k, label) { return '<a href="#/numbers' + (k === 'week' ? '' : '?p=' + k) + '"' + (k === p ? ' aria-current="true"' : '') + '>' + label + '</a>'; };
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">Your numbers</h1><p class="sub">The few numbers worth watching, in plain words. Look once a week.</p>' +
      '<nav class="seg seg--3" aria-label="Show numbers for">' + tab('week', 'Last 7 days') + tab('month', 'This month') + tab('all', 'All time') + '</nav>' +
      '<h2 class="h2" style="margin-top:18px">' + name + '</h2><div class="cols cols--even"><div class="list">' +
      stat(money(sum(sold, soldFor)), 'Sold', plural(sold.length, 'piece', 'pieces') + ' sold ' + inIt + '.' + (p === 'month' && num(S.goal) ? ' Your goal for the month is ' + money(S.goal) + '.' : '')) +
      stat(money(kept), 'Kept', 'What those pieces sold for, minus what you paid for them. Shipping and fees are not taken off.' + (withCost.length < sold.length ? ' ' + plural(sold.length - withCost.length, 'sold piece has', 'sold pieces have') + ' no cost typed in, so ' + (sold.length - withCost.length === 1 ? 'it is' : 'they are') + ' left out.' : '')) +
      stat(pct == null ? 'None yet' : pct + '%', 'Margin', pct == null ? 'Out of every dollar a piece sells for, how much you keep after what you paid for it.' : pct < 0 ? 'You paid more for these pieces than they sold for.' : 'Out of every dollar these pieces sold for, you kept ' + pct + ' cents after what you paid for them.') +
      stat(listed ? Math.round(sold.length / listed * 100) + '%' : 'None yet', 'Sell-through', 'Out of the pieces that were up for sale, how many sold ' + inIt + ': ' + sold.length + ' of ' + listed + '.') + '</div><div class="list">' +
      stat(sold.length ? (days < 1 ? 'Under a day' : Math.round(days) + (Math.round(days) === 1 ? ' day' : ' days')) : 'None yet', 'Time to sell', 'From the day a piece went on the rack to the day it sold, on average, for pieces sold ' + inIt + '.') +
      stat(out ? Math.round(back2 / out * 100) + '%' : 'None yet', 'Return rate', 'Out of the orders ' + from + ' that went out, how many came back: ' + back2 + ' of ' + out + '.') +
      stat(buyers ? Math.round(repeat / buyers * 100) + '%' : 'None yet', 'Repeat buyers', 'Out of the buyers ' + from + ', how many have bought more than once: ' + repeat + ' of ' + buyers + '.') +
      stat(String(p === 'all' ? SUBS.length : joined), p === 'all' ? 'On the email list' : 'Joined the email list', p === 'all' ? 'People who asked to hear about new pieces.' : 'New sign-ups ' + inIt + ', out of ' + plural(SUBS.length, 'person', 'people') + ' on the list.') + '</div></div>' +
      (smp ? '<p class="hint" style="margin-top:12px">' + plural(smp, 'sold piece here is a sample', 'sold pieces here are samples') + ', so these numbers include practice sales. They leave when you clear the samples.</p>' : '');
  }
  function checklist() {
    var done = S.done || {};
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">Before you open</h1><p class="sub">The shop is filled with placeholders so you can see it working. Check each one off when it is right.</p><div class="card" style="margin-top:16px">' +
      /* The link sits under the label, not in it: inside the label a near miss ticked the box. */
      checks().map(function (c) { return '<div class="check"><label><input type="checkbox" data-check="' + c[0] + '"' + (done[c[0]] ? ' checked' : '') + '><b>' + esc(c[1]) + '</b><small>' + esc(c[2]) + '</small></label>' + (c[3] ? '<a class="check__go" href="' + esc(c[3]) + '">' + esc(c[4]) + '</a>' : '') + '</div>'; }).join('') + '</div>';
  }
  function help() {
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">How this works</h1><div class="help">' +
      '<h2>What is practice mode?</h2><p>Right now the shop lives only on this phone or computer. Nothing is on the internet, nobody else can see it, and no money moves. It is here so you can try everything without breaking anything.</p><p>Pieces you add on this device do not show up on another device yet. That changes when the shop goes live.</p>' +
      '<p>One thing to know: Safari can clear what a site has saved when you have not opened it for about a week. So open the seller side now and then, and after you add pieces you care about, save a copy: ' + tap + ' More, then "Save a copy". Today reminds you whenever something changed since your last one.</p>' +
      '<h2>Getting back here</h2><p>The link "Seller side" is at the very bottom of every shop page. Quicker: save this page as a bookmark in your browser and open it from there.</p><p>Use the same phone or computer, and the same browser, every time. In practice mode your pieces live only there.</p>' +
      '<h2>Adding a piece</h2><p>' + Tap + ' Add in the menu. Take the photos, fill in the tag, set the price. ' + Tap + ' "Put on the rack" and it is in the shop. Not finished? ' + Tap + ' "Save draft" and come back later.</p>' +
      '<h2>The four places a piece can be</h2><dl><div><dt>On the rack</dt><dd>In the shop. Buyers can see it and buy it.</dd></div><div><dt>Draft</dt><dd>Started but not finished. Only you can see it.</dd></div><div><dt>Hidden</dt><dd>Finished, but taken out of the shop for now.</dd></div><div><dt>Sold</dt><dd>Bought. It leaves the shop on its own and stays here for your records.</dd></div></dl>' +
      '<h2>The tag check</h2><p>Every listing needs the same things: the size on the tag, real measurements, a condition grade, a flaw photo if there is a flaw, the brand, the fabric and the price. The line above the buttons says how many are left and names the next one, and the tag check at the end of the form lists them all. A piece cannot go on the rack until every one is there.</p><p>A piece graded Good or Well loved has wear a buyer can see, so it also needs that wear in words and a close-up of it.</p>' +
      '<h2>Getting ready for a drop</h2><p>Finish each piece and ' + tap + ' "Save draft" in place of "Put on the rack". Finished drafts wait in your rack under Drafts, marked "Ready for the rack". On drop day, open Drafts and ' + tap + ' "Put all finished drafts on the rack".</p>' +
      '<h2>When someone buys</h2><p>The order shows up under Orders and on Today. The piece leaves the rack right away, so nobody else can buy it. Pack it or hand it over, then ' + tap + ' "Mark as shipped" or "Mark as picked up".</p>' +
      '<p>The shop does not message buyers on its own yet. Open the order and ' + tap + ' Email or Text: the message is already written, tracking number included.</p>' +
      '<p>An order can be cancelled until it goes out. Cancelling puts its pieces back on the rack.</p>' +
      '<h2>A buyer sent a piece back?</h2><p>Open the order and ' + tap + ' "The buyer sent it back". The pieces wait in your rack under Hidden until you have checked them over. No money moves in practice mode, so there is no refund to send yet.</p>' +
      '<h2>Sold it somewhere else?</h2><p>Open the piece and ' + tap + ' "Mark as sold". Pick where it sold. It comes off the rack and still counts in your numbers.</p>' +
      '<h2>A few words you will see</h2><dl><div><dt>Cover</dt><dd>The first photo. It is the one buyers see in the shop grid.</dd></div><div><dt>Flaw photo</dt><dd>A close-up of anything that is not perfect, so the buyer sees it before they buy. It is a photo of its own, never the cover.</dd></div><div><dt>Drop</dt><dd>The day a new batch of pieces goes on the rack.</dd></div><div><dt>Sell-through</dt><dd>Out of every piece you listed, how many sold.</dd></div><div><dt>Margin</dt><dd>Out of every dollar a piece sold for, how much you kept after what you paid for it.</dd></div><div><dt>Return rate</dt><dd>Out of the orders that went out, how many a buyer sent back.</dd></div><div><dt>Upcycled</dt><dd>A thrifted piece you reworked into something new.</dd></div></dl></div>';
  }
  function lastCopy() {
    if (!S.lastBackupAt) return 'You have not saved a backup yet.';
    return 'Your last backup is from ' + GT.fmtDateTime(S.lastBackupAt) + '.' + (notBackedUp() ? ' You changed things since then, so they are not in it.' : ' Nothing has changed since.');
  }
  function holds() { return plural(ITEMS.length, 'piece', 'pieces') + ', ' + plural(ORDERS.length, 'order', 'orders'); }
  function backupScreen() {
    pendingRestore = null; pendingStamp = 0;
    var half = peek();
    return back('#/more', 'Back to More') + '<h1 class="h1" tabindex="-1">Save a copy</h1><p class="sub">In practice mode everything lives on this one device. A backup is one file that holds all of it, photos included.</p>' +
      '<div class="card" style="margin-top:16px"><h2>Download a backup</h2><p>Keep the file somewhere other than this browser: the Files app on your phone, or a folder on your computer.</p>' +
      (half ? '<p class="note" style="margin-top:10px">The piece you started under Add is not saved yet, so it would not be in the file. Save it as a draft first.</p>' : '') +
      '<p style="margin-top:12px"><button class="btn btn--sm" type="button" data-act="backup">Download the backup file</button></p>' +
      '<p class="hint" data-backup-status role="status" style="margin-top:8px"></p>' +
      '<div class="btns" data-backup-ask hidden style="margin-top:10px"><button class="btn btn--sm" type="button" data-act="backup-yes">Yes, I have the file</button><button class="btn btn--line btn--sm" type="button" data-act="backup-no">No, it did not save</button></div>' +
      '<p class="hint" data-last-copy style="margin-top:8px">' + esc(lastCopy()) + '</p><p class="hint" data-kept style="margin-top:6px" hidden></p></div>' +
      '<div class="card"><h2>Bring a backup back</h2><p>This replaces everything on this device with what is in the file. You see what is in the file before anything changes.</p><p style="margin-top:12px"><label class="btn btn--line btn--sm">Choose a backup file<input class="vh" type="file" accept="application/json,.json" data-restore></label></p><p class="hint" data-restore-status role="status" style="margin-top:8px"></p>' +
      '<p style="margin-top:10px"><button class="btn btn--danger btn--sm" type="button" data-act="restore-go" data-restore-go hidden>Replace everything with this file</button></p></div>';
  }
  /* ---------- share picture ---------- */
  function loadImg(src) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('Could not load a picture.')); }; im.src = src; }); }
  function wrapText(x, text, maxW, maxLines) {
    var words = [], lines = [], cur = '';
    /* A word too long for the tag on its own is cut to fit, so nothing runs off the edge. */
    String(text).split(/\s+/).forEach(function (w) {
      while (w && x.measureText(w).width > maxW) { var k = w.length - 1; while (k > 1 && x.measureText(w.slice(0, k)).width > maxW) k--; words.push(w.slice(0, k)); w = w.slice(k); }
      if (w) words.push(w);
    });
    words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); var last = lines[maxLines - 1]; while (x.measureText(last + '…').width > maxW && last.length) last = last.slice(0, -1); lines[maxLines - 1] = last + '…'; }
    return lines;
  }
  function drawShare(it) {
    var W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H;
    var fonts = document.fonts && document.fonts.load ? Promise.all(['700 80px Philosopher', '600 44px "Work Sans"', '400 30px "Courier Prime"', '700 30px "Courier Prime"'].map(function (f) { return document.fonts.load(f); })) : Promise.resolve();
    return Promise.all([loadImg(GT.cover(it).url), loadImg(GT.url('assets/img/lockup-green-s.webp')), fonts]).then(function (r) {
      var ph = r[0], logo = r[1], px = 60, py = 60, pw = 960, phh = 1000, rad = 16;
      x.fillStyle = '#f9f0e1'; x.fillRect(0, 0, W, H);
      x.save(); x.beginPath(); x.moveTo(px + rad, py); x.arcTo(px + pw, py, px + pw, py + phh, rad); x.arcTo(px + pw, py + phh, px, py + phh, rad); x.arcTo(px, py + phh, px, py, rad); x.arcTo(px, py, px + pw, py, rad); x.closePath(); x.clip();
      var k = Math.max(pw / ph.naturalWidth, phh / ph.naturalHeight), dw = ph.naturalWidth * k, dh = ph.naturalHeight * k;
      x.drawImage(ph, px + (pw - dw) / 2, py + (phh - dh) / 2, dw, dh); x.restore();
      var lh = 236, lw = lh * logo.naturalWidth / logo.naturalHeight; x.drawImage(logo, W - 70 - lw, H - 40 - lh, lw, lh);
      /* The tag is laid out from the name: a second line of name makes the tag one line taller, and it grows upward. */
      x.font = '600 44px "Work Sans", sans-serif';
      var tw = 600, n = 30, lines = wrapText(x, it.title, tw - 80, 2), grow = (lines.length - 1) * 54, th = 372 + grow;
      x.save(); x.translate(96, 892 - grow); x.rotate(-4 * Math.PI / 180);
      x.shadowColor = 'rgba(18,61,32,.28)'; x.shadowBlur = 30; x.shadowOffsetY = 14;
      x.beginPath(); x.moveTo(n, 0); x.lineTo(tw - n, 0); x.lineTo(tw, n); x.lineTo(tw, th); x.lineTo(0, th); x.lineTo(0, n); x.closePath();
      x.moveTo(tw / 2 + 11, 28); x.arc(tw / 2, 28, 11, 0, Math.PI * 2, true);
      x.fillStyle = '#dcc79d'; x.fill('evenodd'); x.shadowColor = 'transparent';
      x.textBaseline = 'alphabetic'; x.fillStyle = '#1f6032'; x.font = '700 26px "Courier Prime", monospace'; x.fillText(it.sample ? 'SAMPLE' : 'JUST IN', 40, 92);
      x.fillStyle = '#1c2a1f'; x.font = '600 44px "Work Sans", sans-serif';
      lines.forEach(function (l, i) { x.fillText(l, 40, 150 + i * 54); });
      /* Size and condition on one line. When they do not fit, the size alone, since that is what a buyer checks first. */
      x.font = '400 30px "Courier Prime", monospace'; var meta = metaLine(it); if (x.measureText(meta).width > tw - 80 && it.sizeTag) meta = it.sizeTag;
      x.fillText(wrapText(x, meta, tw - 80, 1)[0] || '', 40, 198 + grow);
      x.fillStyle = 'rgba(28,42,31,.35)'; x.fillRect(40, th - 112, tw - 80, 2);
      x.fillStyle = '#123d20'; x.font = '700 80px Philosopher, serif'; x.fillText(money(it.price), 40, th - 34);
      x.fillStyle = '#9b2f1b'; x.font = '700 30px "Courier Prime", monospace'; x.textAlign = 'right'; x.fillText('1 of 1', tw - 40, th - 40);
      x.restore();
      return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res(b); else rej(new Error('Could not make the picture.')); }, 'image/jpeg', 0.92); });
    });
  }
  function share(r) {
    var it = find(r.arg);
    if (!it) return back('#/rack', 'Back to your rack') + '<div class="empty"><h2>That piece is gone.</h2><a class="btn" href="#/rack">Open your rack</a></div>';
    var cap = 'Just in: ' + it.title + '. ' + [it.sizeTag ? 'Size ' + it.sizeTag : '', GT.condLabel(it.condition).toLowerCase() + ' condition', money(it.price)].filter(Boolean).join(', ') + '. One of one, so when it is gone, it is gone.' + (GT.practice ? ' Message me to claim it.' : '');
    return back('#/edit/' + encodeURIComponent(it.id), 'Back to the piece') + '<h1 class="h1" tabindex="-1">Share picture</h1><p class="sub">A ready-made picture for Instagram or Threads, with the tag on it.</p>' +
      (it.sample ? '<p class="note" style="margin-top:12px">This is a sample piece with a stand-in photo, so this picture is for practice. Post your own pieces.</p>'
        : GT.practice ? '<p class="note" style="margin-top:12px">The shop is not on the internet yet, so nobody can open it or buy from a link. Until it is, the words below ask buyers to message you, and you mark the piece as sold yourself.</p>' : '') +
      '<div class="card" style="margin-top:16px"><p data-share-status class="muted">Making the picture.</p><img class="sharecard" data-share-img alt="Share picture for ' + esc(it.title) + '" hidden>' +
      '<div class="btns" style="margin-top:14px"><button class="btn btn--sm" type="button" data-act="share-send" hidden>Share it</button><a class="btn btn--line btn--sm" data-share-save download="greentings-' + esc(it.id) + '.jpg" hidden>Save the picture</a></div></div>' +
      '<div class="card"><div class="field"><label for="share-cap">Words to go with it</label><textarea id="share-cap" rows="4">' + esc(cap) + '</textarea></div><p style="margin-top:12px"><button class="btn btn--line btn--sm" type="button" data-act="copy-cap">Copy the words</button></p></div>';
  }
  var AFTER = {
    add: drawCheck, edit: drawCheck,
    backup: function () {
      keptHere().then(function (yes) {
        var el = $('[data-kept]'); if (!el || yes == null) return;
        el.textContent = GT.temporary ? 'This window is not saving anything, so a backup made here is the only copy there will be.'
          : yes ? 'This browser has agreed to keep your shop data. A backup is still your safety net if the phone is lost or reset.'
          : 'This browser has not promised to keep your shop data. Safari can clear it after about a week without a visit, so a backup is your safety net.';
        el.hidden = false;
      });
    },
    share: function (r) {
      var it = find(r.arg), img = $('[data-share-img]'), st = $('[data-share-status]'); if (!it || !img) return;
      shareFile = null;
      drawShare(it).then(function (blob) {
        var url = URL.createObjectURL(blob); img.src = url; img.hidden = false; st.hidden = true;
        var save = $('[data-share-save]'); save.href = url; save.hidden = false;
        try { shareFile = new File([blob], 'greentings-' + it.id + '.jpg', { type: 'image/jpeg' }); } catch (e) { shareFile = null; }
        if (shareFile && navigator.canShare && navigator.canShare({ files: [shareFile] })) $('[data-act=share-send]').hidden = false;
      }).catch(function () { st.textContent = 'The picture could not be made. The piece needs a photo first.'; });
    }
  };
  var SCREENS = { today: today, rack: rack, add: editScreen, edit: editScreen, orders: orders, order: order, more: more, settings: settings, messages: messages, list: list, numbers: numbers, checklist: checklist, help: help, backup: backupScreen, share: share };

  /* ---------- backup ---------- */
  function blobToData(b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { rej(fr.error); }; fr.readAsDataURL(b); }); }
  function dataToBlob(d) { var m = /^data:([^;]+);base64,(.*)$/.exec(d || ''); if (!m) return null; var bin = atob(m[2]), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: m[1] }); }
  function download(name, blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 120000); }
  /* Builds the backup file a photo at a time, so a rack full of photos never has to sit in memory as one giant piece of text. */
  function makeBackup() {
    var names = ['items', 'orders', 'subs', 'msgs', 'kv'], at = Date.now();
    return Promise.all(names.map(function (n) { return GT.db.all(n); })).then(function (all) {
      /* Only photos a saved piece uses go in the file. */
      var ids = []; all[0].forEach(function (it) { GT.photosOf(it).forEach(function (p) { if (p && p.pid && ids.indexOf(p.pid) < 0) ids.push(p.pid); }); });
      var parts = ['{"app":"greentings","version":1,"madeAt":' + JSON.stringify(new Date(at).toISOString())], count = 0;
      names.forEach(function (n, i) { parts.push(',' + JSON.stringify(n) + ':' + JSON.stringify(all[i])); });
      parts.push(',"photos":[');
      return ids.reduce(function (chain, id) {
        return chain.then(function () { return GT.shop.photo(id); }).then(function (ph) {
          if (!ph) return;
          return Promise.all([blobToData(ph.full), blobToData(ph.thumb)]).then(function (d) { parts.push(new Blob([(count++ ? ',' : '') + JSON.stringify({ id: ph.id, full: d[0], thumb: d[1] })])); });
        });
      }, Promise.resolve()).then(function () {
        parts.push(']}');
        var blob = new Blob(parts, { type: 'application/json' }), name = 'greentings-backup-' + new Date(at).toISOString().slice(0, 10) + '.json';
        download(name, blob);
        return { at: at, name: name, bytes: blob.size, pieces: all[0].length, photos: count };
      });
    });
  }
  var STORES = ['items', 'orders', 'subs', 'msgs', 'kv'];
  /* Step one: read and check the whole file. Nothing on the device changes here. */
  function readBackup(file) {
    var st = $('[data-restore-status]'), btn = $('[data-restore-go]');
    pendingRestore = null; btn.hidden = true; st.textContent = 'Reading the file.';
    return file.text().then(function (t) {
      var d; try { d = JSON.parse(t); } catch (e) { throw new Error('not ours'); }
      if (!d || d.app !== 'greentings' || !Array.isArray(d.items) || !Array.isArray(d.kv)) throw new Error('not ours');
      if (!STORES.every(function (n) { return d[n] == null || Array.isArray(d[n]); }) || !(d.photos == null || Array.isArray(d.photos))) throw new Error('not ours');
      if (!d.items.every(function (i) { return i && typeof i.id === 'string'; })) throw new Error('damaged');
      /* Anything that would not open is left out here, and counted, so the screens never meet half a record. */
      var out = 0, keepIf = function (n, okay) { var a = d[n] || [], b = a.filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x) && okay(x); }); out += a.length - b.length; d[n] = b; };
      var textOrNone = function (v) { return v == null || typeof v === 'string'; }, listOrNone = function (v) { return v == null || Array.isArray(v); }, amount = function (v) { return v == null || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && isFinite(parseFloat(v))); };
      keepIf('items', function (i) {
        return i.id && STATUS[i.status] && listOrNone(i.photos) && (i.photos || []).every(function (ph) { return ph && typeof ph === 'object' && (typeof ph.pid === 'string' || typeof ph.src === 'string'); }) &&
          listOrNone(i.measures) && (i.measures || []).every(function (m) { return Array.isArray(m) && m.length === 2 && typeof m[0] === 'string' && typeof m[1] === 'string'; }) &&
          ['title', 'category', 'type', 'brand', 'fabric', 'sizeTag', 'condition', 'flaws', 'notes'].every(function (k) { return textOrNone(i[k]); }) && amount(i.price) && amount(i.compareAt) && amount(i.cost);
      });
      keepIf('orders', function (o) { return typeof o.id === 'string' && Array.isArray(o.items) && o.buyer && typeof o.buyer === 'object' && typeof o.buyer.name === 'string'; });
      keepIf('subs', function (s) { return typeof s.id === 'string' && typeof s.email === 'string'; });
      keepIf('msgs', function (m) { return typeof m.id === 'string'; });
      keepIf('kv', function (k) { return typeof k.k === 'string' && (k.k !== 'settings' || (k.v && typeof k.v === 'object' && !Array.isArray(k.v))) && (k.k !== 'orderSeq' || (typeof k.v === 'number' && isFinite(k.v))); });
      /* A setting of the wrong kind (a word where a number goes) is dropped, so the shop falls back to its starting value for it. */
      d.kv.forEach(function (k) {
        if (k.k !== 'settings') return;
        var base = (window.GT_SEED || {}).settings || {}, v = Object.assign({}, k.v);
        Object.keys(v).forEach(function (key) { if (key in base && v[key] != null && typeof v[key] !== typeof base[key]) delete v[key]; });
        if (v.done != null && (typeof v.done !== 'object' || Array.isArray(v.done))) delete v.done;
        k.v = v;
      });
      /* The order counter comes back no lower than the highest order number in the file, so a new order can never take an old one's number. */
      var top = (d.orders || []).reduce(function (m, o) { var n = /^GT-(\d+)$/.exec(o.id); return n ? Math.max(m, +n[1]) : m; }, 1000);
      var seq = d.kv.filter(function (k) { return k.k === 'orderSeq'; })[0];
      if (seq) seq.v = Math.max(seq.v, top); else d.kv.push({ k: 'orderSeq', v: top });
      var photos = (d.photos || []).map(function (ph) {
        try { var full = dataToBlob(ph && ph.full), thumb = dataToBlob(ph && ph.thumb); return full && ph.id ? { id: ph.id, full: full, thumb: thumb || full } : null; } catch (e) { return null; }
      });
      if (photos.some(function (ph) { return !ph; })) throw new Error('damaged');
      pendingRestore = { d: d, photos: photos };
      var made = new Date(d.madeAt).getTime();
      var own = ownPieces(), lose = own && notBackedUp();
      st.innerHTML = '<b>In the file:</b> ' + esc(plural(d.items.length, 'piece', 'pieces') + ', ' + plural((d.orders || []).length, 'order', 'orders') + ' and ' + plural(photos.length, 'photo', 'photos')) + (isFinite(made) ? ', saved ' + esc(GT.fmtDateTime(made)) : '') + '.' +
        (out ? ' ' + esc(plural(out, 'damaged record in the file is', 'damaged records in the file are')) + ' left out.' : '') +
        '<br><b>On this device now:</b> ' + esc(holds()) + '.' +
        '<br>Bringing the file back replaces everything on this device.' +
        (lose ? ' <b>' + esc(plural(own, 'piece of yours', 'pieces of yours')) + ' here ' + (S.lastBackupAt ? 'changed since your last backup' : own === 1 ? 'has never been backed up' : 'have never been backed up') + ', so anything not in this file is gone for good.</b>' : '');
      btn.hidden = false;
    }).catch(function (err) {
      st.textContent = err && err.message === 'damaged' ? 'That backup file is damaged, so nothing was changed. Try an older backup.' : 'That file is not a GreenTings backup, so nothing was changed.';
    });
  }
  /* Step two, after two taps: write the file. What was here is held in memory first, and put back if the write fails. */
  function restoreNow() {
    var p = pendingRestore, st = $('[data-restore-status]'), btn = $('[data-restore-go]'); if (!p) return;
    pendingRestore = null; btn.hidden = true; st.textContent = 'Bringing it back. Keep this page open.';
    var write = function (data, photos) {
      return Promise.all(STORES.concat(['photos']).map(function (n) { return GT.db.clear(n); })).then(function () {
        var puts = [];
        STORES.forEach(function (n) { (data[n] || []).forEach(function (rec) { puts.push(GT.db.put(n, rec)); }); });
        photos.forEach(function (ph) { puts.push(GT.shop.savePhoto(ph)); });
        return Promise.all(puts);
      });
    };
    return Promise.all(STORES.map(function (n) { return GT.db.all(n); }).concat([GT.shop.photos()])).then(function (all) {
      var before = {}; STORES.forEach(function (n, i) { before[n] = all[i]; });
      return write(p.d, p.photos).then(function () { return 'done'; }, function (err) {
        console.error(err);
        return write(before, all[5]).then(function () { return 'undone'; }, function () { return 'broken'; });
      });
    }).catch(function (err) { console.error(err); return 'untouched'; }).then(function (how) {
      GT.changed();
      st.textContent = how === 'done' ? 'Done. Everything from the file is back.'
        : how === 'broken' ? 'The file could not be brought back, and this device may now be missing things. Choose the backup file again to retry.'
        : 'The file could not be brought back, so this device was left as it was. It may be out of space.';
      if (how === 'done') GT.toast('Backup brought back.');
      return load();
    });
  }
  /* ---------- actions ---------- */
  /* Anything that cannot be undone takes two presses. The second only counts after a beat, so a double tap or a double click never confirms by accident. */
  function disarm(el) { if (!el.isConnected) return; delete el.dataset.armed; el.disabled = false; if (el.dataset.label) el.textContent = el.dataset.label; el.classList.remove('is-solid'); }
  function twice(el, what) {
    var at = Number(el.dataset.armed) || 0, now = Date.now();
    if (at) { if (now - at < 700) return false; el.disabled = true; return true; }
    el.dataset.armed = String(now); el.dataset.label = el.textContent; el.textContent = Tap + ' again to ' + what; el.classList.add('is-solid');
    setTimeout(function () { if (el.dataset.armed === String(now) && !el.disabled) disarm(el); }, 5000);
    return false;
  }
  function oops(el) { return function (err) { console.error(err); if (el) disarm(el); GT.toast('That did not work. Try again.'); }; }
  function copy(text, done) {
    var ok = function () { GT.toast(done || 'Copied.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(ok).catch(function () { GT.toast('Copying is blocked here. Press and hold the text to copy it.'); });
    var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e) { /* ignore */ } t.remove();
  }
  function saveOrder(id, patch, say) { var o = ORDERS.filter(function (x) { return x.id === id; })[0]; if (!o) return; return GT.shop.saveOrder(Object.assign({}, o, patch)).then(load).then(function () { GT.toast(say); return render(true); }); }
  var ACT = {
    save: function (el) { saveForm(el.dataset.status || null); },
    jump: function (el) { jump(el.dataset.key); },
    toggle: function (el) { var b = $('#' + el.dataset.for); b.hidden = !b.hidden; if (!b.hidden) b.scrollIntoView({ block: 'center' }); },
    'photo-cover': function (el) {
      var i = +el.dataset.i, p = F.photos.splice(i, 1)[0], was = p.flaw; p.flaw = false; F.photos.unshift(p);
      photoSay = was ? 'That was the flaw photo. It is the cover now, so it is no longer marked.' : ''; drawPhotos(); touch();
    },
    'photo-flaw': function (el) { var i = +el.dataset.i, p = F.photos[i]; if (!p || !i) return; p.flaw = !p.flaw; photoSay = ''; drawPhotos(); touch(); },
    'photo-remove': function (el) {
      var p = F.photos.splice(+el.dataset.i, 1)[0]; photoSay = '';
      if (F.photos[0] && F.photos[0].flaw) { F.photos[0].flaw = false; photoSay = 'The flaw photo is the cover now, so it is no longer marked.'; }
      drawPhotos(); touch();
      /* A photo no saved piece uses is thrown away now. One that belongs to the saved piece goes when the change is saved. */
      if (p && p.pid && !owned(p.pid)) GT.shop.removePhoto(p.pid);
    },
    'draft-reset': function (el) { if (!twice(el, 'throw this one away')) return; dropDraft(true).then(function () { F = null; GT.toast('Thrown away. This is a fresh one.'); return render(); }).catch(oops(el)); },
    sold: function () {
      /* "Sold for" follows the same rule as the price box. 0 is allowed: a piece can be given away. */
      var box = $('#sold-price'), v = box.value.trim();
      if (!fieldErr(box, moneyOk(v) ? '' : 'Type what it sold for, like 28.')) { box.focus(); return; }
      saveForm('sold', { soldAt: Date.now(), soldVia: $('#sold-via').value, soldPrice: cents(v) });
    },
    'edit-reload': function () { dirty = false; render(true).then(function () { window.scrollTo(0, 0); }); },
    'drop-clear': function () {
      var box = $('#s-dropDate'); if (!box) return;
      box.value = ''; dirty = true; fieldErr(box, '');
      $('[data-drop-say]').textContent = dropSay(''); $('[data-drop-clear]').hidden = true; box.focus();
    },
    'rack-all': function (el) {
      var list = readyDrafts(); if (!list.length) return;
      if (!twice(el, 'put ' + plural(list.length, 'piece', 'pieces') + ' on the rack')) return;
      list.reduce(function (chain, it) { return chain.then(function () { return GT.shop.saveItem(Object.assign({}, it, { status: 'live' })); }); }, Promise.resolve())
        .then(load).then(function () { GT.toast(plural(list.length, 'piece is', 'pieces are') + ' on the rack. Buyers can see them now.'); go('#/rack'); }).catch(oops(el));
    },
    hide: function () { saveForm('hidden'); },
    relist: function () { saveForm('live'); },
    'delete': function (el) {
      if (!twice(el, F.status === 'sold' ? 'delete it and its sale' : 'delete it for good')) return;
      GT.shop.removeItem(F.id).then(function (r) {
        if (r && r.ok === false) { disarm(el); GT.toast('This piece is part of order ' + r.order + ', so it stays in your records.'); return; }
        return load().then(function () { dirty = false; GT.toast('Deleted.'); go('#/rack'); });
      }).catch(oops(el));
    },
    'order-ship': function (el) { saveOrder(el.dataset.id, { status: 'shipped', doneAt: Date.now(), tracking: ($('#o-track').value || '').trim() }, 'Marked as shipped.'); },
    'order-done': function (el) { saveOrder(el.dataset.id, { status: 'done', doneAt: Date.now() }, 'Marked as picked up.'); },
    /* Two presses, because it reopens Cancel on an order that may already be in the post. The tracking number stays with the order. */
    'order-undo': function (el) { if (!twice(el, 'move it back')) return; var p = saveOrder(el.dataset.id, { status: 'new', doneAt: null }, 'Moved back to To do.'); if (p) p.catch(oops(el)); },
    'order-cancel': function (el) {
      if (!twice(el, 'cancel the order')) return;
      GT.shop.cancelOrder(el.dataset.id).then(function (o) {
        return load().then(function () {
          GT.toast(o && o.status === 'cancelled' ? 'Order cancelled.' + (o.restored ? ' ' + plural(o.restored, 'piece is', 'pieces are') + ' back on the rack.' : '') : 'This order already went out, so it was not cancelled.');
          return render(true);
        });
      }).catch(oops(el));
    },
    'order-return': function (el) {
      if (!twice(el, 'mark it sent back')) return;
      GT.shop.returnOrder(el.dataset.id).then(function (o) {
        return load().then(function () { GT.toast(o && o.status === 'returned' ? 'Marked as returned.' + (o.restored ? ' ' + plural(o.restored, 'piece is', 'pieces are') + ' in your rack under Hidden.' : '') : 'Nothing changed. This order has not gone out yet.'); return render(true); });
      }).catch(oops(el));
    },
    'msg-read': function (el) { var m = MSGS.filter(function (x) { return x.id === el.dataset.id; })[0]; if (m) GT.shop.saveMessage(Object.assign({}, m, { read: !m.read })).then(load).then(function () { return render(true); }); },
    copy: function (el) { copy(el.dataset.copy); },
    'copy-cap': function () { copy($('#share-cap').value, 'Words copied.'); },
    'share-send': function () { if (shareFile) navigator.share({ files: [shareFile], text: $('#share-cap').value }).catch(function () { /* closed the sheet */ }); },
    'subs-csv': function () { download('greentings-email-list.csv', new Blob(['email,joined\n' + SUBS.map(function (s) { var d = new Date(s.createdAt); return csvCell(s.email) + ',' + (isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ''); }).join('\n') + '\n'], { type: 'text/csv' })); },
    'clear-samples': function (el) { if (!twice(el, 'clear the samples')) return; GT.shop.clearSamples().then(function (r) { return load().then(function () { GT.toast('Cleared ' + plural(r.pieces, 'sample piece', 'sample pieces') + (r.orders ? ' and ' + plural(r.orders, 'practice order', 'practice orders') : '') + '.'); return render(true); }); }).catch(oops(el)); },
    reset: function (el) { if (!twice(el, 'wipe this device')) return; GT.shop.reset().then(load).then(function () { GT.toast('Practice started over.'); go('#/today'); }).catch(oops(el)); },
    /* A file being built is not a file being kept: the download can be cancelled or blocked. So the shop asks, and only a yes counts as a backup. */
    backup: function (el) {
      var st = $('[data-backup-status]'), ask = $('[data-backup-ask]');
      el.disabled = true; ask.hidden = true; pendingStamp = 0; st.textContent = 'Making the file. Keep this page open.';
      makeBackup().then(function (b) {
        pendingStamp = b.at; el.disabled = false;
        st.textContent = 'The file is made: ' + b.name + ', ' + size(b.bytes) + ', with ' + plural(b.pieces, 'piece', 'pieces') + ' and ' + plural(b.photos, 'photo', 'photos') + '. Your browser is saving it now. Did it save?';
        ask.hidden = false;
      }).catch(function (err) { console.error(err); el.disabled = false; st.textContent = 'The backup could not be made. This device may be low on space. Close other tabs and try again.'; });
    },
    'backup-yes': function () {
      var at = pendingStamp, st = $('[data-backup-status]'); if (!at) return;
      pendingStamp = 0; $('[data-backup-ask]').hidden = true;
      GT.shop.saveSettings({ lastBackupAt: at }).then(load).then(function () {
        var l = $('[data-last-copy]'); if (l) l.textContent = lastCopy();
        if (st) st.textContent = 'Good. Move the file somewhere safe, out of your downloads.';
      }).catch(function (err) { console.error(err); GT.toast('That did not save. Try again.'); });
    },
    'backup-no': function () {
      pendingStamp = 0; $('[data-backup-ask]').hidden = true;
      $('[data-backup-status]').textContent = 'Nothing was marked as backed up. ' + Tap + ' the button to try again. If your browser asked whether to allow the download, say yes.';
    },
    'restore-go': function (el) { if (!twice(el, 'replace everything')) return; el.disabled = false; restoreNow(); },
    'settings-save': function () {
      var f = $('[data-form=settings]').elements, bad = [];
      var txt = function (k) { return f[k].value.trim(); }, n = function (k) { return num(f[k].value); };
      var chk = function (k, msg) { if (!fieldErr(f[k], msg)) bad.push(f[k]); };
      var isMoney = function (v) { return /^\$?\d+(\.\d{1,2})?$/.test(v); }, isDays = function (v, max) { return /^\d{1,2}$/.test(v) && +v >= 1 && +v <= max; };
      chk('shipFlat', isMoney(txt('shipFlat')) ? '' : 'Type a price, like 6. Type 0 to ship free.');
      chk('shipFreeOver', txt('shipFreeOver') === '' || isMoney(txt('shipFreeOver')) ? '' : 'Type a dollar amount, like 75. Type 0 to turn it off.');
      chk('shipDays', isDays(txt('shipDays'), 30) ? '' : 'Type a number of days, like 3.');
      chk('returnDays', isDays(txt('returnDays'), 60) ? '' : 'Type a number of days, like 7.');
      chk('email', txt('email') === '' || GT.emailOk(txt('email')) ? '' : 'That does not look like an email address. Check it and try again.');
      ['instagram', 'threads'].forEach(function (k) { var h = handleOf(f[k].value); chk(k, h === '' || /^[A-Za-z0-9._]{1,30}$/.test(h) ? '' : 'Just the name: letters, numbers, dots and underscores.'); });
      chk('goal', txt('goal') === '' || isMoney(txt('goal')) ? '' : 'Type a dollar amount, like 500.');
      chk('dropDate', txt('dropDate') === '' || /^\d{4}-\d{2}-\d{2}$/.test(txt('dropDate')) ? '' : 'Pick a day, or leave it empty.');
      if (bad.length) {
        GT.toast(plural(bad.length, 'box needs', 'boxes need') + ' a fix before this can save.');
        bad[0].scrollIntoView({ block: 'center' }); bad[0].focus({ preventScroll: true }); return;
      }
      GT.shop.saveSettings({ announce: txt('announce'), shipFlat: n('shipFlat'), shipFreeOver: n('shipFreeOver'), shipDays: +txt('shipDays'), pickup: f.pickup.checked, pickupNote: txt('pickupNote'), returnDays: +txt('returnDays'),
        email: txt('email'), instagram: handleOf(f.instagram.value), threads: handleOf(f.threads.value), story: txt('story'), sourcing: txt('sourcing'), returnNote: txt('returnNote'), goal: n('goal'), dropDate: txt('dropDate') })
        .then(load).then(function () { dirty = false; GT.toast('Saved. The shop is updated.'); go('#/more'); })
        .catch(function (err) { console.error(err); GT.toast('That did not save. Try again.'); });
    },
    'guard-stay': function () { hideGuard(); },
    'guard-leave': function () {
      hideGuard(); dirty = false;
      /* Photos added to a saved piece and then left unsaved are thrown away, so nothing sits on the device unseen. */
      var loose = F && !F.isNew ? F.photos.filter(function (p) { return p.pid && !owned(p.pid); }).map(function (p) { return p.pid; }) : [];
      var leave = function () { if (wantHref) { var u = wantHref; wantHref = ''; location.href = u; } else location.hash = wantHash; };
      Promise.all(loose.map(function (id) { return GT.shop.removePhoto(id); })).then(leave, leave);
    }
  };
  function showGuard() {
    hideGuard();
    var g = document.createElement('div'); g.className = 'guard'; g.setAttribute('role', 'alertdialog'); g.setAttribute('aria-label', 'Changes not saved');
    g.innerHTML = '<p><b>You changed something and did not save it.</b></p><div class="btns"><button class="btn btn--line" type="button" data-act="guard-leave">Leave anyway</button><button class="btn" type="button" data-act="guard-stay">Keep working</button></div>';
    document.body.appendChild(g); $('[data-act=guard-stay]', g).focus();
  }
  function hideGuard() { var g = $('.guard'); if (g) g.remove(); }

  document.addEventListener('click', function (e) {
    /* A real link out of a form with unsaved changes asks first. Links inside the seller side are caught by the hashchange guard below. */
    var a = e.target.closest('a[href]'), href = a ? a.getAttribute('href') : '';
    if (a && dirty && href.charAt(0) !== '#' && a.target !== '_blank' && !a.hasAttribute('download') && !/^(mailto|sms|tel):/i.test(href)) { e.preventDefault(); wantHash = ''; wantHref = a.href; showGuard(); return; }
    var el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    var fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
  });
  view.addEventListener('submit', function (e) { e.preventDefault(); });
  view.addEventListener('input', function (e) {
    var el = e.target;
    if (el.dataset.rackQ) { rackQ = el.value; $('[data-rack-list]').innerHTML = rackRows(el.dataset.rackQ); return; }
    if (el.closest('[data-form=settings]')) {
      dirty = true;
      if (el.closest('.field.is-bad')) fieldErr(el, '');
      if (el.name === 'pickup') { var w = $('[data-pickup-warn]'); if (w) w.hidden = el.checked || w.dataset.n === '0'; }
      if (el.name === 'dropDate') { $('[data-drop-say]').textContent = dropSay(el.value); $('[data-drop-clear]').hidden = !el.value; }
      return;
    }
    if (!el.closest('[data-form=piece]') || !F || el.type === 'file') return;
    var n = el.name;
    GT.toast.clear(600);
    if (el.closest('.field.is-bad')) fieldErr(el, '');
    if (n === 'flaws') photoSay = '';
    if (el.dataset.m) F.measures[el.dataset.m] = el.value;
    else if (el.type === 'checkbox') F[n] = el.checked;
    else if (el.type === 'radio') { if (el.checked) F[n] = el.value; }
    else if (n) F[n] = el.value;
    if (n === 'type') { F.typeTouched = true; drawType(); }
    if (n === 'category' && !F.typeTouched) {
      var want = { shoes: 'shoes', home: 'home', accessories: 'bag' }[F.category] || ({ shoes: 1, home: 1, bag: 1, plant: 1 }[F.type] ? 'top' : F.type);
      if (want !== F.type) { F.type = want; $('#f-type').value = want; drawType(); }
    }
    if (n === 'price' || n === 'cost' || n === 'compareAt') $('[data-keep]').textContent = keepHtml();
    touch();
  });
  view.addEventListener('change', function (e) {
    var el = e.target;
    if (el.matches('[data-photos]')) { addPhotos(el.files); el.value = ''; }
    else if (el.matches('[data-restore]')) { if (el.files[0]) readBackup(el.files[0]); el.value = ''; }
    else if (el.matches('[data-check]')) { var done = Object.assign({}, S.done || {}); done[el.dataset.check] = el.checked; GT.shop.saveSettings({ done: done }).then(load); }
  });
  window.addEventListener('hashchange', function () {
    if (dirty && location.hash !== lastHash) { wantHash = location.hash; wantHref = ''; history.replaceState(null, '', lastHash || '#/today'); showGuard(); return; }
    if (draftTimer) { clearTimeout(draftTimer); draftTimer = 0; saveDraft(); }
    hideGuard(); render();
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('pagehide', saveDraft);
  document.addEventListener('gt:changed', function () { refresh(); });

  /* A window that cannot save says so for as long as it is open, in the bar every screen shares. A message that fades is not enough. */
  function warnTemporary() {
    var bar = $('.practice'); if (!bar) return;
    bar.classList.add('practice--warn');
    bar.innerHTML = 'This window is not saving anything. Close it and what you did here is gone. Use a normal window, not a private one. <u>What that means</u>';
  }
  load().then(function () {
    if (GT.temporary) warnTemporary();
    GT.shop.sweepPhotos().catch(function () { /* nothing to clear */ });
    return render();
  }).catch(function (err) {
    console.error(err);
    /* Whatever broke, there is a way out from this screen: try again, or wipe this device and bring a backup back. */
    view.innerHTML = '<div class="empty"><h2>The seller side could not open.</h2><p>Something saved on this device could not be read. Reload first.</p><p><a class="btn" href="">Reload the page</a></p>' +
      '<p style="max-width:44ch">Still stuck? Starting practice over wipes what is on this device and brings the samples back. A backup file can be brought back afterwards, under More, then "Save a copy". If you would rather not wipe anything, tell whoever set up your shop.</p>' +
      '<p><button class="btn btn--danger btn--sm" type="button" data-act="reset">Start practice over</button></p></div>';
  });
})();
