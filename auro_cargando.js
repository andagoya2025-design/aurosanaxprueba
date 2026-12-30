/* AUROSANAX · Aviso suave «Cargando sus datos…» cuando una lectura tarda más de 1,5 s.
   Solo mira lecturas y devuelve la misma respuesta; guardar y firmar no se tocan.
   Freno: localStorage.auro_sin_aviso_cargando='1'. Para deshacer: quitar la línea que carga este archivo. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_aviso_cargando') === '1') return; } catch (e) {}
  var original = w.fetch;
  if (!original || w.__auroCargando) return;
  w.__auroCargando = true;
  var enCamino = 0, espera = 0, tope = 0, caja = null;
  function quitar() { clearTimeout(espera); clearTimeout(tope); espera = 0; if (caja) { caja.remove(); caja = null; } }
  function mostrar() {
    if (!enCamino || caja || !d.body) return;
    if (!d.getElementById('auroCgEstilo')) {
      var st = d.createElement('style'); st.id = 'auroCgEstilo';
      st.textContent = '@keyframes auroCgGiro{to{transform:rotate(360deg)}}#auroCgCaja{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99997;display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #ead9e3;border-radius:999px;padding:10px 18px;font:600 14px Inter,system-ui,sans-serif;color:#7a174f;box-shadow:0 10px 30px rgba(15,23,42,.14);white-space:nowrap;pointer-events:none}#auroCgCaja i{width:16px;height:16px;border-radius:50%;border:2px solid #ead9e3;border-top-color:#c23b83;animation:auroCgGiro .8s linear infinite}@media(max-width:700px){#auroCgCaja{bottom:auto;top:calc(26px + env(safe-area-inset-top,0px))}}@media(prefers-reduced-motion:reduce){#auroCgCaja i{animation:none}}';
      d.head.appendChild(st);
    }
    caja = d.createElement('div'); caja.id = 'auroCgCaja'; caja.setAttribute('role', 'status');
    caja.appendChild(d.createElement('i')); caja.appendChild(d.createTextNode('Cargando sus datos…'));
    d.body.appendChild(caja);
    tope = setTimeout(quitar, 30000); /* nunca queda pegado */
  }
  function fin() { if (--enCamino <= 0) { enCamino = 0; quitar(); } }
  w.fetch = function (recurso, opciones) {
    var p = original.apply(this, arguments);
    try {
      var url = String((recurso && recurso.url) || recurso || ''), metodo = String((opciones && opciones.method) || (recurso && recurso.method) || 'GET').toUpperCase();
      var lectura = metodo === 'GET' || String((opciones && opciones.body) || '').indexOf('iasynLoteLecturas') > -1; /* el paquete de lecturas viaja como envío */
      if (lectura && url.indexOf('https://script.google.com/') === 0) {
        enCamino++; if (!espera && !caja) espera = setTimeout(mostrar, 1500);
        p.then(fin, fin);
      }
    } catch (e) {}
    return p;
  };
})(window, document);
