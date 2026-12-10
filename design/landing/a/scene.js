/* Rooms landing, option A: a corridor built in CSS 3D. One progress value drives camera, doors, words and cards. */
(function () {
  "use strict";
  var root = document.querySelector(".la-a");
  var worldEl = document.getElementById("world");
  var q = new URLSearchParams(location.search);
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var still = q.has("still") || reduce;

  /* world units. Eye sits EYE in front of the z=0 plane; "d" is distance ahead of the start eye. */
  var EYE = 900, W = 640, H = 420, ZC = 4600, RL = 1000, W2 = 1500, H2 = 760, RTOP = -430;
  var DROOM = ZC + RL;           // distance of the shared page
  var CAM_END = DROOM - EYE;     // camera travel when the page fills the view at scale 1
  var P0 = 0.06, SEG = 0.115, NSTOP = 5, F = 0.014, PEAK = P0 + NSTOP * SEG; // 0.635
  var CAM_STOPS = 3300;          // camera travel at the end of the fifth stop

  /* seed-derived values: door sides, door offsets, sway phase and size (bytes of a hash of the seed) */
  var SEED = [2, 225, 18, 55, 242, 131];
  var sides = SEED.slice(0, 5).map(function (b) { return b % 2 ? "r" : "l"; });
  var jitter = SEED.slice(0, 5).map(function (b) { return Math.round((b / 255 - 0.5) * 300); });
  var PHASE = SEED[5] / 255 * Math.PI * 2, AMP = 20 + SEED[3] / 255 * 20;

  function cam(p) {
    if (p <= PEAK) return CAM_STOPS * p / PEAK;
    var u = (p - PEAK) / (1 - PEAK);
    return CAM_STOPS + (CAM_END - CAM_STOPS) * (1 - Math.pow(1 - u, 1.7));
  }
  function stopCenter(i) { return P0 + (i + 0.5) * SEG; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function sm(x) { x = clamp(x); return x * x * (3 - 2 * x); }

  function plane(cls, w, h, tf, parent, html) {
    var d = document.createElement("div");
    d.className = "plane " + cls;
    d.style.width = w + "px"; d.style.height = h + "px";
    d.style.marginLeft = (-w / 2) + "px"; d.style.marginTop = (-h / 2) + "px";
    d.style.transform = tf;
    if (html) d.innerHTML = html;
    (parent || worldEl).appendChild(d);
    return d;
  }
  var doors = [];
  function door(wall, side, d, lit) {
    var el = document.createElement("div");
    el.className = "door " + side;
    el.innerHTML = '<span class="lit"></span>';
    el.style.left = (side === "l" ? d + 400 - 120 : ZC - d - 120) + "px";
    wall.appendChild(el);
    if (lit !== undefined) doors[lit] = el;
  }

  function build() {
    if (!worldEl) return;
    var LC = ZC + 400, dc = (ZC - 400) / 2, zc = EYE - dc;
    plane("p-floor", W, LC, "translate3d(0," + H / 2 + "px," + zc + "px) rotateX(90deg)");
    plane("p-ceil", W, LC, "translate3d(0," + (-H / 2) + "px," + zc + "px) rotateX(-90deg)", null, "<i></i>");
    var wl = plane("p-wall", LC, H, "translate3d(" + (-W / 2) + "px,0," + zc + "px) rotateY(90deg)");
    var wr = plane("p-wall", LC, H, "translate3d(" + (W / 2) + "px,0," + zc + "px) rotateY(-90deg)");
    var wallOf = { l: wl, r: wr };
    for (var i = 0; i < NSTOP; i++) {
      var d = CAM_STOPS * stopCenter(i) / PEAK + 800 + jitter[i];
      door(wallOf[sides[i]], sides[i], d, i);
      var other = sides[i] === "l" ? "r" : "l";
      door(wallOf[other], other, d + 330 - jitter[i] * 0.5);
    }
    door(wallOf.r, "r", 380); door(wallOf.l, "l", 560);
    /* the room at the end: floor stays level with the corridor floor */
    var zr = EYE - ZC - RL / 2, cy = RTOP + H2 / 2, rbot = RTOP + H2;
    plane("p-roomfloor", W2, RL, "translate3d(0," + rbot + "px," + zr + "px) rotateX(90deg)");
    plane("p-roomceil", W2, RL, "translate3d(0," + RTOP + "px," + zr + "px) rotateX(-90deg)", null, "<i></i>");
    plane("p-room", RL, H2, "translate3d(" + (-W2 / 2) + "px," + cy + "px," + zr + "px) rotateY(90deg)");
    plane("p-room", RL, H2, "translate3d(" + (W2 / 2) + "px," + cy + "px," + zr + "px) rotateY(-90deg)");
    var zf = EYE - ZC, sideW = (W2 - W) / 2;
    plane("p-wall", sideW, H2, "translate3d(" + (-(W / 2 + sideW / 2)) + "px," + cy + "px," + zf + "px)");
    plane("p-wall", sideW, H2, "translate3d(" + (W / 2 + sideW / 2) + "px," + cy + "px," + zf + "px)");
    plane("p-wall", W, -H / 2 - RTOP, "translate3d(0," + ((RTOP - H / 2) / 2) + "px," + zf + "px)");
    plane("p-wall", W, rbot - H / 2, "translate3d(0," + ((rbot + H / 2) / 2) + "px," + zf + "px)");
    plane("p-room", W2, H2, "translate3d(0," + cy + "px," + (EYE - DROOM) + "px)");
  }
  function placePage() {
    var pg = document.getElementById("roompage");
    if (pg) {
      var vw = window.innerWidth, vh = window.innerHeight;
      var pw = Math.min(900, vw - 24), ph = Math.min(500, Math.max(380, vh - 380));
      pg.style.width = pw + "px"; pg.style.minHeight = ph + "px";
      pg.style.left = (-pw / 2) + "px"; pg.style.top = (-ph / 2 + 34) + "px";
      pg.style.transform = "translate3d(0,0," + (EYE - DROOM + 2) + "px)";
      worldEl.appendChild(pg);
    }
  }

  function setCam(p) {
    var c = cam(p), s = Math.sin, g = 1 - sm((p - 0.9) / 0.08);
    var dx = g * AMP * s(p * 13 + PHASE), dy = g * 7 * s(p * 21 + PHASE * 0.7);
    var yaw = g * 1.1 * s(p * 8 + PHASE * 1.3), roll = g * 0.35 * s(p * 11 + PHASE);
    worldEl.style.transform = "translate3d(" + dx.toFixed(2) + "px," + dy.toFixed(2) + "px," + c.toFixed(2) + "px) rotateY(" + yaw.toFixed(3) + "deg) rotateZ(" + roll.toFixed(3) + "deg)";
  }

  build();

  var live = !still && worldEl && document.getElementById("stage");
  if (!live) {
    /* still picture: hero view, or the auth pages' corridor */
    if (worldEl) { worldEl.style.transform = "translate3d(0,0," + (q.has("u") ? cam(parseFloat(q.get("u"))) : 0) + "px)"; }
    return;
  }

  root.classList.add("live");
  placePage();
  var stage = document.getElementById("stage"), view = stage.querySelector(".view");
  var hero = view.querySelector(".hero"), stops = [].slice.call(view.querySelectorAll(".stop")), peak = view.querySelector(".peak");
  var rows = [].slice.call(document.querySelectorAll("#roompage li"));
  var cue = view.querySelector(".scrollcue"), rail = [].slice.call(view.querySelectorAll(".rail button"));
  stops.forEach(function (s, i) { if (sides[i] === "l") s.classList.add("flip"); if (i % 2) s.classList.add("top"); });

  var target = 0, cur = q.has("u") ? parseFloat(q.get("u")) : 0, last = performance.now(), frames = 0, late = 0, maxStep = 0;
  function range() { return Math.max(1, stage.offsetHeight - window.innerHeight); }
  function scrollP() { return clamp((window.scrollY - stage.offsetTop) / range()); }
  function toScroll(p) { return stage.offsetTop + p * range(); }
  function vis(el, o) { el.style.opacity = o.toFixed(3); var on = o > 0.5; if (el.classList.contains("on") !== on) el.classList.toggle("on", on); el.style.visibility = o < 0.005 ? "hidden" : "visible"; }

  function render(p) {
    setCam(p);
    vis(hero, 1 - sm((p - 0.035) / 0.03));
    hero.style.transform = "translateY(" + (-sm(p / 0.06) * 18).toFixed(1) + "px)";
    var active = -1;
    stops.forEach(function (el, i) {
      var a = P0 + i * SEG, b = a + SEG;
      var inn = sm((p - a) / F), out = sm((b - p) / F), o = Math.min(inn, out);
      vis(el, o);
      var card = el.querySelector(".card"), words = el.querySelector(".words");
      var dir = sides[i] === "l" ? -1 : 1, mob = window.innerWidth < 900;
      if (card) { var tx = mob ? 0 : dir * (1 - inn) * 60 - dir * (1 - out) * 40, ty = mob ? (1 - inn) * 50 + (1 - out) * 40 : 0; card.style.transform = mob ? "translateY(" + ty.toFixed(1) + "px)" : "translateY(-46%) translateX(" + tx.toFixed(1) + "px)"; }
      if (words) words.style.transform = "translateY(" + ((1 - inn) * 24 - (1 - out) * 16).toFixed(1) + "px)";
      if (o > 0.4) active = i;
      var d = doors[i]; if (d) d.style.setProperty("--lit", clamp(1.15 - Math.abs(p - stopCenter(i)) / (SEG * 0.75)).toFixed(3));
    });
    var po = sm((p - 0.80) / 0.03);
    vis(peak, po);
    var pw = peak.querySelector(".pw"); if (pw) pw.style.transform = "translateY(" + ((1 - po) * 24).toFixed(1) + "px)";
    var cta = peak.querySelector(".cta"); if (cta) cta.style.opacity = sm((p - 0.93) / 0.04).toFixed(3);
    rows.forEach(function (r, k) {
      var e = sm((p - (0.80 + k * 0.026)) / 0.05), dir = k % 2 ? 1 : -1;
      r.style.opacity = e.toFixed(3); r.style.transform = "translateX(" + (dir * (1 - e) * 240).toFixed(1) + "px)";
    });
    if (cue) cue.style.opacity = (1 - sm(p / 0.025)).toFixed(3);
    var idx = p < 0.05 ? 0 : p >= 0.80 ? 6 : (active >= 0 ? active + 1 : null);
    if (idx !== null) rail.forEach(function (b, i) { b.setAttribute("aria-current", i === idx ? "true" : "false"); });
  }

  function tick(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    target = scrollP();
    var k = 1 - Math.exp(-dt / 0.085);
    if (Math.abs(target - cur) > 1e-5) {
      var prev = cam(cur); cur += (target - cur) * k; frames++;
      var step = Math.abs(cam(cur) - prev); if (step > maxStep) maxStep = step;
      if (dt > 0.034) late++;
    } else cur = target;
    render(cur);
    requestAnimationFrame(tick);
  }
  window.__scene = {
    get p() { return cur; }, get target() { return target; },
    settle: function () { target = scrollP(); cur = target; render(cur); },
    scrollOf: function (p) { return toScroll(p); },
    stopAt: function (i) { return toScroll(stopCenter(i)); },
    stats: function () { return { drawn: frames, late: late, maxCamStepPerFrame: maxStep }; }
  };
  rail.forEach(function (b) {
    b.addEventListener("click", function () {
      var i = parseInt(b.getAttribute("data-go"), 10);
      var p = i === 0 ? 0 : i <= 5 ? stopCenter(i - 1) : 0.97;
      window.scrollTo({ top: toScroll(p), behavior: "smooth" });
    });
  });
  document.querySelectorAll("a[data-hero-next]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); window.scrollTo({ top: toScroll(stopCenter(0)), behavior: "smooth" }); }); });
  window.addEventListener("resize", placePage);
  if (q.has("u")) { window.scrollTo(0, toScroll(cur)); }
  render(cur);
  requestAnimationFrame(tick);

})();

/* the two small interactions and the forms work with or without the scene */
(function () {
  var f = document.getElementById("access-form");
  if (f && !f.__w) { f.__w = 1; f.addEventListener("submit", function (e) { e.preventDefault(); f.hidden = true; document.getElementById("access-thanks").hidden = false; }); }
  document.querySelectorAll("form[data-fake]").forEach(function (fm) {
    fm.addEventListener("submit", function (e) { e.preventDefault(); var ok = fm.querySelector(".ok"); if (ok) ok.hidden = false; });
  });

  var holder = null, state = document.getElementById("claim-state"), bA = document.getElementById("claim-a"), bB = document.getElementById("claim-b"), rs = document.getElementById("claim-reset");
  if (state) {
    var names = { a: "Dev via Cursor", b: "Ana via Codex" };
    function claim(who) {
      bA.classList.remove("nudge");
      if (!holder) { holder = who; state.className = "state held"; state.textContent = "Claimed. Held by " + names[who] + "."; }
      else if (holder === who) { state.className = "state held"; state.textContent = "You already hold it."; }
      else { state.className = "state no"; state.textContent = names[holder] + " already holds it. Pick another task."; }
      rs.hidden = false;
    }
    bA.addEventListener("click", function () { claim("a"); });
    bB.addEventListener("click", function () { claim("b"); });
    rs.addEventListener("click", function () { holder = null; state.className = "state"; state.textContent = "Open. Nobody holds it yet."; rs.hidden = true; bA.classList.add("nudge"); });
  }
  var lk = document.getElementById("lock-try"), lr = document.getElementById("lock-res");
  if (lk) lk.addEventListener("click", function () { lr.hidden = false; lr.textContent = "Claude asks for the room “Leads”. Answer: not found. It cannot be listed or opened."; });
})();
