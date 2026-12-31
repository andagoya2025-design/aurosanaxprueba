/* AUROSANAX · Historia clínica: cuatro arreglos de pantalla. 1.0.0 — 31/12/2026
 * 1) Si la lista de historias no se puede volver a leer (sin internet), se conserva la que ya estaba y se reintenta.
 * 2) «Agua diaria» y «Comidas al día» ya no se borran al salir del casillero.
 * 3) En el teléfono, las dosis 2a, 3a y 4a muestran el nombre de la vacuna.
 * 4) En el teléfono, «Sección 12» se llama «Antecedentes familiares».
 * No toca el Cloud, la firma, impresos ni recetas. Freno: localStorage auro_sin_arreglos_historia = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  if (w.__auroHistoriaArreglos) return;
  try { if (w.localStorage.getItem('auro_sin_arreglos_historia') === '1') return; } catch (e) {}
  w.__auroHistoriaArreglos = true;

  /* 1) Lista de historias */
  var reintento = 0, espera = null, ESPERAS = [3000, 10000, 30000];
  function avisar(texto, tipo) {
    try { if (typeof w.auroHistoriaMostrarEstado === 'function') w.auroHistoriaMostrarEstado(texto, tipo || ''); } catch (e) {}
  }
  if (typeof w.cargarHistoriasClinicasDesdeSheets === 'function') {
    w.cargarHistoriasClinicasDesdeSheets = async function () {
      if (espera) { w.clearTimeout(espera); espera = null; }
      try {
        var res = await w.fetch(API_URL + '?accion=listarHistoriasClinicas');
        var data = await res.json();
        historiasClinicas = Array.isArray(data) ? data : [];
        if (reintento) avisar('Lista de historias actualizada.', 'ok');
        reintento = 0;
      } catch (error) {
        console.warn('No se pudieron cargar historias clínicas; se conserva la lista anterior.', error);
        if (reintento < ESPERAS.length) {
          espera = w.setTimeout(function () { espera = null; w.cargarHistoriasClinicasDesdeSheets(); }, ESPERAS[reintento++]);
        } else {
          reintento = 0;
          avisar('No se pudo actualizar la lista de historias. Revise el internet y recargue la página.', 'error');
        }
      }
      try { actualizarDashboard(); } catch (e) {}
    };
  }

  /* 2) Agua diaria y comidas al día: el casillero numérico no admitía la unidad y quedaba vacío */
  ['hcAlimentacionAguaDiaria', 'hcAlimentacionComidasDia'].forEach(function (id) {
    var c = d.getElementById(id);
    if (c && c.type === 'number') { c.type = 'text'; c.setAttribute('inputmode', 'decimal'); }
  });

  /* 3 y 4) Títulos en el teléfono */
  function titulos() {
    var panel = d.getElementById('hc_antecedentes');
    if (!panel) return;
    var vacuna = '';
    panel.querySelectorAll('.vacunas-table tbody tr').forEach(function (fila) {
      var bio = fila.querySelector('td.vacuna-biologico');
      if (bio) vacuna = String(bio.textContent || '').replace(/\s+/g, ' ').trim();
      var dosis = fila.querySelector('td.vacuna-dosis');
      var titulo = fila.querySelector('.auro-vacuna-mobile-toggle-title');
      if (!titulo || !dosis || !vacuna) return;
      var x = String(dosis.textContent || '').trim();
      var nuevo = vacuna + ' · ' + (/^\d+a$/i.test(x) ? x + ' dosis' : x);
      if (titulo.textContent !== nuevo) titulo.textContent = nuevo;
    });
    var fam = d.getElementById('hcAntecedentesFamiliares');
    var col = fam && fam.closest('.auro-ant-mobile-section');
    if (!col) return;
    var boton = col.querySelector('.auro-ant-mobile-toggle');
    if (!boton) return;
    var recorre = d.createTreeWalker(boton, NodeFilter.SHOW_TEXT), n;
    while ((n = recorre.nextNode())) {
      if (/Sección \d+/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/Sección \d+/, 'Antecedentes familiares');
    }
  }
  var panel = d.getElementById('hc_antecedentes'), pendiente = false;
  if (panel && w.MutationObserver) {
    new MutationObserver(function () {
      if (pendiente) return;
      pendiente = true;
      w.setTimeout(function () { pendiente = false; titulos(); }, 60);
    }).observe(panel, { childList: true, subtree: true });
    titulos();
  }
})(window, document);
