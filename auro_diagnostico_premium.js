/* AUROSANAX · Diagnóstico premium (solo borrador). Versión 1.0.0 — 23/12/2026
 * SOLO VISUAL (hoja de estilos): mismas casillas, botones y tablas; en pantalla se ven como tarjetas.
 * No guarda, no lee, no cambia datos ni pide nada a Google. No incluye la barra de avance al guardar (Fase 3 aparte).
 * Freno: localStorage auro_sin_diagnostico_premium = '1'. Para deshacer: quitar su línea en borrador-erp.html. */
(function (w, d) {
  'use strict';
  if (w.__auroDxPremium || d.getElementById('auroDxPremiumCss')) return;
  try { if (localStorage.getItem('auro_sin_diagnostico_premium') === '1') return; } catch (e) {}
  w.__auroDxPremium = true;

  var P = 'html.auro-dxp #historia #hc_diagnostico ', M = 'linear-gradient(135deg,#8b1e5a,#c23b83)';
  var T = P + '.diagnostico-table', SEL = P + '#hcDxSeleccionadosBody', RES = P + '#hcDxResultadosBody';
  var css = [
    P + '.diagnostico-cie-card{border:1px solid #efd9e6!important;border-radius:20px!important;box-shadow:0 10px 30px rgba(139,30,90,.08)!important}',
    P + '.diagnostico-cie-head{background:' + M + '!important;color:#fff!important;font-size:15px!important;padding:14px 18px!important}',
    P + '.diagnostico-cie-subtitle{display:none!important}',
    P + '.diagnostico-cie-search-grid{gap:12px!important}',
    P + '.diagnostico-cie-search-grid label{font-size:13px!important;color:#8b1e5a!important}',
    P + '.diagnostico-cie-search-grid .form-control{min-height:48px!important;font-size:15px!important;border-radius:14px!important;border:1px solid #e6d3de!important}',
    P + '.diagnostico-cie-search-grid .form-control:not(:disabled):not([readonly]){background:#fff!important}',
    P + '.diagnostico-cie-search-grid .form-control:focus{border-color:#c23b83!important;box-shadow:0 0 0 3px rgba(194,59,131,.16)!important}',
    P + '.diagnostico-cie-search-grid button{min-height:48px!important;border-radius:14px!important}',
    P + '.diagnostico-table-wrap{border:0!important;background:transparent!important;overflow:visible!important}',
    T + '{min-width:0!important;width:100%!important;max-width:100%!important;display:block;box-sizing:border-box}',
    T + ' thead{display:none}',
    T + ' tbody{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;width:100%}',
    T + ' tr{display:grid;align-items:center;gap:10px;padding:6px 12px;border:1px solid #efd9e6;border-radius:12px;background:linear-gradient(180deg,#fff,#fdf8fb)}',
    T + ' td{display:block;width:auto!important;text-align:left;white-space:normal!important;overflow-wrap:anywhere;border:0!important;padding:0!important;font-size:14px!important;min-width:0}',
    T + ' td[colspan]{grid-column:1/-1;text-align:center;color:#9a7b8c;padding:6px 0!important;font-size:13px!important}',
    /* «Sin registros» de la búsqueda: solo cuando de verdad se está buscando */
    P + '#hcDiagnosticoCieGrupo:has(#hcDxCodigoBuscar:placeholder-shown):has(#hcDxNombreBuscar:placeholder-shown) #hcDxResultadosBody tr:has(td[colspan]){display:none}',
    P + '.diagnostico-cie-code{display:inline-block;background:#fbeef5;color:#8b1e5a;border-radius:10px;padding:2px 8px;font-weight:800}',
    RES + ' tr{grid-template-columns:96px 1fr auto}',
    RES + ' .diagnostico-add{min-height:34px;padding:0 18px;border:0;border-radius:12px;background:' + M + ';color:#fff;font-weight:700;font-size:13px}',
    RES + ' .diagnostico-add:disabled{opacity:.45}',
    SEL + ' tr{grid-template-columns:minmax(0,1fr) auto auto 34px;gap:18px}',
    SEL + ' td:nth-child(2),' + SEL + ' td:nth-child(3){text-align:left!important}',
    SEL + ' td:nth-child(2):not([colspan])::before{content:"Principal";font-size:13px;font-weight:700;color:#8b1e5a;margin-right:6px;vertical-align:middle}',
    SEL + ' td:nth-child(3)::before{content:"Tipo";font-size:13px;font-weight:700;color:#8b1e5a;margin-right:6px}',
    SEL + ' td:nth-child(2),' + SEL + ' td:nth-child(3){display:flex;align-items:center;white-space:nowrap!important}',
    SEL + ' td[colspan]{display:block}',
    SEL + ' .diagnostico-radio{width:20px;height:20px;margin:0;accent-color:#8b1e5a}',
    SEL + ' tr:has(.diagnostico-radio:checked){border-color:#c23b83;border-left:5px solid #8b1e5a}',
    SEL + ' .diagnostico-tipo-select{width:140px!important;min-width:0!important;height:34px!important;min-height:34px!important;padding:2px 28px 2px 10px!important;border-radius:10px;font-size:14px}',
    SEL + ' .diagnostico-delete{width:34px;height:34px;min-height:34px;padding:0;border-radius:10px}',
    '@media(max-width:760px){' + P + '.diagnostico-cie-body{padding:12px!important}' +
      RES + ' tr{grid-template-columns:auto 1fr}' + RES + ' td:nth-child(3){grid-column:1/-1}' + RES + ' .diagnostico-add{width:100%;min-height:44px}' +
      SEL + ' tr{grid-template-columns:auto minmax(0,1fr) 34px;gap:6px 10px;padding:8px 10px}' + SEL + ' td:first-child{grid-column:1/-1}' +
      SEL + ' td[colspan]{grid-column:1/-1}' + SEL + ' .diagnostico-tipo-select{width:100%!important;flex:1}}',
    '@media(max-width:360px){' + SEL + ' td:nth-child(3)::before{display:none}}',
  ].join('\n');
  var st = d.createElement('style'); st.id = 'auroDxPremiumCss'; st.textContent = css; d.head.appendChild(st);
  d.documentElement.classList.add('auro-dxp');
})(window, document);
