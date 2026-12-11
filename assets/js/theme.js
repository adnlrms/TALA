/* TALA · theme.js — runs in <head> before first paint.
 * 1) Refuses to run inside another site's frame (clickjacking protection; GitHub Pages can't send X-Frame-Options).
 * 2) Applies the saved theme + glass level so the page never flashes the wrong theme. */
(function () {
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location = window.self.location.href; } catch (e) { }
    return;
  }
  var d = document.documentElement, t = 'auto', g = '';
  try { t = localStorage.getItem('tala_theme') || 'auto'; g = localStorage.getItem('tala_glass') || ''; } catch (e) { }
  var dark = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  if (!g) {
    var lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches;
    g = reduce ? 'off' : lowEnd ? 'lite' : 'full';
  }
  d.setAttribute('data-theme', dark ? 'dark' : 'light'); d.setAttribute('data-glass', g);
  var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#050c22' : '#e9f0fb';
})();

/* Never let the sign-in form submit natively: that would put the username and password in the address bar
 * (and browser history). TALA's own handler sends them privately to the server instead. */
document.addEventListener('submit', function (e) { if (e.target && e.target.id === 'loginForm') e.preventDefault(); }, true);
(function () {
  if (/[?&](username|password)=/i.test(location.search)) {
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { }
  }
})();

/* If TALA's own scripts fail to load (e.g. files missing from the upload), say so instead of loading forever. */
window.addEventListener('load', function () {
  setTimeout(function () {
    if (window.TALA && window.TALA.boot) return;
    var b = document.getElementById('boot');
    if (!b) return;
    var missing = [];
    if (!window.TALA_CONFIG) missing.push('config.js');
    if (!window.TALA) missing.push('assets/js/core.js and the other files in assets/js/');
    b.innerHTML = '<div style="max-width:440px;padding:24px;text-align:center;font-family:system-ui,sans-serif;color:#0f1a33">' +
      '<h2 style="margin:0 0 8px">TALA could not start</h2>' +
      '<p style="margin:0 0 12px;color:#3d4a66">Some program files did not load. Ask the administrator to upload the complete <b>frontend</b> folder to GitHub.</p>' +
      (missing.length ? '<p style="margin:0;font-size:13px;color:#b81f27">Not found: ' + missing.join(', ') + '</p>' : '<p style="margin:0;font-size:13px;color:#b81f27">A required file was blocked or failed to load. Check your internet connection and reload.</p>') +
      '</div>';
  }, 1500);
});
