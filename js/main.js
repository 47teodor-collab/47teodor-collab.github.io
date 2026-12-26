(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var ids = slides.map(function (s) { return s.id; });
  var cur = -1, busy = false, gateOpen = false;
  var lang = 'uk';

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pad(n, l) { return String(n).padStart(l || 2, '0'); }
  function stop(el) { el.getAnimations().forEach(function (a) { a.cancel(); }); }

  /* =========================================================
     1. Split text into letters / words so it can scatter
     ========================================================= */
  var EXCLUDE = '.slot, .btn, .term, .telemetry, .spec, .contact, .badge, .uav-meta, figcaption, .hero-hud, .pv-tabs, .pv-stage, [data-count]';
  var WS = /([ \t\n\r]+)/;   // not \s — keeps &nbsp; joined

  function split(el, mode) {
    if (el.dataset.split || el.closest(EXCLUDE)) return;
    el.dataset.split = mode;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          if (!n.textContent.trim()) return;
          var frag = document.createDocumentFragment();
          n.textContent.split(WS).forEach(function (part) {
            if (!part) return;
            if (WS.test(part) && !part.trim()) { frag.appendChild(document.createTextNode(part)); return; }
            if (mode === 'w') {
              var w = document.createElement('span'); w.className = 'w'; w.textContent = part; frag.appendChild(w);
            } else {
              var wd = document.createElement('span'); wd.className = 'wd';
              Array.from(part).forEach(function (c) {
                var ch = document.createElement('span'); ch.className = 'ch'; ch.textContent = c; wd.appendChild(ch);
              });
              frag.appendChild(wd);
            }
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.matches('[data-count], .redact, br, sub')) {
          walk(n);
        }
      });
    })(el);
  }
  var CHARS = 'h1, h2, h3, .kicker, .sec-head .code, .sec-head .meta', WORDS = 'p, .checks li, .legend span, .lang-row span';
  function splitAll(root) {
    root.querySelectorAll(CHARS).forEach(function (el) { split(el, 'c'); });
    root.querySelectorAll(WORDS).forEach(function (el) { split(el, 'w'); });
    // blocks that contain split text must not be clipped while letters fly in
    root.querySelectorAll('[data-fx]').forEach(function (el) {
      if (el.querySelector('.ch, .w')) el.dataset.fxText = '1';
    });
  }

  /* =========================================================
     1b. Two languages: Ukrainian lives in the HTML, English in data-en
     ========================================================= */
  var deck = document.getElementById('deck');
  var translatable = Array.prototype.slice.call(document.querySelectorAll('[data-en]'));
  translatable.forEach(function (el) { el._uk = el.innerHTML; });

  function applyLang(l) {
    lang = l;
    document.documentElement.lang = l;
    document.title = l === 'en' ? 'Teodor Makagon — Aero / UAV' : 'Теодор Макагон — Aero / UAV';
    translatable.forEach(function (el) {
      el.innerHTML = l === 'en' ? el.dataset.en : el._uk;
      delete el.dataset.split;
    });
    window.Catalog.render(l);
    splitAll(deck);
    document.querySelectorAll('.pager button').forEach(function (b, i) {
      var t = l === 'en' ? slides[i].dataset.titleEn : slides[i].dataset.title;
      b.setAttribute('aria-label', t);
      b.querySelector('span').textContent = pad(i) + ' ' + t;
    });
    document.querySelectorAll('.lang-switch button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.lang === l);
    });
    placeLock();
    try { localStorage.setItem('lang', l); } catch (e) { /* private window */ }
    document.dispatchEvent(new CustomEvent('lang:change', { detail: { lang: l } }));
  }
  function switchLang(l) {
    if (l === lang || busy) return;
    var s = slides[cur];
    if (reduced || !s) { applyLang(l); if (s) s.querySelectorAll('[data-count]').forEach(countUp); return; }
    busy = true;
    textOut(s, 1);
    setTimeout(function () {
      applyLang(l); textIn(s, 1);
      s.querySelectorAll('[data-count]').forEach(countUp);
      setTimeout(function () { busy = false; }, 600);
    }, OUT);
  }

  /* =========================================================
     2. Text scatter / assemble
     ========================================================= */
  function textOut(slide, dir) {
    slide.querySelectorAll('.ch, .w').forEach(function (u) {
      stop(u);
      var c = u.classList.contains('ch'), k = c ? 1 : 0.55;
      var tf = 'translate(' + rnd(-280, 280) * k + 'px,' + (-dir * rnd(90, 340) * k + rnd(-50, 50)) + 'px) rotate(' + rnd(-110, 110) * k + 'deg) scale(' + rnd(0.3, 1.8) + ')';
      u.animate(
        [{ transform: 'none', opacity: 1, filter: 'blur(0px)' },
         { transform: tf, opacity: 0, filter: c ? 'blur(6px)' : 'blur(0px)' }],
        { duration: rnd(300, 450), delay: rnd(0, 120), easing: 'cubic-bezier(.55,0,.85,.35)', fill: 'forwards' });
    });
  }
  function textIn(slide, dir) {
    slide.querySelectorAll('.ch, .w').forEach(function (u) {
      stop(u);
      var c = u.classList.contains('ch'), k = c ? 1 : 0.55;
      var tf = 'translate(' + rnd(-320, 320) * k + 'px,' + (dir * rnd(120, 380) * k + rnd(-60, 60)) + 'px) rotate(' + rnd(-140, 140) * k + 'deg) scale(' + rnd(0.2, 2.2) + ')';
      u.animate(
        [{ transform: tf, opacity: 0, filter: c ? 'blur(8px)' : 'blur(0px)' },
         { transform: 'none', opacity: 1, filter: 'blur(0px)' }],
        { duration: rnd(650, 1050), delay: rnd(40, 520), easing: 'cubic-bezier(.16,.84,.24,1)', fill: 'backwards' });
    });
  }

  /* blocks: cards, panels, media slots */
  function blocksOut(slide, dir) {
    slide.querySelectorAll('[data-fx]').forEach(function (b, i) {
      stop(b);
      b.animate(
        [{ opacity: 1, transform: 'none', filter: 'blur(0px)' },
         { opacity: 0, transform: 'translateY(' + (-dir * 40) + 'px) scale(.97)', filter: 'blur(4px)' }],
        { duration: 380, delay: i * 25, easing: 'ease-in', fill: 'forwards' });
    });
  }
  function blocksIn(slide, dir) {
    slide.querySelectorAll('[data-fx]').forEach(function (b, i) {
      stop(b);
      var from = { opacity: 0, transform: 'translateY(' + dir * 50 + 'px) scale(.96)' };
      var to = { opacity: 1, transform: 'none' };
      if (!b.dataset.fxText) { from.clipPath = 'inset(0 0 100% 0)'; to.clipPath = 'inset(0 0 0% 0)'; }
      b.animate([from, to], { duration: 850, delay: 120 + i * 70, easing: 'cubic-bezier(.16,.84,.24,1)', fill: 'backwards' });
    });
  }

  /* =========================================================
     3. Hero photo: zoom into the face on exit, out of it on enter
     ========================================================= */
  var media = document.getElementById('heroMedia');
  var wrap = document.getElementById('heroImgWrap');

  function heroOut() {
    media.classList.remove('ready');
    stop(wrap);
    wrap.animate(
      [{ transform: 'scale(1)', filter: 'blur(0px) brightness(1)', opacity: 1 },
       { transform: 'scale(2.8)', filter: 'blur(16px) brightness(1.7)', opacity: 0 }],
      { duration: 620, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' });
  }
  function heroIn() {
    stop(wrap);
    wrap.animate(
      [{ transform: 'scale(2.4)', filter: 'blur(16px) brightness(1.6)', opacity: 0 },
       { transform: 'scale(1)', filter: 'blur(0px) brightness(1)', opacity: 1 }],
      { duration: 1200, easing: 'cubic-bezier(.16,.84,.24,1)', fill: 'backwards' });
    setTimeout(function () { if (cur === 0) media.classList.add('ready'); }, 650);
  }

  /* target lock on the centre person — coordinates in the 2000×1334 photo */
  var IMG = { w: 2000, h: 1334 }, POS = [0.45, 0.30], BLEED = 14;
  var FACE = { x: 832, y: 236, w: 128, h: 128 }, FOCUS = { x: 893, y: 330 };
  var lock = document.getElementById('lock'), lockH = document.getElementById('lockH'), lockV = document.getElementById('lockV');
  var tag = lock.querySelector('.lock-tag');

  function placeLock() {
    var w = media.clientWidth + BLEED * 2, h = media.clientHeight + BLEED * 2;
    var s = Math.max(w / IMG.w, h / IMG.h);
    var ox = (w - IMG.w * s) * POS[0] - BLEED, oy = (h - IMG.h * s) * POS[1] - BLEED;
    var lx = ox + FACE.x * s, ly = oy + FACE.y * s;
    lock.style.left = lx + 'px'; lock.style.top = ly + 'px';
    lock.style.width = FACE.w * s + 'px'; lock.style.height = FACE.h * s + 'px';
    lockH.style.top = ly + FACE.h * s / 2 + 'px';
    lockV.style.left = lx + FACE.w * s / 2 + 'px';
    media.style.setProperty('--fx', ox + FOCUS.x * s + 'px');
    media.style.setProperty('--fy', oy + FOCUS.y * s + 'px');
    var below = lx + FACE.w * s + 14 + tag.offsetWidth > media.clientWidth - 8;
    tag.style.left = below ? '0' : '';
    tag.style.top = below ? 'calc(100% + 10px)' : '';
  }
  window.addEventListener('resize', placeLock);

  /* subtle parallax on the photo */
  if (!reduced) {
    window.addEventListener('mousemove', function (e) {
      if (cur !== 0) return;
      var x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
      media.style.setProperty('--px', (-x * 18).toFixed(1) + 'px');
      media.style.setProperty('--py', (-y * 12).toFixed(1) + 'px');
    });
  }

  /* =========================================================
     4. Counters, gauges, misc
     ========================================================= */
  function countUp(el) {
    var target = +el.dataset.count, suf = el.dataset.suffix || '', l = +(el.dataset.pad || 0), t0 = null;
    function step(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / 1400), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pad(Math.round(target * e), l) + suf;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  var ticks = document.querySelector('.g-ticks');
  if (ticks) {
    var ns = 'http://www.w3.org/2000/svg';
    for (var i = 0; i < 45; i++) {
      var a = i / 45 * Math.PI * 2, major = i % 5 === 0, r2 = major ? 98 : 94;
      var ln = document.createElementNS(ns, 'line');
      ln.setAttribute('x1', 100 + 90 * Math.cos(a)); ln.setAttribute('y1', 100 + 90 * Math.sin(a));
      ln.setAttribute('x2', 100 + r2 * Math.cos(a)); ln.setAttribute('y2', 100 + r2 * Math.sin(a));
      ln.setAttribute('stroke', major ? 'rgba(120,200,255,.6)' : 'rgba(120,200,255,.25)');
      ticks.appendChild(ln);
    }
  }

  var clock = document.getElementById('clock');
  function tick() { clock.textContent = new Date().toISOString().substr(11, 8) + ' UTC'; }
  tick(); setInterval(tick, 1000);

  /* global transition effects */
  var sweepEl = document.getElementById('sweep'), grid = document.getElementById('gridBg'), gridY = 0;
  function sweep(dir) {
    if (reduced) return;
    sweepEl.animate(
      [{ transform: 'translateY(' + (dir > 0 ? 0 : innerHeight) + 'px)', opacity: 0 },
       { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 },
       { transform: 'translateY(' + (dir > 0 ? innerHeight : 0) + 'px)', opacity: 0 }],
      { duration: 900, easing: 'cubic-bezier(.4,0,.2,1)' });
    var from = gridY; gridY -= dir * 160;
    grid.animate([{ backgroundPosition: '0 ' + from + 'px' }, { backgroundPosition: '0 ' + gridY + 'px' }],
      { duration: 1100, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  }

  /* =========================================================
     5. Navigation UI
     ========================================================= */
  var pager = document.getElementById('pager');
  slides.forEach(function (s, i) {
    var b = document.createElement('button');
    b.dataset.go = s.id;
    b.innerHTML = '<span></span><i></i>';
    pager.appendChild(b);
  });
  var altEl = document.getElementById('alt'), secEl = document.getElementById('secNo'), altNow = 0;

  function updateUI() {
    var id = ids[cur];
    document.querySelectorAll('[data-go]').forEach(function (a) {
      if (a.closest('.nav ul') || a.closest('.pager')) a.classList.toggle('active', a.dataset.go === id);
    });
    secEl.textContent = pad(cur);
    var from = altNow, to = cur * 1500, t0 = null;
    altNow = to;
    (function step(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / 900);
      altEl.textContent = pad(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))), 5);
      if (p < 1) requestAnimationFrame(step);
    })(performance.now());
    setHash();
  }

  function setHash() {
    var id = ids[cur];
    history.replaceState(null, '', cur === 0 ? location.pathname : '#' + id + (id === 'project' ? '/' + window.Catalog.current() : ''));
  }

  /* =========================================================
     6. Slide controller
     ========================================================= */
  var OUT = reduced ? 0 : 480;

  function go(target) {
    if (gateOpen || busy || target === cur || target < 0 || target >= slides.length) return;
    busy = true;
    var dir = target > cur ? 1 : -1;
    var from = slides[cur], to = slides[target], delay = from ? OUT : 0;

    if (from && !reduced) {
      textOut(from, dir); blocksOut(from, dir);
      if (from.id === 'hero') heroOut();
    }
    if (from) sweep(dir);

    setTimeout(function () {
      if (from) { from.classList.remove('active', 'in'); }
      to.classList.add('active');
      var body = to.querySelector('.slide-body'); if (body) body.scrollTop = 0;
      cur = target;
      if (!reduced) {
        textIn(to, dir); blocksIn(to, dir);
        if (to.id === 'hero') heroIn();
      } else if (to.id === 'hero') media.classList.add('ready');
      setTimeout(function () { to.classList.add('in'); }, 250);
      to.querySelectorAll('[data-count]').forEach(countUp);
      updateUI();
      document.dispatchEvent(new CustomEvent('slide:change', { detail: { id: to.id, index: cur } }));
    }, delay);

    setTimeout(function () { busy = false; }, delay + (reduced ? 200 : 850));
  }
  /* pick a drone; on the 3D screen the text scatters and reassembles */
  var info = document.getElementById('pvInfo'), pick = 0;
  function showProject(id) {
    if (!window.Catalog.get(id) || id === window.Catalog.current()) return;
    var live = ids[cur] === 'project' && !reduced, mine = ++pick;
    if (live) textOut(info, 1);
    setTimeout(function () {
      if (mine !== pick) return;
      window.Catalog.select(id);
      splitAll(info);
      if (live) { textIn(info, 1); setHash(); }
      document.dispatchEvent(new CustomEvent('project:change', { detail: { id: id } }));
    }, live ? 330 : 0);
  }

  function next() { go(cur + 1); }
  function prev() { go(cur - 1); }

  /* clicks on anything with data-go */
  document.addEventListener('click', function (e) {
    var l = e.target.closest('.lang-switch [data-lang]');
    if (l) { switchLang(l.dataset.lang); return; }
    var tab = e.target.closest('[data-tab]');
    if (tab) {
      showProject(tab.dataset.tab);
      return;
    }
    var g = e.target.closest('[data-go]');
    if (!g) return;
    e.preventDefault();
    if (busy) return;
    if (g.dataset.project) showProject(g.dataset.project);
    go(ids.indexOf(g.dataset.go));
  });

  /* wheel: inner content scrolls first, then the page flips.
     A continuous gesture (trackpad inertia) only ever flips once. */
  var lastWheel = 0, acc = 0, gestureUsed = false;
  function bodyOf() { return slides[cur] && slides[cur].querySelector('.slide-body'); }
  function canScroll(el, dir) {
    if (!el) return false;
    return dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2;
  }
  window.addEventListener('wheel', function (e) {
    var now = performance.now(), gap = now - lastWheel;
    lastWheel = now;
    if (gap > 220) { gestureUsed = false; acc = 0; }
    if (e.target.closest && e.target.closest('input')) return;
    var dir = e.deltaY > 0 ? 1 : -1;
    if (canScroll(bodyOf(), dir)) { gestureUsed = true; return; }   // let the content scroll
    e.preventDefault();
    if (busy || gestureUsed) return;
    acc += e.deltaY;
    if (Math.abs(acc) > 30) { gestureUsed = true; acc = 0; dir > 0 ? next() : prev(); }
  }, { passive: false });

  /* touch swipe */
  var ty = null, tx = 0, atTop = true, atBottom = true;
  window.addEventListener('touchstart', function (e) {
    if (e.target.closest('input, #pvCanvas') || e.touches.length > 1) { ty = null; return; }
    ty = e.touches[0].clientY; tx = e.touches[0].clientX;
    var b = bodyOf();
    atTop = !b || b.scrollTop <= 2;
    atBottom = !b || b.scrollTop + b.clientHeight >= b.scrollHeight - 2;
  }, { passive: true });
  window.addEventListener('touchend', function (e) {
    if (ty === null) return;
    var dy = ty - e.changedTouches[0].clientY, dx = tx - e.changedTouches[0].clientX;
    ty = null;
    if (Math.abs(dy) < 60 || Math.abs(dy) < Math.abs(dx)) return;
    if (dy > 0 && atBottom) next();
    else if (dy < 0 && atTop) prev();
  });

  /* keyboard */
  window.addEventListener('keydown', function (e) {
    if (gateOpen || (e.target.matches && e.target.matches('input, textarea'))) return;
    var k = e.key;
    if (k === ' ' && e.target.closest && e.target.closest('button, a')) return;   // space presses the button
    if (k === 'ArrowDown' || k === 'PageDown' || k === ' ') { if (!canScroll(bodyOf(), 1)) { e.preventDefault(); next(); } }
    else if (k === 'ArrowUp' || k === 'PageUp') { if (!canScroll(bodyOf(), -1)) { e.preventDefault(); prev(); } }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(slides.length - 1);
  });

  function fromHash() {
    var h = location.hash.slice(1).split('/');
    if (h[0] === 'project' && h[1]) showProject(h[1]);
    return Math.max(0, ids.indexOf(h[0]));
  }
  window.addEventListener('hashchange', function () { go(fromHash()); });

  /* =========================================================
     7. Start: choose a language, then the halves slide apart.
        A direct link to a screen skips the question once answered.
     ========================================================= */
  var gate = document.getElementById('gate'), saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) { /* private window */ }

  if (location.hash && saved) {
    applyLang(saved === 'en' ? 'en' : 'uk');
    go(fromHash());
  } else {
    applyLang(saved === 'en' ? 'en' : 'uk');
    gate.hidden = false; gateOpen = true;
    document.body.classList.add('gated');
    gate.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lang]');
      if (!b || !gateOpen) return;
      applyLang(b.dataset.lang);
      gateOpen = false;
      document.body.classList.remove('gated');
      gate.classList.add('open');
      setTimeout(function () { gate.hidden = true; }, reduced ? 0 : 1100);
      setTimeout(function () { go(fromHash()); }, reduced ? 0 : 250);
    });
  }
})();
