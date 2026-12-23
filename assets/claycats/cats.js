/* Clay Cats · classic script · no dependencies
 *
 * Two clay cats that follow the pointer. Site edition of the Clay Cats package:
 * same 14 WebP sprite sheets and the same API (mount / play / follow / pause /
 * resume / hide / show / destroy), with these changes:
 *   - watch: the head turn follows the pointer (mirroring picks the side, the
 *     frame picks how far the head turns, plus a slight lean); small pointer
 *     moves re-aim it, crossing sides turns back through the front first
 *   - nuzzle: walk up to the pointer, rub a cheek against it, walk back
 *   - each cat reacts with its own delay and pace; the two keep their order and
 *     spacing; direction changes have hysteresis; speed is capped (no snapping)
 *   - reading first: cats fade near links, buttons, form fields and selected
 *     text, and hide while a dialog, fullscreen or print is active
 *   - only the sit and run sheets load at mount; the rest load once idle
 */
(() => {
  if (window.ClayCats) return; // loaded twice: keep the first copy
  const base = new URL('assets/', document.currentScript.src).href;
  const names = ['sit', 'run', 'groom', 'watch', 'roll', 'spin', 'nuzzle'];
  const duration = [2900, 540, 2400, 1800, 1600, 1450, 1850];
  const SIT = 0, RUN = 1, WATCH = 3, NUZZLE = 6, IDLE_ACTS = [2, 3, 4, 5, 6];
  const AVOID = 'a[href],button,input,select,textarea,label,summary,video,audio,iframe,' +
    '[contenteditable]:not([contenteditable="false"]),[role="button"],[role="link"],[role="switch"],' +
    '[role="tab"],[role="menuitem"],[tabindex]:not([tabindex="-1"])';
  const MODAL = 'dialog[open],[aria-modal="true"]';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mount({size = 96, speed = 310, assets = base, idle = 1350, mobile = false, inset = 12, zIndex = 30,
                  force = false, at = null, avoid = AVOID} = {}) {
    const CC = window.ClayCats;
    if (CC.instance) return CC.instance;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)'), fine = matchMedia('(any-pointer: fine)');
    const root = document.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.dataset.clayCats = '';
    root.style.cssText = 'pointer-events:none;position:fixed;inset:0;overflow:hidden;user-select:none;contain:strict;z-index:' + zIndex;
    document.body.append(root);
    const ac = new AbortController(), opts = {passive: true, signal: ac.signal};

    // Sprite sheets, created on first use: sit and run now, the idle actions later.
    const sheets = [[], []];
    const sheet = (i, a) => sheets[i][a] ||
      (sheets[i][a] = Object.assign(new Image(), {decoding: 'async', src: assets + i + '-' + a + '.webp'}));
    const ready = (i, a) => { const img = sheets[i][a]; return !!img && img.complete && img.naturalWidth > 0; };
    let restLoaded = false;
    const loadRest = () => { if (!restLoaded) { restLoaded = true; for (const a of IDLE_ACTS) for (const i of [0, 1]) sheet(i, a); } };

    const cats = [0, 1].map(i => {
      const el = document.createElement('canvas');
      el.width = el.height = 192;
      el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;opacity:0;' +
        'transform-origin:50% 81.8%;transition:opacity .3s ease';
      root.append(el);
      sheet(i, SIT); sheet(i, RUN);
      return {
        i, el, ctx: el.getContext('2d'), a: SIT, start: 0, x: 0, y: 0, dir: 1, v: 0, vel: 0, run: 0, flipAt: -1e9,
        delay: i ? 190 : 70, pace: i ? .93 : 1, wantAt: 0, stagger: i ? 520 + Math.random() * 380 : Math.random() * 200,
        sitFor: duration[SIT], queue: [], last: '', tf: '', alpha: -1, drawn: false, hit: false,
        phase: '', phaseAt: 0, side: 1, gx: 0, gy: 0, off: 0, rot: 0, wk: 0, wPhase: '', wUntil: 0
      };
    });

    let x = 0, y = 0, w = size, ax = 0, ay = 0, lastMove = -1e9, ptrAt = -1e9, lock = 0, now = 0, prev = 0, raf = 0, poll = 0, probed = -1e9;
    let paused = false, off = false, dead = false, frozen = false, home = true, over = false, selected = false;
    let modal = false, printing = false, front = -1, still = false;
    const hist = []; // recent pointer samples {t, x, y} for each cat's reaction delay
    if (at && isFinite(at.x) && isFinite(at.y)) { home = false; x = ax = at.x; y = ay = at.y; hist.push({t: 0, x, y}); }

    function layout() {
      w = Math.min(size, innerWidth * .39, innerHeight * .45);
      if (home) { x = innerWidth * .78; y = innerHeight; }
      for (const c of cats) c.el.style.width = c.el.style.height = w * (c.i ? 1.07 : 1) + 'px';
    }
    function pointerAt(delay) {
      const t = now - delay;
      for (let k = hist.length - 1; k >= 0; k--) if (hist[k].t <= t) return hist[k];
      return hist.length ? hist[0] : {x, y};
    }
    // Resting spot: below the pointer, one cat on each side.
    function spot(px, py, side) {
      const m = w * .9 + inset;
      return [clamp(px, m, innerWidth - m) + side * w * .36, clamp(py + w * .56, w * .85 + inset, innerHeight - inset - w * .04)];
    }
    const rest = c => { const p = home ? {x, y} : pointerAt(c.delay); return spot(p.x, p.y, c.i ? 1 : -1); };
    function targets() {
      const T = cats.map(c => (c.phase ? [c.gx, c.gy] : rest(c)));
      const min = w * .62; // the delays can bring the two spots together on fast moves: keep them in order
      if (!cats[0].phase && !cats[1].phase && T[1][0] - T[0][0] < min) {
        const mid = (T[0][0] + T[1][0]) / 2; T[0][0] = mid - min / 2; T[1][0] = mid + min / 2;
      }
      return T;
    }

    function set(c, a) { if (c.a !== a) c.run = 0; c.a = a; c.start = now; }
    function go(c, dx, dy, d, dt, vmax) {
      c.v = Math.min(vmax, c.v + dt * 3); // accelerate at about 3000 px/s²
      const s = Math.min(d, c.v * dt / 1000);
      c.x += dx / d * s; c.y += dy / d * s;
      c.vel = s * 1000 / dt;
      if (c.vel > 15) c.run += dt / (duration[RUN] * clamp(speed / c.vel, .75, 2.4)); // slower legs when walking
    }
    // Trot at `speed`, faster when far behind, and slow down over the last ~40 px.
    const gait = d => Math.min(1400, speed * Math.min(1, .3 + d / 60) + Math.max(0, d - 120) * 3);
    // Turn around only when the new heading has been wanted for 90 ms, and not more often than every 170 ms.
    function face(c, dx) {
      if (Math.abs(dx) <= Math.max(4, w * .05) || Math.sign(dx) === c.dir) { c.wantAt = 0; return; }
      if (!c.wantAt) c.wantAt = now;
      if (now - c.wantAt >= 90 && now - c.flipAt > 170) { c.dir = Math.sign(dx); c.flipAt = now; c.wantAt = 0; }
    }

    // watch: turn the head toward the pointer.
    function startWatch(c) {
      set(c, WATCH); c.wk = 0; c.wPhase = 'in'; c.wUntil = now + 1100 + Math.random() * 900;
      const dx = x - c.x; if (!home && Math.abs(dx) > w * .16) c.dir = Math.sign(dx);
    }
    function endWatch(c) { c.wPhase = ''; c.rot = 0; }
    function watch(c, dt) {
      const dx = x - (c.x + c.dir * w * .05), dy = y - (c.y - w * .45); // pointer relative to the head
      const want = home || Math.abs(dx) <= w * .16 ? c.dir : Math.sign(dx);
      const ang = Math.min(1, Math.atan2(Math.abs(dx), -dy) / (Math.PI / 2)); // 0 above, 1 level or below
      if (ptrAt > c.start) c.wUntil = Math.max(c.wUntil, ptrAt + 900); // keep watching a moving pointer
      if (c.wPhase === 'hold' && now > c.wUntil) c.wPhase = 'out'; else if (c.wPhase === 'out' && now < c.wUntil) c.wPhase = 'hold';
      const goal = c.wPhase === 'out' || want !== c.dir ? 0 : 3 + 9 * ang; // frames 3..12 turn the head further
      c.wk += clamp(goal - c.wk, -dt / 70, dt / 70);
      if (want !== c.dir && c.wk < .5) { c.dir = want; c.flipAt = now; } // change sides while facing front
      if (c.wPhase === 'in' && (goal && Math.abs(goal - c.wk) < .5 || now - c.start > 1000)) c.wPhase = 'hold';
      c.rot = c.dir * 2.4 * (c.wk / 12) * ang;
      if (c.wPhase === 'out' && c.wk < .5) { endWatch(c); set(c, SIT); c.sitFor = calm(); }
    }

    // nuzzle: approach, rub a cheek against the pointer, step back.
    // At the deepest rub frame the cheek sits about .28 of the sprite ahead of the feet and .40 above them.
    function startNuzzle(c) {
      const s = x >= c.x ? 1 : -1, b = w * (c.i ? 1.07 : 1);
      c.side = c.dir = s; c.phase = 'approach'; c.phaseAt = now;
      c.gx = clamp(x + (s > 0 ? -1 : 7) - s * .28 * b, b * .5 + inset, innerWidth - b * .5 - inset);
      c.gy = clamp(y + 8 + .4 * b, w * .85 + inset, innerHeight - inset - w * .04);
      if (Math.hypot(c.gx - c.x, c.gy - c.y) > 16) set(c, RUN); else rub(c);
    }
    function rub(c) { c.phase = 'rub'; c.fx = c.x; c.fy = c.y; c.v = c.vel = 0; c.dir = c.side; set(c, NUZZLE); }
    function endPhase(c) { c.phase = ''; c.off = 0; }
    const ease = t => t * t * (3 - 2 * t);
    function nuzzle(c, dt) {
      if (c.phase === 'approach') { // walk up when starting farther away
        const dx = c.gx - c.x, dy = c.gy - c.y, d = Math.hypot(dx, dy);
        if (d > 16) { go(c, dx, dy, d, dt, 110); face(c, dx); } else rub(c);
        return;
      }
      const u = (now - c.start) / duration[NUZZLE], f = u * 24;
      if (f < 6) { const t = ease(f / 6); c.x = c.fx + (c.gx - c.fx) * t; c.y = c.fy + (c.gy - c.fy) * t; } // lean in
      else if (f >= 17) { // step back while the head comes back to the front
        const [rx, ry] = rest(c);
        if (Math.hypot(rx - c.gx, ry - c.gy) < 26) { const t = ease(Math.min(1, (f - 17) / 6)); c.x = c.gx + (rx - c.gx) * t; c.y = c.gy + (ry - c.gy) * t; }
      } else { c.x = c.gx; c.y = c.gy; }
      const seg = clamp((f - 5) / 12, 0, 1); // frames 5..17 press the cheek sideways, rubbing three times
      c.off = c.side * w * .04 * Math.sin(Math.PI * seg) * (.75 + .25 * Math.cos(seg * Math.PI * 6));
      if (u >= 1) { endPhase(c); set(c, SIT); c.sitFor = calm(); } // a longer walk back is an ordinary chase
    }

    function next(c) {
      loadRest();
      if (!c.queue.length) c.queue = IDLE_ACTS.slice().sort(() => Math.random() - .5);
      for (let k = c.queue.length - 1; k >= 0; k--) {
        const a = c.queue[k];
        if (!ready(c.i, a)) continue;
        if (a === NUZZLE && (home || over || selected || cats.some(o => o !== c && o.phase))) continue;
        c.queue.splice(k, 1);
        if (a === NUZZLE) return startNuzzle(c);
        if (a === WATCH) return startWatch(c);
        return set(c, a);
      }
      c.queue = []; c.sitFor += 900; // nothing usable yet: sit a little longer
    }

    function step(c, T, dt) {
      if (now < lock) { // play(): a locked action, no chasing
        if (c.phase) nuzzle(c, dt); else if (c.a === WATCH) watch(c, dt); else if (now - c.start >= duration[c.a]) set(c, SIT);
        return;
      }
      if (c.phase) { if (lastMove > c.phaseAt) endPhase(c); else return nuzzle(c, dt); } // a new move interrupts
      const dx = T[0] - c.x, dy = T[1] - c.y, d = Math.hypot(dx, dy);
      const moving = now - lastMove < 160;
      if (c.a === RUN ? d > 1.5 || moving : d > Math.max(9, w * .12)) {
        if (c.a !== RUN) { endWatch(c); set(c, RUN); }
        if (d > .5) go(c, dx, dy, d, dt, gait(d) * c.pace); else c.vel = 0;
        face(c, dx);
        return;
      }
      c.v = c.vel = 0;
      if (c.a === RUN) { set(c, SIT); c.sitFor = 0; return; }
      if (c.a === WATCH) return watch(c, dt);
      if (c.a !== SIT) { if (now - c.start >= duration[c.a]) { set(c, SIT); c.sitFor = calm(); } return; }
      if (now - lastMove < idle + c.stagger || now - c.start < c.sitFor) return;
      next(c);
    }

    const calm = () => duration[SIT] * (Math.random() < .45 ? 2 : 1) * (now - lastMove > 20000 ? 2 : 1); // settle down over time
    function apart() { // keep the black-and-white cat on the left with room between them
      const [a, b] = cats, min = w * .58;
      if (Math.abs(a.y - b.y) > w * .5) return;
      const gap = b.x - a.x;
      if (gap < min) { const push = Math.min((min - gap) / 2, w * .02); if (!a.phase) a.x -= push; if (!b.phase) b.x += push; }
    }

    function frameOf(c) {
      if (c.a === RUN) return Math.floor(c.run * 12) % 12;
      if (c.a === WATCH) return clamp(Math.round(c.wk + (c.wPhase === 'hold' ? Math.sin(now / 320) * .9 : 0)), 0, 23);
      return Math.floor((now - c.start) % duration[c.a] / duration[c.a] * 24);
    }
    function draw(c) {
      const img = sheets[c.i][c.a], frame = frameOf(c), key = c.a + '/' + frame + '/' + c.dir;
      if (key !== c.last && img && img.complete && img.naturalWidth) {
        const ctx = c.ctx; ctx.clearRect(0, 0, 192, 192);
        ctx.save(); ctx.translate(96, 157); ctx.scale(1, .16);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 55);
        grad.addColorStop(0, 'rgba(44,25,25,.22)'); grad.addColorStop(1, 'rgba(44,25,25,0)');
        ctx.fillStyle = grad; ctx.fillRect(-55, -55, 110, 110); ctx.restore();
        ctx.save(); if (c.dir < 0) { ctx.translate(192, 0); ctx.scale(-1, 1); }
        ctx.drawImage(img, frame % 6 * 192, Math.floor(frame / 6) * 192, 192, 192, 0, 0, 192, 192);
        ctx.restore();
        c.last = key; c.drawn = true; c.el.dataset.action = names[c.a]; c.el.dataset.dir = c.dir;
      }
      const b = w * (c.i ? 1.07 : 1);
      const tf = 'translate3d(' + (c.x + c.off - b * .5).toFixed(1) + 'px,' + (c.y - b * .818).toFixed(1) + 'px,0)' +
        (Math.abs(c.rot) > .05 ? ' rotate(' + c.rot.toFixed(2) + 'deg)' : '');
      if (tf !== c.tf) { c.el.style.transform = tf; c.tf = tf; }
      const o = !c.drawn ? 0 : selected ? .12 : over ? .2 : c.hit ? .35 : 1;
      if (o !== c.alpha) { c.alpha = o; c.el.style.opacity = o; }
    }

    // Reading first: is the pointer, or either cat, over something to read or operate?
    const hits = el => !!el && !!el.closest && !!el.closest(avoid);
    function probe() {
      modal = !!document.querySelector(MODAL);
      if (!home) over = hits(document.elementFromPoint(x, y)); // also catches content scrolling under a still pointer
      for (const c of cats) {
        const b = w * (c.i ? 1.07 : 1);
        c.hit = [[0, -.32], [-.18, -.2], [.18, -.2], [0, -.55]].some(([u, v]) => hits(document.elementFromPoint(c.x + c.off + u * b, c.y + v * b)));
      }
    }

    function tick(ts) {
      raf = requestAnimationFrame(tick);
      // Full rate on 60 Hz screens (about 60 fps on faster ones) while anything moves; 30 fps while both sit still.
      if (ts - prev < 1000 / (still ? 32 : 70)) return;
      const dt = Math.min(50, ts - prev); prev = ts; now += dt;
      if (now - probed >= 250) { probed = now; probe(); if (modal) return sync(); }
      if (!restLoaded && now > 2500) loadRest();
      while (hist.length > 2 && hist[1].t < now - 600) hist.shift();
      const T = targets();
      cats.forEach((c, k) => step(c, T[k], dt));
      apart();
      for (const c of cats) draw(c);
      const f = cats[0].y > cats[1].y ? 0 : 1; // the lower cat is drawn in front
      if (f !== front) { front = f; cats[f].el.style.zIndex = 2; cats[1 - f].el.style.zIndex = 1; }
      still = now - ptrAt > 300 && cats.every(c => c.a !== RUN && c.a !== WATCH && !c.phase);
    }
    function sync() {
      cancelAnimationFrame(raf); raf = 0;
      clearInterval(poll); poll = 0;
      const full = !!(document.fullscreenElement || document.webkitFullscreenElement);
      root.hidden = off || modal || printing || full || (!force && (reduced.matches || (!mobile && !fine.matches)));
      if (dead || paused || frozen || document.hidden) return;
      if (!root.hidden) { prev = performance.now(); raf = requestAnimationFrame(tick); }
      else if (modal && !off) poll = setInterval(() => { if (!document.querySelector(MODAL)) { modal = false; sync(); } }, 500);
    }

    window.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'touch' || paused || root.hidden) return;
      if (home && now >= lock) { home = false; ax = ev.clientX; ay = ev.clientY; lastMove = now; }
      x = ev.clientX; y = ev.clientY; hist.push({t: now, x, y});
      if (Math.hypot(x - ax, y - ay) >= 3) { ax = x; ay = y; ptrAt = now; if (now >= lock) lastMove = now; } // ignore tiny jitter
      over = hits(ev.target);
    }, opts);
    document.documentElement.addEventListener('pointerleave', () => { over = false; }, opts);
    document.addEventListener('selectionchange', () => {
      const s = document.getSelection(); selected = !!s && !s.isCollapsed && String(s).trim() !== '';
    }, opts);
    window.addEventListener('resize', () => {
      layout(); lock = 0; // a resize ends play() and any nuzzle, which aim at the old layout
      for (const c of cats) {
        if (c.phase) { endPhase(c); set(c, SIT); }
        const b = w * (c.i ? 1.07 : 1); // keep the whole cat on screen; it walks to its new spot from there
        c.x = clamp(c.x, b * .3, innerWidth - b * .3); c.y = clamp(c.y, b * .7, innerHeight - 2);
      }
    }, opts);
    document.addEventListener('visibilitychange', sync, opts);
    document.addEventListener('fullscreenchange', sync, opts);
    document.addEventListener('webkitfullscreenchange', sync, opts);
    window.addEventListener('beforeprint', () => { printing = true; sync(); }, opts);
    window.addEventListener('afterprint', () => { printing = false; sync(); }, opts);
    window.addEventListener('pagehide', () => { frozen = true; sync(); }, opts);
    window.addEventListener('pageshow', () => { frozen = false; sync(); }, opts);
    for (const q of [reduced, fine]) q.addEventListener('change', sync, opts);

    layout();
    for (const c of cats) [c.x, c.y] = rest(c);
    modal = !!document.querySelector(MODAL);
    sync();

    const api = {
      play(name) {
        const a = names.indexOf(name); if (a < 0) return;
        if (a > RUN) loadRest();
        lock = now + duration[a] + (a === NUZZLE ? 1200 : a === WATCH ? 1600 : 0); lastMove = now;
        for (const c of cats) {
          endPhase(c); endWatch(c);
          if (a === WATCH) startWatch(c); else if (a === NUZZLE) startNuzzle(c); else set(c, a);
        }
      },
      follow() { lock = 0; lastMove = now; for (const c of cats) { endPhase(c); endWatch(c); set(c, SIT); } },
      pause() { paused = true; sync(); }, resume() { paused = false; sync(); },
      hide() { off = true; sync(); }, show() { off = false; sync(); },
      destroy() {
        dead = true; cancelAnimationFrame(raf); raf = 0; clearInterval(poll); ac.abort(); root.remove();
        sheets[0].length = sheets[1].length = 0;
        if (CC.instance === api) CC.instance = null;
      },
      get running() { return raf !== 0; }
    };
    return (CC.instance = api);
  }
  window.ClayCats = {mount, names, instance: null};
})();
