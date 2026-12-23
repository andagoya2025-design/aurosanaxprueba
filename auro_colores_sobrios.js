/* AUROSANAX · Colores sobrios (borrador). 1.0.0. Adaptado de IASYN 2 colores_premium.js
 * SOLO COLOR (hoja de estilos). Usa el color de la clínica. Lo que falta se sigue viendo, en ámbar suave.
 * No cambia datos, avisos ni botones. Las alertas de alergia siguen en rojo.
 * Freno: localStorage auro_sin_colores_sobrios = '1'. Para deshacer: quitar su línea en borrador-erp.html. */
(function (w, d) {
  'use strict';
  if (d.getElementById('auroColoresCss')) return;
  try { if (localStorage.getItem('auro_sin_colores_sobrios') === '1') return; } catch (e) {}
  var R = 'html.auro-col body ', C = 'var(--primary,#8b1e5a)', INK = '#1f2937', L = '#e7e3e8';
  var H = 'html.auro-col #historia ', PL = H + '#hc_plan ', DX = H + '#hc_diagnostico ';
  var solido = 'background:' + C + '!important;border-color:' + C + '!important;color:#fff!important;box-shadow:none!important';
  var suave = 'background:#fff!important;background:color-mix(in srgb,' + C + ' 6%,#fff)!important';
  var heads = [DX + '.diagnostico-cie-head', PL + '.hc-plan-narrow>label.form-label:has(+.interconsulta-box)', PL + '.hc-plan-narrow>label.form-label:has(+.evaluaciones-box)', PL + '.hc-plan-narrow:has(>#hcIndicacionesPaciente)>label.form-label'];
  var T = R + '#hcMedicamentosTableBody ';
  var css = [
    /* encabezados: fondo claro, letra oscura, color solo en el borde */
    heads.join(',') + '{' + suave + ';color:' + INK + '!important;border-left:4px solid ' + C + '!important;border-bottom:1px solid ' + L + '!important}',
    heads.map(function (s) { return s + ' i'; }).join(',') + '{color:' + C + '!important}',
    /* botones: un solo tono, sin brillo */
    PL + '.btn-primary,' + PL + '.receta-medicamentos-box button.btn.btn-primary,' + PL + '.ordenes-medicas-box button.btn.btn-primary,' + DX + '.diagnostico-cie-search-grid button,' + DX + '#hcDxResultadosBody .diagnostico-add{' + solido + '}',
    R + '#apr-avance .an-pill:not(.rojo):not(.ok),' + R + '#an-fondo .an-bts button.an-prim{' + solido + '}',
    R + '#an-fondo .an-bts button:not(.an-prim){background:#f4f2f5!important;color:' + INK + '!important}',
    R + '#an-fondo .an-cab{background:#2b2330!important;border-bottom:3px solid ' + C + '}',
    /* lo que falta: ámbar suave, se ve sin gritar */
    T + 'tr.apr-falta{background:transparent!important}',
    T + 'tr.apr-falta>td:first-child{box-shadow:inset 3px 0 0 #c7922b!important}',
    T + 'td.apr-celfalta{background:#fdf5e3!important;box-shadow:inset 0 -2px 0 #c7922b!important}',
    T + 'td.apr-celfalta .apr-raro,' + T + 'td.apr-celfalta .apr-raro *{color:#6f4e12!important;font-weight:700!important}',
    T + 'td.apr-celfalta .apr-tag{background:#f6e3b4!important;color:#5c3f0a!important;border-color:#e3c577!important}',
    R + '#apr-avance:not(.apr-av-ok){background:#fff!important;border:1px solid ' + L + '!important;border-left:4px solid #c7922b!important;color:#4b5563!important}',
    R + '#apr-avance:not(.apr-av-ok) .apr-av-t b{color:' + INK + '!important}',
    R + '#apr-avance .apr-av-b{height:5px!important}',
    R + '#apr-avance:not(.apr-av-ok) .apr-av-b i{background:#c7922b!important}'
  ].join('\n');
  var st = d.createElement('style'); st.id = 'auroColoresCss'; st.textContent = css; d.head.appendChild(st);
  d.documentElement.classList.add('auro-col');
})(window, document);
