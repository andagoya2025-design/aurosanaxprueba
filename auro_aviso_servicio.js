/* AUROSANAX (borrador) · Tarjeta del paciente: puntito discreto si el servicio no calza, y edad de menores en años y meses. 1.0.0 — 29/12/2026
 * Solo lee lo que ya está en pantalla (no consulta la base), no cambia datos ni bloquea. «Cambiar» abre la ficha; decide el médico.
 * No toca los textos originales de la tarjeta (los leen los informes).
 * Freno: localStorage auro_sin_aviso_servicio = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_aviso_servicio') === '1') return; } catch (_e) {}
  var $ = function (i) { return d.getElementById(i); };
  var punto, caja, vista, fila;
  var st = d.createElement('style');
  st.textContent = '#auroPunto{display:inline-grid;place-items:center;position:relative;margin-left:7px;width:17px;height:17px;padding:0;border:0;border-radius:50%;background:linear-gradient(135deg,#f3dc9a,#c9a24d);color:#3d1747;box-shadow:0 0 0 2px #fff,0 2px 6px rgba(154,116,35,.45);font-size:11px;font-weight:800;line-height:1;vertical-align:-3px;cursor:pointer}' +
    '#auroPunto::before{content:"!"}#auroPunto::after{content:"";position:absolute;inset:-10px}' +
    '#auroCaja{position:relative;max-width:330px;box-sizing:border-box;margin:11px 0 6px;padding:13px 14px 12px;border:1px solid transparent;border-radius:16px;background:linear-gradient(#fff,#fff) padding-box,linear-gradient(135deg,#e8cf8a,#c9a24d 35%,#d9a6c4 70%,#5b2382) border-box;box-shadow:0 14px 32px -14px rgba(91,35,130,.38),0 2px 8px rgba(165,41,98,.07);color:#2b1030;line-height:1.4;animation:auroEntra .22s ease-out}' +
    '#auroCaja small{display:block;font-size:10px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:#9a7423;margin-bottom:4px}' +
    '#auroCaja p{margin:0;font-size:13px;font-weight:600}' +
    '#auroCaja button{border:1px solid transparent;border-radius:999px;padding:7px 12px;margin:0;white-space:nowrap;font:inherit;font-size:12px;font-weight:750;cursor:pointer;background:none;color:#5b2382}' +
    '#auroCaja .fila{display:flex;align-items:center;gap:4px;margin-top:11px}' +
    '#auroCaja button:hover{border-color:#e4cfe0}#auroCaja button.si{background:linear-gradient(135deg,#a52962,#5b2382);color:#fff;box-shadow:0 5px 14px -5px rgba(91,35,130,.6)}' +
    '@keyframes auroEntra{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){#auroCaja{animation:none}}';
  d.head.appendChild(st);
  function texto(i) { var e = $(i); return e ? e.textContent.trim() : ''; }
  function edad() {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto('hcCardNacimiento')); if (!m) return null;
    var n = new Date(+m[3], +m[2] - 1, +m[1]), h = new Date();
    var meses = (h.getFullYear() - n.getFullYear()) * 12 + h.getMonth() - n.getMonth() - (h.getDate() < n.getDate() ? 1 : 0);
    if (meses < 0) return null;
    return { anios: Math.floor(meses / 12), meses: meses % 12, dias: Math.floor((h - n) / 86400000) };
  }
  function edadTexto(e) {
    var a = e.anios ? e.anios + (e.anios === 1 ? ' año' : ' años') : '';
    var m = e.meses ? e.meses + (e.meses === 1 ? ' mes' : ' meses') : '';
    return (a && m ? a + ' ' + m : a || m) || e.dias + (e.dias === 1 ? ' día' : ' días');
  }
  function idPaciente() { var s = $('hcPacienteSelect'); return s ? s.value : ''; }
  function motivo(e) {
    var serv = texto('hcCardServicio');
    if (!/^(ginecolog|obstetric)/i.test(serv)) return '';
    var sexo = (/Sexo:\s*([^·]+)/.exec(texto('hcCardDetalle')) || [])[1] || '';
    if (/^\s*(masculino|hombre)/i.test(sexo)) return (e && e.anios < 18 ? 'Es un niño' : 'Es un hombre') + ' y su servicio dice «' + serv + '».';
    if (e && e.anios < 12) return 'Es una niña de ' + edadTexto(e) + ' y su servicio dice «' + serv + '».';
    return '';
  }
  function cerrar() { if (caja) { caja.remove(); caja = null; } }
  function abrir(mensaje) {
    cerrar();
    var id = idPaciente();
    caja = d.createElement('div'); caja.id = 'auroCaja'; caja.setAttribute('role', 'dialog');
    var t = d.createElement('small'); t.textContent = 'Sugerencia'; caja.appendChild(t);
    var p = d.createElement('p'); p.textContent = mensaje; caja.appendChild(p);
    fila = d.createElement('div'); fila.className = 'fila'; caja.appendChild(fila);
    if (id && typeof w.editarPacienteModal === 'function') boton('Cambiar', 'si', function () { cerrar(); w.editarPacienteModal(id); });
    if (id) boton('Está bien así', '', function () { try { w.localStorage.setItem('auro_servicio_ok_' + id, texto('hcCardServicio')); } catch (_e) {} cerrar(); pintar(); });
    /* Va dentro de la tarjeta y empuja lo de abajo: no tapa ninguna letra. */
    var detalle = $('hcCardDetalle'); detalle.parentNode.insertBefore(caja, detalle);
  }
  function boton(t, clase, hacer) { var b = d.createElement('button'); b.type = 'button'; b.className = clase; b.textContent = t; b.onclick = hacer; fila.appendChild(b); }
  function pintar() {
    var chip = $('hcCardServicio'), original = $('hcCardEdad'); if (!chip || !original) return;
    var e = edad(), menor = !!(e && e.anios < 18);
    if (!vista) { vista = d.createElement('b'); vista.id = 'auroEdadTarjeta'; }
    if (vista.previousSibling !== original) original.parentNode.insertBefore(vista, original.nextSibling);
    var nuevo = menor ? edadTexto(e) : '';
    if (vista.textContent !== nuevo) vista.textContent = nuevo;
    original.style.display = menor ? 'none' : '';
    vista.style.display = menor ? '' : 'none';
    var mensaje = motivo(e), visto = '';
    try { visto = w.localStorage.getItem('auro_servicio_ok_' + idPaciente()) || ''; } catch (_e) {}
    if (!mensaje || visto === texto('hcCardServicio')) { if (punto && punto.parentNode) punto.remove(); cerrar(); return; }
    if (!punto) {
      punto = d.createElement('button'); punto.type = 'button'; punto.id = 'auroPunto';
      punto.onclick = function (ev) { ev.stopPropagation(); if (caja) cerrar(); else abrir(punto.getAttribute('aria-label')); };
    }
    if (punto.getAttribute('aria-label') !== mensaje) { cerrar(); punto.setAttribute('aria-label', mensaje); }
    if (punto.parentNode !== chip) chip.appendChild(punto);
  }
  function iniciar() {
    var nombre = $('hcCardNombre'); if (!nombre) return;
    var tarjeta = nombre.parentNode;
    while (tarjeta.parentNode && !tarjeta.contains($('hcCardEdad'))) tarjeta = tarjeta.parentNode;
    var espera = 0;
    new MutationObserver(function () { if (!espera) espera = setTimeout(function () { espera = 0; pintar(); }, 60); })
      .observe(tarjeta, { childList: true, subtree: true, characterData: true });
    d.addEventListener('click', function (ev) { if (caja && !caja.contains(ev.target)) cerrar(); });
    pintar();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(window, document);
