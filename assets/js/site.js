/* GreenTings storefront: header, cart, search and each page's behavior. Data comes from GT.shop (gt.js).
   Every word a buyer reads says cart. The code still says bag. */
(function () {
  'use strict';
  var GT = window.GT, $ = GT.$, $$ = GT.$$, esc = GT.esc, money = GT.money;
  var page = document.body.dataset.page;
  var S = {}, ITEMS = [];
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function live() { return ITEMS.filter(GT.isLive); }
  function find(id) { return ITEMS.filter(function (it) { return it.id === id; })[0] || null; }
  function metaLine(it) { return [it.sizeTag, GT.condLabel(it.condition)].filter(Boolean).join(' · '); }
  /* On a card the size and the condition each stay whole. When both do not fit on one line, the condition drops to the next. */
  function metaHtml(it) {
    var a = [it.sizeTag, GT.condLabel(it.condition)].filter(Boolean);
    return a.map(function (t, i) { return '<span>' + esc(t) + (i < a.length - 1 ? ' ·' : '') + '</span>'; }).join(' ');
  }
  function itemUrl(it) { return GT.url('item.html?id=' + encodeURIComponent(it.id)); }
  function plural(n, one, many) { return n === 1 ? '1 ' + one : n + ' ' + many; }
  function priceHtml(it) {
    var sale = GT.isSale(it);
    return '<span class="price' + (sale ? ' price--sale' : '') + '">' + money(it.price) + (sale ? ' <s>' + money(it.compareAt) + '</s>' : '') + '</span>';
  }
  function card(it) {
    var c = GT.cover(it);
    return '<a class="card" href="' + esc(itemUrl(it)) + '">' +
      '<span class="card__ph">' + (c.thumbUrl ? '<img src="' + esc(c.thumbUrl) + '" alt="' + esc(c.alt || it.title) + '" width="600" height="750" loading="lazy" decoding="async">' : '') + '</span>' +
      '<span class="swing">' + (it.sample ? '<span class="swing__kick">Sample</span>' : '') + '<span class="swing__meta">' + metaHtml(it) + '</span><span class="swing__title">' + esc(it.title) + '</span>' +
      '<span class="swing__row">' + priceHtml(it) + '<span class="one">1 of 1</span></span></span></a>';
  }
  /* A grid is only rewritten when what it shows has changed, so nothing flickers when the shop data is read again. */
  function fillGrid(el, list, emptyHtml) {
    if (!el) return;
    var html = list.length ? list.map(card).join('') : (emptyHtml || '');
    el.classList.add('is-in');
    if (el.gtHtml === html) return;
    el.gtHtml = html; el.innerHTML = html;
  }
  function search(q, list) {
    var words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter(function (it) {
      var hay = [it.title, it.brand, it.fabric, it.sizeTag, GT.catLabel(it.category), GT.condLabel(it.condition), it.notes, it.upcycled ? 'upcycled' : ''].join(' ').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  /* ---------- settings on the page ---------- */
  function handle(v) { v = String(v || '').trim().replace(/^https?:\/\/[^/]+\//, '').replace(/[?#].*$/, '').replace(/^@/, '').replace(/\/+$/, ''); return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : ''; }
  /* A Follow link is a real link only once the shop has a name there. Until then it says the link is coming. */
  function social(kind, url, name) {
    $$('[data-social=' + kind + ']').forEach(function (a) {
      var soon = $('small', a), label = $('[data-social-name]', a);
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; } else { a.removeAttribute('href'); a.removeAttribute('target'); a.removeAttribute('rel'); }
      if (soon) soon.hidden = !!url;
      if (label) label.textContent = name ? '@' + name : '';
    });
  }
  /* The next drop in words, while its day has not passed. */
  function dropDay() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(S.dropDate || '')); if (!m) return '';
    var d = new Date(+m[1], +m[2] - 1, +m[3]), t = new Date(); t.setHours(0, 0, 0, 0);
    if (isNaN(d.getTime()) || d < t) return '';
    return d.getTime() === t.getTime() ? 'today' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  function applySettings() {
    /* shipPaid and shipFreeOn are worked out here so a page can say "free shipping" when the price is 0. */
    var paid = Number(S.shipFlat) > 0, D = Object.assign({}, S, { shipPaid: paid, shipFreeOn: paid && Number(S.shipFreeOver) > 0 });
    /* What the owner typed is what the page says. A box she emptied empties the page too: its paragraph goes, and so does any heading that belongs to it. */
    var blank = function (k) { var v = D[k]; return v == null || String(v).trim() === ''; };
    $$('[data-set]').forEach(function (el) { var none = blank(el.dataset.set); el.textContent = none ? '' : D[el.dataset.set]; if (el.matches('p,li')) el.hidden = none; });
    $$('[data-with]').forEach(function (el) { el.hidden = blank(el.dataset.with); });
    $$('[data-money]').forEach(function (el) { el.textContent = money(D[el.dataset.money]); });
    $$('[data-if]').forEach(function (el) { var v = D[el.dataset.if]; el.hidden = !v || v === '0'; });
    $$('[data-unless]').forEach(function (el) { var v = D[el.dataset.unless]; el.hidden = !!v && v !== '0'; });
    /* The next drop sits beside every sign-up box. If the green bar has no words of its own, the drop goes there too. */
    var day = dropDay(), drop = day ? 'The next drop is ' + day + '.' : '';
    $$('[data-drop]').forEach(function (el) { el.textContent = drop; el.hidden = !drop; });
    var bar = $('.bar'), words = String(S.announce || '').trim() || (day ? 'Next drop: ' + day : '');
    if (bar) { bar.textContent = words; bar.hidden = !words; }
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
    var pr = $('[data-practice]'), samples = live().some(function (it) { return it.sample; });
    if (pr) {
      pr.hidden = !GT.practice && !GT.temporary;
      /* A window that cannot save says so for as long as it is open. */
      pr.classList.toggle('practice--warn', !!GT.temporary);
      pr.textContent = GT.temporary ? 'This window is not saving anything. What you do here is gone when it closes. A private window does that.'
        : samples ? 'Practice shop · sample pieces, not for sale' : 'Practice shop · orders are practice only';
    }
    /* The page is written for a rack of samples. Once the samples are gone, the next visit holds that line back until this runs. */
    try { localStorage.setItem('gt-own', samples ? '' : '1'); } catch (e) { /* ignore */ }
    document.documentElement.classList.remove('own-rack');
    var ig = handle(S.instagram), th = handle(S.threads);
    social('instagram', ig && 'https://www.instagram.com/' + ig + '/', ig);
    social('threads', th && 'https://www.threads.net/@' + th, th);
    var e = $('[data-contact-email]'), g = $('[data-contact-ig]'), t = $('[data-contact-th]');
    if (e) { e.hidden = !S.email; var l = $('[data-contact-email-link]'); l.href = 'mailto:' + (S.email || ''); l.textContent = S.email || ''; }
    if (g) g.hidden = !ig;
    if (t) t.hidden = !th;
    /* With no email and no handle yet, the form is the way to reach the shop, so the box of "other ways" stays away. */
    var side = $('[data-contact-side]'); if (side) side.hidden = !(S.email || ig || th);
  }

  /* ---------- header, drawers, search ---------- */
  /* Safari does not focus a button when it is clicked, so the opener is remembered by hand and gets focus back on close. */
  var lastPress = null;
  document.addEventListener('click', function (e) { lastPress = e.target.closest('a,button') || lastPress; }, true);
  function openDrawer(d) {
    if (!d || d.open) return;
    d.opener = lastPress;
    d.showModal(); d.focus(); document.documentElement.classList.add('is-locked');
    requestAnimationFrame(function () { requestAnimationFrame(function () { d.classList.add('is-open'); }); });
  }
  function closeDrawer(d) {
    if (!d || !d.open) return;
    d.classList.remove('is-open');
    var done = false, end = function () {
      if (done) return; done = true; if (d.open) d.close(); document.documentElement.classList.remove('is-locked');
      if (d.opener && d.opener.isConnected && !d.contains(d.opener)) d.opener.focus({ preventScroll: true });
    };
    d.addEventListener('transitionend', end, { once: true }); setTimeout(end, calm ? 0 : 400);
  }
  function chrome() {
    var hdr = $('#hdr'), sBox = $('#search'), sBtn = $('[data-open=search]'), sIn = $('#q'), sRes = $('[data-search-results]');
    var stick = function () { hdr.classList.toggle('is-stuck', window.scrollY > 6); };
    window.addEventListener('scroll', stick, { passive: true }); stick();
    /* The Shop menu opens on hover or keyboard focus (CSS). This adds Escape, and says open or closed to screen readers. */
    var drop = $('.nav__drop'), dropTop = $('.nav__top');
    if (drop) {
      var isOpen = function () { return !drop.classList.contains('is-shut') && (drop.classList.contains('is-tapped') || drop.matches(':hover') || drop.contains(document.activeElement)); };
      var sync = function () { dropTop.setAttribute('aria-expanded', isOpen() ? 'true' : 'false'); };
      drop.addEventListener('mouseenter', sync);
      drop.addEventListener('focusin', sync);
      drop.addEventListener('mouseleave', function () { if (!drop.contains(document.activeElement)) drop.classList.remove('is-shut'); sync(); });
      drop.addEventListener('focusout', function (e) { if (!drop.contains(e.relatedTarget)) drop.classList.remove('is-shut'); setTimeout(sync, 0); });
      drop.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); drop.classList.remove('is-tapped'); drop.classList.add('is-shut'); dropTop.focus(); sync(); } });
      /* A finger cannot hover. On touch the first tap on "Shop" opens the categories, and a second tap goes to the shop. */
      var finger = false;
      dropTop.addEventListener('pointerdown', function (e) { finger = e.pointerType === 'touch' || e.pointerType === 'pen'; });
      dropTop.addEventListener('touchstart', function () { finger = true; }, { passive: true });
      dropTop.addEventListener('click', function (e) {
        if (!finger || drop.classList.contains('is-tapped')) return;
        e.preventDefault(); drop.classList.remove('is-shut'); drop.classList.add('is-tapped'); sync();
      });
      document.addEventListener('pointerdown', function (e) { if (drop.classList.contains('is-tapped') && !drop.contains(e.target)) { drop.classList.remove('is-tapped'); sync(); } });
    }
    function toggleSearch(on) {
      sBox.hidden = !on; sBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (on) sIn.focus(); else { sRes.innerHTML = ''; }
    }
    document.addEventListener('click', function (e) {
      var o = e.target.closest('[data-open]');
      if (o) {
        var what = o.dataset.open;
        if (what === 'search') toggleSearch(sBox.hidden); else openDrawer($('#' + what));
        return;
      }
      var c = e.target.closest('[data-close]');
      if (c) { closeDrawer(c.closest('dialog')); return; }
      var rm = e.target.closest('[data-bag-remove]');
      if (rm) { GT.bag.remove(rm.dataset.bagRemove); return; }
      if (e.target.tagName === 'DIALOG') closeDrawer(e.target);
    });
    $$('dialog.drawer').forEach(function (d) { d.addEventListener('cancel', function (e) { e.preventDefault(); closeDrawer(d); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sBox.hidden) { toggleSearch(false); sBtn.focus(); } });
    sIn.addEventListener('input', function () {
      var q = sIn.value.trim();
      if (q.length < 2) { sRes.innerHTML = ''; return; }
      var hits = search(q, live()).slice(0, 5);
      sRes.innerHTML = hits.length ? hits.map(function (it) {
        var c = GT.cover(it);
        return '<a class="sres" href="' + esc(itemUrl(it)) + '"><img src="' + esc(c.thumbUrl) + '" alt="" width="48" height="60"><span><b>' + esc(it.title) + '</b><small>' + esc(metaLine(it)) + '</small></span>' + priceHtml(it) + '</a>';
      }).join('') : '<p class="search__none">No pieces match "' + esc(q) + '" yet.</p>';
    });
    /* mark where we are in the menu */
    var p = new URLSearchParams(location.search), here = '';
    if (page === 'about') here = 'about.html';
    else if (page === 'shop') here = p.get('view') === 'new' ? 'view=new' : p.get('sale') === '1' ? 'sale=1' : p.get('max') ? 'max=20' : p.get('cat') ? 'cat=' + p.get('cat') : 'shop.html';
    if (here) $$('.nav a, .mnav a').forEach(function (a) {
      var h = a.getAttribute('href'), match = here === 'shop.html' ? /shop\.html$/.test(h) : h.indexOf(here) >= 0;
      if (match) a.setAttribute('aria-current', 'page');
    });
  }

  /* ---------- bag ---------- */
  function bagLines() {
    var ids = GT.bag.ids(), known = ids.filter(function (id) { return find(id); });
    if (ITEMS.length && known.length !== ids.length) ids.filter(function (id) { return !find(id); }).forEach(GT.bag.remove);
    return known.map(find);
  }
  function totals(lines, method) {
    var sub = lines.reduce(function (n, it) { return n + Number(it.price); }, 0), ship = GT.shipping(sub, method, S);
    return { sub: sub, ship: ship, total: sub + ship };
  }
  function lineHtml(it, removable) {
    var c = GT.cover(it), gone = !GT.isLive(it);
    return '<div class="line' + (gone ? ' line--gone' : '') + '"><img src="' + esc(c.thumbUrl) + '" alt="" width="72" height="90">' +
      '<div><b>' + esc(it.title) + '</b><small>' + (gone ? (it.status === 'sold' ? 'Sold to someone else' : 'No longer on the rack') : esc(metaLine(it))) + '</small>' +
      (removable ? '<button class="line__x" type="button" data-bag-remove="' + esc(it.id) + '">Remove<span class="vh"> ' + esc(it.title) + '</span></button>' : '') + '</div>' +
      (gone ? '<span></span>' : priceHtml(it)) + '</div>';
  }
  function renderBag() {
    var lines = bagLines(), ok = lines.filter(GT.isLive), body = $('[data-bag-body]'), foot = $('[data-bag-foot]');
    $$('[data-bag-count]').forEach(function (el) { el.textContent = ok.length; el.hidden = !ok.length; });
    if (!body) return;
    if (!lines.length) {
      body.innerHTML = '<div class="bag__empty"><h3>Your cart is empty.</h3><p>There is only one of each piece, so the first buyer gets it.</p><a class="btn" href="' + esc(GT.url('shop.html?view=new')) + '">Shop new pieces</a></div>';
      foot.hidden = true; return;
    }
    body.innerHTML = lines.map(function (it) { return lineHtml(it, true); }).join('');
    foot.hidden = !ok.length;
    if (!ok.length) return;
    var t = totals(ok, 'ship'), over = Number(S.shipFreeOver) || 0, note;
    if (ok.every(function (it) { return it.pickupOnly; })) note = 'Pickup only in Mesquite. Pickup is free.';
    else if (t.ship === 0) note = 'This order ships free.';
    else note = 'Shipping is ' + money(t.ship) + '.' + (over ? ' Add ' + money(over - t.sub) + ' more and it ships free.' : '') + (S.pickup ? ' Pickup in Mesquite is free.' : '');
    foot.innerHTML = '<div class="sum"><div class="sum__total"><span>Subtotal</span><span>' + money(t.sub) + '</span></div></div><p class="sum__note">' + esc(note) + '</p>' +
      '<a class="btn btn--block" href="' + esc(GT.url('checkout.html')) + '">Check out</a>';
  }
  function addToBag(id) {
    GT.bag.add(id);
    $$('[data-bag-count]').forEach(function (el) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); });
    openDrawer($('#bag'));
  }

  /* ---------- home ---------- */
  function home() {
    var lv = live();
    fillGrid($('[data-grid=new]'), lv.slice(0, 8), '<div class="empty"><h3>The rack is empty right now.</h3><p>New pieces land in drops. Join the list below to hear about the next one.</p></div>');
    var shown = lv.slice(0, 8), cheap = lv.filter(function (it) { return Number(it.price) < 20; });
    var under = cheap.filter(function (it) { return shown.indexOf(it) < 0; }).concat(cheap.filter(function (it) { return shown.indexOf(it) >= 0; })).slice(0, 4), band = $('[data-under-wrap]');
    band.hidden = !under.length;
    fillGrid($('[data-grid=under]'), under);
    var withPhoto = lv.filter(function (it) { return it.photos && it.photos.length; });
    var star = withPhoto.filter(function (it) { return it.featured; })[0] || withPhoto[0];
    var link = $('[data-hero-link]'), img = $('[data-hero-img]'), wrap = $('[data-hero-tagwrap]'), tag = $('[data-hero-tag]');
    /* The page is written with the first sample in the hero. When another piece belongs there, the next visit
       holds the hero photo back until the right one is in, so the sample never flashes first (see the head script). */
    home.first = home.first || new URL(tag.href, location.href).searchParams.get('id');
    try { localStorage.setItem('gt-hero', star && star.id === home.first ? '' : 'swap'); } catch (e) { /* ignore */ }
    var show = function () { document.documentElement.classList.remove('hero-wait'); };
    var swap = function (src) { if (img.src === src) return show(); img.addEventListener('load', show, { once: true }); img.addEventListener('error', show, { once: true }); img.src = src; };
    if (!star) {
      wrap.hidden = true; link.href = GT.url('shop.html');
      swap(GT.url('assets/samples/rack-plants.webp'));
      return;
    }
    wrap.hidden = false;
    $('[data-f=kick]', tag).textContent = star.sample ? 'Sample' : 'Just in';
    var url = itemUrl(star), cov = GT.cover(star);
    if (tag.dataset.id !== star.id) {
      tag.dataset.id = star.id; link.href = url; tag.href = url;
      swap(cov.url);
      $('[data-f=title]', tag).textContent = star.title;
      $('[data-f=meta]', tag).textContent = metaLine(star);
      $('[data-f=price]', tag).textContent = money(star.price);
    }
  }

  /* ---------- shop ---------- */
  function shop() {
    var grid = $('[data-shop-grid]'), title = $('[data-shop-title]'), sub = $('[data-shop-sub]'), eye = $('[data-shop-eyebrow]'), count = $('[data-shop-count]');
    var fMax = $('[data-f-max]'), fSale = $('[data-f-sale]'), fSort = $('[data-f-sort]'), cats = $('[data-shop-cats]');
    function read() {
      var p = new URLSearchParams(location.search), cat = p.get('cat') || '';
      return { cat: GT.CATS.some(function (c) { return c[0] === cat; }) ? cat : '', view: p.get('view') === 'new' ? 'new' : '', max: p.get('max') ? 20 : 0, sale: p.get('sale') === '1', q: (p.get('q') || '').trim().slice(0, 60), sort: { low: 'low', high: 'high' }[p.get('sort')] || 'new' };
    }
    function go(patch) {
      var st = Object.assign(read(), patch), p = new URLSearchParams();
      if (st.q) p.set('q', st.q);
      if (st.cat) p.set('cat', st.cat);
      if (st.view) p.set('view', st.view);
      if (st.max) p.set('max', '20');
      if (st.sale) p.set('sale', '1');
      if (st.sort && st.sort !== 'new') p.set('sort', st.sort);
      var qs = p.toString();
      history.pushState(null, '', location.pathname + (qs ? '?' + qs : ''));
      draw();
    }
    function draw() {
      var st = read(), list = live();
      /* New Arrivals is the newest twelve on the rack. Filters and sorting work inside those twelve. */
      if (st.view === 'new' && !st.q && !st.cat) list = list.slice(0, 12);
      if (st.q) list = search(st.q, list);
      if (st.cat) list = list.filter(function (it) { return it.category === st.cat; });
      if (st.max) list = list.filter(function (it) { return Number(it.price) < st.max; });
      if (st.sale) list = list.filter(GT.isSale);
      if (st.sort === 'low') list.sort(function (a, b) { return a.price - b.price; });
      else if (st.sort === 'high') list.sort(function (a, b) { return b.price - a.price; });
      var t = 'Shop', s = 'Every piece is one of one.', e = 'GreenTings Resell Shop';
      if (st.q) { t = 'Results for “' + st.q + '”'; s = ''; e = 'Search'; }
      else if (st.cat) { t = GT.catLabel(st.cat); e = 'Shop'; }
      else if (st.view) { t = 'New Arrivals'; s = 'The newest pieces on the rack.'; e = 'Shop'; }
      else if (st.sale) { t = 'Sale'; s = 'Marked down. Still one of one.'; e = 'Shop'; }
      else if (st.max) { t = 'Under $20'; s = 'Small prices. Same honest tags.'; e = 'Shop'; }
      title.textContent = t; sub.textContent = s; sub.hidden = !s; eye.textContent = e;
      document.title = t + ' · GreenTings Resell Shop';
      count.textContent = list.length ? plural(list.length, 'piece', 'pieces') : 'No pieces';
      fMax.checked = !!st.max; fSale.checked = st.sale; fSort.value = st.sort;
      $$('a', cats).forEach(function (a) {
        var c = new URL(a.href).searchParams.get('cat') || '';
        if (c === st.cat) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      /* On a phone the categories sit in one row that slides. The one in use is brought into view, without moving the page. */
      var on = $('a[aria-current]', cats);
      if (on && cats.scrollWidth > cats.clientWidth) cats.scrollLeft = Math.max(0, on.offsetLeft - (cats.clientWidth - on.offsetWidth) / 2);
      var all = '<a class="btn" href="' + esc(GT.url('shop.html')) + '">See everything</a>', none;
      if (!live().length) none = '<div class="empty"><h2>The rack is empty right now.</h2><p>New pieces land in drops. Join the list to hear about the next one.</p><a class="btn" href="#list">Join the list</a></div>';
      else if (st.q) none = '<div class="empty"><h2>No pieces match "' + esc(st.q) + '".</h2><p>Try a shorter word, like a color, a size or a brand.</p>' + all + '</div>';
      else if (st.max || st.sale) none = '<div class="empty"><h2>Nothing here with those filters.</h2><p>Take the filters off to see the rest of ' + (st.cat ? esc(GT.catLabel(st.cat)) : 'the rack') + '.</p><button class="btn" type="button" data-clear-filters>Clear the filters</button></div>';
      else none = '<div class="empty"><h2>Nothing on this rail right now.</h2><p>Try another category, or see everything.</p>' + all + '</div>';
      fillGrid(grid, list, none);
    }
    if (!shop.wired) {
      shop.wired = true;
      cats.addEventListener('click', function (e) {
        var a = e.target.closest('a'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault(); go({ cat: new URL(a.href).searchParams.get('cat') || '', q: '', view: '' });
      });
      grid.addEventListener('click', function (e) { if (e.target.closest('[data-clear-filters]')) go({ max: 0, sale: false }); });
      fMax.addEventListener('change', function () { go({ max: fMax.checked ? 20 : 0 }); });
      fSale.addEventListener('change', function () { go({ sale: fSale.checked }); });
      fSort.addEventListener('change', function () { go({ sort: fSort.value }); });
      window.addEventListener('popstate', draw);
    }
    draw();
  }

  /* ---------- one piece ---------- */
  function item() {
    var box = $('[data-item]'), id = new URLSearchParams(location.search).get('id'), it = id ? find(id) : null;
    var rel = $('[data-related]'), bar = $('[data-buybar]');
    if (!it || it.status === 'draft' || it.status === 'hidden') {
      box.gtHtml = '';
      box.innerHTML = '<div class="empty"><h2>That piece is not on the rack.</h2><p>It may have sold, or the link is old. There was only one.</p><a class="btn" href="' + esc(GT.url('shop.html?view=new')) + '">Shop new pieces</a></div>';
      rel.hidden = true; bar.hidden = true; return;
    }
    var sold = it.status === 'sold', inBag = GT.bag.has(it.id), photos = it.photos || [];
    document.title = it.title + ' · GreenTings Resell Shop';
    var cond = GT.COND.filter(function (c) { return c[0] === it.condition; })[0];
    var flat = Number(S.shipFlat) || 0, over = Number(S.shipFreeOver) || 0;
    var shipSay = (flat ? 'Ships in the US for ' + money(flat) + (over ? ', free over ' + money(over) : '') : 'Ships free in the US') + '.' + (S.pickup ? ' Pickup in Mesquite is free.' : '');
    var buy = sold ? '<p class="item__flag">Sold. It was one of one, so it is gone.</p>' +
        '<form class="soldnews" data-news="sold" novalidate><label for="sold-email">Hear about the next drop</label><div class="news__row"><input id="sold-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required><button class="btn" type="submit">Join the list</button></div><p class="form-msg" data-news-msg role="status"></p></form>' +
        '<a class="btn btn--block btn--line" href="' + esc(GT.url('shop.html?view=new')) + '">See new arrivals</a>'
      : it.pickupOnly && !S.pickup ? '<p class="item__flag">This piece can only be picked up, and pickup is paused for now. Check back soon.</p>'
      : (it.pickupOnly ? '<p class="item__flag">Pickup only in Mesquite. This piece does not ship.</p>' : '') +
        '<button class="btn btn--block" type="button" data-add>' + (inBag ? 'In your cart. Open cart' : 'Add to cart') + '</button>' +
        '<p class="item__note">' + esc(it.pickupOnly ? 'Pickup is free. ' + (S.pickupNote || '') : shipSay) + '</p>';
    var spec = '<dl class="spec">' +
      '<div><dt>Size on tag</dt><dd>' + esc(it.sizeTag || 'No size tag') + '</dd></div>' +
      '<div><dt>Measured</dt><dd>' + ((it.measures || []).length ? '<ul>' + it.measures.map(function (m) { return '<li><span>' + esc(m[0]) + '</span><span>' + esc(m[1]) + '</span></li>'; }).join('') + '</ul><a href="' + esc(GT.url('size-guide.html')) + '">How to read these</a>' : 'Ask and we will measure it') + '</dd></div>' +
      '<div><dt>Condition</dt><dd><b>' + esc(cond ? cond[1] : '') + '.</b> ' + esc(cond && it.type !== 'plant' ? cond[2] : '') + ' <a href="' + esc(GT.url('condition-guide.html')) + '">Condition guide</a></dd></div>' +
      '<div><dt>Flaws</dt><dd>' + esc(it.flaws || 'None found.') + '</dd></div>' +
      '<div><dt>Brand</dt><dd>' + esc(it.brand || 'Not known') + '</dd></div>' +
      '<div><dt>' + GT.fabricLabel(it.type) + '</dt><dd>' + esc(it.fabric || 'Not known') + '</dd></div></dl>';
    var more = live().filter(function (x) { return x.id !== it.id; });
    var same = more.filter(function (x) { return x.category === it.category; });
    var pick = same.concat(more.filter(function (x) { return x.category !== it.category; })).slice(0, 4);
    rel.hidden = !pick.length; fillGrid($('[data-related-grid]'), pick);

    var html = '<nav class="crumbs" aria-label="You are here"><a href="' + esc(GT.url('shop.html')) + '">Shop</a><span>/</span><a href="' + esc(GT.url('shop.html?cat=' + it.category)) + '">' + esc(GT.catLabel(it.category)) + '</a></nav>' +
      '<div class="item__in"><div class="gal"><div class="gal__track" data-track tabindex="0" aria-label="Photos of ' + esc(it.title) + '">' +
      photos.map(function (p, i) { return '<div class="gal__slide"><img src="' + esc(p.url) + '" alt="' + esc(p.alt || it.title) + '" width="1200" height="1500"' + (i ? ' loading="lazy"' : ' fetchpriority="high"') + '></div>'; }).join('') + '</div>' +
      '<p class="gal__cap" data-cap aria-live="polite"></p>' +
      (photos.length > 1 ? '<div class="gal__thumbs">' + photos.map(function (p, i) { return '<button class="gal__thumb" type="button" data-thumb="' + i + '" aria-label="Photo ' + (i + 1) + (p.flaw ? ', flaw photo' : '') + '"><img src="' + esc(p.thumbUrl) + '" alt="" width="72" height="90">' + (p.flaw ? '<small>Flaw photo</small>' : '') + '</button>'; }).join('') + '</div>' : '') +
      '</div><div class="item__info">' + (it.upcycled ? '<p class="eyebrow">Upcycled piece</p>' : '') +
      '<h1 class="item__h">' + esc(it.title) + '</h1>' +
      '<p class="item__price">' + priceHtml(it) + '<span class="one">One of one</span></p>' +
      '<div class="item__buy" data-buy>' + buy + '</div>' + spec +
      (it.notes ? '<p class="item__desc">' + esc(it.notes) + '</p>' : '') +
      (it.sample ? '<p class="item__sample">Sample listing with a stand-in photo.</p>' : '') + '</div></div>';
    /* The page is rewritten only when something on it changed, so the photos do not jump back and a sign-up message stays put. */
    if (box.gtHtml === html) return;
    box.gtHtml = html; box.innerHTML = html;

    /* A photo taken sideways is shown whole, with paper above and below it, never cropped to the tall frame. */
    $$('.gal__slide img', box).forEach(function (im) {
      var fit = function () { if (im.naturalWidth && im.naturalWidth / im.naturalHeight > 0.95) im.parentNode.classList.add('is-wide'); };
      if (im.complete && im.naturalWidth) fit(); else im.addEventListener('load', fit, { once: true });
    });
    var track = $('[data-track]', box), cap = $('[data-cap]', box), thumbs = $$('[data-thumb]', box), cur = -1;
    function show(i) {
      if (i === cur || !photos[i]) return; cur = i;
      thumbs.forEach(function (t, n) { t.setAttribute('aria-current', n === i ? 'true' : 'false'); });
      cap.textContent = photos[i].flaw ? 'Flaw photo' + (it.flaws ? ': ' + it.flaws : '') : (photos.length > 1 ? 'Photo ' + (i + 1) + ' of ' + photos.length : '');
    }
    show(0);
    thumbs.forEach(function (t) { t.addEventListener('click', function () { var i = Number(t.dataset.thumb); track.scrollTo({ left: i * track.clientWidth, behavior: calm ? 'auto' : 'smooth' }); show(i); }); });
    var tick = 0;
    track.addEventListener('scroll', function () { cancelAnimationFrame(tick); tick = requestAnimationFrame(function () { show(Math.round(track.scrollLeft / Math.max(1, track.clientWidth))); }); }, { passive: true });

    var btn = $('[data-add]', box), barBtn = $('[data-buybar-btn]');
    function act() { if (GT.bag.has(it.id)) openDrawer($('#bag')); else addToBag(it.id); }
    function label() { var t = GT.bag.has(it.id) ? 'In your cart. Open cart' : 'Add to cart'; if (btn) btn.textContent = t; barBtn.textContent = GT.bag.has(it.id) ? 'Open cart' : 'Add to cart · ' + money(it.price); }
    item.label = label;
    if (btn) {
      btn.addEventListener('click', act); barBtn.onclick = act; label();
      $('[data-buybar-title]').textContent = it.title; bar.hidden = false; document.body.classList.add('has-buybar');
      if ('IntersectionObserver' in window) {
        if (item.io) item.io.disconnect();
        item.io = new IntersectionObserver(function (es) { bar.classList.toggle('is-on', !es[0].isIntersecting); });
        item.io.observe(btn);
      }
    } else { bar.hidden = true; document.body.classList.remove('has-buybar'); }
  }

  /* ---------- checkout ---------- */
  function setErr(input, msg) {
    var f = input.closest('.field'), e = $('.err', f);
    f.classList.toggle('is-bad', !!msg);
    if (e) { if (!e.id) e.id = input.id + '-err'; e.textContent = msg || ''; e.hidden = !msg; }
    if (msg) { input.setAttribute('aria-invalid', 'true'); if (e) input.setAttribute('aria-describedby', e.id); }
    else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    return !msg;
  }
  function clearErr(e) { var t = e.target, f = t && t.closest ? t.closest('.field.is-bad') : null; if (f) setErr(t, ''); }
  document.addEventListener('input', clearErr);
  document.addEventListener('change', clearErr);
  function checkout() {
    var box = $('[data-co]'), empty = $('[data-co-empty]'), form = $('[data-co-form]'), sumEl = $('[data-co-sum]'), alertEl = $('[data-co-alert]');
    var addr = $('[data-co-address]'), shipRadio = $('input[value=ship]', form), pickRadio = $('input[value=pickup]', form), phoneLabel = $('label[for=co-phone]');
    var btn = $('[data-co-submit]'), why = $('[data-co-why]');
    /* These live as long as the page does: the prices this buyer has been shown, and anything they must be told before they order. */
    var seen = checkout.seen = checkout.seen || {}, notes = checkout.notes = checkout.notes || [];
    function tell(msg) { if (notes.indexOf(msg) < 0) notes.push(msg); }
    function lines() { return bagLines().filter(GT.isLive); }
    function method() { return pickRadio.checked ? 'pickup' : 'ship'; }
    function draw() {
      if (checkout.done) return;
      var ls = lines();
      box.hidden = !ls.length; empty.hidden = !!ls.length;
      if (!ls.length) return;
      /* A price that changed while the buyer was here is said out loud, never slipped into the total. */
      ls.forEach(function (it) {
        var now = Number(it.price);
        if (seen[it.id] != null && seen[it.id] !== now) tell('The price of ' + it.title + ' changed from ' + money(seen[it.id]) + ' to ' + money(now) + ' while you were here. The total below is the new one. Nothing was ordered yet.');
        seen[it.id] = now;
      });
      var pickOnly = ls.filter(function (it) { return it.pickupOnly; });
      var canPick = !!S.pickup, stuck = pickOnly.length && !canPick ? pickOnly[0] : null;
      shipRadio.disabled = pickOnly.length > 0;
      if (pickOnly.length && canPick) pickRadio.checked = true;
      if (!canPick && pickRadio.checked) shipRadio.checked = true;
      var m = method(), t = totals(ls, m);
      $('[data-co-shipprice]').textContent = GT.shipping(t.sub, 'ship', S) ? money(GT.shipping(t.sub, 'ship', S)) : 'Free';
      $('[data-co-shipnote]').textContent = pickOnly.length ? pickOnly[0].title + ' is pickup only, so this order is a pickup.' : 'Anywhere in the US.';
      addr.hidden = m === 'pickup';
      phoneLabel.innerHTML = m === 'pickup' ? 'Mobile number' : 'Mobile number <span class="opt">(optional)</span>';
      alertEl.innerHTML = (stuck ? '<p class="notice notice--bad">' + esc(stuck.title) + ' can only be picked up, and pickup is paused for now. Take it out of your cart to finish checking out. <button class="linkbtn" type="button" data-bag-remove="' + esc(stuck.id) + '">Remove ' + esc(stuck.title) + '</button></p>' : '') +
        notes.map(function (msg) { return '<p class="notice notice--bad">' + esc(msg) + '</p>'; }).join('');
      /* The button never looks ready when the order cannot go through, and the reason sits right under it. */
      btn.disabled = !!stuck || !!checkout.placing;
      why.hidden = !stuck; why.textContent = stuck ? 'This order cannot be placed while ' + stuck.title + ' is in your cart. It is pickup only, and pickup is paused.' : '';
      sumEl.innerHTML = '<h2>Your order</h2>' + ls.map(function (it) { return lineHtml(it, true); }).join('') +
        '<div class="sum" style="margin-top:16px"><div><span>Subtotal</span><span>' + money(t.sub) + '</span></div><div><span>' + (m === 'pickup' ? 'Pickup in Mesquite' : 'Shipping') + '</span><span>' + (t.ship ? money(t.ship) : 'Free') + '</span></div>' +
        '<div class="sum__total"><span>Total</span><span>' + money(t.total) + '</span></div></div>';
    }
    checkout.draw = draw;
    if (!checkout.wired) {
      checkout.wired = true;
      form.addEventListener('change', function (e) { if (e.target.name === 'method') draw(); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (checkout.placing) return;
        var ls = lines(), m = method(), f = form.elements, ok = true, first = null;
        function chk(input, msg) { var good = setErr(input, msg); if (!good && !first) first = input; ok = ok && good; }
        chk(f.name, f.name.value.trim().length < 2 ? 'Type your full name.' : '');
        chk(f.email, !GT.emailOk(f.email.value) ? 'Type an email like you@example.com.' : '');
        var digits = f.phone.value.replace(/\D/g, '');
        chk(f.phone, m === 'pickup' && digits.length < 10 ? 'Add a mobile number so pickup can be set up by text.' : (digits.length && digits.length < 10 ? 'That number looks short. Use 10 digits.' : ''));
        if (m === 'ship') {
          chk(f.street, f.street.value.trim().length < 4 ? 'Type your street address.' : '');
          chk(f.city, f.city.value.trim().length < 2 ? 'Type your city.' : '');
          chk(f.state, !f.state.value ? 'Pick your state.' : '');
          chk(f.zip, !/^\d{5}(-\d{4})?$/.test(f.zip.value.trim()) ? 'Five numbers, like 75149.' : '');
        }
        if (!ok) { first.focus(); return; }
        if (!ls.length || (ls.some(function (it) { return it.pickupOnly; }) && m !== 'pickup')) { draw(); alertEl.scrollIntoView({ block: 'center' }); return; }
        var t = totals(ls, m);
        checkout.placing = true; btn.disabled = true; btn.textContent = 'Placing your order';
        var again = function () { checkout.placing = false; btn.textContent = 'Place practice order'; };
        GT.shop.placeOrder({
          /* Each line carries the price this buyer was shown. If the shop's price is different by now, the order is not placed. */
          items: ls.map(function (it) { return { id: it.id, title: it.title, price: Number(it.price), sizeTag: it.sizeTag || '' }; }),
          subtotal: t.sub, shipping: t.ship, total: t.total, method: m,
          buyer: { name: f.name.value.trim(), email: f.email.value.trim().toLowerCase(), phone: f.phone.value.trim() },
          address: m === 'ship' ? { street: f.street.value.trim(), apt: f.apt.value.trim(), city: f.city.value.trim(), state: f.state.value.trim().toUpperCase(), zip: f.zip.value.trim() } : null,
          note: f.note.value.trim()
        }).then(function (r) {
          if (r.ok) { checkout.done = true; GT.bag.clear(); location.href = GT.url('thanks.html?order=' + encodeURIComponent(r.order.id)); return; }
          again();
          var gone = r.gone || [], changed = r.repriced || [];
          if (gone.length) {
            var names = gone.map(function (id) { var x = find(id); return x ? x.title : 'A piece'; });
            tell(names.join(', ') + (names.length > 1 ? ' were' : ' was') + ' just bought by someone else, so ' + (names.length > 1 ? 'they are' : 'it is') + ' out of your cart. Nothing was ordered yet. Check your order and try again.');
            gone.forEach(GT.bag.remove);
          }
          if (!gone.length && !changed.length) tell('The order did not go through. Nothing was ordered. Try again.');
          /* A price that moved is picked up by this reload, which says so above the form. */
          return refresh().then(function () { alertEl.scrollIntoView({ block: 'center' }); });
        }).catch(function () {
          again(); tell('The order did not go through. Nothing was ordered. Try again.'); draw(); alertEl.scrollIntoView({ block: 'center' });
        });
      });
    }
    draw();
  }

  /* The order page tells the truth about where the order stands: placed, sent, picked up, cancelled or returned. */
  function thanks() {
    var box = $('[data-thanks]'), id = new URLSearchParams(location.search).get('order');
    var none = function () {
      box.gtHtml = '';
      box.innerHTML = '<p class="eyebrow">Orders</p><h1>No order matches that link.</h1><p class="page__lede">Check the link you followed. If you placed an order and need a hand, <a class="tapl" href="' + esc(GT.url('contact.html')) + '">write to us</a>.</p>';
    };
    if (!id) return none();
    GT.shop.order(id).then(function (o) {
      if (!o) return none();
      var buyer = o.buyer || {}, addr = o.address || {}, pickup = o.method === 'pickup', pr = !!o.practice, st = o.status;
      var state = st === 'cancelled' ? 'cancelled' : st === 'returned' ? 'returned' : st === 'shipped' ? 'sent' : st === 'done' ? 'picked up' : 'placed';
      var off = state === 'cancelled' || state === 'returned';
      var where = pickup ? '' : [addr.street, addr.apt, addr.city, [addr.state, addr.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      var next = state === 'cancelled' ? 'Nothing from it will be sent.' + (pr ? '' : ' Questions about it?')
        : state === 'returned' ? 'The order came back to the shop.' + (pr ? '' : ' Questions about it?')
        : state === 'sent' ? (pr ? 'It was marked as shipped.' : 'It is on its way to ' + where + '.') + (o.tracking ? ' Tracking number: ' + o.tracking + '.' : '')
        : state === 'picked up' ? 'It was picked up in Mesquite.'
        : pickup ? (pr ? 'On a real order: ' : '') + (S.pickupNote || 'You will get a text to set the pickup time and place.')
        : (pr ? 'A real order would go out within ' : 'It goes out within ') + (S.shipDays || 3) + ' business days to ' + where + '.';
      var head = off ? 'This order was ' + state + '.' : 'Thank you, ' + esc(String(buyer.name || '').split(' ')[0] || 'friend') + '.';
      var html = '<p class="eyebrow">' + (pr ? 'Practice order ' : 'Order ') + state + '</p><h1>' + head + '</h1>' +
        '<p class="thanks__no">Order ' + esc(o.id) + '</p>' +
        (pr ? '<p class="notice" style="margin-bottom:18px">This was a practice order. Nothing was charged and nothing will ship.</p>' : '') +
        '<p class="page__lede">' + esc(next) + (off && !pr ? ' <a class="tapl" href="' + esc(GT.url('contact.html')) + '">Write to us</a>.' : '') + '</p>' +
        '<div style="margin-top:28px">' + (o.items || []).map(function (l) { return '<div class="sum" style="padding:12px 0;border-bottom:1px solid var(--line)"><div><span><b>' + esc(l.title) + '</b> <small>' + esc(l.sizeTag) + '</small></span><span>' + money(l.price) + '</span></div></div>'; }).join('') +
        '<div class="sum" style="margin-top:14px"><div><span>' + (pickup ? 'Pickup in Mesquite' : 'Shipping') + '</span><span>' + (o.shipping ? money(o.shipping) : 'Free') + '</span></div><div class="sum__total"><span>Total</span><span>' + money(o.total) + '</span></div></div></div>' +
        /* The one moment a buyer is sure to be looking: offer the list here, with their own address already typed. */
        (off ? '' : '<form class="soldnews thanks__news" data-news="thanks" novalidate><label for="thanks-email">Hear about the next drop</label><p class="hint">Join the list and get an email when new pieces are about to land.</p>' +
          '<div class="news__row"><input id="thanks-email" name="email" type="email" autocomplete="email" inputmode="email" value="' + esc(buyer.email || '') + '" required><button class="btn" type="submit">Join the list</button></div><p class="form-msg" data-news-msg role="status"></p></form>');
      /* Rewritten only when the order itself changed, so a sign-up message stays where it is. */
      if (box.gtHtml === html) return;
      box.gtHtml = html; box.innerHTML = html;
    }).catch(none);
  }

  function forms() {
    /* Every sign-up box works the same way: the home band, the footer, a sold piece. */
    document.addEventListener('submit', function (e) {
      var news = e.target.closest ? e.target.closest('[data-news]') : null; if (!news) return;
      e.preventDefault();
      var msg = $('[data-news-msg]', news), inp = news.elements.email;
      GT.shop.subscribe(inp.value, news.dataset.news || 'home').then(function (r) {
        msg.classList.remove('is-bad'); msg.textContent = r.already ? 'That email is already on the list.' : 'You are on the list. You will hear about the next drop.' + (GT.practice ? ' This is a practice shop, so no email was sent.' : '');
        if (!r.already) inp.value = '';
      }).catch(function (err) { msg.classList.add('is-bad'); msg.textContent = err.message; inp.focus(); });
    });
    var ct = $('[data-contact]');
    if (ct) ct.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = ct.elements, ok = true, first = null, msg = $('[data-contact-msg]');
      function chk(input, m) { var good = setErr(input, m); if (!good && !first) first = input; ok = ok && good; }
      chk(f.name, f.name.value.trim().length < 2 ? 'Type your name.' : '');
      chk(f.email, !GT.emailOk(f.email.value) ? 'Type an email like you@example.com.' : '');
      chk(f.message, f.message.value.trim().length < 5 ? 'Type your message.' : '');
      if (!ok) { first.focus(); return; }
      var email = f.email.value.trim();
      GT.shop.sendMessage({ name: f.name.value.trim(), email: email.toLowerCase(), order: f.order.value.trim(), message: f.message.value.trim() }).then(function () {
        ct.reset(); msg.textContent = GT.practice ? 'Saved. This is a practice shop, so nothing was emailed. The message is on the seller side, under Messages.' : 'Sent. The reply will come to ' + email + '.';
      });
    });
  }

  /* ---------- start ---------- */
  function route() {
    if (page === 'home') home();
    else if (page === 'shop') shop();
    else if (page === 'item') item();
    else if (page === 'checkout') checkout();
    else if (page === 'thanks') thanks();
  }
  function load() { return Promise.all([GT.shop.settings(), GT.shop.items()]).then(function (r) { S = r[0]; ITEMS = r[1]; }); }
  function refresh() { return load().then(function () { applySettings(); renderBag(); route(); }); }

  chrome(); forms();
  load().then(function () {
    applySettings(); renderBag(); route();
    document.documentElement.classList.add('is-ready');
  }).catch(function (err) {
    console.error(err);
    var box = $('#main .wrap') || $('#main'), n = document.createElement('p');
    n.className = 'notice notice--bad notice--top'; n.setAttribute('role', 'alert'); n.textContent = 'The shop could not load. Reload the page to try again.';
    if (box) box.insertBefore(n, box.firstChild);
    $$('.grid').forEach(function (g) { g.classList.add('is-off'); });
    /* This message stands in for the plainer one the page shows when a script never arrives. */
    document.documentElement.classList.remove('own-rack', 'hero-wait', 'no-shop');
  });
  document.addEventListener('gt:changed', refresh);
  document.addEventListener('gt:bag', function () {
    renderBag();
    if (page === 'checkout' && checkout.draw) checkout.draw();
    if (page === 'item' && item.label) item.label();
  });
})();
