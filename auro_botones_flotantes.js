/* AUROSANAX (borrador) · Mostrar u ocultar el robot de ayuda y las flechas subir/bajar. 1.0.0 — 28/12/2026
 * Se guarda en cada equipo; por defecto todo se ve como siempre. No toca Aura (la doctorita) ni datos.
 * Freno: localStorage auro_sin_botones_flotantes = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  function leer(k) { try { return w.localStorage.getItem(k) === '1'; } catch (_e) { return false; } }
  if (leer('auro_sin_botones_flotantes')) return;
  var OPC = [
    ['auro_oculto_robot', 'auro-sin-robot', 'Robot de ayuda', 'El asistente que explica cada pantalla.'],
    ['auro_oculto_flechas', 'auro-sin-flechas', 'Flechas ↑ ↓', 'Los botones para subir y bajar la página.']
  ];
  var st = d.createElement('style');
  st.textContent = 'body.auro-sin-robot .auro-guia-launcher,body.auro-sin-robot .auro-guia-card{display:none!important}' +
    'body.auro-sin-flechas .auro-clinical-float-scroll{display:none!important}';
  d.head.appendChild(st);
  function aplicar() { OPC.forEach(function (o) { d.body.classList.toggle(o[1], leer(o[0])); }); }
  function tarjeta() {
    var s = d.querySelector('section#centro'); if (!s || d.getElementById('auroBotonesCfg')) return;
    var c = d.createElement('div'); c.id = 'auroBotonesCfg';
    c.style.cssText = 'background:#fff;border:1px solid #ecdfe8;border-top:4px solid #c9a24d;border-radius:18px;padding:18px;margin-top:18px';
    var h = d.createElement('h5'); h.textContent = 'Botones flotantes'; h.style.fontWeight = '800'; c.appendChild(h);
    var p = d.createElement('p'); p.textContent = 'Se guarda solo en este equipo (computadora o celular).'; p.style.cssText = 'color:#6b7280;font-size:14px'; c.appendChild(p);
    OPC.forEach(function (o) {
      var l = d.createElement('label'); l.style.cssText = 'display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 0;border-top:1px solid #f1e4ec';
      var t = d.createElement('span'); var b = d.createElement('b'); b.textContent = o[2]; var m = d.createElement('small'); m.textContent = o[3]; m.style.cssText = 'display:block;color:#6b7280'; t.appendChild(b); t.appendChild(m);
      var sel = d.createElement('select'); sel.className = 'form-select'; sel.style.width = '160px'; sel.setAttribute('data-clave', o[0]);
      [['0', 'Mostrar'], ['1', 'Ocultar']].forEach(function (v) { var op = d.createElement('option'); op.value = v[0]; op.textContent = v[1]; sel.appendChild(op); });
      sel.value = leer(o[0]) ? '1' : '0';
      sel.onchange = function () { try { w.localStorage.setItem(o[0], sel.value); } catch (_e) {} aplicar(); };
      l.appendChild(t); l.appendChild(sel); c.appendChild(l);
    });
    s.appendChild(c);
  }
  function ir() { aplicar(); tarjeta(); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', ir); else ir();
  w.addEventListener('storage', aplicar);
})(window, document);
