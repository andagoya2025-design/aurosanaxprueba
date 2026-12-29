/* AUROSANAX (borrador) · Historia clínica ordenada: sin paciente solo se ve el buscador; en computadora, pestañas en dos filas parejas y datos en rejilla pareja. 1.0.0 — 29/12/2026
 * Solo acomoda la pantalla: no mueve ni cambia campos, datos, guardado, firma ni receta. No consulta la base.
 * Freno: localStorage auro_sin_historia_limpia = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_historia_limpia') === '1') return; } catch (_e) {}
  var $ = function (i) { return d.getElementById(i); };
  var REC = 'auro_historia_recientes';
  var GRUPOS = []; /* 29/12: el dueño pidió todos los botones a la vista, sin agrupar. */
  var sec, bienvenida, campo, lista, rec, menu, verTodo = false, ultimo = '';
  var css = d.createElement('style');
  css.textContent = [
    '#auroBienvenida{display:none;text-align:center;border:1px solid #efe3ec;border-top:3px solid #c9a24d;border-radius:20px;background:#fff;box-shadow:0 12px 30px -20px rgba(91,35,130,.35);padding:30px 18px}',
    '#auroBienvenida h4{font-weight:800;color:#2b1030;margin:0 0 6px;font-size:21px}#auroBienvenida p{color:#7d6a80;font-size:13px;margin:0 0 18px}',
    '#auroBienvenida .caja{max-width:560px;margin:0 auto}#auroBienvenida .caja input{width:100%;height:46px;border:1.5px solid #d9c2d3;border-radius:999px;padding:0 20px;font-size:16px;outline:0}#auroBienvenida .caja input:focus{border-color:#a52962}',
    '#auroBienvenida .res{display:grid;gap:6px;margin-top:8px;text-align:left}#auroBienvenida .rec{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}',
    '#auroBienvenida .caja button{min-height:42px;border:1px solid #efdbe7;background:#fbf4f8;color:#5b2382;border-radius:999px;font-size:13px;font-weight:700;padding:8px 14px}#auroBienvenida .caja .todo{margin-top:16px;border:0;background:none;color:#9a879d;font-weight:600;text-decoration:underline}',
    '@media(max-width:600px){#auroBienvenida .rec{grid-template-columns:1fr}}',
    '#historia.auro-sin-pac .cardx>*:not(.section-head):not(#auroBienvenida){display:none!important}#historia.auro-sin-pac #auroBienvenida{display:block}',
    '#historia.auro-sin-pac .section-head #auroBtnInformeAtencion,#historia.auro-sin-pac .section-head #auroBtnInformeHistorico{display:none!important}',
    '#historia .auro-grupo,#historia .auro-titulo-contacto{display:none}',
    '@media(min-width:981px){',
    '#historia .clinical-tabs{display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px!important;border:1px solid #efe3ec;border-radius:18px;padding:10px;background:#fff}',
    '#historia .clinical-tabs button{width:100%;min-width:0;height:46px;margin:0;padding:0 2px;white-space:nowrap;border-color:transparent;border-radius:13px;background:#f7eef7;font-size:13px}#historia .clinical-tabs button.active{background:linear-gradient(135deg,var(--primary),var(--primary-2))}',
    '@media(min-width:981px) and (max-width:1200px){#historia .clinical-tabs button{font-size:9.6px;letter-spacing:-.2px;white-space:normal;line-height:1.15;padding:0}#historia .clinical-tabs{gap:4px!important;padding:6px}}',
    '#hc_datos{padding:14px 16px 18px}',
    /* 29/12: Datos generales compacto. Solo aspecto: mismas casillas, mismo orden. */
    '#historia #hc_datos{padding:12px 16px 14px!important}#historia #hc_datos>.row{gap:8px 12px!important;margin-top:8px!important}#historia #hc_datos .form-label{font-size:13px!important;font-weight:600!important;color:#8b1e5a;margin:0 0 2px!important}',
    '#historia #hc_datos .form-control,#historia #hc_datos .form-select{height:38px!important;min-height:38px!important;padding-top:4px!important;padding-bottom:4px!important;font-size:14px!important;border-radius:10px!important;background-color:#fbf7fa;border-color:#eee0e8}',
    '#historia #hc_datos .form-control.auro-alergia{background:#fff1f1;border-color:#f1b9b9;color:#a11b1b;font-weight:700}@media(max-width:767px){#historia #hc_datos select#hcPacienteSelect{font-size:16px!important}}',
    '#hc_datos>.row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:14px 0 0}',
    '#hc_datos>.row>*{width:auto!important;max-width:none!important;padding:0!important;margin:0!important;order:90;grid-column:1/-1}',
    '#hc_datos>.row>[data-auro-o]{grid-column:span var(--auro-s,1);order:var(--auro-o)}',
    '#historia .auro-titulo-contacto{display:block;order:20!important;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#9a7423;border-bottom:1px solid #f3e9d2;padding:6px 0 8px!important}',
    '#historia .clinical-summary{grid-template-columns:repeat(2,1fr)}#historia .clinical-summary .auro-repetido{display:none}',
    '}',
    '#auroMenuGrupo{position:fixed;z-index:1090;min-width:210px;background:#fff;border:1px solid #eadcc0;border-top:3px solid #c9a24d;border-radius:14px;box-shadow:0 14px 32px -12px rgba(91,35,130,.35);padding:6px}',
    '#auroMenuGrupo button{display:block;width:100%;text-align:left;border:0;background:none;border-radius:10px;padding:10px 14px;font-weight:700;font-size:13px;color:#5b2382}#auroMenuGrupo button:hover,#auroMenuGrupo button.on{background:#fbf0f6}'
  ].join('');
  d.head.appendChild(css);
  function nuevo(t, texto, clase) { var e = d.createElement(t); if (texto) e.textContent = texto; if (clase) e.className = clase; if (t === 'button') e.type = 'button'; return e; }
  function leerRec() { try { return JSON.parse(w.localStorage.getItem(REC)) || []; } catch (_e) { return []; } }
  function opciones() { var s = $('hcPacienteSelect'); return s ? [].filter.call(s.options, function (o) { return o.value; }) : []; }
  function elegir(id) {
    var s = $('hcPacienteSelect'); if (!s) return;
    s.value = id; s.dispatchEvent(new Event('change', { bubbles: true }));
    campo.value = ''; lista.textContent = ''; revisar();
  }
  function botonPaciente(o) { var b = nuevo('button', o.textContent.trim()); b.onclick = function () { elegir(o.value); }; return b; }
  function buscar() {
    lista.textContent = '';
    var q = campo.value.trim().toLocaleLowerCase('es'); if (q.length < 2) return;
    var hallados = opciones().filter(function (o) { return o.textContent.toLocaleLowerCase('es').indexOf(q) >= 0; });
    hallados.slice(0, 6).forEach(function (o) { lista.appendChild(botonPaciente(o)); });
    if (!hallados.length) lista.appendChild(nuevo('p', opciones().length ? 'No se encontró. Regístrelo en Pacientes.' : 'La lista de pacientes todavía está cargando…'));
  }
  function recientes() {
    var ids = leerRec(), ops = opciones(), firma = ids.join() + '|' + ops.length;
    if (rec.getAttribute('data-firma') === firma) return;
    rec.setAttribute('data-firma', firma); rec.textContent = '';
    ids.forEach(function (id) { ops.some(function (o) { if (o.value === id) { rec.appendChild(botonPaciente(o)); return true; } return false; }); });
  }
  function cerrarMenu() { if (menu) { menu.remove(); menu = null; } }
  function abrirMenu(boton, hijos) {
    cerrarMenu();
    menu = nuevo('div'); menu.id = 'auroMenuGrupo';
    hijos.forEach(function (h) {
      var b = nuevo('button', h.textContent.trim(), h.classList.contains('active') ? 'on' : '');
      b.onclick = function () { cerrarMenu(); h.click(); setTimeout(pestanas, 30); };
      menu.appendChild(b);
    });
    d.body.appendChild(menu);
    var r = boton.getBoundingClientRect(), m = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.left, d.documentElement.clientWidth - m.width - 8)) + 'px';
    /* Si abajo no cabe, se abre hacia arriba. */
    menu.style.top = (r.bottom + 6 + m.height > w.innerHeight - 8 ? Math.max(8, r.top - m.height - 6) : r.bottom + 6) + 'px';
  }
  function pestanas() {
    var barra = sec.querySelector('.clinical-tabs'); if (!barra) return;
    var todas = [].filter.call(barra.children, function (b) { return b.tagName === 'BUTTON' && !b.classList.contains('auro-grupo'); });
    GRUPOS.forEach(function (g, i) {
      var hijos = todas.filter(function (b) { return g[1].test(b.textContent.trim()); });
      var boton = barra.querySelector('[data-auro-grupo="' + i + '"]');
      if (!boton) {
        boton = nuevo('button', '', 'auro-grupo'); boton.setAttribute('data-auro-grupo', i);
        boton.onclick = function (ev) { ev.stopPropagation(); if (menu) cerrarMenu(); else abrirMenu(boton, boton.auroHijos); };
        barra.appendChild(boton);
      }
      hijos.forEach(function (h) { if (!h.classList.contains('auro-agrupada')) h.classList.add('auro-agrupada'); });
      /* Los módulos apagados en Configuración no aparecen en el menú. */
      boton.auroHijos = hijos.filter(function (h) { return h.style.display !== 'none' && !h.hidden && !h.classList.contains('d-none'); });
      var activa = boton.auroHijos.filter(function (h) { return h.classList.contains('active'); })[0];
      var texto = (activa ? activa.textContent.trim() : g[0]) + ' ▾';
      if (boton.textContent !== texto) boton.textContent = texto;
      boton.classList.toggle('active', !!activa);
      if (!boton.auroHijos.length) boton.style.setProperty('display', 'none', 'important'); else boton.style.removeProperty('display');
    });
  }
  function datos() {
    var fila = d.querySelector('#hc_datos > .row'); if (!fila) return;
    [['hcPacienteSelect', 1, 2], ['hcCedula', 2], ['hcNacimiento', 3], ['hcEdad', 4], ['hcSexo', 5], ['hcEstadoCivil', 6], ['hcOcupacion', 7],
     ['hcSeguro', 8], ['hcTipoSangre', 9], ['hcAlergiasPaciente', 10, 2], ['hcTelefono', 21], ['hcCorreo', 22], ['hcDireccion', 23, 2],
     ['hcContactoEmergencia', 24, 2], ['hcTelefonoEmergencia', 25, 2]].forEach(function (c) {
      var e = $(c[0]); if (!e) return;
      while (e && e.parentNode !== fila) e = e.parentNode;
      if (!e || e.hasAttribute('data-auro-o')) return;
      e.setAttribute('data-auro-o', c[1]); e.style.setProperty('--auro-o', c[1]); e.style.setProperty('--auro-s', c[2] || 1);
    });
    if (!fila.querySelector('.auro-titulo-contacto')) fila.appendChild(nuevo('div', 'Contacto y emergencia', 'auro-titulo-contacto'));
    ['hcPacienteResumen', 'hcImcResumen'].forEach(function (i) { var e = $(i); if (e) e.parentNode.classList.add('auro-repetido'); });
  }
  function revisar() {
    var s = $('hcPacienteSelect'), nombre = $('hcCardNombre'); if (!s) return;
    var vacio = !s.value && (!nombre || nombre.textContent.trim() === 'Seleccione un paciente');
    if (s.value && s.value !== ultimo) {
      try { w.localStorage.setItem(REC, JSON.stringify([s.value].concat(leerRec().filter(function (x) { return x !== s.value; })).slice(0, 3))); } catch (_e) {}
    }
    ultimo = s.value;
    sec.classList.toggle('auro-sin-pac', vacio && !verTodo);
    if (vacio) recientes();
    pestanas(); datos();
  }
  function iniciar() {
    sec = $('historia'); var tarjeta = $('hcPatientCard'); if (!sec || !tarjeta) return;
    bienvenida = nuevo('div'); bienvenida.id = 'auroBienvenida';
    bienvenida.appendChild(nuevo('h4', 'Elija un paciente'));
    bienvenida.appendChild(nuevo('p', 'Escriba su nombre para abrir la historia clínica'));
    var caja = nuevo('div', '', 'caja');
    campo = nuevo('input'); campo.type = 'search'; campo.placeholder = 'Buscar paciente…'; campo.setAttribute('aria-label', 'Buscar paciente'); campo.autocomplete = 'off'; campo.oninput = buscar;
    lista = nuevo('div', '', 'res'); rec = nuevo('div', '', 'rec');
    var todo = nuevo('button', 'Mostrar toda la pantalla', 'todo'); todo.onclick = function () { verTodo = true; revisar(); };
    [campo, lista, rec, todo].forEach(function (e) { caja.appendChild(e); });
    bienvenida.appendChild(caja);
    tarjeta.parentNode.insertBefore(bienvenida, tarjeta);
    sec.addEventListener('click', function () { setTimeout(revisar, 40); });
    d.addEventListener('change', function (e) { if (e.target && e.target.id === 'hcPacienteSelect') setTimeout(revisar, 40); });
    d.addEventListener('click', function (e) { if (menu && !menu.contains(e.target)) cerrarMenu(); });
    w.addEventListener('scroll', cerrarMenu, true); w.addEventListener('resize', cerrarMenu);
    setInterval(function () { if (!d.hidden && sec.classList.contains('active')) revisar(); }, 500);
    revisar();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(window, document);
