/* Portfolio analytics beacon. No cookies. Skipped when Global Privacy Control is on.
   Visit any page with ?notrack to stop counting this browser (?track turns it back on).
   Custom events: window.aj.track('name', { any: 'props' }) or data-track="name" on a link
   (add data-project="…" to say which project). */
(function () {
  var E = 'https://portfolio-analytics.jiangalan21.workers.dev';
  var aj = (window.aj = window.aj || {});
  aj.track = function () {};
  try {
    if (/[?&]notrack\b/.test(location.search)) localStorage.setItem('aj_notrack', '1');
    if (/[?&]track\b/.test(location.search)) localStorage.removeItem('aj_notrack');
    if (localStorage.getItem('aj_notrack')) return;
  } catch (e) {}
  if (!E || navigator.globalPrivacyControl) return;

  var id, sent, shown, since, acted;
  function send(o) {
    o.p = location.pathname;
    var body = JSON.stringify(o);
    if (!(navigator.sendBeacon && navigator.sendBeacon(E + '/e', body))) {
      fetch(E + '/e', { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });
    }
  }
  function reset() { id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6); sent = shown = since = acted = 0; }
  // Count the page only once it is actually on screen, so background and prerendered tabs never count.
  function show() {
    if (!sent) { sent = 1; send({ t: 'pv', id: id, r: document.referrer, w: screen.width, wd: !!navigator.webdriver }); }
    since = Date.now();
  }
  function hide() {
    if (!sent) return;
    if (since) { shown += Date.now() - since; since = 0; }
    send({ t: 'end', id: id, ms: shown, i: acted });
  }
  function act() { acted = 1; }

  reset();
  ['scroll', 'pointerdown', 'keydown'].forEach(function (e) { addEventListener(e, act, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { document.visibilityState === 'visible' ? show() : hide(); });
  addEventListener('pagehide', function () { if (since) hide(); });
  addEventListener('pageshow', function (e) { if (e.persisted) { reset(); show(); } });
  if (document.visibilityState === 'visible') show();

  aj.track = function (name, props) { send({ t: 'ev', n: String(name), props: props || undefined }); };
  document.addEventListener('click', function (e) {
    if (!e.target.closest || e.target.closest('[data-track-ignore]')) return;
    var el = e.target.closest('[data-track]');
    // data-project="onda" on a project link records which project; the page it was on is sent with every event.
    if (el) aj.track(el.getAttribute('data-track'), el.dataset.project ? { project: el.dataset.project } : undefined);
  }, true);
})();
