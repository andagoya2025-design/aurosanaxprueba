/* AUROSANAX · En celular: tarjetas de ayuda pequeñas (se abren al tocar el título) y tablas de Mastología sin deslizar.
   Solo apariencia: no lee ni guarda datos. Freno: localStorage.auro_sin_tarjetas_celular='1'. Para deshacer: quitar la línea que carga este archivo. */
(function (w, d) {
  'use strict';
  if (w.__auroTarjetasCel) return;
  try { if (w.localStorage.getItem('auro_sin_tarjetas_celular') === '1') return; } catch (e) {}
  w.__auroTarjetasCel = true;

  var chica = '.auro-guia-card:not([data-tipo="warning"]):not(.auro-abierta)';
  var css = '@media(max-width:700px){' +
    chica + ' .auro-guia-body{display:none}' +
    chica + '{width:max-content;max-width:100%;margin-left:auto}' +
    chica + ' .auro-guia-top{padding:7px 8px}' +
    chica + ' .auro-guia-brand{display:none}' +
    chica + ' .auro-guia-title{font-size:13px;margin:0}' +
    chica + ' .auro-guia-title::after{content:" ▾"}' +
    chica + ' .auro-guia-icon{display:none}' +
    '}';

  function etiquetas(cuerpo, nombres) {
    var s = '', base = 'html body #mastologia #' + cuerpo;
    nombres.forEach(function (n, i) {
      s += base + ' td:nth-child(' + (i + 1) + '):not([colspan])::before{content:"' + n + '";display:block;font-size:11px;color:#64748b;text-transform:uppercase}';
    });
    return s;
  }
  css += '@media(max-width:760px){' +
    'html body #mastologia .mas-tabla{min-width:0}#mastologia .mas-tabla thead{display:none}' +
    'html body #mastologia .mas-tabla,html body #mastologia .mas-tabla tbody{display:block;width:100%}' +
    'html body #mastologia .mas-tabla tr{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;border:1px solid #fbcfe8;border-radius:12px;padding:8px;margin-bottom:8px}' +
    'html body #mastologia .mas-tabla td{display:block;min-width:0;border:0;padding:3px 0}' +
    'html body #mastologia .mas-tabla td[colspan]{grid-column:1/-1}' +
    'html body #mastologia .mas-tabla .form-control,html body #mastologia .mas-tabla .form-select{width:100%}' +
    etiquetas('masHallazgosBody', ['#', 'Lado', 'Hora', 'Al pezón (cm)', 'Tamaño (cm)', 'Consistencia', 'Movilidad', 'Dolor', 'Nota']) +
    etiquetas('masEstudiosBody', ['Estudio', 'Fecha', 'Lado', 'BI-RADS', 'Densidad', 'Resultado / nota']) +
    '}';

  var st = d.createElement('style'); st.id = 'auroTarjetasCelCss'; st.textContent = css; d.head.appendChild(st);

  /* Tocar el título abre o achica la tarjeta (arrastrarla no cuenta). */
  var x = 0, y = 0, titulo = null;
  d.addEventListener('pointerdown', function (e) {
    x = e.clientX; y = e.clientY;
    titulo = e.target && e.target.closest ? e.target.closest('.auro-guia-copy') : null;
  }, true);
  d.addEventListener('pointerup', function (e) {
    var t = titulo; titulo = null;
    if (!t || Math.abs(e.clientX - x) > 8 || Math.abs(e.clientY - y) > 8) return;
    t.closest('.auro-guia-card').classList.toggle('auro-abierta');
  }, true);
})(window, document);
