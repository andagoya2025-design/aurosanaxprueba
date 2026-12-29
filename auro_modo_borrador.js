/* AUROSANAX · Solo para las páginas borrador-*: etiqueta «BORRADOR» y los saltos se quedan en borrador. 1.0.0 — 29/12/2026
 * No toca datos, guardado ni las páginas principales (no lo cargan).
 * Freno: localStorage auro_sin_modo_borrador = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_modo_borrador') === '1') return; } catch (_e) {}
  if (!/\/borrador-/.test(w.location.pathname)) return;
  var MAPA = { '': 'borrador-erp.html', 'index.html': 'borrador-erp.html', 'configuracion.html': 'borrador-configuracion.html',
    'secretaria.html': 'borrador-secretaria.html', 'login.html': 'borrador-login.html' };
  var base = new URL('./', w.location.href);
  function destino(url) {
    var u; try { u = new URL(url, w.location.href); } catch (_e) { return ''; }
    if (u.origin !== base.origin || u.pathname.indexOf(base.pathname) !== 0) return '';
    var nombre = u.pathname.slice(base.pathname.length);
    if (!Object.prototype.hasOwnProperty.call(MAPA, nombre)) return '';
    u.pathname = base.pathname + MAPA[nombre];
    return u.href;
  }
  /* Enlaces tocados (todos los navegadores). */
  d.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a || a.getAttribute('href').charAt(0) === '#') return;
    var n = destino(a.href); if (n) a.href = n;
  }, true);
  /* Saltos hechos por el propio sistema (ingreso, botones): donde el navegador lo permite. */
  if (w.navigation && w.navigation.addEventListener) {
    w.navigation.addEventListener('navigate', function (e) {
      if (!e.cancelable || e.hashChange || e.downloadRequest != null || e.formData) return;
      var n = destino(e.destination.url); if (!n) return;
      e.preventDefault();
      var reemplaza = e.navigationType === 'replace';
      setTimeout(function () { if (reemplaza) w.location.replace(n); else w.location.assign(n); }, 0);
    });
  }
  function etiqueta() {
    var b = d.createElement('div');
    b.textContent = 'BORRADOR';
    b.style.cssText = 'position:fixed;top:2px;left:50%;transform:translateX(-50%);z-index:99999;pointer-events:none;background:#fff8e6;border:1px solid #c9a24d;color:#7a5a12;font:700 9px system-ui,sans-serif;letter-spacing:.08em;line-height:1;padding:2px 8px;border-radius:999px';
    d.body.appendChild(b); b.id = 'auroEtiquetaBorrador';
  }
  if (d.body) etiqueta(); else d.addEventListener('DOMContentLoaded', etiqueta);
})(window, document);
