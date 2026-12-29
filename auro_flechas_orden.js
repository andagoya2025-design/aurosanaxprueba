/* AUROSANAX (borrador) · Las flechas ↑ ↓ no tapan botones: se apartan solas cuando quedan encima de uno. 1.0.0 — 28/12/2026
 * Mismo tamaño y mismo lugar; vuelven al seguir bajando o subiendo. No toca datos.
 * Freno: localStorage auro_sin_flechas_orden = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_flechas_orden') === '1') return; } catch (_e) {}
  var st = d.createElement('style');
  st.textContent = '.auro-clinical-float-nav{transition:opacity .2s ease}.auro-clinical-float-nav.auro-apartada{opacity:0}.auro-clinical-float-nav.auro-apartada button{pointer-events:none!important}';
  d.head.appendChild(st);
  var espera = 0;
  function mirar() {
    espera = 0;
    var nav = d.querySelector('.auro-clinical-float-nav'); if (!nav) return;
    var n = nav.getBoundingClientRect(), tapa = false;
    d.querySelectorAll('.clinical-actions button, #pedBtnGuardar').forEach(function (b) {
      if (tapa || !b.offsetParent && w.getComputedStyle(b).position !== 'fixed') return;
      var r = b.getBoundingClientRect();
      if (r.width && !(r.right <= n.left - 4 || r.left >= n.right + 4 || r.bottom <= n.top - 4 || r.top >= n.bottom + 4)) tapa = true;
    });
    nav.classList.toggle('auro-apartada', tapa);
  }
  function pedir() { if (!espera) espera = w.requestAnimationFrame(mirar); }
  w.addEventListener('scroll', pedir, true);
  w.addEventListener('resize', pedir);
  setInterval(function () { if (!d.hidden) pedir(); }, 600);
})(window, document);
