/* AUROSANAX (borrador) · La edad de los menores en años y meses, y el dibujo del aviso de identidad. 1.0.1 — 28/12/2026
 * Solo cambia lo que se VE: Datos generales, Vista integral y Pediatría. El valor guardado, la receta,
 * la firma y los informes no cambian. Freno: localStorage auro_sin_edad_clara = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_edad_clara') === '1') return; } catch (_e) {}
  function partes(a, m, dia) {
    var n = new Date(a, m - 1, dia), h = new Date();
    if (n.getFullYear() !== a || n > h) return null;
    var meses = (h.getFullYear() - a) * 12 + h.getMonth() - (m - 1) - (h.getDate() < dia ? 1 : 0);
    var anios = Math.floor(meses / 12), r = meses % 12, pl = function (x, u, v) { return x + ' ' + (x === 1 ? u : v); };
    var dias = Math.floor((h - n) / 86400000);
    var t = anios ? pl(anios, 'año', 'años') + (r ? ' ' + pl(r, 'mes', 'meses') : '') : (meses ? pl(meses, 'mes', 'meses') : pl(dias, 'día', 'días'));
    return { anios: anios, texto: anios >= 18 ? pl(anios, 'año', 'años') : t };
  }
  function deCampo() { var e = d.getElementById('hcNacimiento'), x = e && /^(\d{4})-(\d\d)-(\d\d)/.exec(e.value || ''); return x ? partes(+x[1], +x[2], +x[3]) : null; }
  function poner(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  /* En computadora la casilla de edad es angosta: para un menor se ensancha y «Paciente» cede el espacio (siguen sumando la misma fila). */
  function ancho(o, menor) {
    var c = o.parentNode, p = d.getElementById('hcPacienteSelect'), cp = p && p.parentNode; if (!cp) return;
    c.classList.toggle('col-md-1', !menor); c.classList.toggle('col-md-3', menor);
    cp.classList.toggle('col-md-5', !menor); cp.classList.toggle('col-md-3', menor);
  }
  function datosGenerales(e) {
    var o = d.getElementById('hcEdad'); if (!o) return;
    ancho(o, !!(e && e.anios < 18));
    var v = d.getElementById('auroEdadVista');
    if (e && e.anios < 18) {
      if (!v) { v = d.createElement('input'); v.id = 'auroEdadVista'; v.className = 'form-control'; v.readOnly = true; v.tabIndex = -1; v.style.paddingLeft = v.style.paddingRight = '5px'; v.style.letterSpacing = '-.2px'; o.parentNode.appendChild(v); }
      if (v.value !== e.texto) { v.value = e.texto; v.title = e.texto; }
      o.classList.add('d-none');
    } else { o.classList.remove('d-none'); if (v) v.remove(); }
  }
  function pediatria(e) {
    var p = d.getElementById('hc_pediatria'); if (!p || !e) return;
    p.querySelectorAll('span').forEach(function (s) { if (!s.children.length && /^Edad:\s*\d+$/.test(s.textContent.trim())) poner(s, 'Edad: ' + e.texto); });
  }
  function vistaIntegral() {
    d.querySelectorAll('.avi-data > span').forEach(function (s) {
      if (s.textContent.trim() !== 'Fecha de nacimiento') return;
      var caja = s.parentNode.parentNode, f = s.parentNode.querySelector('b'), x = f && /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(f.textContent.trim());
      var e = x && partes(+x[3], +x[2], +x[1]); if (!e) return;
      caja.querySelectorAll('.avi-data > span').forEach(function (o) { if (o.textContent.trim() === 'Edad') poner(o.parentNode.querySelector('b'), e.texto); });
    });
  }
  function dibujo() {
    d.querySelectorAll('.aup-i').forEach(function (i) { if (i.textContent === '\uD83E\uDEAA') i.innerHTML = '<i class="bi bi-person-vcard"></i>'; });
  }
  setInterval(function () { if (d.hidden) return; try { var e = deCampo(); datosGenerales(e); pediatria(e); vistaIntegral(); dibujo(); } catch (_e) {} }, 700);
})(window, document);
