/* AUROSANAX · Receta al celular: horas rápidas. Solo llena el cuadro «Horas». Freno: auro_sin_horas_rapidas. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_horas_rapidas') === '1') return; } catch (e) {}
  if (w.__auroHorasRapidas) return; w.__auroHorasRapidas = true;

  /* tomas al día según la frecuencia; 0 = no se sabe o es «según necesidad»: no se proponen horas */
  function tomas(frec) {
    var f = String(frec || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), m;
    if (/segun|necesidad|\bsos\b|\bprn\b|dolor|fiebre/.test(f)) return 0;
    if ((m = f.match(/cada\s*(\d+)\s*h/))) return +m[1] && +m[1] <= 24 && 24 % +m[1] === 0 ? 24 / +m[1] : 0;
    if ((m = f.match(/\b(\d|una|dos|tres|cuatro)\s*(vez|veces)\s*(al|por)\s*dia/))) return { una: 1, dos: 2, tres: 3, cuatro: 4 }[m[1]] || +m[1];
    if (/dosis\s+unica|noche|acostar|dormir|manana|ayunas|cada dia|diari/.test(f)) return 1;
    return 0;
  }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function serie(min, n) {   /* n horas repartidas en el día, desde «min» minutos */
    var r = [];
    for (var i = 0; i < n; i++) { var x = (min + Math.round(i * 1440 / n)) % 1440; r.push(dos(Math.floor(x / 60)) + ':' + dos(x % 60)); }
    return r.join(', ');
  }
  function ahora() { var f = new Date(); return (Math.ceil((f.getHours() * 60 + f.getMinutes()) / 5) * 5) % 1440; }
  function estilos() {
    if (d.getElementById('rch-css')) return;
    var s = d.createElement('style'); s.id = 'rch-css';
    s.textContent = '.rch{margin-top:8px}.rch[hidden]{display:none}'
      + '.rch button{font:600 13px Inter,system-ui,sans-serif;cursor:pointer;border:0;background:transparent;color:#2b2140;border-radius:9px;min-height:34px;padding:0}'
      + '.rch-todas{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px;background:#f5f1fa;border-radius:12px;padding:8px}'
      + '.rch-cab{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;font:600 13px Inter,system-ui,sans-serif;color:#5d5470;padding:0 2px}'
      + '.rch .rch-cab button{color:#7a3fb5;font-weight:800;padding:0 8px}'
      + '.rch button:hover{background:#e8ddf6}.rch button[aria-pressed=true]{background:#7a3fb5;color:#fff}'
      + '.rch-caja{position:relative}.rch-caja input{padding-right:30px!important;cursor:pointer}'
      + '.rch-flecha{position:absolute;right:2px;top:0;bottom:0;width:28px;border:0;background:transparent;color:#7a3fb5;cursor:pointer;font-size:14px}'
      + '@media print{.rch,.rch-flecha{display:none}}';
    d.head.appendChild(s);
  }

  function marcar(fila, valor) {
    Array.prototype.forEach.call(fila.querySelectorAll('.rch button'), function (b) {
      var v = b.getAttribute('data-v');
      b.setAttribute('aria-pressed', v && v === valor ? 'true' : 'false');
    });
  }

  function poner(fila, inp, valor) {
    inp.value = valor;
    inp.dispatchEvent(new w.Event('input', { bubbles: true }));
    /* si la casilla estaba sin marcar solo porque faltaba la hora, se marca; si el médico la quitó a mano, se respeta */
    var cb = fila.querySelector('input[data-k=incluir]'), chip = fila.querySelector('.rc-chip');
    if (cb && !cb.checked && !fila.__quitada && chip && chip.classList.contains('rc-ok')) {
      cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
    }
    marcar(fila, valor);
  }

  function cerrarLista(z) {
    z.hidden = true;
    if (z.__flecha) { z.__flecha.textContent = '▾'; z.__flecha.setAttribute('aria-expanded', 'false'); }
  }
  function abrirLista(z) {
    Array.prototype.forEach.call(d.querySelectorAll('#rc-fondo .rch'), cerrarLista);
    z.hidden = false;
    if (z.__flecha) { z.__flecha.textContent = '▴'; z.__flecha.setAttribute('aria-expanded', 'true'); }
  }

  /* Calendario de horas: se abre al tocar «Horas» y se cierra al escoger. Con varias tomas se escoge la primera. */
  function calendario(fila, inp, campos, n) {
    var z = d.createElement('div'), lista = d.createElement('div'), cab = d.createElement('div'), t = d.createElement('span'), ya = d.createElement('button');
    z.className = 'rch'; z.setAttribute('role', 'group'); z.setAttribute('aria-label', 'Elegir hora');
    lista.className = 'rch-todas'; cab.className = 'rch-cab';
    t.textContent = n === 1 ? 'Toque la hora' : 'Primera toma';
    ya.type = 'button'; ya.textContent = 'Ahora';
    ya.addEventListener('click', function () { poner(fila, inp, serie(ahora(), n)); cerrarLista(z); });
    cab.appendChild(t); cab.appendChild(ya); lista.appendChild(cab);
    for (var h = 0; h < 24; h++) (function (h) {
      var b = d.createElement('button'); b.type = 'button'; b.textContent = dos(h) + ':00'; b.setAttribute('data-v', serie(h * 60, n));
      b.addEventListener('click', function () { poner(fila, inp, serie(h * 60, n)); cerrarLista(z); });
      lista.appendChild(b);
    })((h + 6) % 24);   /* empieza a las 06:00 */
    z.appendChild(lista);
    var caja = d.createElement('div'), fl = d.createElement('button');
    caja.className = 'rch-caja'; inp.parentNode.insertBefore(caja, inp); caja.appendChild(inp);
    fl.type = 'button'; fl.className = 'rch-flecha'; fl.setAttribute('aria-label', 'Elegir hora'); caja.appendChild(fl);
    inp.placeholder = 'Elegir hora';
    z.__flecha = fl; fl.addEventListener('click', function () { if (z.hidden) abrirLista(z); else cerrarLista(z); });
    /* en teléfono el primer toque abre las horas sin teclado; si toca otra vez, puede escribir */
    var tactil = w.matchMedia && w.matchMedia('(pointer:coarse)').matches;
    if (tactil) inp.setAttribute('inputmode', 'none');
    inp.addEventListener('click', function () {
      if (z.hidden) { if (tactil) inp.setAttribute('inputmode', 'none'); abrirLista(z); }
      else if (tactil && inp.getAttribute('inputmode') === 'none') { inp.removeAttribute('inputmode'); inp.blur(); inp.focus(); }
    });
    campos.parentNode.insertBefore(z, campos.nextSibling);
    cerrarLista(z);
    return z;
  }

  function poblar() {
    var caja = d.getElementById('rc-fondo'); if (!caja) return;
    Array.prototype.forEach.call(caja.querySelectorAll('.rc-med'), function (fila) {
      if (fila.__horas) return;
      var inp = fila.querySelector('input[data-k=horas]'), guard = fila.querySelector('.rc-guard'), campos = fila.querySelector('.rc-campos');
      if (!inp || !guard || !campos) return;
      fila.__horas = true;
      var n = tomas(guard.textContent.replace(/^Guardado:\s*/, ''));
      if (!n) return;
      estilos();
      calendario(fila, inp, campos, n);
      marcar(fila, inp.value);
      inp.addEventListener('input', function () { marcar(fila, inp.value); });
      var cb = fila.querySelector('input[data-k=incluir]');
      if (cb) cb.addEventListener('click', function (e) { if (e.isTrusted) fila.__quitada = !cb.checked; });
    });
  }

  function arrancar() {
    if (!w.MutationObserver) return;
    new w.MutationObserver(function (cambios) {
      cambios.forEach(function (c) {
        Array.prototype.forEach.call(c.addedNodes, function (n) {
          if (n.nodeType !== 1 || n.id !== 'rc-fondo') return;
          new w.MutationObserver(poblar).observe(n, { childList: true }); poblar();
        });
      });
    }).observe(d.body, { childList: true });   /* solo se mira cuando se abre la ventana */
  }
  if (d.body) arrancar(); else d.addEventListener('DOMContentLoaded', arrancar);
})(window, document);
