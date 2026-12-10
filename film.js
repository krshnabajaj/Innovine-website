/* Home hero film. A 12-second loop in three beats, taken from the Innovine way:
   01 Simplify the complex      a tangled line straightens into one clear path
   02 Connect the disconnected  healthcare, sport and data dock onto that path
   03 Move life forward         a pulse runs the path, leaves open, the bud lights
   Everything is a pure function of time, so pause, reduced motion and looping are exact. */
(function () {
  var film = document.querySelector('.film');
  if (!film) return;
  var NS = 'http://www.w3.org/2000/svg';
  var $ = function (s) { return film.querySelector(s); };
  var svg = $('svg'), line = $('.f-line'), trail = $('.f-trail'), pulse = $('.f-pulse'), halo = $('.f-halo'), bud = $('.f-bud');
  var caps = film.querySelectorAll('.f-caps li'), segs = film.querySelectorAll('.f-seg i'), btn = $('.f-toggle');
  var T = 12000, BEAT = 4000, N = 64, TAU = Math.PI * 2;

  // ---- easing (same family as motion.css) -------------------------------
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function out(p) { return 1 - Math.pow(1 - p, 4); }                         // strong ease-out
  function inOut(p) { return p < .5 ? 8 * p * p * p * p : 1 - Math.pow(-2 * p + 2, 4) / 2; } // strong ease-in-out
  function back(p) { var c = 1.2; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); } // small overshoot, for things that land
  function mix(a, b, p) { return a + (b - a) * p; }

  // ---- shapes ------------------------------------------------------------
  function tangle(s, t) {
    var a = s * TAU, w = Math.sin(t / 700 + s * 9) * 4;
    return [300 + 165 * Math.sin(3 * a + .6) + 18 * Math.sin(11 * a) + w, 200 + 100 * Math.sin(4 * a + .3) + 12 * Math.cos(9 * a) - w];
  }
  function smooth(s) { return [50 + 500 * s, 285 - 150 * s + 42 * Math.sin(TAU * s)]; }
  function tangent(s) { var a = smooth(Math.max(0, s - .01)), b = smooth(Math.min(1, s + .01)); return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; }
  function pathFrom(pts) { // Catmull-Rom through every point
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' +
        p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

  trail.setAttribute('d', pathFrom(Array.apply(null, Array(N)).map(function (_, i) { return smooth(i / (N - 1)); })));
  var end = smooth(1); bud.setAttribute('cx', end[0]); bud.setAttribute('cy', end[1]);

  // Nodes: what Innovine connects
  var NODES = [
    { s: .2, from: [70, 70], label: 'Healthcare', icon: '<path d="M0 -9v18M-9 0h18"/>' },
    { s: .5, from: [250, 345], label: 'Sport', icon: '<circle class="ic" r="9"/><path d="M-6 -6.5c3.5 3.5 3.5 9.5 0 13M6 -6.5c-3.5 3.5 -3.5 9.5 0 13"/>' },
    { s: .8, from: [560, 330], label: 'Data', icon: '<path d="M-8 8v-6M0 8v-15M8 8v-10"/>' }
  ];
  var nodeLayer = $('.f-nodes');
  NODES.forEach(function (n) {
    n.to = smooth(n.s);
    n.g = el('g', { 'class': 'f-node' }, nodeLayer);
    n.ring = el('circle', { 'class': 'ring', r: 26 }, n.g);
    el('circle', { r: 26 }, n.g);
    var ic = el('g', {}, n.g); ic.innerHTML = n.icon;
    n.text = el('text', { y: 48 }, n.g); n.text.textContent = n.label;
  });

  // Leaves open along the path as the pulse passes them
  var LEAVES = [.1, .34, .64, .9].map(function (s, i) {
    var p = smooth(s), g = el('g', { transform: 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ') rotate(' + (tangent(s) + (i % 2 ? 55 : -55)).toFixed(1) + ')' }, $('.f-leaves'));
    return { s: s, path: el('path', { 'class': 'f-leaf', d: 'M0 0c6-7 20-8 28-2-6 8-20 9-28 2z' }, g) };
  });

  // ---- one frame ---------------------------------------------------------
  function render(t) {
    // whole film fades up at the start of a loop and out at the end
    svg.style.opacity = Math.min(out(seg(t, 0, 500)), 1 - seg(t, 11500, 12000)).toFixed(3);

    // Beat 1: untangle, left to right
    var m = seg(t, 900, 3300), pts = [];
    for (var i = 0; i < N; i++) {
      var s = i / (N - 1), p = inOut(clamp((m - .35 * s) / .65)), a = tangle(s, t), b = smooth(s);
      pts.push([mix(a[0], b[0], p), mix(a[1], b[1], p)]);
    }
    line.setAttribute('d', pathFrom(pts));

    // Beat 2: nodes drift, then dock onto the path one after another
    NODES.forEach(function (n, k) {
      var show = out(seg(t, 4000 + k * 90, 4400 + k * 90));
      var dock = back(seg(t, 4500 + k * 160, 5400 + k * 160));
      var drift = (1 - seg(t, 4500, 5400)) * 6 * Math.sin(t / 500 + k);
      var x = mix(n.from[0], n.to[0], dock), y = mix(n.from[1], n.to[1], dock) + drift;
      var sc = mix(.7, 1, clamp(dock));
      n.g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + sc.toFixed(3) + ')');
      n.g.style.opacity = Math.min(show, 1 - seg(t, 11500, 12000)).toFixed(3);
      n.text.style.opacity = out(seg(t, 5300 + k * 160, 5700 + k * 160)).toFixed(3);
      // ring ripples on landing, and again when the pulse passes
      var land = seg(t, 5300 + k * 160, 6000 + k * 160), pass = seg(t, 8200 + 2200 * inOutInv(n.s), 8900 + 2200 * inOutInv(n.s));
      var r = land > 0 && land < 1 ? land : pass > 0 && pass < 1 ? pass : 0;
      n.ring.setAttribute('r', (26 + 18 * out(r)).toFixed(1));
      n.ring.style.opacity = r ? (1 - r).toFixed(3) : 0;
    });

    // Beat 3: the pulse runs the path, leaves open behind it, the bud lights
    var run = seg(t, 8200, 10400), ps = inOut(run), pp = smooth(ps);
    var pv = run > 0 && run < 1 ? 1 : 0;
    pulse.setAttribute('cx', pp[0].toFixed(1)); pulse.setAttribute('cy', pp[1].toFixed(1));
    halo.setAttribute('cx', pp[0].toFixed(1)); halo.setAttribute('cy', pp[1].toFixed(1));
    pulse.style.opacity = pv; halo.style.opacity = pv;
    trail.style.strokeDashoffset = (1 - ps).toFixed(4);
    trail.style.opacity = (1 - seg(t, 11500, 12000)).toFixed(3);
    LEAVES.forEach(function (l) {
      var at = 8200 + 2200 * inOutInv(l.s), p = back(seg(t, at, at + 600));
      l.path.setAttribute('transform', 'scale(' + Math.max(0, p).toFixed(3) + ')');
      l.path.style.opacity = Math.min(clamp(p * 3), 1 - seg(t, 11500, 12000)).toFixed(3);
    });
    var b = back(seg(t, 10300, 10900));
    bud.setAttribute('r', (9 * Math.max(0, b)).toFixed(2));
    bud.style.opacity = Math.min(clamp(b * 3), 1 - seg(t, 11500, 12000)).toFixed(3);
    if (t > 10300) { halo.setAttribute('cx', end[0]); halo.setAttribute('cy', end[1]); halo.style.opacity = (clamp(b) * (1 - seg(t, 11200, 12000))).toFixed(3); }

    // Captions and progress
    caps.forEach(function (c, k) {
      var a = k * BEAT, inP = out(seg(t, a + 150, a + 550)), outP = seg(t, a + BEAT - 300, a + BEAT);
      c.style.opacity = (inP * (1 - outP)).toFixed(3);
      c.style.translate = '0 ' + ((1 - inP) * 8 - outP * 8).toFixed(1) + 'px';
    });
    segs.forEach(function (s, k) { s.style.transform = 'scaleX(' + seg(t, k * BEAT, (k + 1) * BEAT).toFixed(4) + ')'; });
  }
  // time at which the eased pulse reaches path position s
  function inOutInv(s) { var lo = 0, hi = 1; for (var i = 0; i < 24; i++) { var mid = (lo + hi) / 2; if (inOut(mid) < s) lo = mid; else hi = mid; } return lo; }

  // ---- playback ------------------------------------------------------------
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var userPaused = reduce, onScreen = true, t = reduce ? 10900 : 0, last = 0, raf = 0;
  function tick(now) {
    if (last) t = (t + Math.min(64, now - last)) % T;
    last = now; render(t);
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    var run = !userPaused && onScreen && !document.hidden;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    film.classList.toggle('paused', userPaused);
    btn.setAttribute('aria-label', userPaused ? 'Play animation' : 'Pause animation');
  }
  btn.addEventListener('click', function () { userPaused = !userPaused; sync(); });
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; sync(); }).observe(film);
  render(t); sync();
})();
