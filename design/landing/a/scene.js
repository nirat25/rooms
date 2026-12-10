/* Rooms landing, option A: a walk through photographic plates. One progress value drives every plate, card, micro-animation and the page. */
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
  var s1rows = [].slice.call(stops[1].querySelectorAll(".row"));
  var dstate = document.getElementById("dstate"), optA = stops[3].querySelector(".optrow.a"), optB = stops[3].querySelector(".optrow.b");
  var da = [document.getElementById("da1"), document.getElementById("da2"), document.getElementById("da3")], stamp = document.getElementById("stamp");
  var leds = [].slice.call(stops[5].querySelectorAll(".led")), hand = document.getElementById("hand");
  var shackle = document.getElementById("shackle");

  var P0 = 0.05, SEG = 0.09, N = stops.length, F = 0.014, PEAK = P0 + N * SEG;
  /* the wall that becomes the page, in the end-room plate */
  var WALL = [.16, .23, .67, .67];

  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function sm(x) { x = clamp(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var vw, vh, mobile, geo = [];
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
    lanes.forEach(function (l) { l.style.transform = "none"; var r = l.getBoundingClientRect(); l._c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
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

  var cur = q.has("u") ? parseFloat(q.get("u")) : 0, target = cur, last = performance.now(), frames = 0, late = 0, maxStep = 0;
  function range() { return Math.max(1, stage.offsetHeight - window.innerHeight); }
  function scrollP() { return clamp((window.scrollY - stage.offsetTop) / range()); }
  function toScroll(p) { return stage.offsetTop + p * range(); }
  function center(i) { return P0 + (i + 0.5) * SEG; }

  /* plate 0 is the hero and the first stop. Plates 1..N-1 are the doors, NP is the end room. */
  function plateState(k, p) {
    if (k === 0) return { o: 1, s: 1 + 0.45 * sm(p / (P0 + SEG)) };
    if (k < NP) {
      var a = P0 + k * SEG;
      var t = clamp((p - (a - 0.04)) / (SEG + 0.08));
      return { o: sm((p - (a - 0.04)) / 0.045), s: 1 + 0.3 * t };
    }
    return { o: sm((p - (PEAK - 0.065)) / 0.05), s: 1 + 0.95 * sm((p - (PEAK - 0.04)) / 0.33) };
  }
  function setT(el, tx, ty) { el.style.transform = "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px)"; }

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
    lanes.forEach(function (l) { var dx = (vw * 0.5 - l._c.x) * lf * 0.9, dy = (vh * 0.5 - l._c.y) * lf * 0.9; l.style.transform = "translate(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px) scale(" + (1 - 0.45 * lf).toFixed(3) + ")"; });
    vis(hero, ho); veil.style.opacity = ho.toFixed(3);
    hero.style.transform = "translateY(" + (-lf * 18).toFixed(1) + "px)";

    var active = -1;
    stops.forEach(function (el, i) {
      var a = P0 + i * SEG, b = a + SEG;
      var inn = sm((p - a) / F), out = sm((b - p) / F), o = Math.min(inn, out);
      vis(el, o);
      if (o > 0.4) active = i;
      var words = el.querySelector(".words"), card = el.querySelector(".card");
      if (words) words.style.transform = "translateY(" + ((1 - inn) * 24 - (1 - out) * 16).toFixed(1) + "px)";
      if (card && el._c) {
        var np = toScreen(i, geo[i].ax, geo[i].ay, st[i].s);
        var e = sm((p - a - 0.004) / 0.03), x = Math.min(e, out);
        var dx = np.x - el._c.x, dy = np.y - el._c.y, k = 0.3 + 0.7 * x;
        card.style.opacity = x.toFixed(3);
        card.style.transform = "translate(" + (dx * (1 - x)).toFixed(1) + "px," + (dy * (1 - x)).toFixed(1) + "px) scale(" + k.toFixed(3) + ")";
      }
    });

    /* one micro-animation per stop, all driven by the same progress value */
    var u0 = (p - P0) / SEG;
    plugRows.forEach(function (r, k) { var e = sm((u0 - 0.1 - k * 0.1) / 0.14); r.style.opacity = e.toFixed(3); r.querySelector(".ais").style.transform = "translateX(" + ((1 - e) * -34).toFixed(1) + "px)"; });
    var u1 = (p - (P0 + SEG)) / SEG;
    s1rows.forEach(function (r, k) { var e = sm((u1 - 0.06 - k * 0.09) / 0.12); r.style.opacity = e.toFixed(3); r.style.transform = "translateX(" + ((1 - e) * -90).toFixed(1) + "px)"; });
    var u3 = (p - (P0 + 3 * SEG)) / SEG, rs = sm((u3 - 0.3) / 0.2), done = rs > 0.5;
    dstate.textContent = done ? "Decided" : "Open";
    dstate.classList.toggle("ok", done);
    optB.style.opacity = (1 - 0.55 * rs).toFixed(2); optA.querySelector(".dot").classList.toggle("on", done);
    var t3 = done ? ["Launch Friday.", "Decided by Maya.", "Theo agreed."] : ["Two answers.", "The team picks one.", ""];
    da.forEach(function (el, i) { if (el.textContent !== t3[i]) el.textContent = t3[i]; el.hidden = !t3[i]; });
    stamp.style.opacity = rs.toFixed(3); stamp.style.transform = "rotate(-7deg) scale(" + (1.8 - 0.8 * rs).toFixed(3) + ")";
    var u5 = (p - (P0 + 5 * SEG)) / SEG;
    leds.forEach(function (r, k) { var e = sm((u5 - 0.08 - k * 0.1) / 0.14); r.style.opacity = e.toFixed(3); r.style.transform = "translateY(" + ((1 - e) * 16).toFixed(1) + "px)"; });
    if (hand) hand.setAttribute("transform", "rotate(" + (u5 * 720).toFixed(1) + " 12 12)");
    var u6 = (p - (P0 + 6 * SEG)) / SEG;
    if (shackle) shackle.setAttribute("transform", "translate(0 " + (-(1 - sm((u6 - 0.1) / 0.2)) * 3.5).toFixed(2) + ")");

    /* the arrival: the end wall grows into the page */
    var po = sm((p - (PEAK + 0.03)) / 0.05);
    vis(peak, po);
    var wTL = toScreen(NP, WALL[0], WALL[1], st[NP].s), wBR = toScreen(NP, WALL[2], WALL[3], st[NP].s);
    var fw = mobile ? vw - 16 : Math.min(780, vw * 0.58), fx = (vw - fw) / 2, fy = mobile ? 168 : 196, fh = vh - fy - (mobile ? 22 : 52);
    var e2 = sm((p - (PEAK + 0.13)) / 0.16);
    var sx = Math.max(10, wTL.x), sy = Math.max(70, wTL.y), sw = Math.min(vw - 20, wBR.x - wTL.x), sh = Math.max(380, wBR.y - wTL.y);
    page.style.left = lerp(sx, fx, e2).toFixed(1) + "px"; page.style.top = lerp(sy, fy, e2).toFixed(1) + "px";
    page.style.width = lerp(sw, fw, e2).toFixed(1) + "px"; page.style.height = lerp(sh, fh, e2).toFixed(1) + "px";
    var pwo = sm((p - (PEAK + 0.2)) / 0.04);
    pw.style.opacity = pwo.toFixed(3); pw.style.transform = "translateY(" + ((1 - pwo) * 16).toFixed(1) + "px)";
    rows.forEach(function (r, i) {
      var e = sm((p - (PEAK + 0.08 + i * 0.024)) / 0.05), dir = i % 2 ? 1 : -1;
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
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    target = scrollP();
    var k = 1 - Math.exp(-dt / 0.085);
    if (Math.abs(target - cur) > 1e-5) {
      var prev = cur; cur += (target - cur) * k; frames++;
      var step = Math.abs(cur - prev); if (step > maxStep) maxStep = step;
      if (dt > 0.034) late++;
    } else cur = target;
    render(cur);
    requestAnimationFrame(tick);
  }
  window.__scene = {
    get p() { return cur; }, get target() { return target; },
    settle: function () { target = scrollP(); cur = target; render(cur); },
    scrollOf: toScroll, stopAt: function (i) { return toScroll(center(i)); }, n: N, p0: P0, seg: SEG, peak: PEAK,
    stats: function () { return { drawn: frames, late: late, maxProgressStep: maxStep }; }
  };
  rail.forEach(function (b) {
    b.addEventListener("click", function () {
      var i = parseInt(b.getAttribute("data-go"), 10);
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

/* forms, the divider and the small interactions work with or without the scene */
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
  /* one filled button at a time: the nav button turns to an outline while a page button is on screen */
  var ng = document.getElementById("navgo"), sg = document.getElementById("startGo"), hg = document.getElementById("heroGo"), qs = { hero: false, start: false };
  window.__setQ = function (k, v) { qs[k] = v; if (ng) ng.classList.toggle("quiet", qs.hero || qs.start); };
  if ("IntersectionObserver" in window) {
    if (sg) new IntersectionObserver(function (en) { window.__setQ("start", en[0].isIntersecting); }).observe(sg);
    if (hg && !document.querySelector(".la-a.live")) new IntersectionObserver(function (en) { window.__setQ("hero", en[0].isIntersecting); }).observe(hg);
  }
  document.querySelectorAll("form[data-fake]").forEach(function (fm) {
    fm.addEventListener("submit", function (e) { e.preventDefault(); var ok = fm.querySelector(".ok"); if (ok) ok.hidden = false; });
  });

  /* the divider: drag with mouse or touch, or use the arrow keys */
  var dual = document.getElementById("dual"), sp = document.getElementById("split"), hint = document.getElementById("hint");
  if (dual && sp) {
    var pos = 50;
    var setSplit = function (v) {
      pos = Math.max(20, Math.min(80, v));
      dual.style.setProperty("--l", pos + "%");
      sp.setAttribute("aria-valuenow", String(Math.round(pos)));
      sp.setAttribute("aria-valuetext", pos < 45 ? "More text" : pos > 55 ? "More page" : "Half page, half text");
    };
    var used = function () { if (hint) hint.hidden = true; sp.classList.add("used"); };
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

  var holder = null, state = document.getElementById("claim-state"), bA = document.getElementById("claim-a"), bB = document.getElementById("claim-b"), rs = document.getElementById("claim-reset");
  if (state) {
    var names = { a: "Sam · ChatGPT", b: "Maya · Claude" };
    var show = function (cls, txt) { state.className = "state " + cls; state.textContent = txt; void state.offsetWidth; state.classList.add("snap"); };
    var claim = function (who) {
      bA.classList.remove("nudge");
      if (!holder) { holder = who; show("held", "Claimed.\n" + names[who] + " has it."); [bA, bB].forEach(function (b) { b.classList.toggle("won", b === (who === "a" ? bA : bB)); }); }
      else if (holder === who) show("held", "You already have it.");
      else show("no", names[holder] + " has it already.\nPick another task.");
      rs.hidden = false;
    };
    bA.addEventListener("click", function () { claim("a"); });
    bB.addEventListener("click", function () { claim("b"); });
    rs.addEventListener("click", function () { holder = null; state.className = "state"; state.textContent = "Open. Nobody has it yet."; rs.hidden = true; bA.classList.add("nudge"); bA.classList.remove("won"); bB.classList.remove("won"); });
  }
  var lk = document.getElementById("lock-try"), lr = document.getElementById("lock-res"), lkc = document.querySelector(".lk");
  if (lk) lk.addEventListener("click", function () {
    lr.hidden = false;
    if (lkc) { lkc.classList.remove("shake"); void lkc.getBoundingClientRect(); lkc.classList.add("shake"); }
  });
})();
