/* AUROSANAX (borrador) · Pediatría: revisa los datos de nacimiento antes de guardar. 1.0.0 — 28/12/2026
 * Solo pregunta si un dato está fuera de lo posible. El médico decide: «Corregir» o «Guardar así».
 * No cambia lo que se envía, ni firma, receta o certificado.
 * Freno: localStorage auro_sin_revisa_nacimiento = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_revisa_nacimiento') === '1') return; } catch (_e) {}
  var REGLAS = [
    ['pedNacSemanas', 'Semanas de gestación', 20, 45],
    ['pedNacPeso', 'Peso al nacer (g)', 300, 7000],
    ['pedNacTalla', 'Talla al nacer (cm)', 20, 65],
    ['pedNacPc', 'Perímetro cefálico (cm)', 18, 45],
    ['pedApgar1', 'Apgar 1 min', 0, 10],
    ['pedApgar5', 'Apgar 5 min', 0, 10]
  ];
  var permitido = false;
  function malos() {
    var r = [];
    REGLAS.forEach(function (x) {
      var e = d.getElementById(x[0]); if (!e) return;
      var v = String(e.value || '').trim().replace(',', '.'); if (!v) return;
      var n = Number(v);
      if (!isFinite(n) || n < x[2] || n > x[3]) r.push({ campo: e, texto: x[1] + ': ' + v + ' (lo posible es de ' + x[2] + ' a ' + x[3] + ')' });
    });
    return r;
  }
  function preguntar(lista, boton) {
    var v = d.createElement('div');
    v.id = 'auroNacAviso'; v.setAttribute('role', 'alertdialog');
    v.style.cssText = 'position:fixed;inset:0;z-index:20000;background:rgba(30,10,40,.55);display:flex;align-items:center;justify-content:center;padding:16px';
    var c = d.createElement('div');
    c.style.cssText = 'background:#fff;border-radius:18px;border-top:4px solid #c9a24d;max-width:440px;width:100%;padding:20px;font-size:16px;color:#2a2033';
    var h = d.createElement('h5'); h.textContent = 'Revise los datos de nacimiento'; h.style.cssText = 'font-weight:800;margin:0 0 10px';
    c.appendChild(h);
    lista.forEach(function (m) { var p = d.createElement('p'); p.textContent = m.texto; p.style.margin = '0 0 8px'; c.appendChild(p); });
    function btn(t, estilo, f) { var b = d.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'display:block;width:100%;min-height:48px;margin-top:10px;border-radius:12px;font-weight:800;' + estilo; b.onclick = f; c.appendChild(b); return b; }
    btn('Corregir', 'border:0;background:linear-gradient(120deg,#a52962,#5b2382);color:#fff', function () { v.remove(); lista[0].campo.focus(); }).setAttribute('data-corregir', '');
    btn('Guardar así', 'border:1px solid #dcc3e6;background:#fff;color:#4b1d6e', function () { v.remove(); permitido = true; boton.click(); permitido = false; }).setAttribute('data-asi', '');
    v.appendChild(c); d.body.appendChild(v);
  }
  d.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('#pedBtnGuardar');
    if (!b || permitido) return;
    var lista; try { lista = malos(); } catch (_e) { return; }
    if (!lista.length) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (!d.getElementById('auroNacAviso')) preguntar(lista, b);
  }, true);
})(window, document);
