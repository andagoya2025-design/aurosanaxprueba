/* AUROSANAX · Plan: Interconsulta, Evaluaciones, Próximo control e Indicaciones (solo borrador). 1.0.0 — 23/12/2026
 * SOLO VISUAL (hoja de estilos): mismas casillas, mismos nombres, mismo guardado.
 * No lee, no guarda, no cambia datos ni pide nada a Google.
 * Freno: localStorage auro_sin_plan_abajo_premium = '1' */
(function (w, d) {
  'use strict';
  if (d.getElementById('auroPlanAbajoCss')) return;
  try { if (localStorage.getItem('auro_sin_plan_abajo_premium') === '1') return; } catch (e) {}
  var P = 'html.auro-plab #historia #hc_plan ', M = 'linear-gradient(135deg,#8b1e5a,#c23b83)';
  var IC = P + '.interconsulta-box', EV = P + '.evaluaciones-box', CT = P + '.hc-plan-row-small', IN = P + '.hc-plan-narrow:has(>#hcIndicacionesPaciente)';
  var H = [P + '.hc-plan-narrow>label:has(+.interconsulta-box)', P + '.hc-plan-narrow>label:has(+.evaluaciones-box)', IN + '>label'].join(',');
  var B = [IC, EV, IN + '>textarea'].join(',');
  var css = [
    H + '{display:flex!important;align-items:center;gap:8px;margin:0!important;padding:10px 16px!important;background:' + M + '!important;color:#fff!important;border:0!important;border-radius:16px 16px 0 0!important;font-size:15px!important}',
    P + '.hc-plan-narrow>label:has(+.interconsulta-box) i,' + P + '.hc-plan-narrow>label:has(+.evaluaciones-box) i{color:#fff!important}',
    P + '.hc-plan-narrow>label::before{display:none!important}',
    IC + ',' + EV + '{border:1px solid #efd9e6!important;border-top:0!important;border-radius:0 0 16px 16px!important;background:linear-gradient(180deg,#fff,#fdf8fb)!important;box-shadow:0 10px 26px rgba(139,30,90,.08)!important;padding:14px 16px!important;margin:0!important}',
    IC + ' .row{--bs-gutter-x:12px;margin-top:0!important}',
    IC + ' .row>*,' + CT + '>*{margin-top:8px!important}',
    IC + ' .form-label,' + CT + ' .form-label{color:#8b1e5a!important;font-size:13px!important;margin-bottom:3px!important}',
    IC + ' .form-control,' + IC + ' .form-select,' + CT + ' .form-control,' + CT + ' .form-select,' + IN + '>textarea{border:1px solid #e6d3de!important;border-radius:12px!important;font-size:14px!important}',
    IC + ' input,' + IC + ' select,' + CT + ' .form-control,' + CT + ' .form-select{min-height:40px!important;height:40px!important}',
    IC + ' textarea{min-height:60px!important;height:60px;resize:vertical}',
    P + '.form-control:focus,' + P + '.form-select:focus{border-color:#c23b83!important;box-shadow:0 0 0 3px rgba(194,59,131,.16)!important}',
    EV + ' .evaluacion-subtitle{color:#8b1e5a!important;font-size:13px!important;font-weight:800;margin-bottom:8px!important}',
    EV + ' .evaluaciones-grid{gap:8px!important}',
    EV + ' .evaluaciones-check{display:flex!important;align-items:center;gap:10px;margin:0!important;padding:8px 12px!important;min-height:40px;border:1px solid #efd9e6!important;border-radius:12px!important;background:#fff!important;font-size:13.5px!important;cursor:pointer}',
    EV + ' .evaluaciones-check input{width:19px;height:19px;flex:0 0 auto;margin:0;accent-color:#8b1e5a}',
    EV + ' .evaluaciones-check:has(input:checked){border-color:#c23b83!important;background:#fbeef5!important;font-weight:700;color:#8b1e5a}',
    CT + '{margin:0!important;padding:10px 4px 14px!important;border:1px solid #efd9e6!important;border-radius:16px!important;background:#fff!important;box-shadow:0 10px 26px rgba(139,30,90,.08)!important;width:100%!important;max-width:100%!important;--bs-gutter-y:8px}',
    IN + '>textarea{border-top:0!important;border-radius:0 0 16px 16px!important;min-height:96px;box-shadow:0 10px 26px rgba(139,30,90,.08)!important}'
  ].join('\n');
  var st = d.createElement('style'); st.id = 'auroPlanAbajoCss'; st.textContent = css; d.head.appendChild(st);
  d.documentElement.classList.add('auro-plab');
})(window, document);
