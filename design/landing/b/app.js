/* Rooms landing, direction B. Three lanes feed one shared room column.
   One damped progress value drives everything. Each chapter owns one stage state:
   state is a function of (chapter, progress inside the chapter), so nothing from a later chapter shows early. */
(function () {
  'use strict';
  var root = document.body;
  var qs = new URLSearchParams(location.search);
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || qs.has('still');
  var N = 6; // chapters 0..6: hero, five value moments, close

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

  /* scroll length of each chapter (demo chapter is longest) */
  var G = [1, 1, 1, 1.3, 1.7, 1, .8];
  var T = G.reduce(function (a, b) { return a + b; }, 0);
  var E = [0]; G.forEach(function (g) { E.push(E[E.length - 1] + g / T); }); // chapter k spans E[k]..E[k+1]
  var B = []; for (var i = 1; i <= N; i++) B.push(E[i]);                     // boundaries B[0]..B[5]
  var MID = []; for (i = 0; i <= N; i++) MID.push((E[i] + E[i + 1]) / 2);
  var WIPE = .018;

  function chapter(p) {
    var k = 0; for (var i = 0; i < N; i++) if (p > B[i]) k = i + 1;
    return { k: k, u: clamp((p - E[k]) / (E[k + 1] - E[k]), 0, 1) };
  }
  function stateOf(k, u) {
    var s = {};
    s.rd = k < 1 ? 0 : k === 1 ? ease(u) : 1;                 // wires: every AI reads the room
    s.fl = k < 2 ? 0 : k === 2 ? ease(u) : 1;                 // messages travel into the room
    s.fill = k < 2 ? 0 : k === 2 ? clamp(u * 2, 0, 1) : 1;    // the room turns ink once it is shared
    s.rs = k < 3 ? 0 : k === 3 ? ease(clamp(u * 1.3, 0, 1)) : 1; // 3 vs 5 resolves
    s.pin = k < 3 ? 0 : k === 3 ? clamp(u * 2.5, 0, 1) : 1;
    s.t = k === 4 ? clamp(u * 3, 0, 1) : k === 5 ? 1 - clamp(u * 6, 0, 1) : 0;   // task lock
    s.g = k === 4 ? clamp((u - .3) * 3, 0, 1) : k === 5 ? 1 : 0;                   // grey in the other lane
    s.a = k === 5 ? 1 - Math.min(clamp(u / .1, 0, 1), clamp((1 - u) / .1, 0, 1)) : 1; // AI lanes vanish
    s.mk = k === 6 ? clamp(u * 2.5, 0, 1) : 0;
    s.signed = k >= 2;
    return s;
  }

  function Stage(el, fixedK) {
    this.el = el; this.fixedK = fixedK;
    this.art = el.querySelector('.art');
    this.lanes = el.querySelector('.lanes');
    this.bubs = [].slice.call(el.querySelectorAll('.bub'));
    this.chips = [].slice.call(el.querySelectorAll('.chip'));
    this.wires = [].slice.call(el.querySelectorAll('.wire'));
    this.col = el.querySelector('.col');
    this.feed = [].slice.call(el.querySelectorAll('.feed li'));
    this.marks = [].slice.call(el.querySelectorAll('.bigmark'));
    this.says = [].slice.call(el.querySelectorAll('.say'));
    this.wrap = el.querySelector('.cardwrap');
    this.card = el.querySelector('.card');
    this.panes = this.card ? [].slice.call(el.querySelectorAll('.pane')) : [];
    this.whos = [].slice.call(el.querySelectorAll('.who'));
    this.signed = null;
    this.measure();
  }
  Stage.prototype.measure = function () {
    var W = this.W = this.el.clientWidth, H = this.H = this.el.clientHeight;
    var phone = this.phone = W <= 760;
    var self = this;
    this.cw = phone ? W - 24 : Math.min(620, Math.round(W * .43));
    if (this.wrap) { this.wrap.style.width = this.cw + 'px'; }
    this.paneH = {};
    this.panes.forEach(function (p) { p.style.clipPath = 'none'; self.paneH[+p.dataset.k] = p.offsetHeight + 6; });
    var maxH = 0; for (var k in this.paneH) maxH = Math.max(maxH, this.paneH[k]);
    // lane strip height on phone
    this.laneH = phone && this.lanes ? this.lanes.offsetHeight : 0;
    // zone: band top just under each chapter's words
    this.Z = !this.says.length ? [0, 0, 0, 0, 0, 0, 0] : this.says.map(function (s) { return clamp((s.offsetTop + s.offsetHeight + 14) / H, .14, .6); });
    // desktop column geometry
    this.colW = this.cw + 32;
    this.colLeft = W - 24 - this.colW;
    this.lw = Math.max(260, this.colLeft - 28 - 48);
    if (!phone) {
      this.art.style.setProperty('--cw2', this.colW + 'px');
      this.art.style.setProperty('--lw', this.lw + 'px');
      this.art.style.setProperty('--wg', (this.colLeft - 28 - this.lw) + 'px');
    }
  };
  function wipeFrac(p, a, b) {
    return Math.min(a === null ? 1 : clamp((p - a) / WIPE, 0, 1), b === null ? 1 : clamp((b - p) / WIPE, 0, 1));
  }
  function zAt(Z, p, k) { // band top eases only across a chapter boundary
    for (var j = 0; j < N; j++) if (Math.abs(p - B[j]) < WIPE) return lerp(Z[j], Z[j + 1], ease((p - (B[j] - WIPE)) / (2 * WIPE)));
    return Z[k];
  }
  Stage.prototype.render = function (p) {
    var W = this.W, H = this.H, fk = this.fixedK, ph = this.phone;
    var c = chapter(p), k = fk !== undefined ? fk : c.k, u = fk !== undefined ? .5 : c.u;
    var s = stateOf(k, u);
    var z = fk !== undefined ? this.Z[fk] : zAt(this.Z, p, k);
    this.art.style.setProperty('--zt', (z * 100).toFixed(3) + '%');
    var bandH = H * (1 - z), art = this.art.style;

    // signatures switch at chapter 2
    if (this.signed !== s.signed) {
      this.signed = s.signed;
      this.whos.forEach(function (w) { w.textContent = s.signed ? w.dataset.b : w.dataset.a; });
    }
    // card visibility (needed for dimming)
    var vis;
    if (fk !== undefined) vis = fk >= 1 && fk <= 5 ? 1 : 0;
    else vis = Math.min(clamp((p - B[0]) / WIPE, 0, 1), clamp((B[4] - p) / WIPE + 0, 0, 1) * 0 + clamp((B[4] + (B[5] - B[4]) - p) / WIPE, 0, 1));
    if (fk === undefined) vis = Math.min(clamp((p - B[0]) / WIPE, 0, 1), clamp((B[5] - p) / WIPE, 0, 1));
    art.setProperty('--dim', ph ? 0 : vis.toFixed(3));

    // lanes: messages travel into the room, then ghost
    var drift = Math.sin(p * 50) * 3;
    var travel = (this.colLeft - 28 - this.lw + 120);
    this.bubs.forEach(function (b, i) {
      var isT = b.classList.contains('t');
      if (isT) {
        b.style.setProperty('--t', s.t.toFixed(3));
        if (b.classList.contains('gone')) b.style.setProperty('--g', s.g.toFixed(3));
        return;
      }
      var isA = b.classList.contains('a');
      var f = clamp(s.fl * 1.0 - (i % 3) * .08, 0, 1);
      b.style.setProperty('--o', ph ? '1' : (1 - .62 * f).toFixed(3));
      b.style.setProperty('--x', ph ? '0px' : (f * 34 + (i % 2 ? drift : -drift)).toFixed(1) + 'px');
    });
    art.setProperty('--a', s.a.toFixed(3));
    this.chips.forEach(function (x) { x.style.setProperty('--a', s.a.toFixed(3)); });
    art.setProperty('--rs', s.rs.toFixed(3));
    art.setProperty('--rd', s.rd.toFixed(3));

    // room column
    if (this.col && !ph) {
      var cs = this.col.style;
      cs.setProperty('--fill', s.fill.toFixed(3));
      cs.setProperty('--lc', s.fill > .5 ? 'var(--paper)' : 'var(--ink)');
      cs.setProperty('--pin', s.pin.toFixed(3));
      cs.setProperty('--lo', (1 - vis).toFixed(3));
      cs.setProperty('--em', (k === 0 ? 1 : 0).toFixed(3));
      var cardBottom = 64 + lerp(0, this.curH || 0, vis);
      var top = vis > 0 ? 64 + (this.curH || 0) + 16 : 64;
      var lineH = 31, room = bandH - top - 8;
      var showN = Math.max(0, Math.floor(room / lineH));
      this.feed.forEach(function (li, i) {
        var f = clamp(s.fl * 1.4 - i * .12, 0, 1);
        li.style.setProperty('--o', (i < showN ? f : 0).toFixed(3));
      });
      cs.setProperty('--ft', top.toFixed(1) + 'px');
    }
    if (this.col && ph) { this.col.style.setProperty('--em', (k === 0 ? 1 : 0).toFixed(3)); this.col.style.top = (this.laneH + 14) + 'px'; }
    this.marks.forEach(function (m) { m.style.setProperty('--o', s.mk.toFixed(3)); m.style.setProperty('--s', (.8 + .2 * s.mk).toFixed(3)); });

    // words
    this.says.forEach(function (el) {
      var kk = +el.dataset.k, f;
      if (fk !== undefined) { el.style.display = kk === fk ? '' : 'none'; f = 1; }
      else f = wipeFrac(p, kk === 0 ? null : B[kk - 1], kk === N ? null : B[kk]);
      el.style.setProperty('--c', ((1 - f) * 100).toFixed(1) + '%');
      el.style.setProperty('--y', ((1 - f) * -10).toFixed(1) + 'px');
      el.style.visibility = f > 0 ? 'visible' : 'hidden';
      el.inert = f < .6;
    });

    // card: one fixed place; the frame resizes, contents swap
    if (!this.card) return;
    var ch;
    if (fk !== undefined) ch = this.paneH[fk] || 0;
    else {
      var a = Math.min(Math.max(c.k, 1), 5), kk2 = a;
      // blend height across a boundary only
      ch = this.paneH[kk2] || 0;
      for (var j = 1; j < 5; j++) if (Math.abs(p - B[j]) < WIPE) ch = lerp(this.paneH[j] || 0, this.paneH[j + 1] || 0, ease((p - (B[j] - WIPE)) / (2 * WIPE)));
    }
    this.curH = ch;
    var w = this.wrap.style;
    w.height = ch.toFixed(1) + 'px';
    if (ph) { w.left = '12px'; w.top = (this.laneH + 14).toFixed(1) + 'px'; }
    else { w.left = (this.colLeft + 16) + 'px'; w.top = '64px'; }
    this.card.style.setProperty('--c', ((1 - vis) * 100).toFixed(1) + '%');
    this.wrap.style.visibility = vis > 0 ? 'visible' : 'hidden';
    if (ph) this.marks.forEach(function (m) { if (m.classList.contains('pm')) m.style.top = (this.laneH + 30) + 'px'; }, this);
    this.panes.forEach(function (el) {
      var kk = +el.dataset.k, f;
      if (fk !== undefined) f = kk === fk ? 1 : 0;
      else f = wipeFrac(p, kk === 1 ? null : B[kk - 1], kk === 5 ? null : B[kk]);
      el.style.setProperty('--c', ((1 - f) * 100).toFixed(1) + '%');
      el.style.visibility = f > 0 ? 'visible' : 'hidden';
      el.inert = f < .6;
    });
  };

  /* ---------- boot ---------- */
  var story = document.getElementById('story');
  var navreq = document.querySelector('.navreq');

  if (document.querySelector('.authwrap')) { // sign in / sign up: quiet static stage
    root.classList.add('live');
    var st = new Stage(document.querySelector('.authwrap .stage'));
    var draw = function () { st.measure(); st.render(MID[6]); st.art.style.setProperty('--zt', '0%'); st.art.style.setProperty('--dim', '1'); };
    draw(); window.addEventListener('resize', draw);
    return;
  }

  var stage0 = document.getElementById('stage');
  var stages = [];

  if (still) {
    root.classList.add('still');
    var tpl = stage0.cloneNode(true);
    stage0.remove();
    for (var k = 0; k <= N; k++) {
      var cl = tpl.cloneNode(true);
      cl.removeAttribute('id');
      var hb = cl.querySelector('#herobtn'); if (hb) hb.removeAttribute('id');
      story.appendChild(cl);
      var s = new Stage(cl, k);
      s.render(MID[k]);
      s.render(MID[k]);
      stages.push(s);
    }
    window.addEventListener('resize', function () { stages.forEach(function (s, k) { s.measure(); s.render(MID[k]); s.render(MID[k]); }); });
    window.__scene = { mode: 'still', stops: N + 1 };
    if (navreq && 'IntersectionObserver' in window) {
      var hbtn = story.querySelector('.cta .btn');
      new IntersectionObserver(function (e) { navreq.classList.toggle('show', !e[0].isIntersecting); }).observe(hbtn);
    }
  } else {
    root.classList.add('live');
    var live = new Stage(stage0);
    var target = 0, cur = 0, range = 1, stats = { drawn: 0 };
    var layout = function () { live.measure(); range = Math.max(1, story.offsetHeight - 56 - stage0.offsetHeight); };
    var readTarget = function () { target = clamp(window.scrollY / range, 0, 1); };
    layout(); readTarget();
    var u0 = parseFloat(qs.get('u'));
    if (!isNaN(u0)) { window.scrollTo(0, clamp(u0, 0, 1) * range); readTarget(); }
    cur = target;
    live.render(cur); live.render(cur);
    window.addEventListener('scroll', readTarget, { passive: true });
    window.addEventListener('resize', function () { layout(); readTarget(); live.render(cur); });
    (function frame() {
      var d = target - cur;
      cur = Math.abs(d) < 1e-4 ? target : cur + d * .2;
      live.render(cur); stats.drawn++;
      if (navreq) navreq.classList.toggle('show', cur > B[0] - WIPE);
      requestAnimationFrame(frame);
    })();
    window.__scene = {
      get p() { return cur; },
      get target() { return target; },
      settle: function () { cur = target; live.render(cur); live.render(cur); },
      scrollFor: function (k) { return MID[k] * range; },
      at: function (u) { return u * range; },
      stats: stats
    };
  }

  /* ---------- demo: two AIs claim one task ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-demo] [data-as]');
    var rs = e.target.closest('[data-demo] [data-reset]');
    var host = e.target.closest('[data-demo]');
    if (!host) return;
    var st = host.querySelector('[data-st]'), res = host.querySelector('[data-res]'), reset = host.querySelector('[data-reset]');
    if (rs) {
      delete host.dataset.holder;
      st.textContent = 'Open';
      res.textContent = 'Press a Claim button. Then press the other one.'; res.dataset.s = '';
      host.querySelectorAll('[data-as]').forEach(function (x, i) { x.classList.toggle('invite', i === 0); });
      reset.hidden = true;
      return;
    }
    if (!b) return;
    var who = b.dataset.as;
    host.querySelectorAll('[data-as]').forEach(function (x) { x.classList.remove('invite'); });
    if (!host.dataset.holder) {
      host.dataset.holder = who;
      st.textContent = 'Claimed · ' + who;
      res.textContent = who + ' holds the task. Now press the other Claim button.'; res.dataset.s = 'ok';
      host.querySelectorAll('[data-as]').forEach(function (x) { if (x !== b) x.classList.add('invite'); });
    } else if (host.dataset.holder === who) {
      res.textContent = 'You already hold it.'; res.dataset.s = 'ok';
    } else {
      res.textContent = host.dataset.holder + ' already holds it. ' + who + ' is told, and picks another task.'; res.dataset.s = 'no';
      reset.hidden = false;
    }
  });

  /* ---------- request access (front end only) ---------- */
  var form = document.getElementById('req');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var em = document.getElementById('em'), out = document.getElementById('thanks');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em.value.trim())) {
      em.setAttribute('aria-invalid', 'true'); out.className = 'thanks'; out.textContent = 'Enter a valid email address.'; em.focus(); return;
    }
    form.hidden = true;
    out.className = 'thanks ok';
    out.textContent = 'Thanks. We’ll email you.';
  });
})();
