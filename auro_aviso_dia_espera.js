/* AUROSANAX · Contestar tarde «Consulta abierta de otro día» ya no anula el guardado. 1.0.0 — 31/12/2026
 * Falla que corrige: Anamnesis daba 25 s al envío, contando también el tiempo del aviso; si se contestaba tarde, no se enviaba.
 * Ahora: 1) el tiempo no corre mientras el aviso está abierto; 2) la barrita «Guardando» se oculta mientras espera su respuesta;
 * 3) si el guardado de Anamnesis no se confirma, lo dice claro.
 * No toca el Cloud, la firma, impresos ni recetas. Freno: localStorage auro_sin_espera_aviso = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  if (w.__auroEsperaAviso || !w.fetch || !w.AbortController) return;
  try { if (w.localStorage.getItem('auro_sin_espera_aviso') === '1') return; } catch (e) {}
  w.__auroEsperaAviso = true;

  var ACCIONES = /"accion"\s*:\s*"(guardarAnamnesisAtencion|actualizarTipoDesdeAnamnesis)"/;
  var TOPE_MS = 25000;

  var estilo = d.createElement('style');
  estilo.textContent = 'body:has(#auro1144Aviso) .auro-bp1149::before,body:has(#auro1144Aviso) .auro-bp1149::after{display:none!important}';
  d.head.appendChild(estilo);

  var pedir = w.fetch;
  w.fetch = function (url, op) {
    if (!op || !op.signal || typeof op.body !== 'string' || String(op.method || '').toUpperCase() !== 'POST' || !ACCIONES.test(op.body)) {
      return pedir.apply(this, arguments);
    }
    var corte = new w.AbortController(), contado = 0, antes = Date.now();
    var reloj = w.setInterval(function () {
      var ahora = Date.now();
      if (!d.getElementById('auro1144Aviso')) contado += ahora - antes;
      antes = ahora;
      if (contado >= TOPE_MS) { w.clearInterval(reloj); corte.abort(); }
    }, 500);
    var fin = function () { w.clearInterval(reloj); };
    var envio = pedir.call(this, url, Object.assign({}, op, { signal: corte.signal }));
    envio.then(fin, fin);
    return envio;
  };

  var ultimoAviso = 0;
  w.addEventListener('aurosanax:anamnesis-sincronizacion-pendiente', function () {
    if (Date.now() - ultimoAviso < 8000 || typeof w.iasynNotificar !== 'function') return;
    ultimoAviso = Date.now();
    w.iasynNotificar('Anamnesis: no se confirmó el guardado. Lo escrito sigue en pantalla; pulse guardar otra vez.', 'aviso', 9000);
  });
})(window, document);
