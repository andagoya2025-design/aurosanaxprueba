/* AUROSANAX (borrador) · Botón «Consentimiento» de abajo. 1.0.0 — 29/12/2026
 * Antes solo mandaba a imprimir la pantalla; ahora abre la pestaña Consentimientos. No genera ni cambia documentos.
 * Freno: localStorage auro_sin_boton_consent = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_boton_consent') === '1') return; } catch (_e) {}
  var antes = w.generarPDFConsentimiento;
  w.generarPDFConsentimiento = function () {
    var b = d.querySelector('#historia .clinical-tabs button[onclick*="hc_consent"]');
    if (!b) return antes && antes.apply(this, arguments);
    b.click();
    try { b.closest('.clinical-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_e) {}
  };
})(window, document);
