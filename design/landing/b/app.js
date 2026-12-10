/* Rooms landing, direction B. One damped progress value drives sheets, chips, words and cards. */
(function () {
  'use strict';
  var root = document.body;
  var qs = new URLSearchParams(location.search);
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || qs.has('still');
  var N = 6; // stops 0..6: hero, five value moments, peak

  /* ---------- helpers ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

  /* chips: Maya, Dev, Sam, Claude, Cursor, ChatGPT. x = fraction of width, y = 0 top row .. 1 bottom row */
  var F = [
    [[.09, 0], [.27, 0], [.18, 1], [.91, 0], [.68, 0], [.82, 1]],      // 0 halves apart
    [[.2, 0], [.5, 0], [.8, 0], [.3, 1], [.6, 1], [.9, 1]],            // 1 same page
    [[.2, 0], [.5, 0], [.8, 0], [.2, 1], [.5, 1], [.8, 1]],            // 2 signed pairs
    [[.2, 1], [.5, 1], [.8, 1], [.2, 0], [.5, 0], [.8, 0]],            // 3 decision
    [[.2, 1], [.5, 1], [.8, 1], [.9, 0], [.66, 0], [.34, 0]],          // 4 two AIs, one task
    [[.3, 1], [.5, 1], [.7, 1], [.15, 0], [.5, 0], [.85, 0]],          // 5 people only
    [[.25, 0], [.5, 0], [.75, 0], [.25, 1], [.5, 1], [.75, 1]]       // 6 peak
  ];
  var M = [0, .6, 1, 1, 1, .08, 1];                                    // how far the two sheets meet
  var ZD = [.47, .36, .28, .31, .28, .28, .47];                        // top of the picture band, fraction of stage
  var ZP = [.53, .33, .25, .30, .25, .25, .5];
  var PERIOD = [[.12, .8], [.3, .9], [.2, .72], [.4, .85], [.08, .78], [.34, .94], [.18, .66], [.26, .88]];

  /* ---------- one stage ---------- */
  function Stage(el, fixedK) {
    var self = this;
    self.el = el;
    self.art = el.querySelector('.art');
    self.sheetL = el.querySelector('.sheet.l');
    self.sheetR = el.querySelector('.sheet.r');
    self.rowsL = self.sheetL.querySelector('.rows');
    self.rowsR = self.sheetR.querySelector('.rows');
    self.chips = [].slice.call(el.querySelectorAll('.chip'));
    self.mark = el.querySelector('.bigmark');
    self.says = [].slice.call(el.querySelectorAll('.say'));
    self.cards = [].slice.call(el.querySelectorAll('.card'));
    self.fixedK = fixedK;
    self.measure();
    self.buildRows();
  }
  Stage.prototype.measure = function () {
    this.W = this.el.clientWidth;
    this.H = this.el.clientHeight;
    this.phone = this.W <= 760;
    this.pitch = this.phone ? 28 : 34;
    this.cw = this.chips.map(function (c) { return c.offsetWidth; });
    if (this.rowsBuilt && this.rowsBuilt !== this.pitch) this.buildRows();
  };
  Stage.prototype.buildRows = function () {
    var pitch = this.pitch, h = Math.round(pitch * .46);
    var rows = 32;
    function fill(host, side) {
      host.textContent = '';
      host.style.setProperty('--bh', h + 'px');
      for (var r = side; r < rows; r += 2) {
        var d = PERIOD[r % 8], i = document.createElement('i');
        i.style.top = (r * pitch + (pitch - h) / 2) + 'px';
        if (side === 0) { i.style.left = (d[0] * 100) + '%'; i.style.right = '0'; }
        else { i.style.left = '0'; i.style.width = (d[1] * 100) + '%'; }
        host.appendChild(i);
      }
    }
    fill(this.rowsL, 0);
    fill(this.rowsR, 1);
    this.rowsBuilt = pitch;
  };
  Stage.prototype.render = function (p) {
    var W = this.W, H = this.H, k = clamp(p, 0, 1) * N;
    var i = Math.min(Math.floor(k), N - 1), t = ease(k - i);
    var Z = this.phone ? ZP : ZD;
    var z = lerp(Z[i], Z[i + 1], t);
    var m = lerp(M[i], M[i + 1], t);
    var bandH = H * (1 - z);
    this.art.style.setProperty('--zt', (z * 100).toFixed(3) + '%');
    this.sheetL.style.transform = 'translate3d(' + lerp(-.22 * W, .04 * W, m).toFixed(1) + 'px,0,0)';
    this.sheetR.style.transform = 'translate3d(' + lerp(.60 * W, .34 * W, m).toFixed(1) + 'px,0,0)';
    var shift = -((p * 24 * this.pitch) % (8 * this.pitch));
    this.rowsL.style.transform = this.rowsR.style.transform = 'translate3d(0,' + shift.toFixed(1) + 'px,0)';
    for (var c = 0; c < this.chips.length; c++) {
      var a = F[i][c], b = F[i + 1][c], hw = this.cw[c] / 2 + 8;
      var x = clamp(lerp(a[0], b[0], t) * W, hw, W - hw);
      var y = 24 + lerp(a[1], b[1], t) * (bandH - 48);
      this.chips[c].style.transform = 'translate3d(' + (x - this.cw[c] / 2).toFixed(1) + 'px,' + (y - 15).toFixed(1) + 'px,0)';
    }
    var mk = clamp((p - .86) / .1, 0, 1);
    this.mark.style.setProperty('--o', mk.toFixed(3));
    this.mark.style.setProperty('--s', (.8 + .2 * mk).toFixed(3));
    var self = this;
    function place(el) {
      var kk = +el.dataset.k;
      if (self.fixedK !== undefined) {
        var on = kk === self.fixedK;
        el.style.display = on ? '' : 'none';
        el.style.setProperty('--o', 1); el.style.setProperty('--y', '0px');
        return;
      }
      var d = p - kk / N, o = clamp(1 - (Math.abs(d) - .03) / .045, 0, 1);
      el.style.setProperty('--o', o.toFixed(3));
      el.style.setProperty('--y', (-d * 420).toFixed(1) + 'px');
      el.style.visibility = o > 0 ? 'visible' : 'hidden';
      el.inert = o < .5;
    }
    this.says.forEach(place);
    this.cards.forEach(place);
  };

  /* ---------- boot ---------- */
  var story = document.getElementById('story');
  var stage0 = document.getElementById('stage');
  var stages = [];

  if (still) {
    root.classList.add('still');
    var tpl = stage0.cloneNode(true);
    stage0.remove();
    for (var k = 0; k <= N; k++) {
      var c = tpl.cloneNode(true);
      c.removeAttribute('id');
      story.appendChild(c);
      var s = new Stage(c, k);
      s.render(k / N);
      stages.push(s);
    }
    window.addEventListener('resize', function () { stages.forEach(function (s, k) { s.measure(); s.render(k / N); }); });
    window.__scene = { mode: 'still', stops: N + 1 };
  } else {
    root.classList.add('live');
    var live = new Stage(stage0);
    var target = 0, cur = 0, range = 1, stats = { drawn: 0 };
    var layout = function () {
      live.measure();
      range = Math.max(1, story.offsetHeight - 56 - stage0.offsetHeight);
    };
    var readTarget = function () { target = clamp(window.scrollY / range, 0, 1); };
    layout(); readTarget();
    var u = parseFloat(qs.get('u'));
    if (!isNaN(u)) { window.scrollTo(0, clamp(u, 0, 1) * range); readTarget(); cur = target; }
    else cur = target;
    live.render(cur);
    window.addEventListener('scroll', readTarget, { passive: true });
    window.addEventListener('resize', function () { layout(); readTarget(); live.render(cur); });
    (function frame() {
      var d = target - cur;
      cur = Math.abs(d) < 1e-4 ? target : cur + d * .2;
      live.render(cur); stats.drawn++;
      requestAnimationFrame(frame);
    })();
    window.__scene = {
      get p() { return cur; },
      get target() { return target; },
      settle: function () { cur = target; live.render(cur); },
      scrollFor: function (k) { return k / N * range; },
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
      host.querySelectorAll('[data-as]').forEach(function (x, i) { x.classList.toggle('invite', i === 0); x.disabled = false; });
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
    if (!em.value || em.value.indexOf('@') < 1) { out.textContent = 'Add an email address first.'; em.focus(); return; }
    out.textContent = 'Thanks. We’ll email you.';
    em.value = '';
  });
})();
