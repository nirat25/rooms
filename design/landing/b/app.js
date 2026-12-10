/* Rooms landing, direction B. One damped progress value drives sheets, words, card and chips. */
(function () {
  'use strict';
  var root = document.body;
  var qs = new URLSearchParams(location.search);
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || qs.has('still');
  var N = 6; // stops 0..6: hero, five value moments, peak

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

  /* scroll length between stops (the demo gets the most) */
  var G = [1, 1, 1, 1.3, 1.7, 1];
  var T = G.reduce(function (a, b) { return a + b; }, 0);
  var P = [0]; G.forEach(function (g) { P.push(P[P.length - 1] + g / T); });
  var B = []; for (var i = 0; i < N; i++) B.push((P[i] + P[i + 1]) / 2); // boundaries between stops
  var WIPE = .022;

  /* sheet edges as fractions of stage width: left page left edge, right page left edge. Pages are .62 wide. */
  var LX = [0, .04, .00, .03, .04, .02, .04];
  var RX = [.5, .36, .38, .37, .36, 1.1, .36];
  /* card: width on desktop and centre x */
  var CW = [540, 540, 460, 680, 780, 420, 420];
  var CX = [.5, .5, .27, .5, .5, .27, .27];

  var LT = [['Maya: the free tier keeps 3 seats', 'Claude: tiers table drafted', 'Maya: pricing page copy next', 'Claude: seat limit stays 3',
             'Maya: launch week is the 14th', 'Claude: email draft is waiting', 'Maya: who owns the plans page?', 'Claude: ask Dev about seats'],
            [.78, .6, .92, .7, .84, .64, .9, .74], 5];
  var RT = [['Dev: building the plans page', 'Cursor: seat limit set to 5', 'Dev: which seat count?', 'Cursor: free tier cards ready',
             'Dev: plans page needs a check', 'Cursor: tests pass with 5 seats', "Dev: Sam's email says 3", 'Cursor: no note from Maya'],
            [.9, .74, .66, .88, .96, .7, .82, .62], 4];

  function Stage(el, fixedK) {
    this.el = el;
    this.art = el.querySelector('.art');
    this.fixedK = fixedK;
    this.setup();
  }
  Stage.prototype.setup = function () {
    var el = this.el;
    this.sheetL = el.querySelector('.sheet.l');
    this.sheetR = el.querySelector('.sheet.r');
    this.ov = el.querySelector('.ov');
    this.ov.textContent = '';
    this.ovL = this.sheetL.cloneNode(true); this.ovR = this.sheetR.cloneNode(true);
    this.ov.appendChild(this.ovL); this.ov.appendChild(this.ovR);
    this.chips = [].slice.call(el.querySelectorAll('.chip'));
    this.mark = el.querySelector('.bigmark');
    this.says = [].slice.call(el.querySelectorAll('.say'));
    this.card = el.querySelector('.card');
    this.panes = [].slice.call(el.querySelectorAll('.pane'));
    this.rows = null;
    this.measure();
  };
  Stage.prototype.fill = function (host, side, pitch, h) {
    var d = side === 0 ? LT : RT, rows = 36;
    host.textContent = '';
    host.style.setProperty('--bh', h + 'px');
    for (var r = side; r < rows; r += 2) {
      var j = Math.floor(r / 2), i = document.createElement('i');
      var person = (r % 4) < 2;
      i.className = person ? 'p' : 'a';
      i.textContent = d[0][j % 8];
      i.style.top = (r * pitch + (pitch - h) / 2) + 'px';
      var w = d[1][j % 8];
      if (side === 0) { i.style.left = '5%'; i.style.width = (w * 95) + '%'; }
      else { i.style.textAlign = 'right'; i.style.left = (d[2] * (j % 3)) + '%'; i.style.width = ((w * 95) - d[2] * (j % 3)) + '%'; }
      host.appendChild(i);
    }
  };
  Stage.prototype.buildRows = function () {
    var phone = this.phone, pitch = phone ? 28 : 34, h = phone ? 19 : 23;
    this.pitch = pitch;
    this.el.style.setProperty('--fs', phone ? '11px' : '12px');
    var self = this;
    [[this.sheetL, 0], [this.ovL, 0], [this.sheetR, 1], [this.ovR, 1]].forEach(function (x) {
      self.fill(x[0].querySelector('.rows'), x[1], pitch, h);
    });
  };
  Stage.prototype.measure = function () {
    var W = this.W = this.el.clientWidth, H = this.H = this.el.clientHeight;
    var phone = this.phone = W <= 760;
    if (this.builtPhone !== phone) { this.builtPhone = phone; this.buildRows(); }
    var self = this;
    // card pane heights at each stop's width
    this.cardW = []; this.cardH = [];
    for (var k = 0; k <= N; k++) this.cardW.push(phone ? W - 24 : Math.min(CW[k], W - 40));
    this.paneH = {};
    this.panes.forEach(function (p) {
      var k = +p.dataset.k;
      self.card.style.width = self.cardW[k] + 'px';
      p.style.clipPath = 'none';
      self.paneH[k] = p.offsetHeight + 4;
    });
    var firstK = Object.keys(this.paneH).map(Number).sort()[0];
    for (k = 0; k <= N; k++) {
      var kk = k === 0 ? 1 : k === N ? 5 : k;
      if (this.paneH[kk] === undefined) kk = firstK;
      this.cardH.push(this.paneH[kk]);
    }
    // band top per stop: just under that stop's words
    this.Z = !this.says.length ? [0,0,0,0,0,0,0] : this.says.map(function (s) { return clamp((s.offsetTop + s.offsetHeight + 16) / H, .14, .6); });
    this.cx = CX.map(function (c) { return phone ? .5 : c; });
  };
  function wipeFrac(p, a, b) { // 0..1 visibility for p between boundaries a (arrive) and b (leave)
    return Math.min(a === null ? 1 : clamp((p - a) / WIPE, 0, 1), b === null ? 1 : clamp((b - p) / WIPE, 0, 1));
  }
  Stage.prototype.render = function (p) {
    var W = this.W, H = this.H;
    var i = N - 1; for (var q = 0; q < N; q++) if (p < P[q + 1]) { i = q; break; }
    var t = ease(clamp((p - P[i]) / (P[i + 1] - P[i]), 0, 1));
    var z = lerp(this.Z[i], this.Z[i + 1], t);
    this.art.style.setProperty('--zt', (z * 100).toFixed(3) + '%');
    var lx = lerp(LX[i], LX[i + 1], t) * W, rx = lerp(RX[i], RX[i + 1], t) * W;
    var tl = 'translate3d(' + lx.toFixed(1) + 'px,0,0)', tr = 'translate3d(' + rx.toFixed(1) + 'px,0,0)';
    this.sheetL.style.transform = this.ovL.style.transform = tl;
    this.sheetR.style.transform = this.ovR.style.transform = tr;
    var ovl = rx, ovr = lx + .62 * W; // overlap spans rx .. ovr
    this.ov.style.clipPath = ovr > ovl ? 'inset(0 ' + (W - ovr).toFixed(1) + 'px 0 ' + ovl.toFixed(1) + 'px)' : 'inset(0 100% 0 0)';
    var shift = -((p * 24 * this.pitch) % (16 * this.pitch));
    var ts = 'translate3d(0,' + shift.toFixed(1) + 'px,0)';
    [this.sheetL, this.ovL, this.sheetR, this.ovR].forEach(function (s) { s.querySelector('.rows').style.transform = ts; });
    // people-only stop: AI lines and AI names leave
    var a = p < B[4] - .001 || p > B[5] + .001 ? 1 : 1 - Math.min(clamp((p - B[4]) / .03, 0, 1), clamp((B[5] - p) / .03, 0, 1));
    this.art.style.setProperty('--a', a.toFixed(3));
    this.chips.forEach(function (c) { c.style.setProperty('--a', a.toFixed(3)); });
    var mk = clamp((p - B[5] - .01) / .05, 0, 1);
    if (this.mark) { this.mark.style.setProperty('--o', mk.toFixed(3)); this.mark.style.setProperty('--s', (.8 + .2 * mk).toFixed(3)); }
    // words
    var self = this, fk = this.fixedK;
    this.says.forEach(function (el) {
      var k = +el.dataset.k, f;
      if (fk !== undefined) { el.style.display = k === fk ? '' : 'none'; f = 1; }
      else f = wipeFrac(p, k === 0 ? null : B[k - 1], k === N ? null : B[k]);
      el.style.setProperty('--c', ((1 - f) * 100).toFixed(1) + '%');
      el.style.setProperty('--y', ((1 - f) * -10).toFixed(1) + 'px');
      el.style.visibility = f > 0 ? 'visible' : 'hidden';
      el.inert = f < .6;
    });
    if (!this.card) return;
    // card: one frame, swapping contents
    var cw = lerp(this.cardW[i], this.cardW[i + 1], t), ch = lerp(this.cardH[i], this.cardH[i + 1], t);
    var cx = lerp(this.cx[i], this.cx[i + 1], t) * W;
    var vis;
    if (fk !== undefined) { vis = fk >= 1 && fk <= 5 ? 1 : 0; cw = this.cardW[fk]; ch = this.cardH[fk]; cx = this.cx[fk] * W; }
    else vis = Math.min(clamp((p - B[0]) / WIPE, 0, 1), clamp((B[4] + (B[5] - B[4]) - p + 0) / WIPE, 0, 1));
    if (fk === undefined) vis = Math.min(clamp((p - B[0]) / WIPE, 0, 1), clamp((B[5] - p) / WIPE, 0, 1));
    var c = this.card;
    c.style.width = cw.toFixed(1) + 'px'; c.style.height = ch.toFixed(1) + 'px';
    c.style.left = (cx - cw / 2).toFixed(1) + 'px';
    c.style.setProperty('--c', ((1 - vis) * 100).toFixed(1) + '%');
    c.style.visibility = vis > 0 ? 'visible' : 'hidden';
    this.panes.forEach(function (el) {
      var k = +el.dataset.k, f;
      if (fk !== undefined) f = k === fk ? 1 : 0;
      else f = wipeFrac(p, k === 1 ? null : B[k - 1], k === 5 ? null : B[k]);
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
    var art = document.querySelector('.authwrap .art');
    var host = art.parentNode;
    var fake = document.createElement('div'); fake.className = 'stage'; fake.style.cssText = 'position:absolute;inset:0;height:auto;min-height:0;background:transparent';
    host.insertBefore(fake, host.firstChild); fake.appendChild(art);
    var st = new Stage(fake); st.art.style.setProperty('--zt', '0%');
    var draw = function () { st.measure(); st.render(P[2]); st.art.style.setProperty('--zt', '0%'); };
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
      s.render(P[k]);
      stages.push(s);
    }
    window.addEventListener('resize', function () { stages.forEach(function (s, k) { s.measure(); s.render(P[k]); }); });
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
    var u = parseFloat(qs.get('u'));
    if (!isNaN(u)) { window.scrollTo(0, clamp(u, 0, 1) * range); readTarget(); }
    cur = target;
    live.render(cur);
    window.addEventListener('scroll', readTarget, { passive: true });
    window.addEventListener('resize', function () { layout(); readTarget(); live.render(cur); });
    (function frame() {
      var d = target - cur;
      cur = Math.abs(d) < 1e-4 ? target : cur + d * .2;
      live.render(cur); stats.drawn++;
      if (navreq) navreq.classList.toggle('show', cur > .03);
      requestAnimationFrame(frame);
    })();
    window.__scene = {
      get p() { return cur; },
      get target() { return target; },
      settle: function () { cur = target; live.render(cur); },
      scrollFor: function (k) { return P[k] * range; },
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
