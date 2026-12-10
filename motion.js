/* Innovine motion layer. Tags elements, then CSS (motion.css) does the moving.
   Without this file the site renders fully, just without motion. */
(function () {
  window.__innovineMotion = true;
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };

  // Delays that shrink as a group goes on: a wave, not a metronome.
  function wave(i, n, total) { var t = n > 1 ? i / (n - 1) : 0; return Math.round(total * (1 - (1 - t) * (1 - t))); }

  /* ---- 1. Hero entrance ------------------------------------------------ */
  function splitWords(el) {
    var walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], n;
    while ((n = walker.nextNode())) if (n.nodeValue.trim()) nodes.push(n);
    var words = [];
    nodes.forEach(function (node) {
      var frag = doc.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(doc.createTextNode(part)); return; }
        var s = doc.createElement('span'); s.className = 'w'; s.textContent = part;
        frag.appendChild(s); words.push(s);
      });
      node.parentNode.replaceChild(frag, node);
    });
    return words;
  }

  var heroCol = doc.querySelector('.hero, .ab-hero, .nv-hero .wrap > div:first-child, .rl-hero .wrap');
  if (heroCol) {
    var t = 0;
    Array.prototype.slice.call(heroCol.children).forEach(function (el) {
      if (el.classList.contains('vine')) return;
      if (/^H1$/.test(el.tagName) && !el.closest('.rl-hero')) {
        el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
        el.setAttribute('data-enter', 'split');
        var words = splitWords(el), span = Math.min(560, words.length * 55);
        words.forEach(function (w, i) { w.setAttribute('aria-hidden', 'true'); w.style.setProperty('--d', wave(i, words.length, span) + 'ms'); });
        t = Math.round(span * 0.55);
      } else {
        el.setAttribute('data-enter', '');
        el.style.setProperty('--d', t + 'ms');
        t += t < 200 ? 110 : 70;
      }
    });
  }
  $('.hero-phones .phone').forEach(function (p, i) { p.setAttribute('data-enter', ''); p.style.setProperty('--d', (260 + i * 140) + 'ms'); });
  var vine = doc.querySelector('.vine');
  if (vine) {
    vine.setAttribute('data-enter', '');
    // Leaves open as the stem draws past them (each carries its position on the path, 0..1).
    $('.leaf, .bud', vine).forEach(function (l) { l.style.setProperty('--d', Math.round(150 + 1800 * parseFloat(l.getAttribute('data-at') || 1)) + 'ms'); });
  }

  /* ---- 2. Arrows that nudge on hover ----------------------------------- */
  $('a').forEach(function (a) {
    var last = a.lastChild;
    if (last && last.nodeType === 3 && /→\s*$/.test(last.nodeValue)) {
      last.nodeValue = last.nodeValue.replace(/→\s*$/, '');
      var s = doc.createElement('span'); s.className = 'arr'; s.setAttribute('aria-hidden', 'true'); s.textContent = '→';
      a.appendChild(s);
    }
  });

  /* ---- 3. Scroll reveal ------------------------------------------------ */
  // Whole blocks first; groups only where no block already covers them. One entrance per container.
  var blocks = '.section-head, .nv .head, .rl-sec .head, .ab-sec > .wrap > h2, .split > *, .contact > div:first-child, .bigquote, .cta-box, .rl-cta, .rl-card, .ab-next, .ab-phil, .lf, .rl-note, .steps, #about > .wrap > .actions';
  var groups = '.apps, .values, .pillars, .screens, .stats, .tgrid, .deploy-grid, .diffs, .rl-grid, .ab-products, .formats, .rl-formats, .contact dl, .cinfo';
  var targets = [];
  function tag(el, kind) {
    if (el.closest('[data-reveal], .hero, .ab-hero, .nv-hero, .rl-hero') || el.querySelector('[data-reveal]')) return;
    el.setAttribute('data-reveal', kind); targets.push(el);
  }
  $(blocks).forEach(function (el) { tag(el, /head|H2/.test(el.className + el.tagName) ? 'head' : 'block'); });
  $(groups).forEach(function (g) { Array.prototype.slice.call(g.children).forEach(function (c) { tag(c, 'item'); }); });

  // Navigate journey: each dot lights as the line passes it.
  $('.steps').forEach(function (s) {
    var steps = $('.step', s);
    steps.forEach(function (st, i) { st.style.setProperty('--d', Math.round(120 + 1100 * i / Math.max(1, steps.length - 1)) + 'ms'); });
  });

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      var hits = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      hits.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
      hits.forEach(function (el, i) {
        if (!el.classList.contains('steps')) el.style.setProperty('--d', wave(i, hits.length, Math.min(320, hits.length * 70)) + 'ms');
        el.classList.add('in'); io.unobserve(el);
        $('.stat strong', el).concat(el.matches('.stat') ? $('strong', el) : []).forEach(countUp);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
    targets.forEach(function (el) { io.observe(el); });
  } else {
    targets.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---- 4. Count-up for outcome numbers --------------------------------- */
  function countUp(el) {
    if (reduce || el.dataset.counted) return;
    el.dataset.counted = '1';
    var text = el.textContent, m = text.match(/^(\D*)(\d+)(.*)$/);
    if (!m || +m[2] < 2) return;
    var pre = m[1], end = +m[2], post = m[3], start = null, dur = 1400;
    el.setAttribute('aria-label', text);
    function frame(now) {
      if (start === null) start = now;
      var p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = pre + Math.round(end * e) + post;
      if (p < 1) requestAnimationFrame(frame);
    }
    el.textContent = pre + '0' + post;
    setTimeout(function () { requestAnimationFrame(frame); }, 200);
  }

  /* ---- 5. Header lift + progress bar ----------------------------------- */
  var header = doc.querySelector('body > header');
  var bar = doc.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true'); doc.body.appendChild(bar);
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { header && header.classList.toggle('scrolled', window.scrollY > 8); ticking = false; });
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---- 6. Mobile menu: keep aria-expanded honest ----------------------- */
  var mb = doc.querySelector('.menu-btn'), tabs = doc.querySelector('.tabs');
  if (mb && tabs) {
    mb.setAttribute('aria-expanded', 'false');
    mb.addEventListener('click', function () { setTimeout(function () { mb.setAttribute('aria-expanded', tabs.classList.contains('open')); }); });
    $('a', tabs).forEach(function (a) { a.addEventListener('click', function () { tabs.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); }); });
  }

  /* ---- 7. Navigate hero phones drift with the pointer ------------------ */
  var phonesBox = doc.querySelector('.hero-phones');
  if (phonesBox && !reduce && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var hero = phonesBox.closest('.nv-hero'), phones = $('.phone', phonesBox);
    var base = phones.map(function (p) { return getComputedStyle(p).transform === 'none' ? '' : getComputedStyle(p).transform; });
    var depth = [10, 18], tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    function step() {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;   // critically damped follow, no overshoot
      phones.forEach(function (p, i) { p.style.transform = base[i] + ' translate3d(' + (cx * depth[i]).toFixed(2) + 'px,' + (cy * depth[i]).toFixed(2) + 'px,0)'; });
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(step) : 0;
    }
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(step);
    });
    hero.addEventListener('pointerleave', function () { tx = ty = 0; if (!raf) raf = requestAnimationFrame(step); });
  }
})();
