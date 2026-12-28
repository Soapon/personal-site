(function () {
  var root = document.documentElement;
  root.classList.add("js");

  /* ---------- Tabs: Publications / Experience / Projects ---------- */
  function setupTabs() {
    var list = document.querySelector('[role="tablist"]');
    if (!list) return;
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    var indicator = list.querySelector(".tab-indicator");

    function moveIndicator(tab) {
      if (!indicator) return;
      indicator.style.width = tab.offsetWidth + "px";
      indicator.style.transform = "translateX(" + tab.offsetLeft + "px)";
    }

    function select(tab, opts) {
      opts = opts || {};
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
      moveIndicator(tab);
      if (opts.focus) tab.focus();
      if (opts.hash && history.replaceState) {
        history.replaceState(null, "", "#" + tab.getAttribute("aria-controls"));
      }
    }

    function tabForHash() {
      var id = location.hash.slice(1);
      for (var i = 0; i < tabs.length; i++) {
        if (tabs[i].getAttribute("aria-controls") === id) return tabs[i];
      }
      return null;
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () {
        select(tab, { hash: true });
      });
      tab.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          select(next, { focus: true, hash: true });
        }
      });
    });

    // A link such as index.html#projects opens that tab.
    var initial = tabForHash();
    select(initial || tabs[0]);
    if (initial) {
      // Jump straight there, and again once the photo and fonts have settled the layout.
      var jump = function () { list.scrollIntoView({ behavior: "instant" }); };
      jump();
      window.addEventListener("load", jump);
    }

    // Keep the underline lined up with the selected tab whenever the tab sizes
    // change: window resize, browser zoom, or fonts finishing loading.
    function realign() {
      var current = list.querySelector('[role="tab"][aria-selected="true"]');
      if (current) moveIndicator(current);
    }
    window.addEventListener("resize", realign);
    window.addEventListener("load", realign);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(realign);
    if ("ResizeObserver" in window) {
      var watcher = new ResizeObserver(realign);
      watcher.observe(list);
      tabs.forEach(function (t) { watcher.observe(t); });
    }

    window.addEventListener("hashchange", function () {
      var tab = tabForHash();
      if (tab) {
        select(tab);
        list.scrollIntoView();
      }
    });
    window.addEventListener("resize", function () {
      var active = list.querySelector('[aria-selected="true"]');
      if (active) moveIndicator(active);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        var active = list.querySelector('[aria-selected="true"]');
        if (active) moveIndicator(active);
      });
    }
  }

  /* ---------- Fade sections in as they scroll into view ---------- */
  function setupReveal() {
    var items = document.querySelectorAll(".reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("in"); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    items.forEach(function (el, i) {
      el.style.transitionDelay = (i % 5) * 60 + "ms";
      observer.observe(el);
    });
  }

  /* ---------- Placeholder links do nothing until they are filled in ---------- */
  function setupPlaceholders() {
    document.querySelectorAll("a[data-placeholder]").forEach(function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); });
    });
  }

  /* ---------- Intro background: interfering wave packets that follow the pointer ---------- */
  function setupWaves() {
    var canvas = document.querySelector(".hero-waves");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var hero = canvas.parentElement;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var accent = getComputedStyle(root).getPropertyValue("--accent").trim() || "#5c3a21";
    var w = 0, h = 0, dpr = 1;
    var band = { base: 0, room: 40 };  // where the waves sit: the gap between the intro and the arrow
    var target = null;   // pointer position as a 0..1 fraction of the width, or null
    var centre = 0.7;    // where the packet currently sits
    var visible = true, running = false;

    // Each line is one wave: wavelength, speed, height and how see-through it is.
    var lines = [
      { k: 0.020, speed: 1.1, amp: 1.00, alpha: 0.55, phase: 0.0 },
      { k: 0.027, speed: -0.8, amp: 0.75, alpha: 0.35, phase: 1.7 },
      { k: 0.013, speed: 0.6, amp: 0.90, alpha: 0.25, phase: 3.1 },
      { k: 0.036, speed: 1.6, amp: 0.45, alpha: 0.20, phase: 4.4 }
    ];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var body = hero.querySelector(".hero-body");
      var cue = hero.querySelector(".scroll-cue");
      var top = hero.getBoundingClientRect().top;
      var from = body ? body.getBoundingClientRect().bottom - top : h * 0.7;
      var to = cue ? cue.getBoundingClientRect().top - top : h * 0.95;
      band.base = (from + to) / 2;
      band.room = Math.max(6, (to - from) / 2 - 6);
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      // With no pointer (phones), the packet drifts slowly from side to side.
      var goal = target === null ? 0.5 + 0.32 * Math.sin(t * 0.25) : target;
      centre += (goal - centre) * 0.06;
      var cx = centre * w;
      var spread = Math.max(110, w * 0.11);
      var base = band.base;
      var height = Math.min(38, w * 0.07, band.room / 1.6);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = accent;
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        ctx.globalAlpha = line.alpha;
        ctx.beginPath();
        for (var x = 0; x <= w; x += 4) {
          var d = (x - cx) / spread;
          var envelope = 0.12 + 0.88 * Math.exp(-d * d);
          var y = base + Math.sin(x * line.k - t * line.speed + line.phase) * height * line.amp * envelope;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function frame(ms) {
      if (!visible) {
        running = false;
        return;
      }
      draw(ms / 1000);
      requestAnimationFrame(frame);
    }

    function start() {
      if (running || reduce) return;
      running = true;
      requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", function () {
      resize();
      if (reduce) draw(0);
    });
    window.addEventListener("load", resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    // Listen on the whole window: the intro is narrower than the page, so its own
    // pointer events stop at its side margins while the waves run edge to edge.
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var box = hero.getBoundingClientRect();
      var inside = e.clientY >= box.top && e.clientY <= box.bottom;
      target = inside ? e.clientX / window.innerWidth : null;
    });
    document.documentElement.addEventListener("pointerleave", function () {
      target = null;
    });

    if (reduce) {
      draw(0);
      return;
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start();
      }).observe(hero);
    }
    start();
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupTabs();
    setupWaves();
    setupReveal();
    setupPlaceholders();

    var year = document.querySelector("[data-year]");
    if (year) year.textContent = new Date().getFullYear();

    var print = document.querySelector("[data-print]");
    if (print) print.addEventListener("click", function () { window.print(); });
  });
})();
