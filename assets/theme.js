/* Light and dark themes: the moon/sun switch in the header, the remembered
 * choice, and the night sky behind the dark theme (twinkling stars, a faint
 * Milky Way band, and now and then a shooting star).
 *
 * The snippet in each page's <head> sets data-theme on <html> before the first
 * paint, so the page never flashes the wrong colors; this file keeps it in step
 * afterwards. Until the visitor picks a theme it follows the system setting.
 * The choice is remembered in localStorage (in memory if storage is blocked)
 * and followed by other open tabs. Under reduced motion the stars hold still,
 * nothing falls, and the theme changes without an animation.
 */
(() => {
  if (window.__siteTheme) return; // included twice: keep the first copy
  window.__siteTheme = true;

  const KEY = 'theme';
  const root = document.documentElement;
  const btn = document.getElementById('theme-toggle');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let memory = null; // used when localStorage is unavailable
  const read = () => { try { return localStorage.getItem(KEY); } catch (e) { return memory; } };
  const write = v => { memory = v; try { localStorage.setItem(KEY, v); } catch (e) { /* keep it in memory */ } };
  const wanted = () => {
    const v = read();
    return v === 'dark' || v === 'light' ? v : (systemDark.matches ? 'dark' : 'light');
  };

  // ---------- The night sky ----------
  //
  // Two canvases in a fixed box: the far one holds the faint stars that hold
  // still; it is drawn once and only shifted (by the compositor) as the page
  // scrolls. The near one is redrawn about 20 times a second, for the stars
  // that twinkle and the shooting stars.

  const sky = (() => {
    // The Milky Way band runs up to the right at 27 degrees through the middle of
    // the screen, the same line as the haze in style.css (linear-gradient 153deg).
    const BAND = 27 * Math.PI / 180;
    const FAR_DRIFT = 0.025; // the far layer moves at 2.5% of the scroll speed
    const COLORS = [[0.72, '236,242,255'], [0.16, '190,210,255'], [0.12, '255,233,204']];

    let box = null, far = null, near = null, fctx = null, ctx = null, sprites = null;
    let w = 0, h = 0, dpr = 1, farH = 0, farShift = -1, farStars = [], nearStars = [];
    let running = false, still = false, raf = 0, timer = 0, lastScroll = -1e9;
    let meteor = null, nextMeteor = 0;

    const rand = (a, b) => a + Math.random() * (b - a);
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2; // about N(0, 1)

    function sprite(rgb, size, glint) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d'), m = size / 2;
      const glow = g.createRadialGradient(m, m, 0, m, m, m);
      glow.addColorStop(0, `rgba(${rgb},1)`);
      glow.addColorStop(0.12, `rgba(${rgb},0.9)`);
      glow.addColorStop(0.3, `rgba(${rgb},0.22)`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = glow;
      g.fillRect(0, 0, size, size);
      if (glint) { // four thin rays, for the brightest stars
        for (const across of [true, false]) {
          const ray = across ? g.createLinearGradient(0, m, size, m) : g.createLinearGradient(m, 0, m, size);
          ray.addColorStop(0, `rgba(${rgb},0)`);
          ray.addColorStop(0.5, `rgba(${rgb},0.75)`);
          ray.addColorStop(1, `rgba(${rgb},0)`);
          g.fillStyle = ray;
          if (across) g.fillRect(0, m - 0.6, size, 1.2); else g.fillRect(m - 0.6, 0, 1.2, size);
        }
      }
      return c;
    }

    function makeSprites() {
      sprites = COLORS.map(([, rgb]) => ({small: sprite(rgb, 16, false), large: sprite(rgb, 64, false), glint: sprite(rgb, 64, true)}));
    }

    function pickColor() {
      let r = Math.random();
      for (let i = 0; i < COLORS.length; i++) { if ((r -= COLORS[i][0]) < 0) return i; }
      return 0;
    }

    // Stars in the content column are dimmer, so the text stays easy to read
    function dimAt(x) {
      const inner = Math.min(480, w / 2) - 40, edge = 140;
      const d = Math.abs(x - w / 2) - inner;
      if (d <= 0) return 0.6;
      return d >= edge ? 1 : 0.6 + 0.4 * (d / edge);
    }

    // Stars for a layer of height H: the twinkling ones for the near layer,
    // the still ones for the far layer
    function makeStars(H, twinkling) {
      const n = Math.round(Math.min(600, Math.max(130, (w * h) / 2800)) * H / h);
      const ux = Math.cos(BAND), uy = -Math.sin(BAND); // along the band
      const half = Math.hypot(w, H);
      const spread = 0.075 * (w * Math.sin(BAND) + h * Math.cos(BAND));
      const out = [];
      for (let i = 0; i < n; i++) {
        let x, y, r, a, share;
        if (Math.random() < 0.3) { // small, faint stars crowded along the band
          do {
            const t = rand(-half, half), off = gauss() * spread;
            x = w / 2 + ux * t - uy * off;
            y = h / 2 + uy * t + ux * off;
          } while (x < 0 || x > w || y < 0 || y > H);
          r = rand(0.3, 0.6); a = rand(0.3, 0.62); share = 0.15;
        } else {
          x = Math.random() * w;
          y = Math.random() * H;
          const k = Math.random();
          const brightShare = dimAt(x) < 1 ? 0.02 : 0.07; // the sparkling stars keep mostly to the sides of the text
          if (k < 0.7) { r = rand(0.35, 0.7); a = rand(0.35, 0.75); share = 0.3; }
          else if (k < 1 - brightShare) { r = rand(0.7, 1.1); a = rand(0.55, 0.9); share = 1; }
          else { r = rand(1.1, 1.6); a = rand(0.8, 1); share = 1; }
        }
        if ((Math.random() < share) !== twinkling) continue;
        const size = r * 16;
        const set = sprites[pickColor()];
        const glint = r > 1.1;
        out.push({
          x, y, a, glint,
          size: glint ? size * 1.5 : size,
          img: glint ? set.glint : size < 12 ? set.small : set.large,
          dim: dimAt(x),
          tw: rand(0.15, 0.85),       // how deep the twinkle goes
          sp: rand(0.4, 2.1),         // how fast (radians a second)
          ph: rand(0, Math.PI * 2),
          depth: 0.04 + r * 0.05,     // parallax: bigger stars are nearer and drift more
        });
      }
      return out;
    }

    function drawFar() {
      fctx.clearRect(0, 0, w, farH);
      for (const s of farStars) {
        fctx.globalAlpha = s.a * (1 - s.tw * 0.4) * s.dim;
        fctx.drawImage(s.img, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      }
      fctx.globalAlpha = 1;
    }

    function resize() {
      const bw = box.clientWidth, bh = box.clientHeight;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      if (!bw || !bh || (bw === w && bh === h && d === dpr)) return;
      w = bw; h = bh; dpr = d;
      // Tall enough for the far layer's drift over the whole page, with room to spare
      const scrollable = Math.max(document.documentElement.scrollHeight - innerHeight, 3 * h);
      farH = h + Math.ceil(scrollable * FAR_DRIFT * 1.5);
      far.style.height = farH + 'px';
      const farDpr = Math.min(dpr, 1.5); // faint, still stars: no need for full sharpness
      far.width = Math.round(w * farDpr); far.height = Math.round(farH * farDpr);
      fctx.setTransform(farDpr, 0, 0, farDpr, 0, 0);
      near.width = Math.round(w * dpr); near.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      farStars = makeStars(farH, false);
      nearStars = makeStars(h, true);
      drawFar();
      farShift = -1;
      if (running) draw(performance.now());
    }

    function launchMeteor(now) {
      const rightward = Math.random() < 0.5;
      const angle = rand(16, 36) * Math.PI / 180;
      meteor = {
        x: rightward ? rand(0, w * 0.6) : rand(w * 0.4, w),
        y: rand(0, h * 0.45),
        dx: Math.cos(angle) * (rightward ? 1 : -1),
        dy: Math.sin(angle),
        len: rand(110, 230),
        speed: rand(650, 1100),       // px a second
        life: rand(0.7, 1.25) * 1000, // ms
        born: now,
      };
    }

    function drawMeteor(now) {
      const m = meteor, age = now - m.born;
      if (age > m.life) {
        meteor = null;
        nextMeteor = now + rand(7000, 18000);
        return;
      }
      const p = age / m.life, fade = Math.sin(Math.PI * p);
      const hx = m.x + m.dx * m.speed * age / 1000, hy = m.y + m.dy * m.speed * age / 1000;
      const tail = m.len * (0.35 + 0.65 * fade);
      const tx = hx - m.dx * tail, ty = hy - m.dy * tail;
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, 'rgba(190,210,255,0)');
      g.addColorStop(1, `rgba(240,245,255,${0.85 * fade})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.globalAlpha = fade;
      ctx.drawImage(sprites[0].large, hx - 7, hy - 7, 14, 14);
      ctx.globalAlpha = 1;
    }

    function draw(now) {
      const t = now / 1000;
      const sy = still ? 0 : window.scrollY;
      const shift = Math.min(Math.round(sy * FAR_DRIFT * dpr) / dpr, farH - h);
      if (shift !== farShift) {
        farShift = shift;
        far.style.transform = `translate3d(0, ${-shift}px, 0)`;
      }
      ctx.clearRect(0, 0, w, h);
      for (const s of nearStars) {
        const lit = still ? 1 - s.tw * 0.4 : 1 - s.tw * (0.5 + 0.5 * Math.sin(s.ph + t * s.sp));
        const alpha = s.a * lit * s.dim;
        if (alpha < 0.02) continue;
        let y = (s.y - sy * s.depth) % h;
        if (y < 0) y += h;
        const size = s.glint ? s.size * (0.8 + 0.35 * lit) : s.size;
        ctx.globalAlpha = alpha;
        ctx.drawImage(s.img, s.x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      if (still) return;
      if (meteor) drawMeteor(now);
      else if (now >= nextMeteor) launchMeteor(now);
    }

    function frame(now) {
      raf = 0;
      draw(now);
      schedule();
    }

    // The twinkle is slow, so between its frames (about 20 a second) the loop sleeps
    // on a timer; while a star falls or the page scrolls it draws every frame
    function schedule() {
      if (meteor || performance.now() - lastScroll < 250) raf = requestAnimationFrame(frame);
      else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(frame); }, 40);
    }

    function halt() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      raf = timer = 0;
    }

    function build() {
      box = document.createElement('div');
      box.id = 'night-sky';
      box.setAttribute('aria-hidden', 'true');
      far = document.createElement('canvas');
      far.className = 'far';
      near = document.createElement('canvas');
      box.append(far, near);
      document.body.prepend(box);
      fctx = far.getContext('2d');
      ctx = near.getContext('2d');
      makeSprites();
      if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(box);
      else window.addEventListener('resize', () => resize());
      window.addEventListener('scroll', () => {
        lastScroll = performance.now();
        if (running && !still && timer) { halt(); raf = requestAnimationFrame(frame); } // follow the scroll at once
      }, {passive: true});
      void box.offsetWidth; // so the first fade-in runs as a transition
    }

    function loop() {
      halt();
      still = reduced.matches;
      if (still) draw(performance.now()); // one still sky
      else raf = requestAnimationFrame(frame);
    }

    return {
      start(instant) {
        if (!box) build();
        box.classList.toggle('instant', !!instant);
        resize();
        if (!running) nextMeteor = performance.now() + rand(2500, 7000);
        running = true;
        still = reduced.matches;
        draw(performance.now()); // a full sky at once, for the view transition's snapshot
        box.classList.add('lit');
        loop();
      },
      stop(instant) {
        running = false;
        halt();
        meteor = null;
        if (!box) return;
        box.classList.toggle('instant', !!instant);
        box.classList.remove('lit');
      },
      motionChanged() { if (running) loop(); },
    };
  })();

  // ---------- The switch ----------

  function apply(theme, instant) {
    const dark = theme === 'dark';
    root.setAttribute('data-theme', theme);
    if (btn) {
      btn.hidden = false;
      btn.setAttribute('aria-pressed', String(dark));
      btn.title = dark ? 'Switch to the daytime theme' : 'Switch to the night sky';
    }
    if (dark) sky.start(instant); else sky.stop(instant);
  }

  let fadeTimer = 0;
  function show(theme, sweep) {
    if (root.getAttribute('data-theme') === theme) return;
    if (reduced.matches) { apply(theme, true); return; }
    if (sweep && btn && document.startViewTransition) {
      // The new theme grows as a circle out of the switch
      const r = btn.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const vt = document.startViewTransition(() => apply(theme, true));
      vt.ready.then(() => {
        root.animate(
          {clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`]},
          {duration: 750, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)'}
        );
      }, () => { /* skipped: the theme is already applied */ });
      return;
    }
    root.classList.add('theme-fade');
    apply(theme, false);
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), 700);
  }

  if (btn) {
    btn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      write(next);
      show(next, true);
    });
  }
  systemDark.addEventListener('change', () => show(wanted(), false)); // no saved choice: follow the system
  reduced.addEventListener('change', () => sky.motionChanged());
  window.addEventListener('storage', ev => { if (ev.key === KEY || ev.key === null) show(wanted(), false); }); // follow other open tabs
  apply(wanted(), false);
})();
