/* ============================================================
   AUROSANAX · aura_erp.js · 1.0.0 (04/12/2026) · BORRADOR
   «Aura» · asistente de voz del ERP · SOLO LECTURA
   Lo mejor de los 3 asistentes:
     · Max (Asistente Personal IASYN): entiende con errores, fechas  → aura_erp_base.js (AsisMotor, AsisFechas)
     · Aura web: receta de iPhone, «sí» de muchas formas, «acércate» en Android, cara y nombre → AsisVoz
     · Asistente de ventas IASYN: respuesta corta + lista + botones + «También puedes preguntarme»
   Qué lee (NADA nuevo al servidor): lo que el ERP ya cargó al entrar
     · citas     → citasAgendaWeb (agenda.js, listarCitas)  · si aún no cargó: usa cargarCitasAgendaWeb() de siempre
     · pacientes → patients (pacientes.js)
     · atenciones→ localStorage «aurosanax_atenciones_local_v1» (atenciones.js)
   No escribe en la base. Solo el administrador puede encender/apagar el asistente (clave
   «asistente_voz_activo» en configuración, con la acción guardarConfiguracion de siempre).
   No toca receta, firma, dictado_clinico.js ni notificaciones_voz.js.
   Para quitarlo: borrar sus dos <script>.
============================================================ */
(function () {
  'use strict';
  if (window.AuraERP) return;
  var VERSION = '1.0.0';
  var Voz = window.AsisVoz, Fe = window.AsisFechas;
  if (!Voz || !Fe || !window.AsisMotor) { console.warn('AURA ERP: falta aura_erp_base.js'); return; }
  Voz.genero('mujer');

  /* ---------- utilidades ---------- */
  var txt = function (v) { return String(v == null ? '' : v).trim(); };
  var esc = function (v) { return txt(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9: ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function fon(w) { return w.replace(/ll/g, 'y').replace(/v/g, 'b').replace(/z/g, 's').replace(/c([ei])/g, 's$1').replace(/(^|[^c])h/g, '$1').replace(/([a-z])\1+/g, '$1'); }
  function lev(a, b) { if (a === b) return 0; var m = a.length, n = b.length, d = [], i, j; if (!m) return n; if (!n) return m;
    for (i = 0; i <= m; i++) d[i] = [i]; for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
    return d[m][n]; }
  var pad = Fe.pad;
  function hoyISO() { return Fe.iso(new Date()); }
  function sumarDias(iso, n) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); d.setDate(d.getDate() + n); return Fe.iso(d); }
  function diaBonito(iso) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), h = hoyISO();
    var base = Fe.NDIA[d.getDay()] + ' ' + d.getDate() + (d.getMonth() !== new Date().getMonth() ? ' de ' + Fe.MESES[d.getMonth()] : '');
    if (iso === h) return 'hoy, ' + base; if (iso === sumarDias(h, 1)) return 'mañana, ' + base; if (iso === sumarDias(h, -1)) return 'ayer, ' + base; return 'el ' + base; }
  function fechaCorta(iso) { var p = txt(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : txt(iso); }
  function titulo(s) { return txt(s).toLowerCase().replace(/(^|\s)\S/g, function (x) { return x.toUpperCase(); }); }
  function horaInicio(h) { var m = /(\d{1,2}):(\d{2})/.exec(txt(h)); return m ? pad(+m[1]) + ':' + m[2] : ''; }
  function horaVoz(h) { var m = /(\d{1,2}):(\d{2})/.exec(txt(h)); if (!m) return ''; var hh = +m[1], mm = +m[2];
    var parte = hh < 12 ? 'de la mañana' : hh < 19 ? 'de la tarde' : 'de la noche', h12 = hh % 12 || 12;
    return 'a ' + (h12 === 1 ? 'la 1' : 'las ' + h12) + (mm ? (mm === 30 ? ' y media' : ' y ' + mm) : '') + ' ' + parte; }

  /* ---------- sesión y datos (solo lectura de lo que ya está en la página) ---------- */
  function usuario() { for (var k of ['aurosanax_seguridad_usuario', 'aurosanax_seguridad_sesion']) { try { var o = JSON.parse(sessionStorage.getItem(k) || 'null'); if (o) return o.usuario && typeof o.usuario === 'object' ? o.usuario : o; } catch (_) {} } return {}; }
  function conSesion() { try { return !!sessionStorage.getItem('aurosanax_seguridad_token'); } catch (_) { return false; } }
  function rol() { return txt(usuario().rol).toUpperCase(); }
  /* médica/o: solo sus citas y atenciones; administrador y secretaría: todo (como la agenda) */
  function idMedicoFiltro() { var r = rol(), u = usuario(); return (/MEDIC|DOCTOR/.test(r) && txt(u.id_medico)) ? txt(u.id_medico) : ''; }
  function lista(nombre) { try { var v = (0, eval)('typeof ' + nombre + "!=='undefined'?" + nombre + ':null'); if (Array.isArray(v)) return v; } catch (_) {} return Array.isArray(window[nombre]) ? window[nombre] : []; }
  function citasCargadas() { try { return (0, eval)("typeof citasAgendaWebCargadas!=='undefined'&&citasAgendaWebCargadas") === true; } catch (_) { return false; } }
  function citas() { var f = idMedicoFiltro(); return lista('citasAgendaWeb').filter(function (c) { return !f || !txt(c.id_medico) || txt(c.id_medico) === f; }); }
  function pacientes() { return lista('patients'); }
  function atenciones() { var l = []; try { l = JSON.parse(localStorage.getItem('aurosanax_atenciones_local_v1') || '[]') || []; } catch (_) {} var f = idMedicoFiltro();
    return (Array.isArray(l) ? l : []).filter(function (a) { return a && a.id_atencion && (!f || !txt(a.id_medico) || txt(a.id_medico) === f); }); }
  function fechaCita(c) { return txt(c.fecha_deseada || c.fecha_cita || c.fecha).slice(0, 10); }
  function estadoCita(c) { var e = norm(c.estado || c.estado_cita); return e; }
  var CITA_FUERA = /anulad|cancelad|no asisti|rechaz/;
  function nombreCita(c) { return txt(c.nombre || c.nombre_paciente || c.paciente); }
  function nombrePac(p) { return txt(p.nombre || p.nombre_completo || [p.nombres, p.apellidos].filter(Boolean).join(' ')); }
  var ABIERTA = /^(abierta|en curso|iniciada|en proceso)$/;

  /* ---------- buscar paciente por nombre (tolera «rosa peres», «rossa», tildes) ---------- */
  var RELLENO = new Set(('que cual cuales cuando cuanto cuantas cuantos como donde quien quienes a al el la los las de del un una y o en con por para mi mis me su sus le les lo tiene tengo hay es fue era sera ' +
    'cita citas consulta consultas control controles atencion atenciones proxima proximo siguiente ultima ultimo vez toca viene vino vuelve regresa ' +
    'paciente pacientes senora senor sra sr dona don dra doctora doctor nina nino bebe hoy manana pasado ayer semana esta este dime decir sabes saber buscar busca ver ' +
    'aura oye hola porfa favor por gracias hora dia fecha agenda agendada agendado lunes martes miercoles jueves viernes sabado domingo').split(' '));
  function tokensNombre(n) { return norm(n).split(' ').filter(function (w) { return w.length >= 3 && !RELLENO.has(w) && !/^\d+$/.test(w); }).map(fon); }
  function coincide(q, w) { if (q === w) return 2; if (w.length >= 4 && q.length >= 4 && lev(q, w) <= (w.length >= 7 ? 2 : 1)) return 1.6; if (q.length >= 3 && w.indexOf(q) === 0) return 1.2; /* «rosa mor» → MORA */ return 0; }
  function candidatos() {
    var vistos = {}, out = [];
    pacientes().forEach(function (p) { var n = nombrePac(p); if (!n) return; var k = txt(p.id_paciente) || norm(n); if (vistos[k]) return; vistos[k] = 1;
      out.push({ id: txt(p.id_paciente), nombre: n.toUpperCase(), doc: txt(p.numero_documento || p.cedula), toks: norm(n).split(' ').map(fon) }); });
    citas().forEach(function (c) { var n = nombreCita(c); if (!n || txt(c.id_paciente)) return; var k = norm(n); if (vistos[k]) return; vistos[k] = 1;
      out.push({ id: '', nombre: n.toUpperCase(), doc: '', toks: k.split(' ').map(fon), soloCita: true }); });
    return out;
  }
  function buscarPaciente(texto) {
    var q = tokensNombre(texto); if (!q.length) return { q: q, lista: [] };
    var res = candidatos().map(function (c) { var pts = 0, hits = 0; q.forEach(function (t) { var m = 0; c.toks.forEach(function (w) { m = Math.max(m, coincide(t, w)); }); if (m) { hits++; pts += m; } }); return { c: c, hits: hits, pts: pts }; })
      .filter(function (x) { return x.hits > 0; }).sort(function (a, b) { return b.hits - a.hits || b.pts - a.pts; });
    if (!res.length) return { q: q, lista: [] };
    var top = res[0], iguales = res.filter(function (x) { return x.hits === top.hits && Math.abs(x.pts - top.pts) < 0.5; });
    return { q: q, lista: iguales.slice(0, 4).map(function (x) { return x.c; }), completo: top.hits >= q.length, exacto: top.pts >= q.length * 2 };
  }

  /* ---------- respuestas ---------- */
  function R(html, voz, botones, sug) { return { html: html, voz: voz, botones: botones || [], sug: sug || [] }; }
  var SUG = { hoy: '¿Qué citas tengo hoy?', man: '¿Y mañana?', abiertas: '¿Atenciones abiertas?', semana: '¿Citas de esta semana?' };
  function btnAgenda() { return { t: 'Ver agenda', f: function () { ir('agenda'); } }; }

  function respCitas(desde, hasta, etiqueta) {
    if (!citasCargadas() && typeof window.cargarCitasAgendaWeb === 'function' && !respCitas.pidio) {
      respCitas.pidio = true; try { window.cargarCitasAgendaWeb(); } catch (_) {}
      return R('Estoy trayendo la agenda… pregúntame otra vez en un momento.', 'Estoy trayendo la agenda. Pregúntame otra vez en un momento.', [], [SUG.hoy]);
    }
    var l = citas().filter(function (c) { var f = fechaCita(c); return f >= desde && f <= hasta && !CITA_FUERA.test(estadoCita(c)); })
      .sort(function (a, b) { return (fechaCita(a) + horaInicio(a.hora_deseada)).localeCompare(fechaCita(b) + horaInicio(b.hora_deseada)); });
    var varios = desde !== hasta;
    if (!l.length) return R('No tienes citas ' + esc(etiqueta) + '.', 'No tienes citas ' + etiqueta + '.', [btnAgenda()], desde === hoyISO() ? [SUG.man, SUG.abiertas] : [SUG.hoy, SUG.abiertas]);
    var items = l.slice(0, 12).map(function (c) {
      return '<li>' + (varios ? '<b>' + esc(fechaCorta(fechaCita(c)).slice(0, 5)) + '</b> ' : '') + '<b>' + esc(horaInicio(c.hora_deseada) || '—') + '</b> ' + esc(nombreCita(c).toUpperCase()) +
        (txt(c.servicio) ? ' · ' + esc(c.servicio) : '') + (txt(c.estado) ? ' · <i>' + esc(titulo(c.estado)) + '</i>' : '') + '</li>'; }).join('');
    var mas = l.length > 12 ? '<p class="ae-nota">…y ' + (l.length - 12) + ' más en la agenda.</p>' : '';
    var p = l[0], n = l.length;
    var voz = (etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1)) + ' tienes ' + n + (n === 1 ? ' cita' : ' citas') + '. ' + (varios ? 'La primera, ' + diaBonito(fechaCita(p)).replace(/^el /, 'el ') + ' ' : 'La primera ') +
      horaVoz(p.hora_deseada) + ', ' + titulo(nombreCita(p)) + (txt(p.servicio) ? ', ' + txt(p.servicio) : '') + '.';
    return R('<p>' + esc(etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1)) + ' tienes <b>' + n + (n === 1 ? ' cita' : ' citas') + '</b>:</p><ul>' + items + '</ul>' + mas, voz,
      [btnAgenda()], desde === hoyISO() && !varios ? [SUG.man, SUG.abiertas] : [SUG.hoy, SUG.abiertas]);
  }

  function respAbiertas() {
    var h = hoyISO(), l = atenciones().filter(function (a) { return ABIERTA.test(txt(a.estado_atencion).toLowerCase()); })
      .sort(function (a, b) { return txt(b.fecha_atencion).localeCompare(txt(a.fecha_atencion)); });
    var nombreDe = function (a) { var p = pacientes().find(function (x) { return txt(x.id_paciente) === txt(a.id_paciente); }); return (p ? nombrePac(p) : txt(a.nombre_paciente) || 'Paciente').toUpperCase(); };
    if (!l.length) return R('No tienes atenciones abiertas. 👍', 'No tienes atenciones abiertas.', [], [SUG.hoy, SUG.man]);
    var ant = l.filter(function (a) { return txt(a.fecha_atencion).slice(0, 10) < h; }).length;
    var items = l.slice(0, 10).map(function (a) { return '<li>' + esc(nombreDe(a)) + ' · Consulta ' + esc(a.numero_consulta || '') + ' · ' + esc(fechaCorta(a.fecha_atencion)) + (txt(a.fecha_atencion).slice(0, 10) === h ? ' <i>(hoy)</i>' : '') + '</li>'; }).join('');
    var bts = l.slice(0, 3).map(function (a) { var nom = titulo(nombreDe(a)).split(' ')[0]; return { t: 'Abrir (' + nom + ')', f: function () { abrirAtencion(a.id_paciente, a.id_atencion); } }; });
    var n = l.length, voz = 'Tienes ' + n + (n === 1 ? ' atención abierta' : ' atenciones abiertas') + (ant ? ', ' + ant + ' de días anteriores' : '') + '. ' +
      l.slice(0, 2).map(function (a) { return titulo(nombreDe(a)) + ', del ' + diaBonito(txt(a.fecha_atencion).slice(0, 10)).replace(/^(hoy|ayer|mañana), /, '').replace(/^el /, ''); }).join(' y ') + '.';
    return R('<p>Tienes <b>' + n + (n === 1 ? ' atención abierta' : ' atenciones abiertas') + '</b>' + (ant ? ' (' + ant + ' de días anteriores)' : '') + ':</p><ul>' + items + '</ul><p class="ae-nota">Ábrela y finalízala con el botón de siempre.</p>', voz, bts, [SUG.hoy, SUG.man]);
  }

  function respPaciente(c, que) {
    var h = hoyISO(), nc = norm(c.nombre);
    var suyas = citas().filter(function (x) { return (c.id && txt(x.id_paciente) === c.id) || norm(nombreCita(x)) === nc; });
    var prox = suyas.filter(function (x) { return fechaCita(x) >= h && !CITA_FUERA.test(estadoCita(x)) && !/atendid/.test(estadoCita(x)); })
      .sort(function (a, b) { return (fechaCita(a) + horaInicio(a.hora_deseada)).localeCompare(fechaCita(b) + horaInicio(b.hora_deseada)); })[0];
    var ults = c.id ? atenciones().filter(function (a) { return txt(a.id_paciente) === c.id && txt(a.fecha_atencion).slice(0, 10) <= h; })
      .sort(function (a, b) { return (txt(b.fecha_atencion) + txt(b.hora_atencion)).localeCompare(txt(a.fecha_atencion) + txt(a.hora_atencion)); }) : [];
    var ult = ults[0], nom = titulo(c.nombre), li = [], voz;
    var lProx = prox ? 'Próxima cita: <b>' + esc(diaBonito(fechaCita(prox)).replace(/^el /, '')) + ', ' + esc(horaInicio(prox.hora_deseada)) + '</b>' + (txt(prox.servicio) ? ' · ' + esc(prox.servicio) : '') : 'No tiene citas próximas en la agenda.';
    var lUlt = ult ? 'Última consulta: ' + esc(fechaCorta(ult.fecha_atencion)) + ' (' + esc(txt(ult.estado_atencion).toLowerCase() || 'sin estado') + ')' : (c.soloCita ? 'Aún no está registrada como paciente (vino por la web).' : 'No encuentro consultas anteriores.');
    if (que === 'ultima') { li = [lUlt, lProx]; voz = ult ? 'La última consulta de ' + nom + ' fue ' + diaBonito(txt(ult.fecha_atencion).slice(0, 10)) + '.' : 'No encuentro consultas anteriores de ' + nom + '.'; }
    else { li = [lProx, lUlt]; voz = prox ? 'La próxima cita de ' + nom + ' es ' + diaBonito(fechaCita(prox)) + ' ' + horaVoz(prox.hora_deseada) + '.' : nom + ' no tiene citas próximas en la agenda.'; }
    var bts = []; if (c.id) bts.push({ t: 'Abrir ficha', f: function () { abrirFicha(c.id); } }); if (prox) bts.push(btnAgenda());
    return R('<p>Entendí <b>' + esc(c.nombre) + '</b>' + (c.doc ? ' (cédula …' + esc(c.doc.slice(-4)) + ')' : '') + '.</p><ul><li>' + li.join('</li><li>') + '</li></ul>', voz, bts,
      [que === 'ultima' ? '¿Cuándo es su próxima cita?' : '¿Su última consulta?', SUG.hoy]);
  }

  /* ---------- entender ---------- */
  var MOTOR = window.AsisMotor([
    { id: 'citas', p: ['que citas tengo', 'mis citas', 'agenda de hoy', 'que pacientes tengo', 'quien viene hoy', 'cuantas consultas tengo', 'turnos'], r: '' },
    { id: 'abiertas', p: ['atenciones abiertas', 'consultas sin finalizar', 'que tengo pendiente de cerrar', 'atenciones pendientes'], r: '' },
    { id: 'ayuda', p: ['que puedes hacer', 'ayuda', 'como funcionas', 'que sabes'], r: '' },
    { id: 'gracias', s: '-', p: ['gracias', 'muchas gracias', 'chao', 'listo gracias'], r: '' }
  ], [], {});
  var ESCRIBIR = /\b(borra|borrar|borrame|elimina|eliminar|cambia|cambiar|cambiale|modifica|modificar|anula|anular|cancela|cancelar|cancelale|registra|registrar|guarda|guardar|crea|crear|agendame|agendar|agendale|ingresa|ingresar|actualiza|actualizar|edita|editar|mueve|mover|reprograma|reprogramar|firma|firmar)\b/;
  var pend = null; /* confirmación sí/no o elección pendiente */

  function rangoFecha(n) {
    var h = hoyISO(), t = ' ' + n + ' ';
    if (/ (esta semana|la semana) /.test(t) && !/ (proxima|siguiente) semana /.test(t)) { var d = new Date(), dom = (7 - d.getDay()) % 7; return [h, sumarDias(h, dom), 'esta semana']; }
    if (/ (proxima|siguiente) semana /.test(t)) { var d2 = new Date(), lun = ((8 - d2.getDay()) % 7) || 7; var a = sumarDias(h, lun); return [a, sumarDias(a, 6), 'la próxima semana']; }
    if (/ ayer /.test(t)) { var y = sumarDias(h, -1); return [y, y, 'ayer']; }
    var o = Fe.leer(n), f = null;
    if (o.fecha) f = o.fecha;
    else if (o.dsem !== undefined) f = sumarDias(h, (o.dsem - new Date().getDay() + 7) % 7);
    else if (o.dmes) { var dd = new Date(); if (o.mes !== undefined && o.mes >= 0) dd.setMonth(o.mes, o.dmes); else { dd.setDate(o.dmes); if (Fe.iso(dd) < h) { dd.setDate(1); dd.setMonth(dd.getMonth() + 1); dd.setDate(o.dmes); } } f = Fe.iso(dd); }
    if (!f) return null;
    var et = f === h ? 'hoy' : f === sumarDias(h, 1) ? 'mañana' : diaBonito(f);
    return [f, f, et];
  }

  function preguntar(texto) {
    var n = norm(texto);
    if (!n) return R('Dime o escribe tu pregunta. 🙂', '', [], [SUG.hoy, SUG.abiertas]);
    /* respuesta a una pregunta pendiente (sí/no o elegir) */
    if (pend) { var p = pend; pend = null;
      if (p.tipo === 'confirmar') { if (Voz.esSi(texto)) return respPaciente(p.c, p.que); if (Voz.esNo(texto)) return R('Bien. Dime otra vez el nombre de la paciente, con apellido si puedes.', 'Dime otra vez el nombre, con apellido si puedes.', [], []); }
      if (p.tipo === 'elegir') { var r0 = buscarEn(p.lista, texto); if (r0) return respPaciente(r0, p.que); } }
    var t = ' ' + n + ' ';
    if (/abiert|sin finalizar|sin cerrar|por finalizar|pendientes? de (cerrar|finalizar)/.test(n)) return respAbiertas();
    if (ESCRIBIR.test(n)) return R('🔒 Solo puedo <b>leer</b> la información. Para cambiar datos, usa el sistema como siempre.', 'Solo puedo leer la información. Para cambiar datos, usa el sistema como siempre.', [btnAgenda()], [SUG.hoy, SUG.abiertas]);
    if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|aura)( |$)/.test(n) && n.split(' ').length <= 3) return R('¡Hola' + (usuario().nombre_completo ? ', ' + esc(titulo(txt(usuario().nombre_completo).split(' ')[0])) : '') + '! ¿Qué quieres saber?', 'Hola. ¿Qué quieres saber?', [], [SUG.hoy, SUG.abiertas, '¿Cuándo le toca a…?']);
    var que = /(ultima|ultimo) (consulta|atencion|vez|control|cita)|cuando (fue|vino)|cuando la vi|cuando lo vi/.test(n) ? 'ultima'
      : /proxim|siguiente|le toca|cuando (viene|vuelve|regresa|tiene|es)|tiene cita|su cita|cita de |cita para |control de |cuando la veo|cuando lo veo/.test(t) ? 'proxima' : '';
    var rango = rangoFecha(n);
    var pideCitas = /cita|agenda|consultas?|pacientes|turnos?|quien(es)? (viene|vienen|tengo)|que tengo|cuantos tengo|cuantas tengo/.test(n);
    if (que || !(pideCitas || rango)) {
      var b = buscarPaciente(texto);
      if (b.lista.length === 1 && (b.completo || b.exacto)) return respPaciente(b.lista[0], que || 'proxima');
      if (b.lista.length === 1) { pend = { tipo: 'confirmar', c: b.lista[0], que: que || 'proxima' };
        return R('¿Te refieres a <b>' + esc(b.lista[0].nombre) + '</b>?', '¿Te refieres a ' + titulo(b.lista[0].nombre) + '?', [{ t: '✅ Sí', f: function () { responder('sí'); } }, { t: '❌ No', f: function () { responder('no'); } }], []); }
      if (b.lista.length > 1) { pend = { tipo: 'elegir', lista: b.lista, que: que || 'proxima' };
        return R('Encontré ' + b.lista.length + ' pacientes parecidas. ¿Cuál?', 'Encontré ' + b.lista.length + ' pacientes parecidas. ¿Cuál?',
          b.lista.map(function (c) { return { t: c.nombre + (c.doc ? ' …' + c.doc.slice(-4) : ''), f: function () { pend = null; mostrar(respPaciente(c, que || 'proxima')); } }; }), []); }
      if (que && b.q.length) return R('No encontré a esa paciente. Dime el nombre y el apellido, o búscala en Pacientes.', 'No encontré a esa paciente. Dime el nombre y el apellido.', [{ t: 'Ir a Pacientes', f: function () { ir('pacientes'); } }], [SUG.hoy]);
    }
    if (pideCitas || rango) { var r = rango || [hoyISO(), hoyISO(), 'hoy']; return respCitas(r[0], r[1], r[2]); }
    var m = MOTOR.buscar(texto);
    if (m && m.id === 'citas') return respCitas(hoyISO(), hoyISO(), 'hoy');
    if (m && m.id === 'abiertas') return respAbiertas();
    if (m && m.id === 'gracias') return R('¡Con gusto! 😊', 'Con gusto.', [], []);
    return R('Todavía no sé responder eso. Puedo decirte tus <b>citas</b> (hoy, mañana, el viernes, esta semana), la <b>próxima cita</b> o la <b>última consulta</b> de una paciente, y tus <b>atenciones abiertas</b>.',
      'Todavía no sé responder eso. Puedo decirte tus citas, la próxima cita de una paciente y tus atenciones abiertas.', [], [SUG.hoy, SUG.abiertas, '¿Cuándo le toca a Rosa Pérez?']);
  }
  function buscarEn(listaC, texto) { var q = tokensNombre(texto), mejor = null, pm = 0;
    listaC.forEach(function (c) { var s = 0; q.forEach(function (t) { c.toks.forEach(function (w) { s = Math.max(s, coincide(t, w)); }); }); if (s > pm) { pm = s; mejor = c; } });
    var nDoc = (texto.match(/\d{3,}/) || [])[0]; if (nDoc) listaC.forEach(function (c) { if (c.doc && c.doc.slice(-nDoc.length) === nDoc) mejor = c; });
    return mejor; }

  /* ---------- acciones de los botones (solo llevan a pantallas que ya existen) ---------- */
  function cerrarSiCelular() { if (window.innerWidth < 768) cerrar(); }
  function ir(pantalla) { try { if (typeof window.showScreen === 'function') window.showScreen(pantalla); } catch (_) {} cerrarSiCelular(); }
  function abrirFicha(id) { try { if (typeof window.abrirHistoriaPaciente === 'function') window.abrirHistoriaPaciente(id, 'existente'); } catch (_) {} cerrarSiCelular(); }
  function abrirAtencion(idp, ida) { try { if (typeof window.auroAbrirAtencionAbierta === 'function') window.auroAbrirAtencionAbierta(idp, ida); else abrirFicha(idp); } catch (_) {} cerrarSiCelular(); }

  /* ---------- pantalla ---------- */
  var CARA = '<path d="M38 40c0-15 10-25 22-25s22 10 22 25c0 9-2 18-5 22H43c-3-4-5-13-5-22z" fill="#5a3426"/><ellipse cx="60" cy="42" rx="14" ry="16" fill="#f3c9a8"/>' +
    '<path d="M46 36c2-10 9-14 16-14 6 0 11 3 13 10-6-1-12-3-16-8-3 5-8 9-13 12z" fill="#5a3426"/><ellipse class="ae-ojo" cx="55" cy="43" rx="2" ry="2.4" fill="#3a2320"/>' +
    '<ellipse class="ae-ojo" cx="65" cy="43" rx="2" ry="2.4" fill="#3a2320"/><circle cx="51" cy="48" r="2.4" fill="#f4a6c4" opacity=".7"/><circle cx="69" cy="48" r="2.4" fill="#f4a6c4" opacity=".7"/>' +
    '<ellipse class="ae-boca" cx="60" cy="51.5" rx="3.5" ry="1.4" fill="#b03a6b"/><path d="M42 24c8-9 28-9 36 0" fill="none" stroke="#c83d82" stroke-width="3" stroke-linecap="round"/>';
  function carita() { return '<svg viewBox="36 12 48 48" aria-hidden="true"><circle cx="60" cy="36" r="24" fill="#fff"/>' + CARA + '</svg>'; }
  var css = '#auraErpBtn{position:fixed;right:16px;bottom:72px;z-index:2147470000;width:58px;height:58px;border-radius:50%;border:3px solid #c83d82;padding:0;background:#fff;box-shadow:0 6px 16px rgba(125,31,76,.35);cursor:pointer;display:none;-webkit-tap-highlight-color:transparent}' +
    '#auraErpBtn.ve{display:block}#auraErpBtn svg{width:100%;height:100%;border-radius:50%}#auraErpBtn:focus-visible{outline:3px solid #e7c98f}' +
    '#auraErpPanel{position:fixed;right:16px;bottom:140px;z-index:2147483000;width:380px;max-width:calc(100vw - 24px);height:min(620px,calc(100vh - 160px));background:#fff;border-radius:20px;box-shadow:0 14px 40px rgba(43,19,32,.28);display:none;flex-direction:column;overflow:hidden;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#2b1320}' +
    '#auraErpPanel.abierto{display:flex}@media(max-width:767px){#auraErpPanel{inset:0;width:auto;max-width:none;height:auto;border-radius:0}}' +
    '.ae-cab{display:flex;align-items:center;gap:10px;background:linear-gradient(90deg,#7d1f4c,#c83d82);color:#fff;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top))}' +
    '.ae-cab svg{width:42px;height:42px;border-radius:50%;border:2px solid #e7c98f;flex:none}.ae-cab b{font-size:16px}.ae-cab small{display:block;opacity:.9;font-size:12px}' +
    '.ae-cab .ae-tit{flex:1;min-width:0}.ae-cab button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:12px;min-width:40px;height:40px;font-size:18px;cursor:pointer}' +
    '.ae-log{flex:1;overflow-y:auto;padding:12px;-webkit-overflow-scrolling:touch;background:#fff7fb}' +
    '.ae-yo{text-align:right;margin:0 0 8px}.ae-yo span{display:inline-block;background:#f2d4e3;border-radius:14px 14px 4px 14px;padding:7px 11px;max-width:88%;text-align:left}' +
    '.ae-au{background:#fff;border:1.5px solid #f2d4e3;border-radius:14px 14px 14px 4px;padding:9px 12px;margin:0 0 10px}.ae-au p{margin:2px 0 6px}.ae-au ul{margin:0 0 6px;padding-left:18px}.ae-au li{margin:3px 0}' +
    '.ae-nota{font-size:13px;color:#7a5566}.ae-bts{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 2px}.ae-bts button{border:0;background:#7d1f4c;color:#fff;border-radius:999px;padding:7px 12px;font:600 13.5px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;min-height:36px}' +
    '.ae-tm{font-size:12.5px;color:#7a5566;margin-top:6px}.ae-sgs{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.ae-sgs button{border:1.5px solid #c83d82;background:#fff;color:#a82f68;border-radius:999px;padding:5px 10px;font:13px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;min-height:32px}' +
    '.ae-est{font-size:12.5px;color:#1d7a4a;padding:4px 12px 0;min-height:18px}.ae-est.mal{color:#b3261e}' +
    '.ae-pie{display:flex;gap:8px;align-items:center;padding:8px 10px 10px;padding-bottom:max(10px,env(safe-area-inset-bottom));border-top:1px solid #f2d4e3}' +
    '.ae-pie input{flex:1;min-width:0;font-size:16px;border:1.5px solid #ddd;border-radius:999px;padding:9px 13px;outline:none}.ae-pie input:focus{border-color:#c83d82}' +
    '#aeMic{border:0;background:#c83d82;color:#fff;border-radius:999px;padding:0 14px;height:44px;font-weight:700;font-size:15px;cursor:pointer;flex:none}#aeMic.oye{background:#1d7a4a;animation:aeLat 1s infinite}' +
    '#aeEnv{border:0;background:#7d1f4c;color:#fff;border-radius:50%;width:44px;height:44px;font-size:17px;cursor:pointer;flex:none}@keyframes aeLat{50%{box-shadow:0 0 0 6px rgba(29,122,74,.25)}}' +
    '.ae-boca{transform-origin:center;transform-box:fill-box}svg.habla .ae-boca{animation:aeBoca .22s infinite alternate}@keyframes aeBoca{to{transform:scaleY(3)}}' +
    '.ae-ojo{transform-origin:center;transform-box:fill-box;animation:aeParp 4.5s infinite}@keyframes aeParp{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}' +
    '#auraErpCfg .aum-item{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #e5e7eb;border-radius:16px;padding:12px 14px;background:#fff}#auraErpCfg .aum-item b{display:block}#auraErpCfg .aum-item small{color:#64748b}#auraErpCfg .aum-item.off{background:#f8fafc;opacity:.85}' +
    '#auraErpCfg .aum-switch{position:relative;width:52px;height:30px;flex:0 0 auto}#auraErpCfg .aum-switch input{opacity:0;width:0;height:0}#auraErpCfg .aum-slider{position:absolute;inset:0;border-radius:999px;background:#cbd5e1;transition:.2s;cursor:pointer}' +
    '#auraErpCfg .aum-slider:before{content:"";position:absolute;width:24px;height:24px;left:3px;top:3px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2);transition:.2s}#auraErpCfg input:checked+.aum-slider{background:#15803d}#auraErpCfg input:checked+.aum-slider:before{transform:translateX(22px)}';
  var btn, panel, log, est, inp, mic, bVoz, iniciado = false, reintento = 0;
  function silencio() { try { return localStorage.getItem('aurosanax_aura_erp_silencio') === '1'; } catch (_) { return false; } }
  function construir() {
    if (iniciado) return; iniciado = true;
    var st = document.createElement('style'); st.id = 'auraErpCSS'; st.textContent = css; document.head.appendChild(st);
    btn = document.createElement('button'); btn.id = 'auraErpBtn'; btn.type = 'button'; btn.title = 'Aura · pregúntame por tus citas'; btn.setAttribute('aria-label', 'Abrir Aura, asistente de voz'); btn.innerHTML = carita();
    btn.onclick = function () { panel.classList.contains('abierto') ? cerrar() : abrir(); };
    panel = document.createElement('div'); panel.id = 'auraErpPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Aura, asistente de voz');
    panel.innerHTML = '<div class="ae-cab">' + carita() + '<div class="ae-tit"><b>Aura</b><small>Asistente del consultorio · solo lectura</small></div><button type="button" id="aeVoz" aria-label="Voz encendida o apagada"></button><button type="button" id="aeCerrar" aria-label="Cerrar">✕</button></div>' +
      '<div class="ae-log" id="aeLog" aria-live="polite"></div><div class="ae-est" id="aeEst"></div>' +
      '<form class="ae-pie" id="aeForm"><button type="button" id="aeMic">🎤 Hablar</button><input id="aeInp" type="text" placeholder="Escribe tu pregunta…" autocomplete="off" enterkeyhint="send" aria-label="Pregunta"><button type="submit" id="aeEnv" aria-label="Enviar">➤</button></form>';
    document.body.appendChild(btn); document.body.appendChild(panel);
    log = panel.querySelector('#aeLog'); est = panel.querySelector('#aeEst'); inp = panel.querySelector('#aeInp'); mic = panel.querySelector('#aeMic'); bVoz = panel.querySelector('#aeVoz');
    panel.querySelector('#aeCerrar').onclick = cerrar;
    panel.querySelector('#aeForm').onsubmit = function (e) { e.preventDefault(); var v = inp.value; inp.value = ''; if (txt(v)) responder(v); };
    mic.onclick = escuchar;
    Voz.silencio = silencio(); pintarVoz();
    bVoz.onclick = function () { Voz.silencio = !Voz.silencio; try { localStorage.setItem('aurosanax_aura_erp_silencio', Voz.silencio ? '1' : '0'); } catch (_) {} if (Voz.silencio) Voz.callar(); pintarVoz(); };
    Voz.onHabla = function (si) { panel.querySelectorAll('.ae-cab svg').forEach(function (s) { s.classList.toggle('habla', !!si); }); };
  }
  function pintarVoz() { bVoz.textContent = Voz.silencio ? '🔇' : '🔊'; bVoz.title = Voz.silencio ? 'Voz apagada' : 'Voz encendida'; }
  function estado(m, mal) { est.textContent = m || ''; est.className = 'ae-est' + (mal ? ' mal' : ''); }
  function abrir() { panel.classList.add('abierto'); if (!log.childNodes.length) mostrar(R('Hola, soy <b>Aura</b>. Pregúntame por tus citas o tus atenciones abiertas. Solo leo, no cambio nada.', '', [], [SUG.hoy, SUG.man, SUG.abiertas])); }
  function cerrar() { panel.classList.remove('abierto'); Voz.callar(); Voz.parar(); estado(''); }
  function mostrar(r) {
    var d = document.createElement('div'); d.className = 'ae-au'; d.innerHTML = r.html;
    if (r.botones.length) { var b = document.createElement('div'); b.className = 'ae-bts'; r.botones.forEach(function (x) { var e = document.createElement('button'); e.type = 'button'; e.textContent = x.t; e.onclick = x.f; b.appendChild(e); }); d.appendChild(b); }
    if (r.sug.length) { var tm = document.createElement('div'); tm.className = 'ae-tm'; tm.textContent = 'También puedes preguntarme:'; d.appendChild(tm);
      var s = document.createElement('div'); s.className = 'ae-sgs'; r.sug.forEach(function (x) { var e = document.createElement('button'); e.type = 'button'; e.textContent = x; e.onclick = function () { responder(x.replace(/…\?$/, '')); }; s.appendChild(e); }); d.appendChild(s); }
    log.appendChild(d); log.scrollTop = log.scrollHeight; d.scrollIntoView({ block: 'nearest' });
    if (r.voz) Voz.hablar(r.voz);
  }
  function responder(texto) {
    var y = document.createElement('div'); y.className = 'ae-yo'; y.innerHTML = '<span>' + esc(texto) + '</span>'; log.appendChild(y);
    var r; try { r = preguntar(texto); } catch (e) { console.warn('AURA ERP:', e); r = R('Algo no salió bien al leer los datos. Prueba otra vez.', '', [], [SUG.hoy]); }
    mostrar(r); estado('');
  }
  function escuchar() {
    if (Voz.oyendo) { Voz.parar(); return; }
    mic.classList.add('oye');
    Voz.escuchar({
      estado: function (tipo, m) { estado(tipo === 'parcial' ? '🟢 «' + String(m).slice(-40) + '»' : m, tipo === 'error'); if (tipo === 'error' || tipo === 'teclado') { mic.classList.remove('oye'); if (tipo === 'teclado') inp.focus(); } },
      final: function (t) { mic.classList.remove('oye'); reintento = 0; responder(t); },
      nada: function (motivo) { mic.classList.remove('oye');
        /* Aura b35: en Android, si hubo silencio, avisa una vez «acércate un poco» y vuelve a escuchar */
        if (!Voz.IOS && reintento < 1 && (motivo === 'silencio' || motivo === 'no-oyo')) { reintento++; estado('🔉 No te escuché bien. Acércate un poco al teléfono…');
          Voz.hablar('No te escuché bien. Acércate un poco al teléfono y vuelve a decirme.', function () { setTimeout(escuchar, 300); }); return; }
        reintento = 0; estado(Voz.puedeOir ? '🎤 Micrófono apagado · toca «Hablar» o escríbeme' : ''); }
    });
  }

  /* ---------- encendido / apagado (solo administrador, sin programar) ---------- */
  function cfg() { return window.auroConfiguracionCentro || {}; }
  function activo() { return txt(cfg().asistente_voz_activo).toUpperCase() !== 'NO'; }
  function actualizarVisible() { if (!btn) return; var ve = conSesion() && activo(); btn.classList.toggle('ve', ve); if (!ve && panel.classList.contains('abierto')) cerrar(); }
  function pintarCfg() {
    var pantalla = document.getElementById('configuracion'); if (!pantalla) return;
    var box = document.getElementById('auraErpCfg');
    if (rol() !== 'ADMINISTRADOR') { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'auraErpCfg'; box.className = 'cardx p-4'; box.style.marginTop = '16px';
      var ancla = document.getElementById('auroRecetasConfigCard') || document.getElementById('auroModulosCard'); if (ancla) ancla.insertAdjacentElement('afterend', box); else pantalla.appendChild(box); }
    box.innerHTML = '<h5 class="fw-bold mb-1"><i class="bi bi-mic me-2"></i>Asistente de voz «Aura»</h5><p class="text-muted mb-3">Responde por voz o escrito: citas, próxima cita de una paciente y atenciones abiertas. <b>Solo lee</b>, no cambia ningún dato.</p>' +
      '<div class="aum-item' + (activo() ? '' : ' off') + '"><div><b>Aura · asistente de voz</b><small>' + (activo() ? 'Encendido' : 'Apagado') + ' · celular, iPhone y computadora</small></div><label class="aum-switch" title="' + (activo() ? 'Apagar' : 'Encender') + ' el asistente"><input type="checkbox" id="auraErpCfgSw"' + (activo() ? ' checked' : '') + '><span class="aum-slider"></span></label></div>';
    box.querySelector('#auraErpCfgSw').onchange = function () { guardarCfg(this.checked, this); };
  }
  async function guardarCfg(on, sw) {
    sw.disabled = true;
    try {
      var url = (0, eval)("typeof API_URL!=='undefined'?API_URL:''") || window.API_URL;
      var r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'guardarConfiguracion', data: { clave: 'asistente_voz_activo', valor: on ? 'SI' : 'NO', descripcion: 'Asistente de voz Aura (solo lectura) visible en el ERP', modulo: 'asistente', tipo_dato: 'texto', estado: 'Activo' } }) });
      var j = null; try { j = await r.json(); } catch (_) {}
      if (!j || j.success === false) throw new Error((j && j.message) || 'El servidor no confirmó el cambio.');
      if (window.auroConfiguracionCentro && typeof window.auroConfiguracionCentro === 'object') window.auroConfiguracionCentro.asistente_voz_activo = on ? 'SI' : 'NO'; else window.auroConfiguracionCentro = { asistente_voz_activo: on ? 'SI' : 'NO' };
      if (typeof window.auroAvisoPremiumV1 === 'function') window.auroAvisoPremiumV1('Asistente de voz ' + (on ? 'encendido' : 'apagado') + '.');
    } catch (e) { if (typeof window.auroAvisoPremiumV1 === 'function') window.auroAvisoPremiumV1('No se guardó el cambio: ' + e.message, { titulo: 'Asistente de voz', icono: '❌', color: '#b91c1c' }); }
    finally { sw.disabled = false; pintarCfg(); actualizarVisible(); }
  }

  function iniciar() {
    construir(); actualizarVisible();
    /* sin internet: solo mira la sesión y la configuración que la página ya tiene */
    setInterval(actualizarVisible, 1500);
    var o = window.showScreen; if (typeof o === 'function' && !o.__auraErp) { var w = function (id) { var r = o.apply(this, arguments); if (id === 'configuracion') setTimeout(pintarCfg, 80); return r; }; w.__auraErp = true; window.showScreen = w; }
  }
  window.AuraERP = { version: VERSION, preguntar: function (t) { return preguntar(t); }, abrir: function () { abrir(); }, cerrar: function () { cerrar(); }, _buscarPaciente: buscarPaciente };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
