/* AUROSANAX (borrador) · Va bajando el sistema mientras se escribe la clave. 1.0.0 — 28/12/2026
 * No ejecuta nada, no pide datos clínicos ni toca la sesión. No actúa con ahorro de datos ni 2G.
 * Freno: localStorage auro_sin_precarga = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_precarga') === '1') return; } catch (_e) {}
  var red = w.navigator && w.navigator.connection;
  if (red && (red.saveData || /2g/.test(red.effectiveType || ''))) return;
  if (!w.fetch || !w.DOMParser) return;
  var yo = d.currentScript, pagina = (yo && yo.getAttribute('data-pagina')) || 'index.html';
  function empezar() {
    w.fetch(pagina, { priority: 'low' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
      var vistos = {};
      new w.DOMParser().parseFromString(html, 'text/html').querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach(function (e) {
        var u = e.getAttribute('src') || e.getAttribute('href');
        if (!u || vistos[u]) return; vistos[u] = true;
        var l = d.createElement('link'); l.rel = 'prefetch'; l.href = u; d.head.appendChild(l);
      });
    }).catch(function () {});
  }
  if (d.readyState === 'complete') setTimeout(empezar, 600); else w.addEventListener('load', function () { setTimeout(empezar, 600); });
})(window, document);
