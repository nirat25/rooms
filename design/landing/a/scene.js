/* Rooms landing, option A: a walk through photographic plates. Scroll moves the camera. Each stop then plays by itself, on its own clock. */
(function () {
  "use strict";
  var root = document.querySelector(".la-a");
  var stage = document.getElementById("stage");
  var q = new URLSearchParams(location.search);
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!stage || q.has("still") || reduce) return;

  var view = stage.querySelector(".view");
  var plates = [].slice.call(view.querySelectorAll("#plates img"));
  var NP = plates.length - 1; /* the end room */
  var veil = view.querySelector(".veil");
  var hero = view.querySelector(".hero");
  var stops = [].slice.call(view.querySelectorAll(".stop"));
  var peak = view.querySelector(".peak");
  var page = document.getElementById("roompage");
  var rows = [].slice.call(page.querySelectorAll("li"));
  var cta = page.querySelector(".rp-cta");
  var pw = peak.querySelector(".pw");
  var rail = [].slice.call(view.querySelectorAll(".rail button"));
  var lanes = [].slice.call(hero.querySelectorAll(".lane"));

  var plugRows = [].slice.call(stops[0].querySelectorAll(".plug"));
  var posts = [].slice.call(stops[1].querySelectorAll(".post"));
  var dstate = document.getElementById("dstate");
  var s3 = stops[3];
  var dq = s3.querySelector(".dq"), dfor = s3.querySelector(".dfor"), dag = s3.querySelector(".dag");
  var chips = [].slice.call(s3.querySelectorAll(".chip")), dres = [].slice.call(s3.querySelectorAll(".dres .l"));
  var cA = document.getElementById("claim-a"), cB = document.getElementById("claim-b"), cState = document.getElementById("claim-state");
  var leds = [].slice.call(stops[5].querySelectorAll(".led")), hand = document.getElementById("hand");
  var shackle = document.getElementById("shackle"), lk = document.getElementById("lk"), knock = document.getElementById("knock");
  var lr1 = document.getElementById("lr1"), lr2 = document.getElementById("lr2");

  var P0 = 0.05, SEG = 0.09, N = stops.length, F = 0.014, PEAK = P0 + N * SEG;
  var WALL = [.16, .23, .67, .67];

  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function sm(x) { x = clamp(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var vw, vh, mobile, geo = [], snaps = [];
  function layout() {
    vw = window.innerWidth; vh = window.innerHeight; mobile = vw < 900;
    var base = Math.max(vw / 1536, vh / 1024) * (mobile ? 1.3 : 1.1);
    var dw = 1536 * base, dh = 1024 * base, ty = mobile ? 0.4 : 0.5;
    geo = plates.map(function (el) {
      var ax = parseFloat(el.dataset.ax), ay = parseFloat(el.dataset.ay);
      var ox = mobile ? Math.min(0, Math.max(vw - dw, vw / 2 - ax * dw)) : (vw - dw) / 2;
      var oy = Math.min(0, Math.max(vh - dh, ty * vh - ay * dh));
      el.style.width = dw + "px"; el.style.height = dh + "px"; el.style.left = ox + "px"; el.style.top = oy + "px";
      el.style.transformOrigin = (ax * dw) + "px " + (ay * dh) + "px";
      return { ox: ox, oy: oy, dw: dw, dh: dh, ax: ax, ay: ay };
    });
    stops.forEach(function (s) {
      var c = s.querySelector(".card"); if (!c) return;
      c.style.transform = "none";
      s._c = { x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 };
    });
    lanes.forEach(function (l) { l.style.transform = "none"; l.style.opacity = "1"; var r = l.getBoundingClientRect(); l._c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  }
  function toScreen(k, x, y, s) {
    var g = geo[k];
    return { x: g.ox + g.ax * g.dw + (x - g.ax) * g.dw * s, y: g.oy + g.ay * g.dh + (y - g.ay) * g.dh * s };
  }
  function vis(el, o) {
    el.style.opacity = o.toFixed(3);
    var on = o > 0.5; if (el.classList.contains("on") !== on) el.classList.toggle("on", on);
    el.style.visibility = o < 0.005 ? "hidden" : "visible";
  }

  var cur = q.has("u") ? parseFloat(q.get("u")) : 0, target = cur, last = performance.now(), clock = last, frames = 0, late = 0, maxStep = 0;
  var started = [], frozen = null;
  function range() { return Math.max(1, stage.offsetHeight - window.innerHeight); }
  /* dwell zones: scroll position s maps to walk position p through flat plateaus, one per stop */
  var DW = [.045, .045, .045, .07, .05, .045, .045], TR = .045, S0 = .06, NEED = [2.4, 3.4, 2.5, 5.8, 4.0, 2.8, 3.0];
  var knots = [[0, 0]], plat = [];
  (function () {
    var s = S0;
    for (var i = 0; i < N; i++) {
      var c = P0 + (i + 0.5) * SEG;
      knots.push([s, c]); plat.push(s + DW[i] / 2); s += DW[i]; knots.push([s, c]);
      if (i < N - 1) s += TR;
    }
    knots.push([1, 1]);
  })();
  function warp(x) {
    x = clamp(x);
    for (var i = 1; i < knots.length; i++) {
      if (x <= knots[i][0]) {
        var a = knots[i - 1], b = knots[i], t = b[0] === a[0] ? 1 : (x - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * (i === knots.length - 1 ? t : sm(t));
      }
    }
    return 1;
  }
  function unwarp(p) {
    for (var i = 0; i < N; i++) if (Math.abs(p - (P0 + (i + 0.5) * SEG)) < 1e-9) return plat[i];
    var lo = 0, hi = 1;
    for (var k = 0; k < 40; k++) { var m = (lo + hi) / 2; if (warp(m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function scrollP() { return warp((window.scrollY - stage.offsetTop) / range()); }
  function toScroll(p) { return stage.offsetTop + unwarp(p) * range(); }
  function center(i) { return P0 + (i + 0.5) * SEG; }
  var nogate = false, heroT0 = performance.now();
  function T(i) { return frozen !== null ? frozen : started[i] == null ? 0 : (clock - started[i]) / 1000; }

  function plateState(k, p) {
    if (k === 0) return { o: 1, s: 1 + 0.45 * sm(p / (P0 + SEG)) };
    if (k < NP) {
      var a = P0 + k * SEG;
      var t = clamp((p - (a - 0.04)) / (SEG + 0.08));
      return { o: sm((p - (a - 0.04)) / 0.045), s: 1 + 0.3 * t };
    }
    return { o: sm((p - (PEAK - 0.065)) / 0.05), s: 1 + 0.95 * sm((p - (PEAK - 0.04)) / 0.33) };
  }
  function rv(el, e, dy) { el.style.opacity = e.toFixed(3); el.style.transform = "translateY(" + ((1 - e) * dy).toFixed(1) + "px)"; }
  function setText(el, s) { if (el.textContent !== s) el.textContent = s; }

  /* the divider sweeps once on arrival, then rests. Visitors can still drag it. */
  function sweepPos(t) {
    if (t < 0.8) return 50;
    if (t < 2.2) return 50 - 24 * sm((t - 0.8) / 1.4);
    if (t < 4.0) return 26 + 44 * sm((t - 2.2) / 1.8);
    if (t < 5.2) return 70 - 20 * sm((t - 4.0) / 1.2);
    return 50;
  }
  var s2done = false, claimKey = "", POST = [[-320, -50, -6], [340, 40, 5], [-280, 70, -4], [320, -40, 6], [-300, 50, -5], [280, -60, 4]];

  var maxT = [];
  function play(i, t) {
    if (frozen === null && !(maxT[i] > t)) maxT[i] = t;
    var k;
    if (i === 0) {
      plugRows.forEach(function (r, n) { var e = sm((t - 0.3 - n * 0.35) / 0.5); r.style.opacity = e.toFixed(3); r.querySelector(".ais").style.transform = "translateX(" + ((1 - e) * -34).toFixed(1) + "px)"; });
    } else if (i === 1) {
      posts.forEach(function (r, n) {
        var e = sm((t - 0.25 - n * 0.42) / 0.75), p = POST[n];
        r.style.opacity = Math.min(1, e * 2.2).toFixed(3);
        r.style.transform = "translate(" + (p[0] * (1 - e)).toFixed(1) + "px," + (p[1] * (1 - e)).toFixed(1) + "px) rotate(" + (p[2] * (1 - e)).toFixed(1) + "deg)";
      });
    } else if (i === 2) {
      if (!window.__splitUsed && window.__split) {
        if (t < 5.4) { s2done = false; window.__split(sweepPos(t)); }
        else if (!s2done) { s2done = true; window.__split(50); }
      }
    } else if (i === 3) {
      rv(dq, sm((t - 0.2) / 0.5), 8);
      rv(dfor, sm((t - 0.9) / 0.6), 10);
      rv(dag, sm((t - 2.0) / 0.6), 10);
      chips.forEach(function (c, n) { var e = sm((t - 3.0 - n * 0.35) / 0.35); c.style.opacity = e.toFixed(3); c.style.transform = "scale(" + (0.7 + 0.3 * e).toFixed(3) + ")"; });
      var done = t >= 4.4;
      setText(dstate, done ? "Decided" : "Open"); dstate.classList.toggle("ok", done);
      dres.forEach(function (l, n) { rv(l, sm((t - 4.4 - n * 0.35) / 0.4), 10); });
    } else if (i === 4) {
      var P = 7.5, tt = t % P, r = sm((tt - 0.8) / 0.6) * (1 - sm((tt - 1.7) / 0.2));
      cA.style.transform = "translateX(" + (r * 12).toFixed(1) + "px)"; cB.style.transform = "translateX(" + (-r * 12).toFixed(1) + "px)";
      var won = tt >= 1.7;
      cA.classList.toggle("won", won); cB.style.opacity = won ? "0.55" : "1";
      setText(cA.querySelector(".cs"), won ? "Claimed" : "Reaching"); setText(cB.querySelector(".cs"), won ? "Told" : "Reaching");
      var key = tt < 1.7 ? "o" : tt < 3.0 ? "c" : "t";
      if (key !== claimKey) {
        claimKey = key;
        cState.className = "state" + (key === "o" ? "" : " held");
        cState.innerHTML = key === "o" ? '<span class="l">Open. Nobody has it yet.</span>' : key === "c" ? '<span class="l">Claimed. Sam · ChatGPT has it.</span>' : '<span class="l">Claimed. Sam · ChatGPT has it.</span><span class="l">Theo · Codex is told.</span>';
        if (key !== "o") { cState.classList.add("snap"); }
      }
      cState.style.opacity = (tt > P - 0.5 ? 1 - sm((tt - (P - 0.5)) / 0.5) : 1).toFixed(3);
    } else if (i === 5) {
      leds.forEach(function (r, n) { rv(r, sm((t - 0.3 - n * 0.45) / 0.5), 16); });
      if (hand) hand.setAttribute("transform", "rotate(" + (t * 80).toFixed(1) + " 12 12)");
    } else if (i === 6) {
      var P6 = 6.4, u = t % P6;
      if (shackle) shackle.setAttribute("transform", "translate(0 " + (-(1 - sm(t / 0.5)) * 3.5).toFixed(2) + ")");
      var x = u < 0.6 ? -14 : u < 1.3 ? lerp(-14, 8, sm((u - 0.6) / 0.7)) : u < 1.7 ? lerp(8, -6, sm((u - 1.3) / 0.4)) : u < 2.1 ? lerp(-6, 8, sm((u - 1.7) / 0.4)) : lerp(8, -14, sm((u - 2.3) / 0.8));
      var fade = u > P6 - 0.5 ? 1 - sm((u - (P6 - 0.5)) / 0.5) : 1;
      knock.style.transform = "translateX(" + x.toFixed(1) + "px)"; knock.style.opacity = (sm(u / 0.4) * fade).toFixed(3);
      var sh = 0; [1.3, 2.1].forEach(function (h) { var d = u - h; if (d > 0 && d < 0.5) sh += Math.sin(d * 50) * 3.2 * (1 - d / 0.5); });
      lk.style.transform = "translateX(" + sh.toFixed(2) + "px)";
      lr1.style.opacity = (sm((u - 0.5) / 0.3) * fade).toFixed(3); lr2.style.opacity = (sm((u - 2.4) / 0.3) * fade).toFixed(3);
    }
  }

  function render(p) {
    var st = plates.map(function (_, k) { return plateState(k, p); });
    plates.forEach(function (el, k) {
      var s = st[k];
      var hide = k < NP && st[k + 1].o >= 0.999;
      el.style.opacity = s.o.toFixed(3);
      el.style.visibility = (s.o < 0.005 || hide) ? "hidden" : "visible";
      el.style.transform = "scale(" + s.s.toFixed(4) + ")";
    });
    var ho = 1 - sm((p - 0.03) / 0.03), lf = sm(p / 0.05);
    var ht = frozen !== null ? frozen : q.has("u") ? 99 : (clock - heroT0) / 1000;
    lanes.forEach(function (l, n) {
      var pop = sm((ht - (n === 0 ? 0.4 : 1.5 + 0.8 * (n - 1))) / 0.5);
      var dx = (vw * 0.5 - l._c.x) * lf * 0.9, dy = (vh * 0.5 - l._c.y) * lf * 0.9;
      l.style.opacity = pop.toFixed(3);
      l.style.transform = "translate(" + dx.toFixed(1) + "px," + (dy + (1 - pop) * 16).toFixed(1) + "px) scale(" + ((1 - 0.45 * lf) * (0.94 + 0.06 * pop)).toFixed(3) + ")";
    });
    vis(hero, ho); veil.style.opacity = ho.toFixed(3);
    hero.style.transform = "translateY(" + (-lf * 18).toFixed(1) + "px)";

    var active = -1;
    stops.forEach(function (el, i) {
      var a = P0 + i * SEG, b = a + SEG;
      var inn = sm((p - a) / F), out = sm((b - p) / F), o = Math.min(inn, out);
      vis(el, o);
      if (o > 0.4) active = i;
      if (o > 0.3) { if (started[i] == null) started[i] = clock; } else if (o < 0.05) started[i] = null;
      var words = el.querySelector(".words"), card = el.querySelector(".card");
      if (words) words.style.transform = "translateY(" + ((1 - inn) * 24 - (1 - out) * 16).toFixed(1) + "px)";
      if (card && el._c) {
        var np = toScreen(i, geo[i].ax, geo[i].ay, st[i].s);
        var e = sm((p - a - 0.004) / 0.03), x = Math.min(e, out);
        var dx = np.x - el._c.x, dy = np.y - el._c.y, k = 0.3 + 0.7 * x;
        card.style.opacity = x.toFixed(3);
        card.style.transform = "translate(" + (dx * (1 - x)).toFixed(1) + "px," + (dy * (1 - x)).toFixed(1) + "px) scale(" + k.toFixed(3) + ")";
      }
      if (o > 0.02 || frozen !== null) play(i, T(i));
    });

    /* the arrival: the end wall grows into the page */
    var po = sm((p - (PEAK + 0.03)) / 0.05);
    vis(peak, po);
    var wTL = toScreen(NP, WALL[0], WALL[1], st[NP].s), wBR = toScreen(NP, WALL[2], WALL[3], st[NP].s);
    var fw = mobile ? vw - 16 : Math.min(780, vw * 0.58), fx = (vw - fw) / 2, fy = mobile ? 168 : 190, fh = vh - fy - (mobile ? 18 : 48);
    var e2 = sm((p - (PEAK + 0.13)) / 0.16);
    var sx = Math.max(10, wTL.x), sy = Math.max(70, wTL.y), sw = Math.min(vw - 20, wBR.x - wTL.x), sh2 = Math.max(380, wBR.y - wTL.y);
    page.style.left = lerp(sx, fx, e2).toFixed(1) + "px"; page.style.top = lerp(sy, fy, e2).toFixed(1) + "px";
    page.style.width = lerp(sw, fw, e2).toFixed(1) + "px"; page.style.height = lerp(sh2, fh, e2).toFixed(1) + "px";
    var pwo = sm((p - (PEAK + 0.2)) / 0.04);
    pw.style.opacity = pwo.toFixed(3); pw.style.transform = "translateY(" + ((1 - pwo) * 16).toFixed(1) + "px)";
    rows.forEach(function (r, i) {
      var e = sm((p - (PEAK + 0.08 + i * 0.02)) / 0.05), dir = i % 2 ? 1 : -1;
      r.style.opacity = e.toFixed(3); r.style.transform = "translateX(" + (dir * (1 - e) * 200).toFixed(1) + "px)";
    });
    page.style.setProperty("--st", sm((p - (PEAK + 0.235)) / 0.04).toFixed(3));
    cta.style.opacity = sm((p - (PEAK + 0.25)) / 0.04).toFixed(3);

    setQ("hero", hero.classList.contains("on"));
    var idx = p < 0.04 ? 0 : p >= PEAK + 0.19 ? N + 1 : (active >= 0 ? active + 1 : null);
    if (idx !== null) rail.forEach(function (b, i) { b.setAttribute("aria-current", i === idx ? "true" : "false"); });
  }

  function setQ(k, v) { if (window.__setQ) window.__setQ(k, v); }
  function tick(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now; clock = now;
    target = scrollP();
    if (nogate && Math.abs(target - cur) < 0.004) nogate = false;
    if (!nogate) for (var gi = 0; gi < N; gi++) {
      var gc = P0 + (gi + 0.5) * SEG;
      if (started[gi] != null && cur > gc - 0.03 && clock - started[gi] < NEED[gi] * 1000 && target > gc + 0.0008) { target = gc + 0.0008; break; }
    }
    var k = 1 - Math.exp(-dt / 0.15);
    if (Math.abs(target - cur) > 1e-5) {
      var prev = cur, lim = 0.28 * dt, dd = (target - cur) * k; cur += Math.max(-lim, Math.min(lim, dd)); frames++;
      var step = Math.abs(cur - prev); if (step > maxStep) maxStep = step;
      if (dt > 0.034) late++;
    } else cur = target;
    render(cur);
    requestAnimationFrame(tick);
  }
  window.__scene = {
    get p() { return cur; }, get target() { return target; },
    settle: function () { target = scrollP(); cur = target; nogate = true; render(cur); },
    freeze: function (sec) { frozen = sec; render(cur); }, unfreeze: function () { frozen = null; },
    maxT: function () { return maxT.slice(); },
    scrollOf: toScroll, stopAt: function (i) { return toScroll(center(i)); }, n: N, p0: P0, seg: SEG, peak: PEAK,
    stats: function () { return { drawn: frames, late: late, maxProgressStep: maxStep }; }
  };
  [].forEach.call(document.querySelectorAll("a[href^=\"#\"]"), function (a) { a.addEventListener("click", function () { nogate = true; }); });
  rail.forEach(function (b) {
    b.addEventListener("click", function () {
      var i = parseInt(b.getAttribute("data-go"), 10); nogate = true;
      window.scrollTo({ top: toScroll(i === 0 ? 0 : i <= N ? center(i - 1) : 0.97), behavior: "smooth" });
    });
  });

  root.classList.add("live");
  layout();
  window.addEventListener("resize", function () { layout(); render(cur); });
  if (q.has("u")) window.scrollTo(0, toScroll(cur));
  render(cur);
  requestAnimationFrame(tick);
})();

/* forms, the divider and the buttons work with or without the scene. None is required. */
(function () {
  var f = document.getElementById("cloud-form");
  if (f) f.addEventListener("submit", function (e) {
    e.preventDefault();
    var em = f.querySelector("input");
    if (!em.value || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em.value)) { em.focus(); em.setAttribute("aria-invalid", "true"); return; }
    f.hidden = true; document.getElementById("cloud-thanks").hidden = false;
  });
  [].forEach.call(document.querySelectorAll(".copy"), function (cp) {
    cp.addEventListener("click", function () {
      var src = document.getElementById(cp.getAttribute("data-copy") || "cmd");
      if (navigator.clipboard && src) navigator.clipboard.writeText(src.textContent).catch(function () {});
      cp.textContent = "Copied"; setTimeout(function () { cp.textContent = "Copy"; }, 1600);
    });
  });
  var ng = document.getElementById("navgo"), sg = document.getElementById("startGo"), hg = document.getElementById("heroGo"), qs = { hero: false, start: false };
  window.__setQ = function (k, v) { qs[k] = v; if (ng) ng.classList.toggle("quiet", qs.hero || qs.start); };
  if ("IntersectionObserver" in window) {
    if (sg) new IntersectionObserver(function (en) { window.__setQ("start", en[0].isIntersecting); }).observe(sg);
    if (hg && !document.querySelector(".la-a.live")) new IntersectionObserver(function (en) { window.__setQ("hero", en[0].isIntersecting); }).observe(hg);
  }
  document.querySelectorAll("form[data-fake]").forEach(function (fm) {
    fm.addEventListener("submit", function (e) { e.preventDefault(); var ok = fm.querySelector(".ok"); if (ok) ok.hidden = false; });
  });

  /* the divider: sweeps by itself once, can be dragged by mouse or touch, or moved with the arrow keys */
  var dual = document.getElementById("dual"), sp = document.getElementById("split");
  if (dual && sp) {
    var pos = 50;
    var setSplit = function (v) {
      pos = Math.max(20, Math.min(80, v));
      dual.style.setProperty("--l", pos + "%");
      sp.setAttribute("aria-valuenow", String(Math.round(pos)));
      sp.setAttribute("aria-valuetext", pos < 45 ? "More text" : pos > 55 ? "More page" : "Half page, half text");
    };
    var used = function () { window.__splitUsed = true; };
    var from = function (e) { var r = dual.getBoundingClientRect(); setSplit((e.clientX - r.left) / r.width * 100); };
    sp.addEventListener("pointerdown", function (e) { e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add("drag"); used(); from(e); });
    sp.addEventListener("pointermove", function (e) { if (sp.classList.contains("drag")) from(e); });
    var end = function () { sp.classList.remove("drag"); };
    sp.addEventListener("pointerup", end); sp.addEventListener("pointercancel", end);
    sp.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0;
      if (d) { e.preventDefault(); used(); setSplit(pos + d); }
      else if (e.key === "Home") { e.preventDefault(); used(); setSplit(20); }
      else if (e.key === "End") { e.preventDefault(); used(); setSplit(80); }
    });
    window.__split = setSplit;
  }
})();
