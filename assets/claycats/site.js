/* Clay Cats on this site: the header switch, the remembered choice, and loading
 * cats.js only when the cats are on.
 *
 * Default: on with a mouse or trackpad (primary fine pointer); off on touch
 * screens and when the system asks for reduced motion. The switch overrides the
 * default and is remembered in localStorage (in memory if storage is blocked).
 * Under reduced motion, only a choice made while reduced motion is on turns
 * the cats on. Without any fine pointer (phones, tablets) the switch is hidden
 * and nothing loads.
 */
(() => {
  if (window.__clayCatsSite) return; // included twice: keep the first copy
  window.__clayCatsSite = true;

  const KEY = 'clay-cats';
  const OPTIONS = {size: 96, speed: 310, idle: 1350, zIndex: 30};
  const btn = document.getElementById('cats-toggle');
  const catsSrc = new URL('cats.js', document.currentScript.src).href;
  const anyFine = matchMedia('(any-pointer: fine)');
  const primaryFine = matchMedia('(pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let memory = null; // used when localStorage is unavailable
  const read = () => { try { return localStorage.getItem(KEY); } catch (e) { return memory; } };
  const write = v => { memory = v; try { localStorage.setItem(KEY, v); } catch (e) { /* keep it in memory */ } };

  function wanted() {
    if (!anyFine.matches) return false;
    const choice = read();
    if (reduced.matches) return choice === 'on-reduced';
    if (choice === 'off') return false;
    if (choice === 'on' || choice === 'on-reduced') return true;
    return primaryFine.matches;
  }

  let loading = null, point = null;
  function load() {
    if (window.ClayCats) return Promise.resolve();
    return loading || (loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = catsSrc;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => { loading = null; s.remove(); reject(new Error('cats.js failed to load')); };
      document.body.append(s);
    }));
  }

  function apply() {
    const on = wanted();
    if (btn) { btn.hidden = !anyFine.matches; btn.setAttribute('aria-checked', String(on)); }
    if (on) {
      load().then(() => {
        if (wanted() && !window.ClayCats.instance) {
          window.ClayCats.mount(Object.assign({force: reduced.matches, at: point}, OPTIONS));
        }
      }, () => { if (btn) btn.setAttribute('aria-checked', 'false'); });
    } else if (window.ClayCats && window.ClayCats.instance) {
      window.ClayCats.instance.destroy();
    }
  }

  if (btn) {
    btn.addEventListener('click', ev => {
      const on = btn.getAttribute('aria-checked') !== 'true';
      write(on ? (reduced.matches ? 'on-reduced' : 'on') : 'off');
      point = ev.detail ? {x: ev.clientX, y: ev.clientY} : null; // pointer click: start beside the pointer
      apply();
    });
  }
  for (const q of [anyFine, primaryFine]) q.addEventListener('change', apply);
  reduced.addEventListener('change', () => { // remount so the reduced-motion choice applies
    if (window.ClayCats && window.ClayCats.instance) window.ClayCats.instance.destroy();
    apply();
  });
  window.addEventListener('storage', ev => { if (ev.key === KEY) apply(); }); // follow other open tabs
  apply();
})();
