/*
  Shubh UI 1.3 — behaviour layer
  by Shubh (dev-shubh-madara) · MIT

  Vanilla JS, no deps. Include once, it wires itself up:
    <script src="shubh-ui.js" defer></script>
  Elements added later (React, Vue, htmx...) get picked up automatically.

  Everything that moves runs on a small spring simulation instead of CSS
  timing curves. Springs keep their speed when you interrupt them (grab a
  switch mid-flight, flick a tab, throw a sheet) — that is what makes the
  motion feel like a real object instead of an animation.
*/
(function () {
  "use strict";
  if (window.ShubhUI) return;

  var config = {
    lens: "auto",       // "auto" | "on" | "off" — real edge refraction (Chromium only)
    lensStrength: 1,    // 0..2
    dispersion: true,   // rainbow split at lens edges
    rainbow: 0.2,       // how far red and blue separate (0.06 subtle … 0.3 wild)
    scrollEconomy: true,// lighter lenses + paused edge lights while scrolling
    mapScale: function (w, h) { return w * h > 40000 ? 0.5 : 1; },   // big lenses use half-size maps (smooth anyway, cheaper)
    autoInit: true
  };

  var reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  // weaker devices skip the three-pass rainbow; the bend itself stays
  if ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4)) config.dispersion = false;
  var reduceGlass = matchMedia("(prefers-reduced-transparency: reduce)");
  document.documentElement.classList.add("sui-js");

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function once(el, key) {
    var k = "sui:" + key;
    if (el[k]) return false;
    el[k] = true;
    return true;
  }
  var nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  function setValue(input, v) { nativeValue.call(input, v); }
  // when code (or React/Vue) sets .checked / .value directly, no event fires.
  // Wrap the property on that one element so the control animates anyway.
  function watchProp(input, prop, onSet) {
    var d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, prop);
    try {
      Object.defineProperty(input, prop, {
        configurable: true,
        get: function () { return d.get.call(this); },
        set: function (v) { var before = d.get.call(this); d.set.call(this, v); if (d.get.call(this) !== before) onSet(); }
      });
    } catch (_) {}
  }
  function fire(el, name, detail) {
    el.dispatchEvent(detail === undefined ? new Event(name, { bubbles: true }) : new CustomEvent(name, { bubbles: true, detail: detail }));
  }

  /* ==================================================================
     Spring physics
     x'' = -k (x - target) - c x'   integrated at 240Hz substeps
  ================================================================== */
  var PRESET = {
    snappy: { k: 560, c: 38 },   // quick, a hint of overshoot
    bouncy: { k: 420, c: 23 },   // lively, ~15% overshoot
    jelly:  { k: 300, c: 15 },   // wobbly settle after a press
    soft:   { k: 220, c: 27 },   // calm, almost no overshoot
    island: { k: 330, c: 25 }
  };
  var running = new Set();
  var rafId = 0, lastT = 0;

  function Spring(value, preset, onFrame, eps) {
    this.x = value; this.t = value; this.v = 0;
    this.k = preset.k; this.c = preset.c;
    this.cb = onFrame; this.eps = eps || 0.001;
    this.lt = 0;
  }
  Spring.prototype.to = function (target, preset, velocity) {
    this.t = target;
    if (preset) { this.k = preset.k; this.c = preset.c; }
    if (velocity !== undefined) this.v = velocity;
    if (reduceMotion.matches) { this.x = target; this.v = 0; running.delete(this); this.cb(this.x, 0); return this; }
    running.add(this);
    if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
    return this;
  };
  // jump with no animation
  Spring.prototype.set = function (value) {
    this.x = this.t = value; this.v = 0; this.lt = 0;
    running.delete(this);
    this.cb(value, 0);
    return this;
  };
  // follow a finger directly, measuring speed so a release can keep it
  Spring.prototype.follow = function (value) {
    var now = performance.now();
    var dt = this.lt ? (now - this.lt) / 1000 : 0;
    if (dt > 0.001 && dt < 0.1) {
      var nv = (value - this.x) / dt;
      this.v = this.v * 0.35 + nv * 0.65;
    } else if (!this.lt) this.v = 0;
    this.lt = now;
    this.x = this.t = value;
    running.delete(this);
    this.cb(value, this.v);
    return this;
  };
  Spring.prototype.release = function () {
    // forget speed if the finger rested before letting go
    if (this.lt && performance.now() - this.lt > 90) this.v = 0;
    this.lt = 0;
    return this;
  };
  Spring.prototype.kick = function (impulse) { this.v += impulse; this.to(this.t); return this; };

  function tick(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    var steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
    running.forEach(function (s) {
      for (var i = 0; i < steps; i++) {
        var a = -s.k * (s.x - s.t) - s.c * s.v;
        s.v += a * h;
        s.x += s.v * h;
      }
      if (Math.abs(s.x - s.t) < s.eps && Math.abs(s.v) < s.eps * 20) {
        s.x = s.t; s.v = 0; running.delete(s);
      }
      s.cb(s.x, s.v);
    });
    rafId = running.size ? requestAnimationFrame(tick) : 0;
  }

  // pointer velocity tracker (px/s)
  function Tracker() { this.reset(); }
  Tracker.prototype.reset = function () { this.x = this.y = 0; this.vx = this.vy = 0; this.t = 0; };
  Tracker.prototype.push = function (x, y) {
    var now = performance.now();
    if (this.t) {
      var dt = (now - this.t) / 1000;
      if (dt > 0.001) {
        this.vx = this.vx * 0.3 + ((x - this.x) / dt) * 0.7;
        this.vy = this.vy * 0.3 + ((y - this.y) / dt) * 0.7;
      }
    }
    this.x = x; this.y = y; this.t = now;
  };
  Tracker.prototype.velocity = function () {
    var idle = performance.now() - this.t;
    var f = idle > 80 ? 0 : 1 - idle / 80;
    return { x: this.vx * f, y: this.vy * f };
  };

  // speed → squash amount
  function squash(v, per) { return clamp(Math.abs(v) * per, 0, 0.22); }

  /* ==================================================================
     Lens: edge refraction through an SVG displacement map that
     backdrop-filter can use. Chromium only — others keep the blur.
  ================================================================== */
  function lensAllowed() {
    var html = document.documentElement;
    if (html.getAttribute("data-sui-lens") === "off" || config.lens === "off") return false;
    if (reduceGlass.matches) return false;
    if (config.lens === "on") return true;
    var uad = navigator.userAgentData;
    return !!(uad && uad.brands && uad.brands.some(function (b) { return /Chromium/i.test(b.brand); }));
  }
  function markLens() { document.documentElement.classList.toggle("sui-lens-on", lensAllowed()); }

  var defs = null;
  var mapCache = new Map();
  var SVGNS = "http://www.w3.org/2000/svg";

  function getDefs() {
    if (defs) return defs;
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "sui-lens-defs");
    svg.setAttribute("aria-hidden", "true");
    defs = document.createElementNS(SVGNS, "defs");
    svg.appendChild(defs);
    document.body.appendChild(svg);
    return defs;
  }

  function sdBox(x, y, hw, hh, r) {
    var qx = Math.abs(x) - hw + r, qy = Math.abs(y) - hh + r;
    var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
  }

  /*
    Displacement field in pixels:
      rim     — the edge bends inward like the curved side of a glass slab
      magnify — the whole surface pulls toward the centre like a convex lens
  */
  function buildMap(w, h, r, bezel, rimPx, magnify, q) {
    var hw = w / 2, hh = h / 2;
    r = Math.min(r, hw, hh);
    // q < 1 builds a smaller map that the filter stretches back up. The bend
    // is smooth anyway, and a small map is far cheaper for the browser to
    // run every frame while the page scrolls.
    q = q || 1;
    var W = w, H = h;
    w = Math.max(8, Math.round(W * q)); h = Math.max(8, Math.round(H * q));
    var sx = W / w, sy = H / h;
    var n = w * h, dxs = new Float32Array(n), dys = new Float32Array(n), max = 0.0001;
    var m = magnify ? 1 - 1 / magnify : 0;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var px = (x + 0.5) * sx - hw, py = (y + 0.5) * sy - hh;
        var inside = -sdBox(px, py, hw, hh, r);
        var dx = -px * m, dy = -py * m;
        if (inside < bezel) {
          var t = 1 - Math.max(inside, 0) / bezel;
          var mag = t * t * t * (t * (t * 6 - 15) + 10);   // smootherstep: rounded edge profile
          var nx = sdBox(px + 1, py, hw, hh, r) - sdBox(px - 1, py, hw, hh, r);
          var ny = sdBox(px, py + 1, hw, hh, r) - sdBox(px, py - 1, hw, hh, r);
          var len = Math.sqrt(nx * nx + ny * ny) || 1;
          dx -= (nx / len) * mag * rimPx;
          dy -= (ny / len) * mag * rimPx;
        }
        var i = y * w + x;
        dxs[i] = dx; dys[i] = dy;
        if (Math.abs(dx) > max) max = Math.abs(dx);
        if (Math.abs(dy) > max) max = Math.abs(dy);
      }
    }
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    var ctx = c.getContext("2d");
    var img = ctx.createImageData(w, h), d = img.data;
    var scale = max * 2;
    for (var j = 0; j < n; j++) {
      d[j * 4] = 128 + (dxs[j] / scale) * 255;
      d[j * 4 + 1] = 128 + (dys[j] / scale) * 255;
      d[j * 4 + 2] = 128;
      d[j * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { url: c.toDataURL(), scale: scale };
  }

  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  /*
    Two kinds of lens:
      liquid (default) — clear glass, no blur. A thick edge that bends the
                         world behind it hard, a strong rainbow split at the
                         rim, and a centre that magnifies a little.
      frost            — the 1.1 look: blurred, with a thin bending rim.
  */
  function lensFor(w, h, r, magnify, mode, rainbow) {
    w = Math.round(w); h = Math.round(h); r = Math.round(r);
    if (w < 8 || h < 8 || w * h > 900000) return null;
    var liquid = mode !== "frost", small = Math.max(w, h) <= 200;
    var bezel, rimPx, spread, disperse;
    if (liquid) {
      bezel = clamp(Math.min(w, h) * 0.24, 6, 46);
      rimPx = bezel * 1.35 * config.lensStrength;
      spread = config.dispersion ? config.rainbow : 0;
      // the rainbow redraws the backdrop three times, so by default it's only
      // on small controls plus anything with data-sui-rainbow. Big panels get
      // the same bend in a single pass.
      disperse = spread > 0 && (rainbow === "on" || (rainbow === "auto" && w * h <= 40000));
      if (!magnify) magnify = small ? 1.04 : 1.06;
    } else {
      bezel = Math.max(4, Math.min(small ? 22 : 16, Math.min(w, h) / 3));
      rimPx = bezel * (small ? 1.0 : 0.55) * config.lensStrength;
      spread = 0.06;
      disperse = config.dispersion && small;
    }
    var key = (liquid ? "q" : "f") + config.mapScale(w, h) + "_" + w + "x" + h + "r" + r + "m" + (magnify || 0) + "s" + config.lensStrength + (disperse ? "d" + spread : "");
    if (mapCache.has(key)) return mapCache.get(key);
    var map = buildMap(w, h, r, bezel, rimPx, magnify, config.mapScale(w, h));
    var id = "sui-lens-" + key.replace(/\./g, "_");
    var f = svgEl("filter", { id: id, x: "0", y: "0", width: "100%", height: "100%", "color-interpolation-filters": "sRGB" });
    f.appendChild(svgEl("feImage", { href: map.url, x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result: "map" }));
    if (disperse) {
      // red bends more than blue — the rainbow you see at the rim of real glass
      var chans = [["R", 1 + spread, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"],
                   ["G", 1.0,        "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"],
                   ["B", 1 - spread, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"]];
      chans.forEach(function (c) {
        f.appendChild(svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: (map.scale * c[1]).toFixed(2), xChannelSelector: "R", yChannelSelector: "G", result: "d" + c[0] }));
        f.appendChild(svgEl("feColorMatrix", { in: "d" + c[0], type: "matrix", values: c[2], result: "c" + c[0] }));
      });
      f.appendChild(svgEl("feBlend", { in: "cR", in2: "cG", mode: "screen", result: "rg" }));
      f.appendChild(svgEl("feBlend", { in: "rg", in2: "cB", mode: "screen" }));
    } else {
      f.appendChild(svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: map.scale.toFixed(2), xChannelSelector: "R", yChannelSelector: "G" }));
    }
    getDefs().appendChild(f);
    var ref = "url(#" + id + ")";
    mapCache.set(key, ref);
    return ref;
  }

  var lensRO = typeof ResizeObserver !== "undefined" ? new ResizeObserver(function (entries) {
    entries.forEach(function (e) { applyLens(e.target); });
  }) : null;

  function applyLens(node) {
    if (!lensAllowed() || node.hasAttribute("data-sui-nolens")) { node.style.removeProperty("--sui-lens"); return; }
    var w = node.offsetWidth, h = node.offsetHeight;
    if (!w || !h) return;
    var r = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0;
    var frost = node.classList.contains("sui-glass--frost");
    // a moving edge light already paints red/white/blue at the rim; under it a
    // rainbow lens would be re-run every frame, so glowing pieces skip it
    var rainbow = node.hasAttribute("data-sui-glow") ? "off" : node.hasAttribute("data-sui-rainbow") ? "on" : "auto";
    var ref = lensFor(w, h, r, parseFloat(node.getAttribute("data-sui-magnify")) || 0, frost ? "frost" : "liquid", rainbow);
    if (!ref) { node.style.removeProperty("--sui-lens"); delete node._suiLens; return; }
    // a single-pass copy, swapped in while the page scrolls
    var lite = rainbow === "off" ? ref : lensFor(w, h, r, parseFloat(node.getAttribute("data-sui-magnify")) || 0, frost ? "frost" : "liquid", "off");
    node._suiLens = { full: ref, lite: lite || ref };
    if (ref !== node._suiLens.lite) richLensed.add(node);
    node.style.setProperty("--sui-lens", scrolling ? node._suiLens.lite : ref);
  }

  /* While the page scrolls, everything behind the glass changes every frame.
     Rainbow lenses (three passes) drop to one pass and edge lights pause, then
     come back about 140ms after scrolling stops. You won't see the switch at
     scrolling speed, and it keeps scrolling smooth on phones. */
  var richLensed = new Set(), scrolling = false, scrollTimer = 0;
  function setScrolling(on) {
    if (on === scrolling) return;
    scrolling = on;
    document.documentElement.classList.toggle("sui-scrolling", on);
    richLensed.forEach(function (n) {
      if (!n.isConnected) { richLensed.delete(n); return; }
      if (n._suiLens) n.style.setProperty("--sui-lens", on ? n._suiLens.lite : n._suiLens.full);
    });
  }
  window.addEventListener("scroll", function () {
    if (config.scrollEconomy === false) return;
    setScrolling(true);
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { setScrolling(false); }, 140);
  }, { passive: true, capture: true });
  function watchLens(node) {
    if (!once(node, "lens")) return;
    applyLens(node);
    if (lensRO) lensRO.observe(node);
  }

  /* ==================================================================
     Glass + pointer shine (the shine glides on a spring, never snaps)
  ================================================================== */
  function initGlass(g) {
    if (!once(g, "glass")) return;
    watchLens(g);
    if (g.hasAttribute("data-sui-noshine")) return;
    var sx = new Spring(0, PRESET.soft, function (v) { g.style.setProperty("--sui-x", v.toFixed(1) + "px"); }, 0.3);
    var sy = new Spring(0, PRESET.soft, function (v) { g.style.setProperty("--sui-y", v.toFixed(1) + "px"); }, 0.3);
    var inside = false;
    g.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = g.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      if (!inside) { inside = true; sx.set(x); sy.set(y); g.style.setProperty("--sui-shine-o", "1"); }
      else { sx.to(x); sy.to(y); }
    });
    g.addEventListener("pointerleave", function () { inside = false; g.style.setProperty("--sui-shine-o", "0"); });
  }

  /* ==================================================================
     Press: swell (or sink, for cards), frost, lean toward the finger,
     stretch with its speed, then wobble back like jelly.
  ================================================================== */
  function initPress(node) {
    if (!once(node, "press")) return;
    var isBtn = node.classList.contains("sui-btn");
    var style = node.style;
    var S = {};
    ["sx", "sy"].forEach(function (k) { S[k] = new Spring(1, PRESET.bouncy, function (v) { style.setProperty("--sui-" + k, v.toFixed(4)); }, 0.0005); });
    ["tx", "ty"].forEach(function (k) { S[k] = new Spring(0, PRESET.snappy, function (v) { style.setProperty("--sui-" + k, v.toFixed(2) + "px"); }, 0.05); });
    var track = new Tracker();
    var active = null, held = false;

    function grow() {
      var w = node.offsetWidth || 44;
      return isBtn ? 1 + Math.min(0.16, 12 / w) : 1 - Math.min(0.03, 6 / w);
    }
    function pressTo(dx, dy, w, h) {
      var g = grow();
      var v = track.velocity();
      var pull = isBtn ? 0.14 : 0.04, cap = isBtn ? 9 : 4;
      var stX = clamp(Math.abs(dx) / w - Math.abs(dy) / h, -0.5, 0.5) * (isBtn ? 0.1 : 0.02);
      var spX = squash(v.x, 0.00004) - squash(v.y, 0.00002);
      var spY = squash(v.y, 0.00004) - squash(v.x, 0.00002);
      S.sx.to(g * (1 + stX + spX), PRESET.bouncy);
      S.sy.to(g * (1 - stX + spY), PRESET.bouncy);
      S.tx.to(clamp(dx * pull, -cap, cap), PRESET.snappy);
      S.ty.to(clamp(dy * pull, -cap, cap), PRESET.snappy);
    }
    function rest() {
      held = false;
      node.classList.remove("is-pressed");
      S.sx.to(1, PRESET.jelly); S.sy.to(1, PRESET.jelly);
      S.tx.to(0, PRESET.jelly); S.ty.to(0, PRESET.jelly);
    }
    node.addEventListener("pointerdown", function (e) {
      if (node.disabled || node.getAttribute("aria-disabled") === "true") return;
      if (e.button !== undefined && e.button !== 0) return;
      active = e.pointerId; held = true;
      track.reset(); track.push(e.clientX, e.clientY);
      try { node.setPointerCapture(e.pointerId); } catch (_) {}
      node.classList.add("is-pressed");
      if (isBtn) feedback("press");
      var g = grow();
      // a quick uneven start, like a finger landing on something soft
      S.sx.to(g, PRESET.bouncy, isBtn ? 1.4 : -0.4);
      S.sy.to(g, PRESET.bouncy, isBtn ? 0.5 : -0.6);
    });
    node.addEventListener("pointermove", function (e) {
      if (active !== e.pointerId || reduceMotion.matches) return;
      track.push(e.clientX, e.clientY);
      var r = node.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      var far = Math.abs(dx) > r.width / 2 + 56 || Math.abs(dy) > r.height / 2 + 56;
      if (far) { if (held) rest(); return; }
      if (!held) { held = true; node.classList.add("is-pressed"); }
      pressTo(dx, dy, r.width, r.height);
    });
    function up(e) {
      if (active !== e.pointerId) return;
      active = null;
      rest();
    }
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    node.addEventListener("lostpointercapture", up);
    node.addEventListener("keydown", function (e) {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        node.classList.add("is-pressed");
        var g = grow(); S.sx.to(g, PRESET.bouncy); S.sy.to(g, PRESET.bouncy);
      }
    });
    node.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") rest(); });
    node.addEventListener("blur", function () { if (node.classList.contains("is-pressed")) rest(); });
  }

  /* ==================================================================
     Switch
  ================================================================== */
  function initSwitch(sw) {
    if (!once(sw, "switch")) return;
    var input = sw.querySelector("input");
    if (!input) return;
    if (!sw.querySelector(".sui-switch__track")) {
      var trackEl = document.createElement("span");
      trackEl.className = "sui-switch__track";
      trackEl.setAttribute("aria-hidden", "true");
      trackEl.innerHTML = '<span class="sui-switch__thumb"></span>';
      input.insertAdjacentElement("afterend", trackEl);
    }
    if (!input.hasAttribute("role")) input.setAttribute("role", "switch");
    var thumb = sw.querySelector(".sui-switch__thumb");
    if (!thumb.hasAttribute("data-sui-magnify")) thumb.setAttribute("data-sui-magnify", "1.18");
    watchLens(thumb);

    var P = new Spring(0, PRESET.bouncy, function (v, vel) {
      sw.style.setProperty("--sui-p", v.toFixed(4));
      sw.style.setProperty("--sui-sq", squash(vel, 0.035).toFixed(4));
    }, 0.0008);
    var L = new Spring(0, PRESET.snappy, function (v) { sw.style.setProperty("--sui-lift", v.toFixed(4)); }, 0.001);
    P.set(input.checked ? 1 : 0);
    L.set(0);

    var startX = null, startP = 0, dragging = false, swallowClick = false, dropTimer = 0;
    function travel() {
      var t = sw.querySelector(".sui-switch__track");
      return Math.max(1, t.offsetWidth - thumb.offsetWidth - 4);
    }
    function lift() { clearTimeout(dropTimer); sw.classList.add("is-lifted"); L.to(1, PRESET.bouncy); }
    function drop(delay) {
      clearTimeout(dropTimer);
      dropTimer = setTimeout(function () {
        L.to(0, PRESET.snappy);
        dropTimer = setTimeout(function () { sw.classList.remove("is-lifted"); }, 130);
      }, delay || 0);
    }
    function settle() { P.release().to(input.checked ? 1 : 0, PRESET.bouncy); }
    watchProp(input, "checked", settle);

    sw.addEventListener("pointerdown", function (e) {
      if (input.disabled || (e.button !== undefined && e.button !== 0)) return;
      startX = e.clientX; startP = P.x; dragging = false;
      try { sw.setPointerCapture(e.pointerId); } catch (_) {}
      lift();
    });
    sw.addEventListener("pointermove", function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX;
      if (!dragging && Math.abs(dx) > 4) { dragging = true; sw.classList.add("is-dragging"); }
      if (dragging) {
        var raw = startP + dx / travel();
        var p = clamp(raw, 0, 1);
        P.follow(p + (raw - p) * 0.18);               // rubber band past the ends
      }
    });
    function end() {
      if (startX === null) return;
      startX = null;
      if (dragging) {
        sw.classList.remove("is-dragging");
        P.release();
        var next = P.x + P.v * 0.12 > 0.5;             // a flick counts
        swallowClick = true;
        if (next !== input.checked) input.click();     // real click → frameworks see it
        else settle();
        drop(220);
      } else {
        drop(300);
      }
      dragging = false;
    }
    sw.addEventListener("pointerup", end);
    sw.addEventListener("pointercancel", end);
    sw.addEventListener("click", function (e) {
      if (swallowClick && e.target !== input) { swallowClick = false; e.preventDefault(); }
    }, true);
    input.addEventListener("change", function () {
      feedback(input.checked ? "on" : "off");
      settle();
      if (startX === null && !sw.classList.contains("is-lifted")) { lift(); drop(260); }
    });
  }

  /* ==================================================================
     Slider
  ================================================================== */
  function initSlider(sl) {
    if (!once(sl, "slider")) return;
    var input = sl.querySelector('input[type="range"]');
    if (!input) return;
    if (!sl.querySelector(".sui-slider__track")) {
      input.insertAdjacentHTML("afterend",
        '<span class="sui-slider__track" aria-hidden="true"><span class="sui-slider__fill"></span></span>' +
        '<span class="sui-slider__thumb" aria-hidden="true"><span class="sui-slider__mag"><span class="sui-slider__mag-inner">' +
        '<span class="sui-slider__mag-track"><span class="sui-slider__mag-fill"></span></span></span></span></span>');
    }
    var thumb = sl.querySelector(".sui-slider__thumb");
    if (!thumb.hasAttribute("data-sui-magnify")) thumb.setAttribute("data-sui-magnify", "1.22");
    watchLens(thumb);

    var min = function () { return parseFloat(input.min || 0); };
    var max = function () { return parseFloat(input.max || 100); };
    function norm() { return clamp((parseFloat(input.value) - min()) / ((max() - min()) || 1), 0, 1); }

    var V = new Spring(0, PRESET.soft, function (v, vel) {
      sl.style.setProperty("--sui-v", v.toFixed(5));
      sl.style.setProperty("--sui-sq", squash(vel, 0.05).toFixed(4));
    }, 0.0004);
    var L = new Spring(0, PRESET.snappy, function (v) { sl.style.setProperty("--sui-lift", v.toFixed(4)); }, 0.001);
    V.set(norm()); L.set(0);

    function size() { sl.style.setProperty("--sui-sw", sl.offsetWidth + "px"); }
    size();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(size).observe(sl);

    var active = null, startX = 0, dragging = false, dropTimer = 0;
    function posToV(x) {
      var r = sl.getBoundingClientRect(), tw = thumb.offsetWidth;
      return clamp((x - r.left - tw / 2) / ((r.width - tw) || 1), 0, 1);
    }
    function commit(v) {
      var before = input.value;
      setValue(input, min() + v * (max() - min()));   // browser applies step
      if (input.value !== before) {
        fire(input, "input");
        var b = Math.round(norm() * 10);
        if (b !== lastTick) { lastTick = b; feedback("tick"); }
      }
    }
    var lastTick = Math.round(norm() * 10);
    watchProp(input, "value", function () { if (active === null) V.to(norm(), PRESET.soft); });
    function lift() { clearTimeout(dropTimer); sl.classList.add("is-lifted"); L.to(1, PRESET.bouncy); }
    function drop(delay) {
      clearTimeout(dropTimer);
      dropTimer = setTimeout(function () {
        L.to(0, PRESET.snappy);
        dropTimer = setTimeout(function () { sl.classList.remove("is-lifted"); }, 130);
      }, delay);
    }

    sl.addEventListener("pointerdown", function (e) {
      if (input.disabled || (e.button !== undefined && e.button !== 0)) return;
      active = e.pointerId; startX = e.clientX; dragging = false;
      try { sl.setPointerCapture(e.pointerId); } catch (_) {}
      lift();
      commit(posToV(e.clientX));
      V.release().to(norm(), PRESET.soft);           // tap: glide to the spot
      sl.setAttribute("data-sui-pointer", "");      // no focus ring for mouse/touch
      input.focus({ preventScroll: true });
      e.preventDefault();
    });
    sl.addEventListener("pointermove", function (e) {
      if (active !== e.pointerId) return;
      if (!dragging && Math.abs(e.clientX - startX) > 2) { dragging = true; sl.classList.add("is-dragging"); }
      if (!dragging) return;
      var v = posToV(e.clientX);
      commit(v);
      V.follow(v);
    });
    function end(e) {
      if (active !== e.pointerId) return;
      active = null;
      sl.classList.remove("is-dragging");
      V.release().to(norm(), PRESET.bouncy);         // lands on the stepped value, keeps its speed
      if (dragging) fire(input, "change");
      dragging = false;
      drop(90);
    }
    sl.addEventListener("pointerup", end);
    sl.addEventListener("pointercancel", end);
    input.addEventListener("input", function () { if (active === null) V.to(norm(), PRESET.soft); });
    input.addEventListener("keydown", function () { sl.removeAttribute("data-sui-pointer"); lift(); drop(420); });
    input.addEventListener("blur", function () { sl.removeAttribute("data-sui-pointer"); });
  }

  /* ==================================================================
     Menu — grows out of its button. Width and height run on different
     springs, so the glass stretches like liquid on the way out.
  ================================================================== */
  var openMenus = new Set();
  function initMenuTrigger(btn) {
    if (!once(btn, "menu")) return;
    var menu = document.getElementById(btn.getAttribute("data-sui-menu"));
    if (!menu) return;
    initGlass(menu);
    menu.setAttribute("role", menu.getAttribute("role") || "menu");
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", menu.id);
    var items = function () { return Array.prototype.slice.call(menu.querySelectorAll(".sui-menu__item:not([disabled])")); };
    items().forEach(function (it) { if (!it.hasAttribute("role")) it.setAttribute("role", "menuitem"); it.tabIndex = -1; });
    var hl = menu.querySelector(".sui-menu__hl");
    if (!hl) { hl = document.createElement("span"); hl.className = "sui-menu__hl"; hl.setAttribute("aria-hidden", "true"); menu.insertBefore(hl, menu.firstChild); }

    if (!menu.hasAttribute("data-place")) menu.setAttribute("data-place", "bottom left");
    var place = menu.getAttribute("data-place").split(/\s+/);

    // highlight glides between items
    var HY = new Spring(0, PRESET.snappy, function (v) { menu.style.setProperty("--sui-hl-y", v.toFixed(2) + "px"); }, 0.05);
    var HH = new Spring(44, PRESET.snappy, function (v) { menu.style.setProperty("--sui-hl-h", v.toFixed(2) + "px"); }, 0.05);
    var HO = new Spring(0, PRESET.snappy, function (v) { menu.style.setProperty("--sui-hl-o", clamp(v, 0, 1).toFixed(3)); }, 0.002);
    var current = null;
    function highlight(it) {
      if (it === current) return;
      if (!it) { current = null; HO.to(0, PRESET.snappy); return; }
      if (!current) { HY.set(it.offsetTop); HH.set(it.offsetHeight); }
      else { HY.to(it.offsetTop, PRESET.snappy); HH.to(it.offsetHeight, PRESET.snappy); }
      current = it;
      HO.to(1, PRESET.snappy);
    }

    // the morph
    var morph = { sx: 0.3, sy: 0.3, o: 0 };
    function paint() {
      menu.style.transform = "scale(" + morph.sx.toFixed(4) + "," + morph.sy.toFixed(4) + ")";
      var o = clamp(morph.o, 0, 1);
      menu.style.opacity = Math.min(1, o * 1.6).toFixed(3);
      menu.style.filter = o > 0.98 ? "none" : "blur(" + ((1 - o) * 8).toFixed(2) + "px)";
      menu.style.setProperty("--sui-o", clamp((o - 0.35) / 0.65, 0, 1).toFixed(3));
    }
    var OPEN_X = { k: 360, c: 24 }, OPEN_Y = { k: 250, c: 21 }, OPEN_O = { k: 300, c: 30 };
    var MX = new Spring(0.3, OPEN_X, function (v) { morph.sx = v; paint(); }, 0.0005);
    var MY = new Spring(0.3, OPEN_Y, function (v) { morph.sy = v; paint(); }, 0.0005);
    var MO = new Spring(0, OPEN_O, function (v) { morph.o = v; paint(); if (MO.t === 0 && v < 0.01) finishClose(); }, 0.002);

    var usePopover = typeof menu.showPopover === "function";
    if (usePopover) menu.setAttribute("popover", "manual");
    function position() {
      var r = btn.getBoundingClientRect();
      var mw = menu.offsetWidth, mh = menu.offsetHeight;
      var vw = document.documentElement.clientWidth, vh = window.innerHeight;
      var up = place.indexOf("top") > -1, right = place.indexOf("right") > -1;
      if (!up && r.bottom + 10 + mh > vh - 8 && r.top - 10 - mh > 8) up = true;
      if (up && r.top - 10 - mh < 8 && r.bottom + 10 + mh < vh - 8) up = false;
      menu.style.setProperty("--sui-origin", (up ? "bottom" : "top") + " " + (right ? "right" : "left"));
      if (usePopover) {
        var top = up ? r.top - 10 - mh : r.bottom + 10;
        var left = right ? r.right - mw : r.left;
        menu.style.top = top + "px";
        menu.style.left = clamp(left, 8, Math.max(8, vw - mw - 8)) + "px";
        menu.style.bottom = "auto";
        menu.style.right = "auto";
      }
      return { mw: mw, mh: mh, r: r };
    }
    function isOpen() { return btn.getAttribute("aria-expanded") === "true"; }
    function open(focusFirst) {
      openMenus.forEach(function (m) { if (m !== close) m(); });
      if (usePopover && !menu.matches(":popover-open")) menu.showPopover();
      menu.setAttribute("data-open", "true");
      var g = position();
      if (MO.x < 0.05) {
        MX.set(clamp(g.r.width / (g.mw || 1), 0.15, 1));
        MY.set(clamp(g.r.height / (g.mh || 1), 0.1, 1));
      }
      MX.to(1, OPEN_X); MY.to(1, OPEN_Y); MO.to(1, OPEN_O);
      feedback("open");
      btn.setAttribute("aria-expanded", "true");
      openMenus.add(close);
      window.addEventListener("scroll", position, { passive: true });
      window.addEventListener("resize", position);
      if (focusFirst) { var f = items()[0]; if (f) { f.focus(); highlight(f); } }
    }
    function close(returnFocus) {
      if (!isOpen()) return;
      btn.setAttribute("aria-expanded", "false");
      highlight(null);
      openMenus.delete(close);
      window.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
      var r = btn.getBoundingClientRect();
      MX.to(clamp(r.width / (menu.offsetWidth || 1), 0.15, 1), PRESET.snappy);
      MY.to(clamp(r.height / (menu.offsetHeight || 1), 0.1, 1), PRESET.snappy);
      MO.to(0, { k: 520, c: 46 });
      if (returnFocus) btn.focus();
    }
    function finishClose() {
      if (isOpen()) return;
      menu.setAttribute("data-open", "false");
      if (usePopover && menu.matches(":popover-open")) menu.hidePopover();
    }
    paint();
    menu.setAttribute("data-open", "false");

    function choose(it) {
      if (!it) return;
      it.classList.add("is-pressed");
      setTimeout(function () { it.classList.remove("is-pressed"); }, 140);
      feedback("select");
      fire(it, "sui-select", { value: it.getAttribute("data-value") || it.textContent.trim(), item: it });
      setTimeout(function () { close(true); }, 110);
    }

    var downId = null, downX = 0, downY = 0, wasOpen = false, moved = false;
    btn.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      downId = e.pointerId; downX = e.clientX; downY = e.clientY; moved = false;
      wasOpen = isOpen();
      if (!wasOpen) open(false);
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btn.addEventListener("pointermove", function (e) {
      if (downId !== e.pointerId) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) moved = true;
      if (!moved) return;
      var hit = document.elementFromPoint(e.clientX, e.clientY);
      var it = hit && hit.closest && hit.closest(".sui-menu__item");
      highlight(it && menu.contains(it) ? it : null);
    });
    btn.addEventListener("pointerup", function (e) {
      if (downId !== e.pointerId) return;
      downId = null;
      if (moved) {
        var hit = document.elementFromPoint(e.clientX, e.clientY);
        var it = hit && hit.closest && hit.closest(".sui-menu__item");
        if (it && menu.contains(it)) it.click(); else highlight(null);   // real click so links navigate
      } else if (wasOpen) close(false);
    });
    btn.addEventListener("click", function (e) { if (e.detail === 0) { isOpen() ? close(true) : open(true); } });
    btn.addEventListener("keydown", function (e) { if (e.key === "ArrowDown") { e.preventDefault(); open(true); } });
    menu.addEventListener("pointermove", function (e) {
      var it = e.target.closest && e.target.closest(".sui-menu__item");
      highlight(it);
    });
    menu.addEventListener("pointerleave", function () { highlight(null); });
    menu.addEventListener("click", function (e) {
      var it = e.target.closest && e.target.closest(".sui-menu__item");
      if (it && !it.disabled) choose(it);
    });
    menu.addEventListener("keydown", function (e) {
      var list = items(), i = list.indexOf(document.activeElement), next = null;
      if (e.key === "ArrowDown") next = list[(i + 1) % list.length];
      else if (e.key === "ArrowUp") next = list[(i - 1 + list.length) % list.length];
      else if (e.key === "Home") next = list[0];
      else if (e.key === "End") next = list[list.length - 1];
      else if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      else if (e.key === "Tab") { close(false); return; }
      if (next) { e.preventDefault(); next.focus(); highlight(next); }
    });
    document.addEventListener("pointerdown", function (e) {
      if (isOpen() && !menu.contains(e.target) && !btn.contains(e.target)) close(false);
    });
  }

  /* ==================================================================
     Tabs — a selection lens you can drag or flick between tabs
  ================================================================== */
  function initTabs(bar) {
    if (!once(bar, "tabs")) return;
    var tabs = function () { return Array.prototype.slice.call(bar.querySelectorAll(".sui-tabs__tab")); };
    if (!bar.hasAttribute("role")) bar.setAttribute("role", "tablist");
    var ind = bar.querySelector(".sui-tabs__indicator");
    if (!ind) {
      ind = document.createElement("span");
      ind.className = "sui-tabs__indicator";
      ind.setAttribute("aria-hidden", "true");
      bar.insertBefore(ind, bar.firstChild);
    }
    if (!ind.hasAttribute("data-sui-magnify")) ind.setAttribute("data-sui-magnify", "1.12");
    watchLens(ind);

    var IX = new Spring(0, PRESET.bouncy, function (v, vel) {
      bar.style.setProperty("--sui-ix", v.toFixed(2) + "px");
      bar.style.setProperty("--sui-sq", squash(vel, 0.00012).toFixed(4));
    }, 0.05);
    var IW = new Spring(0, PRESET.bouncy, function (v) { bar.style.setProperty("--sui-iw", v.toFixed(2) + "px"); }, 0.05);
    var L = new Spring(0, PRESET.snappy, function (v) { bar.style.setProperty("--sui-lift", v.toFixed(4)); }, 0.001);
    L.set(0);

    function current() {
      var i = tabs().findIndex(function (t) { return t.getAttribute("aria-selected") === "true"; });
      return i < 0 ? 0 : i;
    }
    function select(i, focus, instant) {
      var list = tabs();
      i = clamp(i, 0, list.length - 1);
      var changed = i !== current();
      list.forEach(function (t, j) {
        var on = j === i;
        t.setAttribute("role", "tab");
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        var pid = t.getAttribute("aria-controls");
        var panel = pid && document.getElementById(pid);
        if (panel) panel.hidden = !on;
      });
      var t = list[i];
      if (instant) { IX.set(t.offsetLeft); IW.set(t.offsetWidth); }
      else { IX.release().to(t.offsetLeft, PRESET.bouncy); IW.to(t.offsetWidth, PRESET.bouncy); }
      if (focus) t.focus();
      if (changed) { fire(bar, "sui-change", { index: i, tab: t }); if (!instant) feedback("select"); }
    }
    select(current(), false, true);
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(function () {
      var t = tabs()[current()];
      if (t && !bar.classList.contains("is-dragging")) { IX.set(t.offsetLeft); IW.set(t.offsetWidth); }
    }).observe(bar);

    var active = null, startX = 0, dragging = false, grab = 0, dropTimer = 0;
    function hot() {
      var centre = IX.x + ind.offsetWidth / 2;
      tabs().forEach(function (t) { t.classList.toggle("is-hot", centre > t.offsetLeft && centre < t.offsetLeft + t.offsetWidth); });
    }
    bar.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      var tab = e.target.closest(".sui-tabs__tab");
      if (!tab) return;
      active = e.pointerId; startX = e.clientX; dragging = false;
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
      clearTimeout(dropTimer);
      bar.classList.add("is-lifted");
      L.to(1, PRESET.bouncy);
      grab = e.clientX - bar.getBoundingClientRect().left - IX.x;
    });
    bar.addEventListener("pointermove", function (e) {
      if (active !== e.pointerId) return;
      if (!dragging && Math.abs(e.clientX - startX) > 6) { dragging = true; bar.classList.add("is-dragging"); }
      if (!dragging) return;
      var r = bar.getBoundingClientRect();
      var maxX = r.width - ind.offsetWidth - 4;
      var raw = e.clientX - r.left - grab;
      var x = clamp(raw, 4, maxX);
      IX.follow(x + (raw - x) * 0.15);
      hot();
    });
    function end(e) {
      if (active !== e.pointerId) return;
      active = null;
      var list = tabs(), target;
      list.forEach(function (t) { t.classList.remove("is-hot"); });
      if (dragging) {
        IX.release();
        var centre = IX.x + IX.v * 0.1 + ind.offsetWidth / 2;   // a flick carries it on
        target = list.reduce(function (best, t, j) {
          var d = Math.abs(t.offsetLeft + t.offsetWidth / 2 - centre);
          return d < best.d ? { d: d, j: j } : best;
        }, { d: Infinity, j: 0 }).j;
      } else {
        var hit = document.elementFromPoint(e.clientX, e.clientY);
        var tab = hit && hit.closest && hit.closest(".sui-tabs__tab");
        target = tab && bar.contains(tab) ? list.indexOf(tab) : current();
      }
      bar.classList.remove("is-dragging");
      select(target, false);
      var was = dragging;
      dropTimer = setTimeout(function () {
        L.to(0, PRESET.snappy);
        dropTimer = setTimeout(function () { bar.classList.remove("is-lifted"); }, 140);
      }, was ? 160 : 220);
      dragging = false;
    }
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
    bar.addEventListener("click", function (e) {
      if (e.detail !== 0) return;
      var tab = e.target.closest(".sui-tabs__tab");
      if (tab) select(tabs().indexOf(tab), true);
    });
    bar.addEventListener("keydown", function (e) {
      var i = current(), n = tabs().length;
      if (e.key === "ArrowRight") { e.preventDefault(); select((i + 1) % n, true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); select((i - 1 + n) % n, true); }
      else if (e.key === "Home") { e.preventDefault(); select(0, true); }
      else if (e.key === "End") { e.preventDefault(); select(n - 1, true); }
    });
  }

  /* ==================================================================
     Nav bar
  ================================================================== */
  var navs = [];
  function initNav(nav) { if (!once(nav, "nav")) return; navs.push(nav); onScroll(); }
  function onScroll() {
    var s = window.scrollY > 8;
    navs.forEach(function (n) { n.classList.toggle("is-scrolled", s); });
  }
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ==================================================================
     Sheet — follows the finger, can be thrown down to dismiss
  ================================================================== */
  function initSheetOpener(btn) {
    if (!once(btn, "sheetbtn")) return;
    btn.addEventListener("click", function () {
      var sheet = document.getElementById(btn.getAttribute("data-sui-sheet"));
      if (sheet) openSheet(sheet, btn);
    });
  }
  function sheetParts(sheet) {
    if (sheet._sui) return sheet._sui;
    var b = document.createElement("div");
    b.className = "sui-sheet-backdrop";
    sheet.parentNode.insertBefore(b, sheet);
    b.addEventListener("click", function () { closeSheet(sheet); });
    var hidden = function () { return sheet.offsetHeight + 40; };
    var parts = { backdrop: b, hidden: hidden };
    parts.Y = new Spring(0, PRESET.soft, function (v) {
      sheet.style.setProperty("--sui-sy", v.toFixed(2) + "px");
      var h = hidden() || 1;
      b.style.setProperty("--sui-bd", clamp(1 - v / h, 0, 1).toFixed(3));
      var isOpen = sheet.getAttribute("data-open") === "true";
      if (!isOpen && v >= h - 0.5) { sheet.classList.remove("is-moving"); b.setAttribute("data-open", "false"); }
    }, 0.1);
    sheet._sui = parts;
    parts.Y.set(hidden());
    return parts;
  }
  function initSheet(sheet) {
    if (!once(sheet, "sheet")) return;
    initGlass(sheet);
    sheet.setAttribute("role", sheet.getAttribute("role") || "dialog");
    sheet.setAttribute("aria-modal", "true");
    if (!sheet.hasAttribute("data-open")) sheet.setAttribute("data-open", "false");
    sheet.setAttribute("aria-hidden", sheet.getAttribute("data-open") === "true" ? "false" : "true");
    var parts = sheetParts(sheet);
    sheet.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(sheet); });
    sheet.querySelectorAll("[data-sui-close]").forEach(function (b) { b.addEventListener("click", function () { closeSheet(sheet); }); });
    var grab = sheet.querySelector(".sui-sheet__grab") || sheet;
    var id = null, y0 = 0;
    grab.addEventListener("pointerdown", function (e) {
      if (grab === sheet && e.target.closest("button, a, input, select, textarea")) return;
      id = e.pointerId; y0 = e.clientY;
      parts.Y.release();
      try { grab.setPointerCapture(e.pointerId); } catch (_) {}
    });
    grab.addEventListener("pointermove", function (e) {
      if (id !== e.pointerId) return;
      var dy = e.clientY - y0;
      parts.Y.follow(dy > 0 ? dy : -Math.sqrt(-dy) * 3);   // resist pulling up
    });
    function end(e) {
      if (id !== e.pointerId) return;
      id = null;
      parts.Y.release();
      var y = parts.Y.x, v = parts.Y.v;
      if (y + v * 0.15 > Math.min(160, sheet.offsetHeight * 0.35) || v > 900) closeSheet(sheet);
      else parts.Y.to(0, PRESET.bouncy);
    }
    grab.addEventListener("pointerup", end);
    grab.addEventListener("pointercancel", end);
  }
  function openSheet(sheet, from) {
    initSheet(sheet);
    var parts = sheetParts(sheet);
    sheet._suiFrom = from || document.activeElement;
    parts.backdrop.setAttribute("data-open", "true");
    sheet.setAttribute("data-open", "true");
    sheet.setAttribute("aria-hidden", "false");
    sheet.classList.add("is-moving");
    parts.Y.to(0, { k: 300, c: 26 });
    feedback("open");
    var f = sheet.querySelector("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
    setTimeout(function () { (f || sheet).focus({ preventScroll: true }); }, 60);
  }
  function closeSheet(sheet) {
    var parts = sheetParts(sheet);
    sheet.setAttribute("data-open", "false");
    sheet.setAttribute("aria-hidden", "true");
    sheet.classList.add("is-moving");
    parts.Y.to(parts.hidden(), { k: 260, c: 30 });
    if (sheet._suiFrom && sheet._suiFrom.focus) sheet._suiFrom.focus({ preventScroll: true });
  }

  /* ==================================================================
     Dynamic Island
       <div class="sui-island" id="island">
         <div class="sui-island__pane" data-state="compact">…</div>
         <div class="sui-island__pane" data-state="expanded">…</div>
       </div>
     const isl = ShubhUI.island("island")
     isl.set("compact" | "expanded" | "hidden" | "<any pane name>")
     isl.flash("<pane name>", 3000)          // show it for a moment, then go back
     isl.flash({ html: "Saved" }, 2000)      // one-off message
  ================================================================== */
  var islands = new Map();
  function islandFor(node) {
    if (typeof node === "string") node = document.getElementById(node);
    if (!node) return null;
    if (islands.has(node)) return islands.get(node);

    node.setAttribute("role", node.getAttribute("role") || "status");
    node.setAttribute("aria-live", node.getAttribute("aria-live") || "polite");
    if (!node.hasAttribute("tabindex")) node.tabIndex = 0;
    var panes = function () { return Array.prototype.slice.call(node.children).filter(function (c) { return c.classList.contains("sui-island__pane"); }); };
    var paneOf = function (name) { return panes().filter(function (p) { return p.getAttribute("data-state") === name; })[0]; };
    var msgPane = null;

    var box = { w: 36, h: 36, r: 18, s: 0 };
    function paint() {
      node.style.width = Math.max(0, box.w).toFixed(2) + "px";
      node.style.height = Math.max(0, box.h).toFixed(2) + "px";
      node.style.borderRadius = Math.max(0, Math.min(box.r, box.h / 2, box.w / 2)).toFixed(2) + "px";
      node.style.transform = "scale(" + Math.max(0, box.s).toFixed(4) + ")";
      node.style.opacity = clamp(box.s * 1.4 - 0.4, 0, 1).toFixed(3);
    }
    var W = new Spring(36, PRESET.island, function (v) { box.w = v; paint(); }, 0.05);
    var H = new Spring(36, PRESET.island, function (v) { box.h = v; paint(); }, 0.05);
    var R = new Spring(18, PRESET.island, function (v) { box.r = v; paint(); }, 0.05);
    var S = new Spring(0, PRESET.bouncy, function (v) {
      box.s = v; paint();
      if (S.t === 0 && v < 0.02) node.classList.remove("is-moving");
    }, 0.001);

    var state = "hidden", home = "hidden", timer = 0;
    function measure(p) { return { w: p.offsetWidth, h: p.offsetHeight }; }
    function show(name, pane) {
      var p = pane || (name === "hidden" ? null : paneOf(name));
      if (name !== "hidden" && !p) return;
      panes().forEach(function (x) { x.classList.toggle("is-current", x === p); });
      state = name;
      node.setAttribute("data-state", name);
      node.setAttribute("aria-expanded", name === "expanded" ? "true" : "false");
      fire(node, "sui-island", { state: name });
      if (!p) { S.to(0, PRESET.snappy); W.to(36, PRESET.island); H.to(36, PRESET.island); R.to(18, PRESET.island); return; }
      node.classList.add("is-moving");
      var m = measure(p);
      var tall = m.h > 48;
      W.to(m.w, PRESET.island);
      H.to(m.h, tall ? { k: 250, c: 22 } : PRESET.island);   // height lags width a little: liquid
      R.to(tall ? Math.min(34, m.h / 2) : m.h / 2, PRESET.island);
      S.to(1, PRESET.bouncy);
    }
    var api = {
      el: node,
      get state() { return state; },
      set: function (name) { clearTimeout(timer); home = name; show(name); return api; },
      flash: function (what, ms) {
        clearTimeout(timer);
        if (typeof what === "string") show(what);
        else {
          if (!msgPane) {
            msgPane = document.createElement("div");
            msgPane.className = "sui-island__pane sui-island__msg";
            msgPane.setAttribute("data-state", "message");
            node.appendChild(msgPane);
            if (ro) ro.observe(msgPane);
          }
          msgPane.style.cssText = "display:flex;align-items:center;gap:10px;min-height:36px;padding:" + (what.padding || "0 18px") + ";white-space:nowrap";
          msgPane.innerHTML = what.html || "";
          show("message", msgPane);
        }
        W.kick(320);   // a small bump, like iOS when something new arrives
        timer = setTimeout(function () { show(home); }, ms || 2800);
        return api;
      },
      toggle: function () { feedback(state === "expanded" ? "close" : "open"); return api.set(state === "expanded" ? "compact" : "expanded"); },
      refresh: function () { if (state !== "hidden") show(state, state === "message" ? msgPane : null); return api; }
    };

    if (node.getAttribute("data-sui-island-toggle") !== "off") {
      node.addEventListener("click", function (e) {
        if (e.target.closest("a, button, input, select, textarea")) return;
        api.toggle();
      });
      node.addEventListener("keydown", function (e) {
        if ((e.key === "Enter" || e.key === " ") && e.target === node) { e.preventDefault(); api.toggle(); }
        if (e.key === "Escape" && state === "expanded") api.set("compact");
      });
      document.addEventListener("pointerdown", function (e) {
        if (state === "expanded" && !node.contains(e.target)) api.set("compact");
      });
    }
    // squeeze when pressed
    node.addEventListener("pointerdown", function (e) { if (!e.target.closest("a, button")) S.to(0.95, PRESET.snappy); });
    var unpress = function () { if (state !== "hidden" && S.t !== 1) S.to(1, PRESET.jelly); };
    node.addEventListener("pointerup", unpress);
    node.addEventListener("pointerleave", unpress);
    node.addEventListener("pointercancel", unpress);

    var ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(function () { if (state !== "hidden") api.refresh(); }) : null;
    if (ro) panes().forEach(function (p) { ro.observe(p); });

    paint();
    node.setAttribute("data-state", "hidden");
    islands.set(node, api);
    var start = node.getAttribute("data-sui-island-start");
    if (start && start !== "hidden") setTimeout(function () { api.set(start); }, 80);
    return api;
  }

  /* ==================================================================
     Feedback (1.2): soft synthesized clicks and phone vibration.
     Off by default. Turn on with <html data-sui-sound="on"> and/or
     data-sui-haptics="on", or ShubhUI.sound(true) / ShubhUI.haptics(true).
     No audio files — every click is generated on the fly.
  ================================================================== */
  var audioCtx = null;
  var TONES = { press: 520, release: 430, on: 900, off: 560, tick: 1500, select: 780, open: 640, close: 470, bump: 170 };
  function feedback(kind) {
    var html = document.documentElement;
    if (html.getAttribute("data-sui-haptics") === "on" && navigator.vibrate) {
      try { navigator.vibrate(kind === "tick" ? 3 : kind === "bump" ? 14 : 7); } catch (_) {}
    }
    if (html.getAttribute("data-sui-sound") !== "on") return;
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t = audioCtx.currentTime;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      var f = TONES[kind] || 600, short = kind === "tick";
      o.type = kind === "bump" ? "triangle" : "sine";
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.62, t + (short ? 0.025 : 0.07));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(short ? 0.045 : 0.085, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (short ? 0.03 : 0.09));
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + 0.11);
    } catch (_) {}
  }

  /* ==================================================================
     Stepper (1.2): − [number] +   hold a button to repeat, faster and faster
  ================================================================== */
  var ICON_MINUS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>';
  var ICON_PLUS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
  function initStepper(st) {
    if (!once(st, "stepper")) return;
    var input = st.querySelector('input[type="number"]');
    if (!input) return;
    function mk(dir) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "sui-btn sui-stepper__btn";
      b.setAttribute("data-step", dir);
      b.setAttribute("aria-label", dir < 0 ? "Decrease" : "Increase");
      b.innerHTML = dir < 0 ? ICON_MINUS : ICON_PLUS;
      return b;
    }
    if (!st.querySelector('[data-step="-1"]')) st.insertBefore(mk(-1), input);
    if (!st.querySelector('[data-step="1"]')) input.insertAdjacentElement("afterend", mk(1));
    var minus = st.querySelector('[data-step="-1"]'), plus = st.querySelector('[data-step="1"]');
    [minus, plus].forEach(initPress);

    var R = new Spring(0, PRESET.bouncy, function (v) { st.style.setProperty("--sui-roll", v.toFixed(4)); }, 0.001);
    var X = new Spring(0, { k: 650, c: 16 }, function (v) { st.style.translate = v.toFixed(2) + "px 0"; }, 0.05);
    R.set(0); X.set(0);
    var num = function (a, d) { var n = parseFloat(input.getAttribute(a)); return isNaN(n) ? d : n; };
    function sync() {
      var v = parseFloat(input.value) || 0;
      // aria-disabled (not disabled) so a tap at the limit can still bump
      minus.setAttribute("aria-disabled", v <= num("min", -Infinity) ? "true" : "false");
      plus.setAttribute("aria-disabled", v >= num("max", Infinity) ? "true" : "false");
    }
    var last = parseFloat(input.value) || 0;
    function rolled(dir) { R.set(dir > 0 ? 0.9 : -0.9); R.to(0, PRESET.bouncy); }
    function step(dir) {
      var s = parseFloat(input.step) || 1;
      var cur = parseFloat(input.value) || 0;
      var next = clamp(+(cur + dir * s).toFixed(10), num("min", -Infinity), num("max", Infinity));
      if (next === cur) { X.kick(dir * 320); feedback("bump"); return false; }
      setValue(input, next);
      last = next;
      fire(input, "input"); fire(input, "change");
      rolled(dir); feedback("tick"); sync();
      return true;
    }
    [minus, plus].forEach(function (b) {
      var dir = +b.getAttribute("data-step"), timer = 0, gap = 0;
      function stop() { clearTimeout(timer); timer = 0; }
      function repeat() { if (step(dir)) { gap = Math.max(45, gap * 0.85); timer = setTimeout(repeat, gap); } else stop(); }
      b.addEventListener("pointerdown", function (e) {
        if (e.button !== undefined && e.button !== 0) return;
        step(dir); gap = 140; timer = setTimeout(repeat, 420);
      });
      b.addEventListener("pointerup", stop);
      b.addEventListener("pointercancel", stop);
      b.addEventListener("lostpointercapture", stop);
      b.addEventListener("click", function (e) { if (e.detail === 0) step(dir); });
    });
    watchProp(input, "value", function () { fire(input, "input"); });
    input.addEventListener("input", function () {
      var v = parseFloat(input.value);
      if (!isNaN(v) && v !== last) { rolled(v > last ? 1 : -1); last = v; }
      sync();
    });
    sync();
  }

  /* ==================================================================
     Vertical slider (1.2) — Control Center style
       <div class="sui-vslider sui-glass">
         <input type="range" min="0" max="100" value="60" aria-label="Volume">
         <span class="sui-vslider__icon"><svg>…</svg></span>   (optional)
       </div>
  ================================================================== */
  function initVSlider(vs) {
    if (!once(vs, "vslider")) return;
    var input = vs.querySelector('input[type="range"]');
    if (!input) return;
    if (!vs.querySelector(".sui-vslider__fill")) {
      var fill = document.createElement("span");
      fill.className = "sui-vslider__fill";
      fill.setAttribute("aria-hidden", "true");
      input.insertAdjacentElement("afterend", fill);
    }
    var icon = vs.querySelector(".sui-vslider__icon");
    if (icon) vs.appendChild(icon);   // keep it above the fill
    var min = function () { return parseFloat(input.min || 0); };
    var max = function () { return parseFloat(input.max || 100); };
    function norm() { return clamp((parseFloat(input.value) - min()) / ((max() - min()) || 1), 0, 1); }
    var V = new Spring(0, PRESET.soft, function (v) { vs.style.setProperty("--sui-v", clamp(v, 0, 1).toFixed(5)); }, 0.0004);
    var ST = new Spring(0, { k: 380, c: 19 }, function (v) { vs.style.setProperty("--sui-stretch", v.toFixed(4)); }, 0.0005);
    V.set(norm()); ST.set(0);
    watchProp(input, "value", function () { if (id == null) V.to(norm(), PRESET.soft); });

    var id = null, y0 = 0, v0 = 0, lastTick = -1, over = false;
    function commit(v) {
      var before = input.value;
      setValue(input, min() + v * (max() - min()));
      if (input.value !== before) {
        fire(input, "input");
        var bucket = Math.round(v * 10);
        if (bucket !== lastTick) { lastTick = bucket; feedback("tick"); }
      }
    }
    vs.addEventListener("pointerdown", function (e) {
      if (input.disabled || (e.button !== undefined && e.button !== 0)) return;
      id = e.pointerId; y0 = e.clientY; v0 = V.x; over = false;
      lastTick = Math.round(v0 * 10);
      try { vs.setPointerCapture(e.pointerId); } catch (_) {}
      vs.classList.add("is-dragging");
      vs.setAttribute("data-sui-pointer", "");
      input.focus({ preventScroll: true });
      e.preventDefault();
    });
    vs.addEventListener("pointermove", function (e) {
      if (id !== e.pointerId) return;
      var raw = v0 + (y0 - e.clientY) / (vs.offsetHeight || 1);
      var v = clamp(raw, 0, 1), past = raw - v;
      V.follow(v);
      commit(v);
      // rubber band: the further you pull, the less it gives
      var give = (1 - 1 / (1 + Math.abs(past) * 2.2)) * 0.9;
      vs.classList.toggle("is-top", past > 0);
      vs.classList.toggle("is-bottom", past < 0);
      ST.follow(past > 0 ? give : -give);
      if (past !== 0 && !over) { over = true; feedback("bump"); }
      if (past === 0) over = false;
    });
    function end(e) {
      if (id !== e.pointerId) return;
      id = null;
      vs.classList.remove("is-dragging");
      ST.release().to(0, { k: 380, c: 19 });
      V.release().to(norm(), PRESET.soft);
      fire(input, "change");
    }
    vs.addEventListener("pointerup", end);
    vs.addEventListener("pointercancel", end);
    input.addEventListener("input", function () { if (id === null) V.to(norm(), PRESET.soft); });
    input.addEventListener("keydown", function () { vs.removeAttribute("data-sui-pointer"); });
  }

  /* ==================================================================
     Scroll reveal (1.2): [data-sui-reveal] rises out of a slight blur
     on a spring the first time it scrolls into view. Things that arrive
     together are staggered. data-sui-reveal="200" adds a fixed delay.
  ================================================================== */
  function paintReveal(node, p, done) {
    if (done) { node.style.opacity = ""; node.style.transform = ""; node.style.filter = ""; return; }
    var q = clamp(p, 0, 1);
    node.style.opacity = q.toFixed(3);
    node.style.transform = "translateY(" + ((1 - p) * 34).toFixed(2) + "px) scale(" + (0.965 + 0.035 * p).toFixed(4) + ")";
    node.style.filter = q > 0.98 ? "" : "blur(" + ((1 - q) * 8).toFixed(2) + "px)";
  }
  function reveal(node, delay) {
    setTimeout(function () {
      node.classList.add("is-revealed");
      var s = new Spring(0, { k: 170, c: 19 }, function (v) { paintReveal(node, v, v === 1 && s.v === 0); }, 0.001);
      s.to(1);
    }, delay);
  }
  var revealIO = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(function (entries) {
    var n = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      revealIO.unobserve(e.target);
      var fixed = parseFloat(e.target.getAttribute("data-sui-reveal"));
      reveal(e.target, (isNaN(fixed) ? 0 : fixed) + n * 80);
      n++;
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.1 }) : null;
  function initReveal(node) {
    if (!once(node, "reveal")) return;
    if (!revealIO || reduceMotion.matches) { node.classList.add("is-revealed"); return; }
    paintReveal(node, 0);
    revealIO.observe(node);
  }

  /* ==================================================================
     Draggable glass (1.3): [data-sui-drag]
     Lifts and grows a little while held, stretches with speed, glides when
     thrown and bounces off the edges of its container.
     data-sui-drag="home" springs back to where it started instead.
     Buttons, links and inputs inside it keep working normally.
  ================================================================== */
  function initDrag(node) {
    if (!once(node, "drag")) return;
    var st = { x: 0, y: 0, vx: 0, vy: 0, s: 1 };
    function paint() {
      var sp = Math.hypot(st.vx, st.vy), q = Math.min(0.12, sp * 0.00004);
      var horiz = Math.abs(st.vx) >= Math.abs(st.vy);
      node.style.translate = st.x.toFixed(2) + "px " + st.y.toFixed(2) + "px";
      node.style.scale = (st.s * (1 + (horiz ? q : -q * 0.6))).toFixed(4) + " " + (st.s * (1 + (horiz ? -q * 0.6 : q))).toFixed(4);
    }
    var X = new Spring(0, PRESET.soft, function (v, vel) { st.x = v; st.vx = vel; paint(); }, 0.05);
    var Y = new Spring(0, PRESET.soft, function (v, vel) { st.y = v; st.vy = vel; paint(); }, 0.05);
    var S = new Spring(1, PRESET.bouncy, function (v) { st.s = v; paint(); }, 0.0005);
    var home = node.getAttribute("data-sui-drag") === "home";
    var id = null, ox = 0, oy = 0, box = null;
    function bounds() {
      var parent = node.offsetParent || document.body;
      var pr = parent.getBoundingClientRect(), r = node.getBoundingClientRect();
      // where the element sits with no translate
      var left = r.left - st.x, top = r.top - st.y, w = r.width / st.s, h = r.height / st.s;
      var pad = 8;
      return { minX: pr.left + pad - left, maxX: pr.right - pad - (left + w), minY: pr.top + pad - top, maxY: pr.bottom - pad - (top + h) };
    }
    node.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest("button, a, input, select, textarea, label, .sui-slider, .sui-vslider, .sui-tabs, .sui-stepper, [data-sui-nodrag]")) return;
      id = e.pointerId; ox = e.clientX - st.x; oy = e.clientY - st.y;
      box = bounds();
      X.release(); Y.release();
      try { node.setPointerCapture(e.pointerId); } catch (_) {}
      node.classList.add("is-grabbed");
      S.to(1.07, PRESET.bouncy);
      feedback("press");
      e.preventDefault();
    });
    node.addEventListener("pointermove", function (e) {
      if (id !== e.pointerId) return;
      var x = e.clientX - ox, y = e.clientY - oy;
      var cx = clamp(x, Math.min(box.minX, 0), Math.max(box.maxX, 0)), cy = clamp(y, Math.min(box.minY, 0), Math.max(box.maxY, 0));
      X.follow(cx + (x - cx) * 0.2);   // rubber band at the walls
      Y.follow(cy + (y - cy) * 0.2);
    });
    function end(e) {
      if (id !== e.pointerId) return;
      id = null;
      node.classList.remove("is-grabbed");
      X.release(); Y.release();
      S.to(1, PRESET.jelly);
      feedback("release");
      if (home) { X.to(0, PRESET.bouncy); Y.to(0, PRESET.bouncy); return; }
      var b = bounds();
      var tx = clamp(st.x + st.vx * 0.22, Math.min(b.minX, 0), Math.max(b.maxX, 0));
      var ty = clamp(st.y + st.vy * 0.22, Math.min(b.minY, 0), Math.max(b.maxY, 0));
      X.to(tx, { k: 170, c: 21 }); Y.to(ty, { k: 170, c: 21 });
    }
    node.addEventListener("pointerup", end);
    node.addEventListener("pointercancel", end);
    node.addEventListener("dblclick", function (e) {
      if (e.target.closest("button, a, input")) return;
      X.to(0, PRESET.bouncy); Y.to(0, PRESET.bouncy);
    });
  }

  /* ==================================================================
     Edge light (1.3.1): [data-sui-glow] gets a thin moving rim light
  ================================================================== */
  // Only transform is animated (the gradient layers spin), so the browser can
  // run it on the GPU without repainting the glass every frame.
  var glowIO = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.target.classList.toggle("is-paused", !e.isIntersecting); });
  }) : null;
  function initGlow(node) {
    if (!once(node, "glow")) return;
    if (getComputedStyle(node).position === "static") node.style.position = "relative";
    var l = document.createElement("span");
    l.className = "sui-edge-light";
    l.setAttribute("aria-hidden", "true");
    l.innerHTML = '<i class="sui-edge-light__a"></i><i class="sui-edge-light__b"></i>';
    node.appendChild(l);
    if (glowIO) glowIO.observe(l);
  }

  /* ------------------------------------------------------------------ */
  function init(root) {
    root = root || document;
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    var q = function (sel) {
      var list = Array.prototype.slice.call(root.querySelectorAll(sel));
      if (root.matches && root.matches(sel)) list.unshift(root);
      return list;
    };
    q(".sui-glass").forEach(initGlass);
    q(".sui-btn:not(.sui-stepper__btn), [data-sui-press]").forEach(initPress);
    q(".sui-switch").forEach(initSwitch);
    q(".sui-slider").forEach(initSlider);
    q("[data-sui-menu]").forEach(initMenuTrigger);
    q(".sui-tabs").forEach(initTabs);
    q(".sui-nav").forEach(initNav);
    q(".sui-sheet").forEach(initSheet);
    q("[data-sui-sheet]").forEach(initSheetOpener);
    q(".sui-island").forEach(islandFor);
    q(".sui-stepper").forEach(initStepper);
    q(".sui-vslider").forEach(initVSlider);
    q("[data-sui-reveal]").forEach(initReveal);
    q("[data-sui-drag]").forEach(initDrag);
    q("[data-sui-glow]").forEach(initGlow);
  }

  function refreshLenses() {
    markLens();
    document.querySelectorAll(".sui-glass, .sui-switch__thumb, .sui-slider__thumb, .sui-tabs__indicator").forEach(applyLens);
  }
  if (reduceGlass.addEventListener) reduceGlass.addEventListener("change", refreshLenses);

  function boot() {
    markLens();
    if (!config.autoInit) return;
    init(document);
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          m.addedNodes.forEach(function (n) { if (n.nodeType === 1) init(n); });
        });
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  window.ShubhUI = {
    version: "1.3.3",
    config: config,
    init: init,
    refreshLenses: refreshLenses,
    island: islandFor,
    feedback: feedback,
    sound: function (on) { document.documentElement.setAttribute("data-sui-sound", on === false ? "off" : "on"); if (on !== false) feedback("on"); },
    haptics: function (on) { document.documentElement.setAttribute("data-sui-haptics", on === false ? "off" : "on"); },
    presets: PRESET,
    spring: function (value, preset, onFrame) { return new Spring(value, PRESET[preset] || preset || PRESET.bouncy, onFrame); },
    openSheet: function (s) { openSheet(typeof s === "string" ? document.getElementById(s) : s); },
    closeSheet: function (s) { closeSheet(typeof s === "string" ? document.getElementById(s) : s); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else setTimeout(boot, 0);
})();
