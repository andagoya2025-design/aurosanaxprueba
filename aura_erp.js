/* ============================================================
   AUROSANAX · aura_erp.js · 1.1.0 (04/12/2026) · BORRADOR
   «Aura» · asistente de voz del ERP · SOLO LECTURA
   1.2.0 (pedido del usuario tras probar la 1.1.0): datos de la ATENCIÓN de una paciente: receta firmada, atención
     número 1/2/3/última («estación» también), resumen de anamnesis, diagnóstico, plan y órdenes (lectura de la
     historia de ESA paciente, iasynHistorialPaciente, solo al preguntar, 2 min). «Ciérrate Aura», «gracias Aura»,
     «chao Aura» (también «Auro») terminan y CIERRAN la ventanita. Si no entiende, ya no pide «nombre y apellido».
   1.1.0 (pedido del usuario tras probar la 1.0.0 con datos reales):
     · globito de consejos que cambia («1 de 4 · toca aquí para empezar»), una vez por sesión, como en aurosanax.com
     · muñeca 2D de cuerpo entero igual a la de aurosanax.com (parpadea, saluda, mueve la boca al hablar)
     · CONVERSACIÓN CORRIDA como Aura web 1.3.2: tocar la muñeca = saluda y ya escucha; contesta y vuelve a escuchar
       sola; en iPhone sin repetir «Te escucho»; termina al cerrar o con «Gracias Aura, nada más»; ignora su propio eco
     · recuerda el tema («¿y mañana?», «¿y su teléfono?», «la segunda») y no sugiere lo ya preguntado
     · HORARIOS LIBRES y FORMULARIO DE CITAS como la Aura web (misma lectura pública auroCitaWebInicio)
     · más preguntas: siguiente paciente, confirmadas/pendientes/atendidas, teléfono, edad, cédula,
       cuántos pacientes, citas por médico, fecha y hora
     · si la paciente no existe lo dice («No encontré a ROSA PÉREZ») y luego ofrece parecidas
   Lo mejor de los 3 asistentes:
     · Max (Asistente Personal IASYN): entiende con errores, fechas  → aura_erp_base.js (AsisMotor, AsisFechas)
     · Aura web: receta de iPhone, «sí» de muchas formas, «acércate» en Android, muñeca, horarios → AsisVoz
     · Asistente de ventas IASYN: respuesta corta + lista + botones + «También puedes preguntarme»
   Qué lee: lo que el ERP ya cargó (citasAgendaWeb, patients, atenciones en este equipo).
   Única lectura nueva: horarios libres (auroCitaWebInicio, la misma del formulario), SOLO cuando se pregunta
   por ellos, guardada 2 minutos. No escribe en la base (solo el interruptor del administrador en Configuración).
   No toca receta, firma, dictado_clinico.js ni notificaciones_voz.js. Para quitarlo: borrar sus dos <script>.
============================================================ */
(function () {
  'use strict';
  if (window.AuraERP) return;
  var VERSION = '1.2.0';
  var Voz = window.AsisVoz, Fe = window.AsisFechas;
  if (!Voz || !Fe || !window.AsisMotor) { console.warn('AURA ERP: falta aura_erp_base.js'); return; }
  Voz.genero('mujer');
  var FORMULARIO = 'https://aurosanax.com/formulariocita.html';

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
  function ahoraHM() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function sumarDias(iso, n) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); d.setDate(d.getDate() + n); return Fe.iso(d); }
  function diaBonito(iso) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), h = hoyISO();
    var base = Fe.NDIA[d.getDay()] + ' ' + d.getDate() + (d.getMonth() !== new Date().getMonth() ? ' de ' + Fe.MESES[d.getMonth()] : '');
    if (iso === h) return 'hoy, ' + base; if (iso === sumarDias(h, 1)) return 'mañana, ' + base; if (iso === sumarDias(h, -1)) return 'ayer, ' + base; return 'el ' + base; }
  function diaCorto(iso) { var b = diaBonito(iso); return /^(hoy|mañana|ayer), /.test(b) ? b.split(',')[0] : b.replace(/^el /, ''); }
  function fechaCorta(iso) { var p = txt(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : txt(iso); }
  function titulo(s) { return txt(s).toLowerCase().replace(/(^|\s)\S/g, function (x) { return x.toUpperCase(); }); }
  function horaInicio(h) { var m = /(\d{1,2}):(\d{2})/.exec(txt(h)); return m ? pad(+m[1]) + ':' + m[2] : ''; }
  function horaVoz(h) { var m = /(\d{1,2}):(\d{2})/.exec(txt(h)); if (!m) return ''; var hh = +m[1], mm = +m[2];
    var parte = hh < 12 ? 'de la mañana' : hh < 19 ? 'de la tarde' : 'de la noche', h12 = hh % 12 || 12;
    return 'a ' + (h12 === 1 ? 'la 1' : 'las ' + h12) + (mm ? (mm === 30 ? ' y media' : ' y ' + mm) : '') + ' ' + parte; }
  function horaSola(h) { return horaVoz(h).replace(/^a (la|las) /, ''); }
  function plural(n, s, p) { return n + ' ' + (n === 1 ? s : p); }
  function mayus1(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- sesión y datos (lectura de lo que ya está en la página) ---------- */
  function usuario() { for (var k of ['aurosanax_seguridad_usuario', 'aurosanax_seguridad_sesion']) { try { var o = JSON.parse(sessionStorage.getItem(k) || 'null'); if (o) return o.usuario && typeof o.usuario === 'object' ? o.usuario : o; } catch (_) {} } return {}; }
  function conSesion() { try { return !!sessionStorage.getItem('aurosanax_seguridad_token'); } catch (_) { return false; } }
  function rol() { return txt(usuario().rol).toUpperCase(); }
  function idMedicoFiltro() { var r = rol(), u = usuario(); return (/MEDIC|DOCTOR/.test(r) && txt(u.id_medico)) ? txt(u.id_medico) : ''; }
  function lista(nombre) { try { var v = (0, eval)('typeof ' + nombre + "!=='undefined'?" + nombre + ':null'); if (Array.isArray(v)) return v; } catch (_) {} return Array.isArray(window[nombre]) ? window[nombre] : []; }
  function citasCargadas() { try { return (0, eval)("typeof citasAgendaWebCargadas!=='undefined'&&citasAgendaWebCargadas") === true; } catch (_) { return false; } }
  function citas() { var f = idMedicoFiltro(); return lista('citasAgendaWeb').filter(function (c) { return !f || !txt(c.id_medico) || txt(c.id_medico) === f; }); }
  function pacientes() { return lista('patients'); }
  function atenciones() { var l = []; try { l = JSON.parse(localStorage.getItem('aurosanax_atenciones_local_v1') || '[]') || []; } catch (_) {} var f = idMedicoFiltro();
    return (Array.isArray(l) ? l : []).filter(function (a) { return a && a.id_atencion && (!f || !txt(a.id_medico) || txt(a.id_medico) === f); }); }
  function fechaCita(c) { return txt(c.fecha_deseada || c.fecha_cita || c.fecha).slice(0, 10); }
  function estadoCita(c) { return norm(c.estado || c.estado_cita); }
  var CITA_FUERA = /anulad|cancelad|no asisti|rechaz/;
  function nombreCita(c) { return txt(c.nombre || c.nombre_paciente || c.paciente); }
  function nombrePac(p) { return txt(p.nombre || p.nombre_completo || [p.nombres, p.apellidos].filter(Boolean).join(' ')); }
  function pacPorId(id) { return pacientes().find(function (x) { return txt(x.id_paciente) === txt(id); }) || null; }
  var ABIERTA = /^(abierta|en curso|iniciada|en proceso)$/;
  function api() { try { return (0, eval)("typeof API_URL!=='undefined'?API_URL:''") || window.API_URL || ''; } catch (_) { return window.API_URL || ''; } }

  /* ---------- horarios libres: misma lectura pública que el formulario de citas (como Aura web) ---------- */
  var memoLib = null, memoLibT = 0, lecturasLibres = 0;
  function horaLib(v) { if (v == null) return ''; if (typeof v === 'number') { var t = Math.round(v * 1440); return pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60); }
    var s = txt(v); if (/^1899-12-3[01] \d{2}:\d{2}/.test(s)) return s.slice(11, 16); if (s.indexOf('T') >= 0) { var d = new Date(s); if (!isNaN(d)) return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
    return horaInicio(s); }
  function cargarLibres() {
    if (memoLib && Date.now() - memoLibT < 120000) return Promise.resolve(memoLib);
    lecturasLibres++;
    return fetch(api() + '?accion=auroCitaWebInicio&t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (r) {
      if (!r || r.success !== true || !Array.isArray(r.disponibilidad)) throw new Error('respuesta no válida');
      var meds = {}; (r.medicos || []).forEach(function (m) { var e = norm(m.estado || 'activo'); if (e === 'activo' || !e) meds[txt(m.id_medico)] = txt((m.nombres || '') + ' ' + (m.apellidos || '')) || txt(m.nombre_completo || m.nombre); });
      var h = hoyISO(), ya = ahoraHM(), f = idMedicoFiltro();
      var libres = r.disponibilidad.map(function (d) { return { fecha: txt(d.fecha).slice(0, 10), hora: horaLib(d.hora_inicio), id_medico: txt(d.id_medico), estado: norm(d.estado || 'disponible') }; })
        .filter(function (d) { return d.estado === 'disponible' && d.fecha && (d.fecha > h || (d.fecha === h && d.hora > ya)) && (!Object.keys(meds).length || meds[d.id_medico] !== undefined) && (!f || d.id_medico === f); })
        .sort(function (a, b) { return (a.fecha + a.hora).localeCompare(b.fecha + b.hora); });
      libres.forEach(function (d) { d.medico = meds[d.id_medico] || ''; });
      memoLib = { libres: libres, medicos: meds }; memoLibT = Date.now(); return memoLib;
    });
  }

  /* ---------- buscar paciente por nombre (tolera «rosa peres», «lusia», «rosa mor») ---------- */
  var RELLENO = new Set(('que cual cuales cuando cuanto cuantas cuantos como donde quien quienes a al el la los las de del un una y o en con por para mi mis me su sus le les lo tiene tengo hay es fue era sera ' +
    'cita citas consulta consultas control controles atencion atenciones proxima proximo siguiente ultima ultimo vez toca viene vino vuelve regresa ' +
    'paciente pacientes senora senor sra sr dona don dra doctora doctor nina nino bebe hoy manana pasado ayer semana esta este dime decir sabes saber buscar busca ver ' +
    'aura oye hola porfa favor por gracias hora dia fecha agenda agendada agendado lunes martes miercoles jueves viernes sabado domingo ' +
    'telefono numero celular whatsapp contacto edad anos cedula documento cumple cumpleanos nacio ficha abre abrir datos ella el ese esa ' +
    'receta recetas firmada firmadas firmado firmados firma anamnesis resumen motivo enfermedad actual diagnostico diagnosticos plan planes tratamiento ' +
    'orden ordenes examen examenes laboratorio indicaciones estacion primera primer segunda segundo tercera tercero cuarta uno dos tres cuatro ultima ultimo ' +
    'medicamentos medicinas pdf documento documentos firmo dio mando le pusiste puso').split(' '));
  function palabrasNombre(n) { return norm(n).split(' ').filter(function (w) { return w.length >= 3 && !RELLENO.has(w) && !/^\d+$/.test(w); }); }
  function tokensNombre(n) { return palabrasNombre(n).map(fon); }
  function coincide(q, w) { if (q === w) return 2; if (w.length >= 4 && q.length >= 4 && lev(q, w) <= (w.length >= 7 ? 2 : 1)) return 1.6; if (q.length >= 3 && w.indexOf(q) === 0) return 1.2; return 0; }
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

  /* ---------- memoria de la conversación ---------- */
  var ctx = { tema: '', paciente: null, rango: null, que: '' };
  var hechas = new Set(); /* temas ya preguntados: no se vuelven a sugerir */
  var SUG = { hoy: ['citas-hoy', '¿Qué citas tengo hoy?'], man: ['citas-man', '¿Y mañana?'], abiertas: ['abiertas', '¿Atenciones abiertas?'], semana: ['citas-semana', '¿Citas de esta semana?'],
    libres: ['libres', '¿Qué días tengo libres?'], sigue: ['sigue', '¿Quién sigue?'], form: ['form', 'Enlace del formulario de citas'], conf: ['conf', '¿Cuántas confirmadas hoy?'],
    tel: ['tel', '¿Su teléfono?'], ult: ['ult', '¿Su última consulta?'], prox: ['prox', '¿Su próxima cita?'], edad: ['edad', '¿Qué edad tiene?'], pacs: ['pacs', '¿Cuántos pacientes tengo?'] };
  function sug() { var out = []; for (var i = 0; i < arguments.length; i++) { var s = arguments[i]; if (s && !hechas.has(s[0])) out.push(s[1]); } return out.slice(0, 3); }
  function marcar(k) { hechas.add(k); }

  /* ---------- respuestas ---------- */
  function R(html, voz, botones, sugs) { return { html: html, voz: voz, botones: botones || [], sug: sugs || [] }; }
  function btnAgenda() { return { t: 'Ver agenda', f: function () { ir('agenda'); } }; }
  function btnsFormulario() { return [{ t: 'Abrir formulario', f: function () { try { window.open(FORMULARIO, '_blank', 'noopener'); } catch (_) {} } },
    { t: 'Copiar enlace', f: function () { copiar(FORMULARIO); } },
    { t: 'Enviar por WhatsApp', f: function () { try { window.open('https://wa.me/?text=' + encodeURIComponent('Puede agendar su cita aquí: ' + FORMULARIO), '_blank', 'noopener'); } catch (_) {} } }]; }

  function respCitas(desde, hasta, etiqueta, filtroEstado, medico) {
    ctx.tema = 'citas'; ctx.rango = [desde, hasta, etiqueta];
    var clave = desde === hoyISO() && desde === hasta ? 'citas-hoy' : desde === sumarDias(hoyISO(), 1) && desde === hasta ? 'citas-man' : /semana/.test(etiqueta) ? 'citas-semana' : 'citas-' + desde;
    marcar(clave);
    if (!citasCargadas() && typeof window.cargarCitasAgendaWeb === 'function' && !respCitas.pidio) {
      respCitas.pidio = true; try { window.cargarCitasAgendaWeb(); } catch (_) {}
      return R('Estoy trayendo la agenda… pregúntame otra vez en un momento.', 'Estoy trayendo la agenda. Pregúntame otra vez en un momento.', [], []);
    }
    var l = citas().filter(function (c) { var f = fechaCita(c); return f >= desde && f <= hasta && !CITA_FUERA.test(estadoCita(c)); });
    if (medico) l = l.filter(function (c) { return norm(c.medico_nombre).indexOf(medico.n) >= 0; });
    var total = l.length;
    if (filtroEstado) { marcar('conf'); l = l.filter(function (c) { return filtroEstado.re.test(estadoCita(c)); }); }
    l.sort(function (a, b) { return (fechaCita(a) + horaInicio(a.hora_deseada)).localeCompare(fechaCita(b) + horaInicio(b.hora_deseada)); });
    var varios = desde !== hasta, de = (filtroEstado ? ' ' + filtroEstado.nom : '') + (medico ? ' con ' + medico.nom : '');
    var sugs = sug(desde === hoyISO() ? SUG.man : SUG.hoy, SUG.sigue, SUG.libres, SUG.abiertas, SUG.conf);
    if (!l.length) return R('No tienes citas' + esc(de) + ' ' + esc(etiqueta) + (filtroEstado && total ? ' (hay ' + plural(total, 'cita', 'citas') + ' en total)' : '') + '.', 'No tienes citas' + de + ' ' + etiqueta + '.', [btnAgenda()], sugs);
    var items = l.slice(0, 12).map(function (c) {
      return '<li>' + (varios ? '<b>' + esc(fechaCorta(fechaCita(c)).slice(0, 5)) + '</b> ' : '') + '<b>' + esc(horaInicio(c.hora_deseada) || '—') + '</b> ' + esc(nombreCita(c).toUpperCase()) +
        (txt(c.servicio) ? ' · ' + esc(c.servicio) : '') + (txt(c.estado) ? ' · <i>' + esc(titulo(c.estado)) + '</i>' : '') + '</li>'; }).join('');
    var mas = l.length > 12 ? '<p class="ae-nota">…y ' + (l.length - 12) + ' más en la agenda.</p>' : '';
    var p = l[0], n = l.length, cuantas = plural(n, 'cita', 'citas') + de;
    var voz = mayus1(etiqueta) + ' tienes ' + cuantas + '. ' + (n > 1 ? 'La primera ' : 'Es ') + (varios ? diaBonito(fechaCita(p)) + ' ' : '') + horaVoz(p.hora_deseada) + ', ' + titulo(nombreCita(p)) + (txt(p.servicio) ? ', ' + txt(p.servicio) : '') + '.';
    return R('<p>' + esc(mayus1(etiqueta)) + ' tienes <b>' + esc(cuantas) + '</b>' + (filtroEstado ? ' de ' + total : '') + ':</p><ul>' + items + '</ul>' + mas, voz, [btnAgenda()], sugs);
  }

  function respSigue() {
    marcar('sigue'); ctx.tema = 'citas';
    var h = hoyISO(), ya = ahoraHM();
    var l = citas().filter(function (c) { return fechaCita(c) === h && !CITA_FUERA.test(estadoCita(c)) && !/atendid/.test(estadoCita(c)) && (horaInicio(c.hora_deseada) || '99') >= ya.slice(0, 2) + ':00'; })
      .sort(function (a, b) { return horaInicio(a.hora_deseada).localeCompare(horaInicio(b.hora_deseada)); });
    var c = l.find(function (x) { return horaInicio(x.hora_deseada) >= ya; }) || l[0];
    if (!c) return R('Ya no tienes más citas hoy. 🙂', 'Ya no tienes más citas hoy.', [btnAgenda()], sug(SUG.man, SUG.abiertas, SUG.libres));
    var cand = c.id_paciente ? { id: txt(c.id_paciente), nombre: nombreCita(c).toUpperCase(), doc: '' } : null; if (cand) ctx.paciente = cand;
    var resto = l.length - 1;
    var bts = [btnAgenda()]; if (cand) bts.unshift({ t: 'Abrir ficha', f: function () { abrirFicha(cand.id); } });
    return R('<p>Sigue <b>' + esc(nombreCita(c).toUpperCase()) + '</b> a las <b>' + esc(horaInicio(c.hora_deseada)) + '</b>' + (txt(c.servicio) ? ' · ' + esc(c.servicio) : '') + '.</p>' + (resto > 0 ? '<p class="ae-nota">Después ' + (resto === 1 ? 'queda 1 cita más' : 'quedan ' + resto + ' citas más') + ' hoy.</p>' : ''),
      'Sigue ' + titulo(nombreCita(c)) + ' ' + horaVoz(c.hora_deseada) + (txt(c.servicio) ? ', ' + txt(c.servicio) : '') + '.' + (resto > 0 ? ' Después ' + (resto === 1 ? 'queda una más.' : 'quedan ' + resto + ' más.') : ''), bts, sug(SUG.tel, SUG.ult, SUG.hoy));
  }

  function respAbiertas() {
    marcar('abiertas'); ctx.tema = 'abiertas';
    var h = hoyISO(), l = atenciones().filter(function (a) { return ABIERTA.test(txt(a.estado_atencion).toLowerCase()); })
      .sort(function (a, b) { return txt(b.fecha_atencion).localeCompare(txt(a.fecha_atencion)); });
    var nombreDe = function (a) { var p = pacPorId(a.id_paciente); return (p ? nombrePac(p) : txt(a.nombre_paciente) || 'Paciente').toUpperCase(); };
    var sugs = sug(SUG.hoy, SUG.sigue, SUG.libres, SUG.man);
    if (!l.length) return R('No tienes atenciones abiertas. 👍', 'No tienes atenciones abiertas.', [], sugs);
    var ant = l.filter(function (a) { return txt(a.fecha_atencion).slice(0, 10) < h; }).length;
    var items = l.slice(0, 10).map(function (a) { return '<li>' + esc(nombreDe(a)) + ' · Consulta ' + esc(a.numero_consulta || '') + ' · ' + esc(fechaCorta(a.fecha_atencion)) + (txt(a.fecha_atencion).slice(0, 10) === h ? ' <i>(hoy)</i>' : '') + '</li>'; }).join('');
    var bts = l.slice(0, 3).map(function (a) { var nom = titulo(nombreDe(a)).split(' ')[0]; return { t: 'Abrir (' + nom + ')', f: function () { abrirAtencion(a.id_paciente, a.id_atencion); } }; });
    var n = l.length, voz = 'Tienes ' + plural(n, 'atención abierta', 'atenciones abiertas') + (ant ? ', ' + ant + ' de días anteriores' : '') + '. ' +
      l.slice(0, 2).map(function (a) { return titulo(nombreDe(a)) + ', del ' + diaCorto(txt(a.fecha_atencion).slice(0, 10)); }).join(' y ') + '.';
    return R('<p>Tienes <b>' + plural(n, 'atención abierta', 'atenciones abiertas') + '</b>' + (ant ? ' (' + ant + ' de días anteriores)' : '') + ':</p><ul>' + items + '</ul><p class="ae-nota">Ábrela y finalízala con el botón de siempre.</p>', voz, bts, sugs);
  }

  function respPaciente(c, que) {
    ctx.tema = 'paciente'; ctx.paciente = c; ctx.que = que;
    var h = hoyISO(), nc = norm(c.nombre), p = c.id ? pacPorId(c.id) : null, nom = titulo(c.nombre), voz, html;
    var suyas = citas().filter(function (x) { return (c.id && txt(x.id_paciente) === c.id) || norm(nombreCita(x)) === nc; });
    var prox = suyas.filter(function (x) { return fechaCita(x) >= h && !CITA_FUERA.test(estadoCita(x)) && !/atendid/.test(estadoCita(x)); })
      .sort(function (a, b) { return (fechaCita(a) + horaInicio(a.hora_deseada)).localeCompare(fechaCita(b) + horaInicio(b.hora_deseada)); })[0];
    var ult = (c.id ? atenciones().filter(function (a) { return txt(a.id_paciente) === c.id && txt(a.fecha_atencion).slice(0, 10) <= h; }) : [])
      .sort(function (a, b) { return (txt(b.fecha_atencion) + txt(b.hora_atencion)).localeCompare(txt(a.fecha_atencion) + txt(a.hora_atencion)); })[0];
    var tel = p ? txt(p.whatsapp || p.celular || p.telefono || p.telefono_celular) : '';
    if (!tel) { var cc = suyas.find(function (x) { return txt(x.whatsapp); }); if (cc) tel = txt(cc.whatsapp); }
    var bts = []; if (c.id) bts.push({ t: 'Abrir ficha', f: function () { abrirFicha(c.id); } });
    var cab = '<p><b>' + esc(c.nombre) + '</b>' + (c.doc ? ' (cédula …' + esc(c.doc.slice(-4)) + ')' : '') + '</p>';
    if (que === 'tel') { marcar('tel');
      if (!tel) return R(cab + '<p>No tiene teléfono registrado.</p>', nom + ' no tiene teléfono registrado.', bts, sug(SUG.prox, SUG.ult));
      var wa = tel.replace(/\D/g, ''); if (/^0\d{9}$/.test(wa)) wa = '593' + wa.slice(1);
      bts.push({ t: 'Escribir por WhatsApp', f: function () { try { window.open('https://wa.me/' + wa, '_blank', 'noopener'); } catch (_) {} } }, { t: 'Copiar número', f: function () { copiar(tel); } });
      return R(cab + '<p>Teléfono / WhatsApp: <b>' + esc(tel) + '</b></p>', 'El teléfono de ' + nom + ' es ' + tel.replace(/\D/g, '').split('').join(' ') + '.', bts, sug(SUG.prox, SUG.ult, SUG.edad)); }
    if (que === 'edad' || que === 'cedula') { marcar('edad');
      var fn = p ? txt(p.fecha_nacimiento).slice(0, 10) : '', edad = '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(fn)) { var a = fn.split('-').map(Number), d = new Date(), e = d.getFullYear() - a[0]; if (d.getMonth() + 1 < a[1] || (d.getMonth() + 1 === a[1] && d.getDate() < a[2])) e--; edad = e < 1 ? 'menos de 1 año' : plural(e, 'año', 'años'); }
      var doc = p ? txt(p.numero_documento || p.cedula) : '';
      return R(cab + '<ul>' + (edad ? '<li>Edad: <b>' + esc(edad) + '</b> (nació el ' + esc(fechaCorta(fn)) + ')</li>' : '<li>No tiene fecha de nacimiento registrada.</li>') + (doc ? '<li>Documento: <b>' + esc(doc) + '</b></li>' : '') + '</ul>',
        que === 'cedula' && doc ? 'La cédula de ' + nom + ' es ' + doc.split('').join(' ') + '.' : (edad ? nom + ' tiene ' + edad + '.' : nom + ' no tiene fecha de nacimiento registrada.'), bts, sug(SUG.prox, SUG.tel, SUG.ult)); }
    var lProx = prox ? 'Próxima cita: <b>' + esc(diaCorto(fechaCita(prox))) + ', ' + esc(horaInicio(prox.hora_deseada)) + '</b>' + (txt(prox.servicio) ? ' · ' + esc(prox.servicio) : '') : 'No tiene citas próximas en la agenda.';
    var lUlt = ult ? 'Última consulta: ' + esc(fechaCorta(ult.fecha_atencion)) + ' (' + esc(txt(ult.estado_atencion).toLowerCase() || 'sin estado') + ')' : (c.soloCita ? 'Aún no está registrada como paciente (vino por la web).' : 'No encuentro consultas anteriores.');
    if (que === 'ultima') { marcar('ult'); voz = ult ? 'La última consulta de ' + nom + ' fue ' + diaBonito(txt(ult.fecha_atencion).slice(0, 10)) + '.' : 'No encuentro consultas anteriores de ' + nom + '.'; html = [lUlt, lProx]; }
    else { marcar('prox'); voz = prox ? 'La próxima cita de ' + nom + ' es ' + diaBonito(fechaCita(prox)) + ' ' + horaVoz(prox.hora_deseada) + '.' : nom + ' no tiene citas próximas en la agenda.'; html = [lProx, lUlt]; }
    if (prox) bts.push(btnAgenda());
    return R(cab + '<ul><li>' + html.join('</li><li>') + '</li></ul>', voz, bts, sug(que === 'ultima' ? SUG.prox : SUG.ult, SUG.tel, SUG.edad));
  }

  function respLibres(rango, horaPedida) {
    marcar('libres'); ctx.tema = 'libres'; if (rango) ctx.rango = rango;
    return cargarLibres().then(function (m) {
      var L = m.libres, sugs = sug(SUG.form, SUG.hoy, SUG.abiertas);
      if (!L.length) return R('No hay horarios libres cargados en la agenda. Puedes abrirlos en <b>Secretaría → Disponibilidad</b>.', 'No hay horarios libres cargados en la agenda.', btnsFormulario(), sugs);
      if (rango) {
        var del = L.filter(function (d) { return d.fecha >= rango[0] && d.fecha <= rango[1]; });
        if (horaPedida) { var hit = del.find(function (d) { return d.hora === horaPedida; });
          if (hit) return R('✅ Sí, ' + esc(diaCorto(hit.fecha)) + ' a las <b>' + esc(horaPedida) + '</b> está libre' + (hit.medico ? ' (' + esc(hit.medico) + ')' : '') + '.', 'Sí, ' + diaBonito(hit.fecha) + ' ' + horaVoz(horaPedida) + ' está libre.', btnsFormulario(), sugs);
          var otras = del.slice(0, 6).map(function (d) { return d.hora; });
          return R('❌ ' + esc(mayus1(rango[2])) + ' a las ' + esc(horaPedida) + ' no está libre.' + (otras.length ? ' Libres ese día: <b>' + esc(otras.join(', ')) + '</b>.' : ' Ese día no tiene horas libres.'),
            mayus1(rango[2]) + ' ' + horaVoz(horaPedida) + ' no está libre.' + (otras.length ? ' Hay libre ' + otras.slice(0, 3).map(horaVoz).join(', ') + '.' : ''), btnsFormulario(), sugs); }
        if (!del.length) { var sig = L[0];
          return R('No tienes horarios libres ' + esc(rango[2]) + '. El próximo libre es <b>' + esc(diaCorto(sig.fecha)) + ' a las ' + esc(sig.hora) + '</b>.', 'No tienes horarios libres ' + rango[2] + '. El próximo libre es ' + diaBonito(sig.fecha) + ' ' + horaVoz(sig.hora) + '.', btnsFormulario(), sugs); }
        L = del;
      }
      var dias = [], idx = {}; L.forEach(function (d) { if (!(d.fecha in idx)) { idx[d.fecha] = dias.length; dias.push({ fecha: d.fecha, horas: [] }); } dias[idx[d.fecha]].horas.push(d.hora); });
      var items = dias.slice(0, 6).map(function (g) { return '<li><b>' + esc(mayus1(diaCorto(g.fecha))) + '</b>: ' + esc(g.horas.slice(0, 6).join(', ')) + (g.horas.length > 6 ? ' y ' + (g.horas.length - 6) + ' más' : '') + '</li>'; }).join('');
      var et = rango ? rango[2] : 'en la agenda';
      var voz = (rango ? mayus1(rango[2]) + ' tienes ' : 'Tienes ') + plural(L.length, 'horario libre', 'horarios libres') + (dias.length > 1 ? ' en ' + dias.length + ' días' : '') + '. El primero, ' + diaBonito(dias[0].fecha) + ' ' + horaVoz(dias[0].horas[0]) + '.';
      return R('<p>' + (rango ? esc(mayus1(et)) + ' tienes ' : 'Tienes ') + '<b>' + plural(L.length, 'horario libre', 'horarios libres') + '</b>' + (dias.length > 1 ? ' en <b>' + dias.length + ' días</b>' : '') + ':</p><ul>' + items + '</ul>' + (dias.length > 6 ? '<p class="ae-nota">…y ' + (dias.length - 6) + ' días más.</p>' : '') +
        '<p class="ae-nota">Las pacientes los ven y reservan en el formulario de citas.</p>', voz, btnsFormulario(), sugs);
    }).catch(function () { return R('No pude leer los horarios libres ahora (revisa el internet). Prueba otra vez en un momento.', 'No pude leer los horarios libres ahora. Prueba otra vez en un momento.', [], []); });
  }

  function respFormulario() {
    marcar('form'); ctx.tema = 'form';
    return R('<p>El <b>formulario de citas</b> es la página donde las pacientes ven los días y horas libres, eligen médico y servicio, y reservan solas. La cita te llega a la agenda.</p><p class="ae-nota">' + esc(FORMULARIO) + '</p>',
      'El formulario de citas es la página donde las pacientes ven los horarios libres y reservan solas. Te dejo el enlace para copiarlo o enviarlo por WhatsApp.', btnsFormulario(), sug(SUG.libres, SUG.hoy));
  }

  function respAyuda() {
    return R('<p>Puedo decirte, por voz o escrito:</p><ul><li>Tus <b>citas</b>: hoy, mañana, el viernes, esta semana; confirmadas o pendientes; quién sigue.</li><li>Los <b>horarios libres</b>: qué días tienes libres, si hay espacio a una hora, y el <b>enlace del formulario</b>.</li>' +
      '<li>De una <b>paciente</b>: próxima cita, última consulta, teléfono, edad, cédula, <b>receta firmada</b>, <b>consulta 1, 2 o la última</b>, <b>resumen de anamnesis</b>, diagnóstico, plan y órdenes.</li><li>Tus <b>atenciones abiertas</b> y cuántos pacientes tienes.</li></ul><p class="ae-nota">Solo leo: no cambio nada. Di «gracias» o «listo» para terminar.</p>',
      'Puedo decirte tus citas, quién sigue, tus horarios libres, el enlace del formulario, datos de una paciente y tus atenciones abiertas.', [], sug(SUG.hoy, SUG.libres, SUG.abiertas));
  }


  /* ---------- datos de la ATENCIÓN (1.2.0): lectura de la historia de ESA paciente, solo al preguntar ---------- */
  var memoHist = {}, lecturasHist = 0;
  function cargarHistorial(id) {
    var m = memoHist[id]; if (m && Date.now() - m.t < 120000) return Promise.resolve(m.d);
    lecturasHist++;
    return fetch(api() + '?accion=iasynHistorialPaciente&id_paciente=' + encodeURIComponent(id) + '&t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { if (!j || j.success !== true || !j.datos) throw new Error((j && j.message) || 'respuesta no válida'); memoHist[id] = { t: Date.now(), d: j.datos }; return j.datos; });
  }
  function campo(o) { for (var i = 1; i < arguments.length; i++) { var v = txt(o && o[arguments[i]]); if (v) return v; } return ''; }
  function corto(t, n) { t = txt(t).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t; }
  function fechaDe(o) { return campo(o, 'fecha_atencion', 'fecha_receta', 'fecha_plan', 'fecha_examen', 'fecha_creacion', 'creado_en').slice(0, 10); }
  var ORD = { primera: 1, primer: 1, uno: 1, '1': 1, segunda: 2, segundo: 2, dos: 2, '2': 2, tercera: 3, tercero: 3, tres: 3, '3': 3, cuarta: 4, cuarto: 4, cuatro: 4, '4': 4, quinta: 5, cinco: 5, '5': 5 };
  function numAtencion(n) { var m = /(atencion|consulta|estacion|cita)( numero| n| no)? (\d{1,2}|primera|primer|uno|segunda|segundo|dos|tercera|tercero|tres|cuarta|cuarto|cuatro|quinta|cinco)\b/.exec(n) || /(primera|segunda|tercera|cuarta|quinta) (atencion|consulta|estacion)/.exec(n);
    if (!m) return /(ultima|ultimo) (atencion|consulta|estacion|vez)|esta atencion|la de hoy/.test(n) ? 'ultima' : 0;
    var w = /^\d|^[a-z]/.test(m[3] || '') && m[3] ? m[3] : m[1]; return ORD[w] || +w || 0; }
  function elegirAtencion(datos, num) {
    var at = (datos.atenciones || []).slice().sort(function (a, b) { return (fechaDe(a) + campo(a, 'hora_atencion')).localeCompare(fechaDe(b) + campo(b, 'hora_atencion')); });
    if (!at.length) return null;
    if (num === 'ultima' || !num) return at[at.length - 1];
    return at.find(function (a) { return +campo(a, 'numero_consulta') === num; }) || at[num - 1] || null;
  }
  function deAtencion(lista, a) { var id = txt(a.id_atencion); return (lista || []).filter(function (x) { return txt(x.id_atencion) === id; }); }
  function respClinico(c, tema, num) {
    ctx.tema = 'paciente'; ctx.paciente = c; marcar('cl-' + tema);
    if (!c.id) return R('<b>' + esc(c.nombre) + '</b> aún no tiene ficha (vino por la web), así que no tiene historia clínica.', titulo(c.nombre) + ' aún no tiene historia clínica.', [], []);
    var nom = titulo(c.nombre), bFicha = { t: 'Abrir ficha', f: function () { abrirFicha(c.id); } };
    var sugs = function () { return sug(['cl-anamnesis', '¿Resumen de la anamnesis?'], ['cl-receta', '¿Tiene receta firmada?'], ['cl-dx', '¿Qué diagnóstico tiene?'], ['cl-plan', '¿Cuál es el plan?'], SUG.prox); };
    return cargarHistorial(c.id).then(function (D) {
      var a = elegirAtencion(D, num);
      var cab = '<p><b>' + esc(c.nombre) + '</b></p>';
      if (tema === 'receta') {
        var rec = (D.recetas || []).slice().sort(function (x, y) { return fechaDe(y).localeCompare(fechaDe(x)); });
        if (num) rec = a ? deAtencion(rec, a) : [];
        var fir = (D.documentos_firmados || []).filter(function (d) { return /receta/i.test(campo(d, 'tipo_documento')) || campo(d, 'id_receta'); });
        if (!rec.length && !fir.length) return R(cab + '<p>No tiene recetas' + (num && a ? ' en la consulta ' + esc(campo(a, 'numero_consulta')) : '') + '.</p>', nom + ' no tiene recetas' + (num ? ' en esa consulta' : '') + '.', [bFicha], sugs());
        var grupos = {}, orden = [];
        rec.forEach(function (r) { var k = campo(r, 'id_receta') || campo(r, 'id_atencion') + fechaDe(r); if (!grupos[k]) { grupos[k] = { id: campo(r, 'id_receta'), at: campo(r, 'id_atencion'), f: fechaDe(r), meds: [] }; orden.push(k); } var md = campo(r, 'medicamento', 'nombre_medicamento'); if (md && grupos[k].meds.length < 4) grupos[k].meds.push(md); });
        var firmaDe = function (g) { return fir.find(function (d) { return (g.id && campo(d, 'id_receta', 'id_documento_origen') === g.id) || (!g.id && campo(d, 'id_atencion') === g.at); }); };
        var items = orden.slice(0, 4).map(function (k) { var g = grupos[k], f = firmaDe(g), ok = f && /firmad/i.test(campo(f, 'estado_firma'));
          return '<li><b>' + esc(fechaCorta(g.f)) + '</b>' + (g.meds.length ? ' · ' + esc(g.meds.join(', ')) : '') + ' · ' + (ok ? '✅ firmada' + (campo(f, 'firmado_en', 'fecha_firma') ? ' el ' + esc(fechaCorta(campo(f, 'firmado_en', 'fecha_firma'))) : '') : '⏳ sin firmar') + '</li>'; }).join('');
        if (!orden.length) items = fir.slice(0, 4).map(function (f) { return '<li>' + esc(fechaCorta(campo(f, 'firmado_en', 'fecha_firma', 'creado_en'))) + ' · ' + esc(campo(f, 'tipo_documento')) + ' · ' + (/firmad/i.test(campo(f, 'estado_firma')) ? '✅ firmada' : '⏳ ' + esc(campo(f, 'estado_firma').toLowerCase() || 'sin firmar')) + '</li>'; }).join('');
        var g0 = grupos[orden[0]], f0 = g0 ? firmaDe(g0) : fir[0], ok0 = f0 && /firmad/i.test(campo(f0, 'estado_firma'));
        var bts = [bFicha]; var url = f0 && campo(f0, 'archivo_url'); if (ok0 && /^https?:/.test(url)) bts.unshift({ t: 'Ver receta firmada', f: function () { try { window.open(url, '_blank', 'noopener'); } catch (_) {} } });
        return R(cab + '<p>Recetas' + (num && a ? ' de la consulta ' + esc(campo(a, 'numero_consulta')) : '') + ':</p><ul>' + items + '</ul>',
          'La última receta de ' + nom + (g0 ? ', del ' + diaCorto(g0.f) : '') + (ok0 ? ', está firmada.' : ', todavía no está firmada.'), bts, sugs());
      }
      if (!a) return R(cab + '<p>No encuentro atenciones' + (num && num !== 'ultima' ? ' con el número ' + esc(num) : '') + '.</p>', 'No encuentro esa atención de ' + nom + '.', [bFicha], sugs());
      var nc = campo(a, 'numero_consulta'), cuando = fechaCorta(fechaDe(a)), est = campo(a, 'estado_atencion').toLowerCase();
      var tit = '<p><b>' + esc(c.nombre) + '</b> · consulta ' + esc(nc || '—') + ' · ' + esc(cuando) + (est ? ' (' + esc(est) + ')' : '') + (campo(a, 'nombre_medico') ? ' · ' + esc(campo(a, 'nombre_medico')) : '') + '</p>';
      var an = deAtencion(D.anamnesis_atenciones, a)[0] || {}, dx = deAtencion(D.diagnosticos, a), pl = deAtencion(D.planes_clinicos, a).slice(-1)[0] || {}, od = deAtencion(D.ordenes_medicas, a);
      var dxTxt = dx.map(function (d) { var t = campo(d, 'descripcion', 'diagnostico'), k = campo(d, 'cie10', 'codigo_cie10'); return (k ? k + ' ' : '') + t + (/si|true|1|principal/i.test(campo(d, 'principal', 'tipo_diagnostico')) ? ' (principal)' : ''); }).filter(Boolean);
      var motivo = campo(an, 'motivo_consulta'), enf = campo(an, 'enfermedad_actual', 'narrativa_generada');
      var plTxt = campo(pl, 'plan_terapeutico', 'indicaciones_paciente', 'plan'), prox = campo(pl, 'proximo_control', 'fecha_proximo_control');
      var odTxt = od.map(function (o) { return campo(o, 'descripcion', 'examen', 'tipo_orden', 'detalle'); }).filter(Boolean);
      if (tema === 'anamnesis') { if (!motivo && !enf) return R(tit + '<p>Esa consulta no tiene anamnesis guardada.</p>', 'Esa consulta no tiene anamnesis guardada.', [bFicha], sugs());
        return R(tit + '<ul>' + (motivo ? '<li><b>Motivo:</b> ' + esc(corto(motivo, 220)) + '</li>' : '') + (enf ? '<li><b>Enfermedad actual:</b> ' + esc(corto(enf, 420)) + '</li>' : '') + '</ul>',
          'Consulta ' + (nc || '') + ' del ' + diaCorto(fechaDe(a)) + '. Motivo: ' + corto(motivo || enf, 160) + '.', [bFicha], sugs()); }
      if (tema === 'dx') return R(tit + (dxTxt.length ? '<ul><li>' + dxTxt.slice(0, 5).map(esc).join('</li><li>') + '</li></ul>' : '<p>Sin diagnóstico guardado en esa consulta.</p>'), dxTxt.length ? 'Diagnóstico: ' + corto(dxTxt[0], 140) + '.' : 'Esa consulta no tiene diagnóstico guardado.', [bFicha], sugs());
      if (tema === 'plan') return R(tit + (plTxt || prox ? '<ul>' + (plTxt ? '<li><b>Plan:</b> ' + esc(corto(plTxt, 400)) + '</li>' : '') + (prox ? '<li><b>Próximo control:</b> ' + esc(fechaCorta(prox) || prox) + '</li>' : '') + '</ul>' : '<p>Sin plan guardado en esa consulta.</p>'), plTxt ? 'Plan: ' + corto(plTxt, 160) + '.' : (prox ? 'Próximo control: ' + fechaCorta(prox) + '.' : 'Esa consulta no tiene plan guardado.'), [bFicha], sugs());
      if (tema === 'ordenes') return R(tit + (odTxt.length ? '<ul><li>' + odTxt.slice(0, 6).map(function (x) { return esc(corto(x, 120)); }).join('</li><li>') + '</li></ul>' : '<p>Sin órdenes en esa consulta.</p>'), odTxt.length ? 'Tiene ' + plural(odTxt.length, 'orden', 'órdenes') + '. ' + corto(odTxt[0], 100) + '.' : 'Esa consulta no tiene órdenes.', [bFicha], sugs());
      /* resumen de la atención */
      var li = []; if (motivo) li.push('<b>Motivo:</b> ' + esc(corto(motivo, 160))); if (dxTxt.length) li.push('<b>Diagnóstico:</b> ' + esc(corto(dxTxt.join('; '), 200))); if (plTxt) li.push('<b>Plan:</b> ' + esc(corto(plTxt, 200))); if (prox) li.push('<b>Próximo control:</b> ' + esc(fechaCorta(prox) || prox)); if (odTxt.length) li.push('<b>Órdenes:</b> ' + odTxt.length);
      var total = (D.atenciones || []).length;
      return R(tit + (li.length ? '<ul><li>' + li.join('</li><li>') + '</li></ul>' : '<p>Esa consulta aún no tiene datos clínicos guardados.</p>') + (total > 1 ? '<p class="ae-nota">Tiene ' + total + ' consultas. Pídeme «la consulta 1», «la 2» o «la última».</p>' : ''),
        'La consulta ' + (nc || '') + ' de ' + nom + ' fue el ' + diaCorto(fechaDe(a)) + (est ? ', ' + est : '') + '.' + (motivo ? ' Motivo: ' + corto(motivo, 120) + '.' : '') + (dxTxt.length ? ' Diagnóstico: ' + corto(dxTxt[0], 100) + '.' : ''), [bFicha], sugs());
    }).catch(function () { return R('No pude leer la historia de ' + esc(nom) + ' ahora (revisa el internet). Prueba otra vez en un momento.', 'No pude leer la historia ahora. Prueba otra vez.', [bFicha], []); });
  }

  /* ---------- entender ---------- */
  var MOTOR = window.AsisMotor([
    { id: 'citas', p: ['que citas tengo', 'mis citas', 'agenda de hoy', 'que pacientes tengo', 'quien viene hoy', 'cuantas consultas tengo', 'turnos'], r: '' },
    { id: 'abiertas', p: ['atenciones abiertas', 'consultas sin finalizar', 'que tengo pendiente de cerrar', 'atenciones pendientes'], r: '' },
    { id: 'libres', p: ['horarios libres', 'disponibilidad', 'dias libres', 'espacios libres', 'turnos disponibles', 'cupos'], r: '' },
    { id: 'form', p: ['formulario de citas', 'enlace para agendar', 'link de citas', 'pagina de citas'], r: '' },
    { id: 'ayuda', p: ['que puedes hacer', 'ayuda', 'como funcionas', 'que sabes'], r: '' },
    { id: 'gracias', s: '-', p: ['gracias', 'muchas gracias', 'chao', 'listo gracias'], r: '' }
  ], [], {});
  var ESCRIBIR = /\b(borra|borrar|borrame|elimina|eliminar|cambia|cambiar|cambiale|modifica|modificar|anula|anular|cancela|cancelar|cancelale|registra|registrar|guarda|guardar|crea|crear|agendame|agendale|ingresa|ingresar|actualiza|actualizar|edita|editar|mueve|mover|reprograma|reprogramar|firmame|firmale)\b|^(por favor )?(firma|firmar) (la|el|esta|este|mi)\b/;
  /* igual que Aura web 1.3.2 (DESP): termina con «gracias Aura», «gracias, nada más», «eso es todo», «chao Aura»… «gracias» sola NO termina */
  var FIN = /(gracias|chao|adios|hasta luego|cierrate|cierra).{0,20}(aura|auro|aurora|nada mas|eso es todo|eso seria todo)|^(nada mas|eso es todo|eso seria todo|apagate|desactivate|termina(r)? la conversacion|ya no (gracias|nada)|cierrate|cierra (la )?(ventana|conversacion)|chao|adios)( |$)/;
  var ultimaVoz = '';
  function esEco(n) { if (!ultimaVoz) return false; var a = norm(ultimaVoz).split(' '), b = n.split(' ').filter(function (w) { return w.length > 2; }); if (b.length < 5) return false; return b.filter(function (w) { return a.indexOf(w) >= 0; }).length / b.length >= 0.85; }
  var LIBRES = /libre|disponib|espacio|cupo|hueco|turnos? (libre|disponible)|puedo (dar|agendar) cita|hay (lugar|campo)|tengo (tiempo|hueco)/;
  var pend = null;

  function rangoFecha(n) {
    var h = hoyISO(), t = ' ' + n + ' ';
    if (/ (esta semana|la semana) /.test(t) && !/ (proxima|siguiente) semana /.test(t)) { var d = new Date(), dom = (7 - d.getDay()) % 7; return [h, sumarDias(h, dom), 'esta semana']; }
    if (/ (proxima|siguiente) semana /.test(t)) { var d2 = new Date(), lun = ((8 - d2.getDay()) % 7) || 7; var a = sumarDias(h, lun); return [a, sumarDias(a, 6), 'la próxima semana']; }
    if (/ (este mes|el mes) /.test(t)) { var dm = new Date(); var fin = Fe.iso(new Date(dm.getFullYear(), dm.getMonth() + 1, 0)); return [h, fin, 'este mes']; }
    if (/ ayer /.test(t)) { var y = sumarDias(h, -1); return [y, y, 'ayer']; }
    var o = Fe.leer(n), f = null;
    if (o.fecha) f = o.fecha;
    else if (o.dsem !== undefined) f = sumarDias(h, (o.dsem - new Date().getDay() + 7) % 7);
    else if (o.dmes) { var dd = new Date(); if (o.mes !== undefined && o.mes >= 0) dd.setMonth(o.mes, o.dmes); else { dd.setDate(o.dmes); if (Fe.iso(dd) < h) { dd.setDate(1); dd.setMonth(dd.getMonth() + 1); dd.setDate(o.dmes); } } f = Fe.iso(dd); }
    if (!f) return null;
    var et = f === h ? 'hoy' : f === sumarDias(h, 1) ? 'mañana' : diaBonito(f);
    return [f, f, et];
  }
  function horaDe(n) { var o = Fe.leer(n); return o.hora && /(a las?|:|\d ?(am|pm)|horas?)/.test(n) ? o.hora : ''; }
  function medicoDe(n) { var vistos = {}; var t = ' ' + n + ' ';
    var nombres = citas().map(function (c) { return txt(c.medico_nombre); }).filter(function (x) { if (!x || vistos[x]) return false; vistos[x] = 1; return true; });
    if (!/ (doctor|doctora|dra|dr|medico|medica) /.test(t)) return null;
    for (var i = 0; i < nombres.length; i++) { var ws = norm(nombres[i]).split(' ').filter(function (w) { return w.length >= 4 && !/^(doctor|doctora)$/.test(w); });
      for (var j = 0; j < ws.length; j++) if (t.indexOf(' ' + ws[j] + ' ') >= 0) return { n: ws[j], nom: titulo(nombres[i]) }; }
    return null; }
  function nombreDicho(texto) { return palabrasNombre(texto).join(' ').toUpperCase(); }

  function preguntar(texto) {
    var r = entender(texto);
    return r;
  }
  function entender(texto) {
    var n = norm(texto);
    if (!n) return R('Dime o escribe tu pregunta. 🙂', '', [], sug(SUG.hoy, SUG.libres, SUG.abiertas));
    var t = ' ' + n + ' ';
    /* 1) respuesta a una pregunta pendiente (sí/no, elegir, «la segunda») */
    if (pend) { var p = pend; pend = null;
      if (p.tipo === 'confirmar') { if (Voz.esSi(texto)) return respPaciente(p.c, p.que); if (Voz.esNo(texto)) return R('Bien. Dime otra vez el nombre, con apellido si puedes.', 'Dime otra vez el nombre, con apellido si puedes.', [], []); }
      if (p.tipo === 'elegir') { var ord = /\b(primer[ao]?|1)\b/.test(n) ? 0 : /\b(segund[ao]|2)\b/.test(n) ? 1 : /\b(tercer[ao]?|3)\b/.test(n) ? 2 : /\b(cuart[ao]|4)\b/.test(n) ? 3 : -1;
        var elegida = ord >= 0 && p.lista[ord] ? p.lista[ord] : buscarEn(p.lista, texto);
        if (elegida) { if (/^cl:/.test(p.que)) { var pq = p.que.split(':'); return respClinico(elegida, pq[1], pq[2] === 'ultima' ? 'ultima' : +pq[2] || 0); } return respPaciente(elegida, p.que); } } }
    /* 2) terminar la conversación */
    if (FIN.test(n)) { conversando = false; var rf = R('Se desactivó la conversación. ¡Que te vaya muy bien! 🌸 Cuando quieras volver a hablar, tócame otra vez.', 'Hasta luego. ¡Que te vaya muy bien!', [], []); rf.cerrar = true; return rf; }
    if (esEco(n)) return null;
    if (/^(gracias|muchas gracias|mil gracias|ok gracias|listo gracias|perfecto gracias|gracias aura)$/.test(n)) return R('¡Con gusto! 😊 ¿Algo más? Para terminar di «Ciérrate Aura».', 'Con gusto. ¿Algo más?', [], sug(SUG.hoy, SUG.libres, SUG.abiertas));
    if (/abiert|sin finalizar|sin cerrar|por finalizar|pendientes? de (cerrar|finalizar)/.test(n)) return respAbiertas();
    if (ESCRIBIR.test(n)) return R('🔒 Solo puedo <b>leer</b> la información. Para cambiar datos, usa el sistema como siempre.', 'Solo puedo leer la información. Para cambiar datos, usa el sistema como siempre.', [btnAgenda()], sug(SUG.hoy, SUG.abiertas));
    if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|aura|hola aura)( |$)/.test(n) && n.split(' ').length <= 3) return R('¡Hola' + (usuario().nombre_completo ? ', ' + esc(titulo(txt(usuario().nombre_completo).split(' ')[0])) : '') + '! ¿Qué quieres saber?', 'Hola. ¿Qué quieres saber?', [], sug(SUG.hoy, SUG.libres, SUG.abiertas));
    if (/que (puedes|sabes) hacer|en que me (ayudas|puedes ayudar)|^ayuda$|como funcionas|que te puedo preguntar/.test(n)) return respAyuda();
    if (/que hora es/.test(n)) { var hm = ahoraHM(); return R('Son las <b>' + hm + '</b>.', 'Son las ' + horaSola(hm) + '.', [], []); }
    if (/que (dia|fecha) es (hoy)?|a cuanto estamos|que dia estamos/.test(n)) return R('Hoy es <b>' + esc(diaBonito(hoyISO()).replace(/^hoy, /, '')) + ' de ' + Fe.MESES[new Date().getMonth()] + '</b>.', 'Hoy es ' + diaBonito(hoyISO()).replace(/^hoy, /, '') + '.', [], sug(SUG.hoy));
    if (/formulario|enlace|link|pagina de citas|como (agendan|reservan|sacan cita)|donde (agendan|reservan)/.test(n) && !/paciente /.test(n)) return respFormulario();
    if (/cuant[oa]s pacientes (tengo|hay|registrad)|total de pacientes|numero de pacientes/.test(n)) { marcar('pacs');
      var P = pacientes(), mes = hoyISO().slice(0, 7), nuevos = P.filter(function (x) { return txt(x.fecha_registro || x.creado_en).slice(0, 7) === mes; }).length;
      return R('Tienes <b>' + plural(P.length, 'paciente registrado', 'pacientes registrados') + '</b>' + (nuevos ? ', ' + plural(nuevos, 'nuevo', 'nuevos') + ' este mes' : '') + '.', 'Tienes ' + plural(P.length, 'paciente registrado', 'pacientes registrados') + (nuevos ? ', ' + nuevos + ' nuevos este mes' : '') + '.', [{ t: 'Ir a Pacientes', f: function () { ir('pacientes'); } }], sug(SUG.hoy, SUG.abiertas)); }

    var rango = rangoFecha(n), horaP = horaDe(n);
    var esSeguimiento = /^(y|e|y para|y el|y la|y los|y las|y de|y en|tambien|y que tal)( |$)/.test(n) || (n.split(' ').length <= 3 && !!rango);
    /* 3) horarios libres */
    if (LIBRES.test(n) || (esSeguimiento && ctx.tema === 'libres' && (rango || horaP))) return respLibres(rango, horaP);
    /* 4) quién sigue */
    if (/quien sigue|a quien (atiendo|me toca)|(siguiente|proxima) (paciente|cita)$|quien viene ahora|quien es la siguiente|la que sigue/.test(n)) return respSigue();
    /* 5) datos de una paciente (con nombre o la del tema anterior) */
    var cl = /receta|\bfirmad|\bfirma de/.test(n) ? 'receta' : /anamnesis|motivo de (la )?consulta|enfermedad actual|resumen de (la )?(anamnesis|historia)/.test(n) ? 'anamnesis' : /diagnostic|cie ?10/.test(n) ? 'dx'
      : /\bplan\b|tratamiento|indicaciones|proximo control/.test(n) ? 'plan' : /\bordenes?\b|laboratorio|examenes (pedidos|mandados|enviados)/.test(n) ? 'ordenes' : '';
    var numA = numAtencion(n); if (!cl && numA) cl = 'atencion';
    if (cl) { var bc = buscarPaciente(texto);
      if (bc.lista.length === 1 && (bc.completo || bc.exacto || !ctx.paciente)) return respClinico(bc.lista[0], cl, numA);
      if (!bc.q.length && ctx.paciente) return respClinico(ctx.paciente, cl, numA);
      if (bc.lista.length > 1) { pend = { tipo: 'elegir', lista: bc.lista, que: 'cl:' + cl + ':' + numA };
        return R('¿De cuál paciente? ', '¿De cuál paciente? ' + bc.lista.map(function (c, i) { return (i + 1) + ', ' + titulo(c.nombre); }).join('. ') + '.', bc.lista.map(function (c) { return { t: c.nombre + (c.doc ? ' …' + c.doc.slice(-4) : ''), f: function () { pend = null; mostrar(respClinico(c, cl, numA)); } }; }), []); }
      if (ctx.paciente && !bc.lista.length) return respClinico(ctx.paciente, cl, numA);
      return R('¿De qué paciente? Dime su nombre, por ejemplo: «' + (cl === 'receta' ? 'receta firmada de' : cl === 'anamnesis' ? 'resumen de la anamnesis de' : 'la consulta 2 de') + ' Rosa Pérez».', '¿De qué paciente? Dime su nombre.', [], []); }
    var que = /telefono|numero|celular|whatsapp|contacto/.test(n) ? 'tel' : /edad|anos tiene|cumple|nacio|fecha de nacimiento/.test(n) ? 'edad' : /cedula|documento/.test(n) ? 'cedula'
      : /(ultima|ultimo) (consulta|atencion|vez|control|cita)|cuando (fue|vino)|cuando la vi|cuando lo vi/.test(n) ? 'ultima'
      : /proxim|siguiente|le toca|cuando (viene|vuelve|regresa|tiene|es)|tiene cita|su cita|cita de |cita para |control de |cuando la veo|cuando lo veo/.test(t) ? 'proxima' : '';
    if (/\b(abre|abrir|abreme|muestrame) (su |la )?ficha\b/.test(n) && ctx.paciente && ctx.paciente.id && !tokensNombre(texto).length) { var cp = ctx.paciente; abrirFicha(cp.id); return R('Abriendo la ficha de <b>' + esc(cp.nombre) + '</b>.', 'Abriendo la ficha de ' + titulo(cp.nombre) + '.', [], []); }
    var pideCitas = /cita|agenda|consultas?|pacientes|turnos?|quien(es)? (viene|vienen|tengo)|que tengo|cuantos tengo|cuantas tengo|confirmad|pendiente|atendid/.test(n);
    var med = medicoDe(n);
    if (que || !(pideCitas || rango)) {
      var b = buscarPaciente(texto);
      if (!b.q.length && que && ctx.paciente && (que !== 'proxima' || !(pideCitas || rango))) return respPaciente(ctx.paciente, que);
      if (b.q.length && !med) {
        if (b.lista.length === 1 && (b.completo || b.exacto)) return respPaciente(b.lista[0], que || 'proxima');
        var dicho = nombreDicho(texto);
        if (b.lista.length === 1) { pend = { tipo: 'confirmar', c: b.lista[0], que: que || 'proxima' };
          return R((b.completo ? '' : 'No encontré a <b>' + esc(dicho) + '</b>. ') + '¿Te refieres a <b>' + esc(b.lista[0].nombre) + '</b>?', (b.completo ? '' : 'No encontré a ' + titulo(dicho) + '. ') + '¿Te refieres a ' + titulo(b.lista[0].nombre) + '?',
            [{ t: '✅ Sí', f: function () { responder('sí'); } }, { t: '❌ No', f: function () { responder('no'); } }], []); }
        if (b.lista.length > 1) { pend = { tipo: 'elegir', lista: b.lista, que: que || 'proxima' };
          var cab = b.completo ? 'Encontré ' + b.lista.length + ' pacientes parecidas. ¿Cuál?' : 'No encontré a <b>' + esc(dicho) + '</b>. ¿Será alguna de estas?';
          return R(cab, (b.completo ? 'Encontré ' + b.lista.length + ' pacientes parecidas. ¿Cuál?' : 'No encontré a ' + titulo(dicho) + '. ¿Será alguna de estas?') + ' ' + b.lista.map(function (c, i) { return (i + 1) + ', ' + titulo(c.nombre); }).join('. ') + '.',
            b.lista.map(function (c) { return { t: c.nombre + (c.doc ? ' …' + c.doc.slice(-4) : ''), f: function () { pend = null; mostrar(respPaciente(c, que || 'proxima')); } }; }), []); }
        if (que) return R('No encontré a <b>' + esc(dicho) + '</b>. Dime el nombre y el apellido, o búscala en Pacientes.', 'No encontré a ' + titulo(dicho) + '. Dime el nombre y el apellido.', [{ t: 'Ir a Pacientes', f: function () { ir('pacientes'); } }], sug(SUG.hoy));
      }
    }
    /* 6) citas (con fecha, estado, médico; o seguimiento «¿y mañana?») */
    var est = /confirmad/.test(n) ? { re: /confirm/, nom: 'confirmadas' } : /pendiente/.test(n) ? { re: /pendiente|sin estado/, nom: 'pendientes' } : /atendid/.test(n) ? { re: /atendid/, nom: 'atendidas' } : null;
    if (pideCitas || rango || med || (esSeguimiento && ctx.tema === 'citas')) { var r = rango || (esSeguimiento && ctx.rango) || [hoyISO(), hoyISO(), 'hoy']; return respCitas(r[0], r[1], r[2], est, med); }
    var m = MOTOR.buscar(texto);
    if (m && m.id === 'citas') return respCitas(hoyISO(), hoyISO(), 'hoy');
    if (m && m.id === 'abiertas') return respAbiertas();
    if (m && m.id === 'libres') return respLibres(null, '');
    if (m && m.id === 'form') return respFormulario();
    if (m && m.id === 'ayuda') return respAyuda();
    if (m && m.id === 'gracias') return R('¡Con gusto! 😊 ¿Algo más?', 'Con gusto. ¿Algo más?', [], []);
    return R('No entendí bien eso. Puedo decirte tus <b>citas</b>, quién sigue, tus <b>horarios libres</b>, el <b>formulario</b>, tus <b>atenciones abiertas</b> y, de una <b>paciente</b>: próxima cita, teléfono, <b>receta firmada</b>, <b>consulta 1, 2 o la última</b>, <b>resumen de anamnesis</b>, diagnóstico y plan.',
      'No entendí bien eso. Pregúntame por tus citas, tus horarios libres, una paciente o tus atenciones abiertas.', [], sug(SUG.hoy, SUG.libres, SUG.abiertas));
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
  function copiar(t) { var ok = function () { estado('📋 Copiado'); }; try { navigator.clipboard.writeText(t).then(ok, function () { viejo(); }); } catch (_) { viejo(); }
    function viejo() { try { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); ok(); } catch (_) {} } }

  /* ---------- pantalla ---------- */
  var CARA = '<path d="M38 40c0-15 10-25 22-25s22 10 22 25c0 9-2 18-5 22H43c-3-4-5-13-5-22z" fill="#5a3426"/><ellipse cx="60" cy="42" rx="14" ry="16" fill="#f3c9a8"/>' +
    '<path d="M46 36c2-10 9-14 16-14 6 0 11 3 13 10-6-1-12-3-16-8-3 5-8 9-13 12z" fill="#5a3426"/><ellipse class="ae-ojo" cx="55" cy="43" rx="2" ry="2.4" fill="#3a2320"/>' +
    '<ellipse class="ae-ojo" cx="65" cy="43" rx="2" ry="2.4" fill="#3a2320"/><circle cx="51" cy="48" r="2.4" fill="#f4a6c4" opacity=".7"/><circle cx="69" cy="48" r="2.4" fill="#f4a6c4" opacity=".7"/>' +
    '<ellipse class="ae-boca" cx="60" cy="51.5" rx="3.5" ry="1.4" fill="#b03a6b"/><path d="M42 24c8-9 28-9 36 0" fill="none" stroke="#c83d82" stroke-width="3" stroke-linecap="round"/>';
  /* muñeca de cuerpo entero: el mismo dibujo de Aura en aurosanax.com */
  var MUNECA = '<svg viewBox="0 0 120 220" aria-hidden="true">' + '<ellipse cx="60" cy="214" rx="30" ry="5" fill="#7d1f4c" opacity=".18"/><g class="ae-cuerpo"><rect x="49" y="150" width="9" height="52" rx="4" fill="#c83d82"/><rect x="62" y="150" width="9" height="52" rx="4" fill="#c83d82"/><path d="M45 200h15v8H43c0-4 1-8 2-8z" fill="#fff" stroke="#e7c98f" stroke-width="1.5"/><path d="M60 200h15c1 0 2 4 2 8H60z" fill="#fff" stroke="#e7c98f" stroke-width="1.5"/><path d="M44 66h32l6 52H38z" fill="#c83d82"/><path d="M36 66c6-5 14-7 24-7s18 2 24 7l8 90H28z" fill="#fff" stroke="#f2c8dc" stroke-width="2"/><path d="M52 62l8 16 8-16" fill="#c83d82"/><path d="M60 78v74" stroke="#f2c8dc" stroke-width="1.5"/><rect x="68" y="98" width="12" height="10" rx="2" fill="none" stroke="#f2c8dc" stroke-width="1.5"/><circle cx="72" cy="86" r="3" fill="#c9a24f"/><path d="M50 66c-4 14-2 26 6 30 6 3 10-2 10-8" fill="none" stroke="#7d1f4c" stroke-width="2" stroke-linecap="round"/><circle cx="66" cy="88" r="3" fill="#7d1f4c"/><path d="M38 72c-6 14-8 30-6 46" stroke="#fff" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M38 72c-6 14-8 30-6 46" stroke="#f2c8dc" stroke-width="1.5" stroke-linecap="round" fill="none"/><circle cx="32" cy="121" r="5" fill="#f3c9a8"/><g class="ae-brazo"><path d="M82 72c10-4 16-14 18-28" stroke="#fff" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M82 72c10-4 16-14 18-28" stroke="#f2c8dc" stroke-width="1.5" stroke-linecap="round" fill="none"/><circle cx="100" cy="40" r="5.5" fill="#f3c9a8"/></g><rect x="56" y="54" width="8" height="10" fill="#f3c9a8"/>' + CARA + '</g></svg>';
  function carita() { return '<svg viewBox="36 12 48 48" aria-hidden="true"><circle cx="60" cy="36" r="24" fill="#fff"/>' + CARA + '</svg>'; }
  var css = '#auraErpBtn{position:fixed;right:8px;bottom:64px;z-index:2147470000;width:66px;height:121px;border:0;padding:0;background:none;cursor:pointer;display:none;filter:drop-shadow(0 8px 14px rgba(125,31,76,.35));-webkit-tap-highlight-color:transparent}' +
    '@media(min-width:900px){#auraErpBtn{right:14px;width:80px;height:147px}}#auraErpBtn.ve{display:block}#auraErpBtn svg{width:100%;height:100%;overflow:visible}#auraErpBtn:focus-visible{outline:3px solid #e7c98f;border-radius:14px}' +
    '#auraErpBtn .ae-cuerpo{animation:aeFlota 3s ease-in-out infinite}#auraErpBtn.habla .ae-cuerpo{animation:aeBaile .6s ease-in-out infinite}' +
    '.ae-brazo{transform-origin:82px 72px;animation:aeSaludo 6s ease-in-out infinite}#auraErpBtn.oye .ae-brazo{animation:none;transform:rotate(-30deg)}' +
    '@keyframes aeFlota{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}@keyframes aeBaile{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-4px) rotate(-2deg)}75%{transform:translateY(-2px) rotate(2deg)}}' +
    '@keyframes aeSaludo{0%,60%,100%{transform:rotate(0)}66%{transform:rotate(-14deg)}72%{transform:rotate(8deg)}78%{transform:rotate(-14deg)}84%{transform:rotate(8deg)}}' +
    '#auraErpBtn.oye{filter:drop-shadow(0 0 10px rgba(29,122,74,.6))}' +
    '#auraErpPanel{position:fixed;right:96px;bottom:24px;z-index:2147483000;width:390px;max-width:calc(100vw - 24px);height:min(640px,calc(100vh - 48px));background:#fff;border-radius:20px;box-shadow:0 14px 40px rgba(43,19,32,.28);display:none;flex-direction:column;overflow:hidden;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#2b1320}' +
    '#auraErpPanel.abierto{display:flex}@media(max-width:767px){#auraErpPanel{inset:0;width:auto;max-width:none;height:auto;border-radius:0}}' +
    '.ae-cab{display:flex;align-items:center;gap:10px;background:linear-gradient(90deg,#7d1f4c,#c83d82);color:#fff;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top))}' +
    '.ae-cab svg{width:42px;height:42px;border-radius:50%;border:2px solid #e7c98f;flex:none}.ae-cab b{font-size:16px}.ae-cab small{display:block;opacity:.9;font-size:12px}' +
    '.ae-cab .ae-tit{flex:1;min-width:0}.ae-cab button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:12px;min-width:40px;height:40px;font-size:18px;cursor:pointer}' +
    '.ae-log{flex:1;overflow-y:auto;padding:12px;-webkit-overflow-scrolling:touch;background:#fff7fb}' +
    '.ae-yo{text-align:right;margin:0 0 8px}.ae-yo span{display:inline-block;background:#f2d4e3;border-radius:14px 14px 4px 14px;padding:7px 11px;max-width:88%;text-align:left}' +
    '.ae-au{background:#fff;border:1.5px solid #f2d4e3;border-radius:14px 14px 14px 4px;padding:9px 12px;margin:0 0 10px}.ae-au p{margin:2px 0 6px}.ae-au ul{margin:0 0 6px;padding-left:18px}.ae-au li{margin:3px 0}' +
    '.ae-nota{font-size:13px;color:#7a5566;word-break:break-word}.ae-bts{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 2px}.ae-bts button{border:0;background:#7d1f4c;color:#fff;border-radius:999px;padding:7px 12px;font:600 13.5px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;min-height:36px}' +
    '.ae-tm{font-size:12.5px;color:#7a5566;margin-top:6px}.ae-sgs{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.ae-sgs button{border:1.5px solid #c83d82;background:#fff;color:#a82f68;border-radius:999px;padding:5px 10px;font:13px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;cursor:pointer;min-height:32px}' +
    '.ae-est{font-size:12.5px;color:#1d7a4a;padding:4px 12px 0;min-height:18px}.ae-est.mal{color:#b3261e}' +
    '.ae-pie{display:flex;gap:8px;align-items:center;padding:8px 10px 10px;padding-bottom:max(10px,env(safe-area-inset-bottom));border-top:1px solid #f2d4e3}' +
    '.ae-pie input{flex:1;min-width:0;font-size:16px;border:1.5px solid #ddd;border-radius:999px;padding:9px 13px;outline:none}.ae-pie input:focus{border-color:#c83d82}' +
    '#aeMic{border:0;background:#c83d82;color:#fff;border-radius:999px;padding:0 14px;height:44px;font-weight:700;font-size:15px;cursor:pointer;flex:none;white-space:nowrap}#aeMic.oye{background:#1d7a4a;animation:aeLat 1s infinite}#aeMic.conv{background:#1d7a4a}' +
    '#aeEnv{border:0;background:#7d1f4c;color:#fff;border-radius:50%;width:44px;height:44px;font-size:17px;cursor:pointer;flex:none}@keyframes aeLat{50%{box-shadow:0 0 0 6px rgba(29,122,74,.25)}}' +
    '.ae-boca{transform-origin:center;transform-box:fill-box}svg.habla .ae-boca,#auraErpBtn.habla .ae-boca{animation:aeBoca .22s infinite alternate}@keyframes aeBoca{to{transform:scaleY(3)}}' +
    '.ae-ojo{transform-origin:center;transform-box:fill-box;animation:aeParp 4.5s infinite}@keyframes aeParp{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}' +
    '@media(prefers-reduced-motion:reduce){#auraErpBtn .ae-cuerpo,.ae-brazo,.ae-ojo{animation:none}}' +
'.ae-globo{position:fixed;right:96px;bottom:90px;z-index:2147469999;width:min(270px,calc(100vw - 110px));background:#fff;color:#2b1320;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:11px 30px 10px 13px;border-radius:18px 18px 4px 18px;box-shadow:0 10px 28px rgba(125,31,76,.18);border:1px solid #f2d4e3;cursor:pointer;display:none}' +
    '.ae-globo.ve{display:block}.ae-globo b{display:block;color:#a82f68;margin-bottom:2px}.ae-globo small{display:block;color:#7a5566;font-size:12px;margin-top:5px}.ae-globo .ae-gx{position:absolute;top:4px;right:6px;border:0;background:none;color:#9b7a8a;font-size:16px;cursor:pointer;width:26px;height:26px}' +
    '@media(min-width:900px){.ae-globo{right:110px;bottom:110px}}' +
        '#auraErpCfg .aum-item{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #e5e7eb;border-radius:16px;padding:12px 14px;background:#fff}#auraErpCfg .aum-item b{display:block}#auraErpCfg .aum-item small{color:#64748b}#auraErpCfg .aum-item.off{background:#f8fafc;opacity:.85}' +
    '#auraErpCfg .aum-switch{position:relative;width:52px;height:30px;flex:0 0 auto}#auraErpCfg .aum-switch input{opacity:0;width:0;height:0}#auraErpCfg .aum-slider{position:absolute;inset:0;border-radius:999px;background:#cbd5e1;transition:.2s;cursor:pointer}' +
    '#auraErpCfg .aum-slider:before{content:"";position:absolute;width:24px;height:24px;left:3px;top:3px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2);transition:.2s}#auraErpCfg input:checked+.aum-slider{background:#15803d}#auraErpCfg input:checked+.aum-slider:before{transform:translateX(22px)}';
  /* globito de consejos, como en aurosanax.com: una sola vez por sesión, se puede cerrar */
  var CONSEJOS = [['📅', '¿Cuántas citas tienes hoy?', '¿Qué citas tengo hoy?'], ['🕒', '¿Qué días tienes libres?', '¿Qué días tengo libres?'],
    ['👩', '¿Cuándo le toca a una paciente?', ''], ['📂', '¿Tienes atenciones sin finalizar?', '¿Atenciones abiertas?'], ['💊', '¿Tiene receta firmada?', '¿Receta firmada de…?'], ['✕', 'Para terminar la conversación', '']];
  var globo = null, iConsejo = 0, tGlobo = null;
  function pintarGlobo() { var c = CONSEJOS[iConsejo]; globo.querySelector('.ae-gt').innerHTML = '<b>' + c[0] + ' ' + esc(c[1]) + '</b>' + (c[0] === '✕' ? 'Solo di: «Ciérrate Aura» o «Gracias Aura»' : 'Pregúntame: «' + esc(c[2] || '¿Cuándo le toca a Rosa…?') + '»') + '<small>' + (iConsejo + 1) + ' de ' + CONSEJOS.length + ' · toca aquí para empezar</small>'; }
  function mostrarGlobo() { try { if (sessionStorage.getItem('aurosanax_aura_erp_globo') === '1') return; sessionStorage.setItem('aurosanax_aura_erp_globo', '1'); } catch (_) {}
    if (!btn.classList.contains('ve') || panel.classList.contains('abierto')) return;
    iConsejo = 0; pintarGlobo(); globo.classList.add('ve'); var n = 0;
    tGlobo = setInterval(function () { if (++n >= CONSEJOS.length * 2) { cerrarGlobo(); return; } iConsejo = (iConsejo + 1) % CONSEJOS.length; pintarGlobo(); }, 5000); }
  function cerrarGlobo() { if (tGlobo) clearInterval(tGlobo); tGlobo = null; if (globo) globo.classList.remove('ve'); }
  var btn, panel, log, est, inp, mic, bVoz, iniciado = false, reintento = 0, conversando = false, silencios = 0;
  function silencio() { try { return localStorage.getItem('aurosanax_aura_erp_silencio') === '1'; } catch (_) { return false; } }
  function construir() {
    if (iniciado) return; iniciado = true;
    var st = document.createElement('style'); st.id = 'auraErpCSS'; st.textContent = css; document.head.appendChild(st);
    btn = document.createElement('button'); btn.id = 'auraErpBtn'; btn.type = 'button'; btn.title = 'Aura · pregúntame por tus citas'; btn.setAttribute('aria-label', 'Abrir Aura, asistente de voz'); btn.innerHTML = MUNECA;
    btn.onclick = function () { panel.classList.contains('abierto') ? cerrar() : abrir(); };
    panel = document.createElement('div'); panel.id = 'auraErpPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Aura, asistente de voz');
    panel.innerHTML = '<div class="ae-cab">' + carita() + '<div class="ae-tit"><b>Aura</b><small>Asistente del consultorio · solo lectura</small></div><button type="button" id="aeVoz" aria-label="Voz encendida o apagada"></button><button type="button" id="aeCerrar" aria-label="Cerrar">✕</button></div>' +
      '<div class="ae-log" id="aeLog" aria-live="polite"></div><div class="ae-est" id="aeEst"></div>' +
      '<form class="ae-pie" id="aeForm"><button type="button" id="aeMic">🎤 Hablar</button><input id="aeInp" type="text" placeholder="Escribe tu pregunta…" autocomplete="off" enterkeyhint="send" aria-label="Pregunta"><button type="submit" id="aeEnv" aria-label="Enviar">➤</button></form>';
    document.body.appendChild(btn); document.body.appendChild(panel);
    globo = document.createElement('div'); globo.className = 'ae-globo'; globo.setAttribute('role', 'status');
    globo.innerHTML = '<button type="button" class="ae-gx" aria-label="Cerrar consejo">✕</button><div class="ae-gt"></div>';
    document.body.appendChild(globo);
    globo.querySelector('.ae-gx').onclick = function (e) { e.stopPropagation(); cerrarGlobo(); };
    globo.onclick = function () { var q = CONSEJOS[iConsejo][2]; cerrarGlobo(); if (q) { abrir(true); conversando = !Voz.IOS && Voz.puedeOir; pintarMic(); responder(q); } else abrir(); };
    log = panel.querySelector('#aeLog'); est = panel.querySelector('#aeEst'); inp = panel.querySelector('#aeInp'); mic = panel.querySelector('#aeMic'); bVoz = panel.querySelector('#aeVoz');
    panel.querySelector('#aeCerrar').onclick = cerrar;
    panel.querySelector('#aeForm').onsubmit = function (e) { e.preventDefault(); var v = inp.value; inp.value = ''; if (txt(v)) responder(v); };
    mic.onclick = function () { if (conversando || Voz.oyendo) { pausar('⏸️ Pausaste · toca «Hablar» para seguir'); return; } conversando = true; silencios = 0; reintento = 0; pintarMic(); escuchar(); };
    Voz.silencio = silencio(); pintarVoz();
    bVoz.onclick = function () { Voz.silencio = !Voz.silencio; try { localStorage.setItem('aurosanax_aura_erp_silencio', Voz.silencio ? '1' : '0'); } catch (_) {} if (Voz.silencio) Voz.callar(); pintarVoz(); };
    Voz.onHabla = function (si) { btn.classList.toggle('habla', !!si); panel.querySelectorAll('.ae-cab svg').forEach(function (s) { s.classList.toggle('habla', !!si); }); };
  }
  function pintarVoz() { bVoz.textContent = Voz.silencio ? '🔇' : '🔊'; bVoz.title = Voz.silencio ? 'Voz apagada' : 'Voz encendida'; }
  function pintarMic() { mic.textContent = conversando ? '⏸️ Pausar' : '🎤 Hablar'; mic.classList.toggle('conv', conversando); }
  function estado(m, mal) { est.textContent = m || ''; est.className = 'ae-est' + (mal ? ' mal' : ''); }
  function pausar(m) { conversando = false; Voz.parar(); mic.classList.remove('oye'); btn.classList.remove('oye'); pintarMic(); estado(m || ''); }
  /* tocar la muñeca = saluda y YA ESTÁ ESCUCHANDO (conversación corrida, como Aura web 1.3.2).
     iPhone: Safari exige un toque para el micrófono: la primera vez se toca «Hablar»; después sigue sola. */
  function abrir(sinVoz) { cerrarGlobo(); var nuevo = !panel.classList.contains('abierto'); panel.classList.add('abierto');
    if (!nuevo || sinVoz) return;
    var hola = Voz.IOS || !Voz.puedeOir
      ? '¡Hola! Soy <b>Aura</b> 🌸 Pregúntame por tus citas, tus horarios libres, una paciente o tus atenciones abiertas.<br>📱 Toca <b>🎤 Hablar</b> una vez y conversamos seguido.<br>✕ Para terminar di «Ciérrate Aura» o «Gracias Aura».'
      : '¡Hola! Soy <b>Aura</b> 🌸 Ya te estoy escuchando: pregúntame por tus citas, tus horarios libres, una paciente o tus atenciones abiertas.<br>🟢 Cuando el botón esté verde, habla.<br>✕ Para terminar di «Ciérrate Aura» o «Gracias Aura».';
    if (Voz.IOS || !Voz.puedeOir) { conversando = false; mostrar(R(hola, Voz.puedeOir ? 'Hola, soy Aura. Toca hablar y conversamos.' : '', [], sug(SUG.hoy, SUG.libres, SUG.abiertas))); pintarMic(); return; }
    conversando = true; silencios = 0; reintento = 0; pintarMic();
    mostrar(R(hola, 'Hola, soy Aura. Ya te estoy escuchando, hazme tu pregunta.', [], sug(SUG.hoy, SUG.libres, SUG.abiertas))); }
  function cerrar() { panel.classList.remove('abierto'); conversando = false; Voz.callar(); Voz.parar(); pintarMic(); estado(''); btn.classList.remove('oye'); }
  function mostrar(r) {
    if (r && typeof r.then === 'function') { var tmp = document.createElement('div'); tmp.className = 'ae-au'; tmp.innerHTML = '<p class="ae-nota">Buscando…</p>'; log.appendChild(tmp); log.scrollTop = log.scrollHeight;
      r.then(function (x) { tmp.remove(); mostrar(x); }); return; }
    var d = document.createElement('div'); d.className = 'ae-au'; d.innerHTML = r.html;
    if (r.botones.length) { var b = document.createElement('div'); b.className = 'ae-bts'; r.botones.forEach(function (x) { var e = document.createElement('button'); e.type = 'button'; e.textContent = x.t; e.onclick = x.f; b.appendChild(e); }); d.appendChild(b); }
    if (r.sug.length) { var tm = document.createElement('div'); tm.className = 'ae-tm'; tm.textContent = 'También puedes preguntarme:'; d.appendChild(tm);
      var s = document.createElement('div'); s.className = 'ae-sgs'; r.sug.forEach(function (x) { var e = document.createElement('button'); e.type = 'button'; e.textContent = x; e.onclick = function () { responder(x); }; s.appendChild(e); }); d.appendChild(s); }
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    if (r.cerrar) { var cierra = function () { setTimeout(cerrar, 900); }; if (r.voz) { ultimaVoz = r.voz; Voz.hablar(r.voz, cierra); } else cierra(); return; }
    var seguir = function () { if (conversando && panel.classList.contains('abierto')) setTimeout(function () { if (conversando && !Voz.oyendo) escuchar(true); }, 350); else pintarMic(); };
    if (r.voz) { ultimaVoz = r.voz; Voz.hablar(r.voz, seguir); } else seguir();
  }
  function responder(texto) {
    var y = document.createElement('div'); y.className = 'ae-yo'; y.innerHTML = '<span>' + esc(texto) + '</span>'; log.appendChild(y);
    var r; try { r = preguntar(texto); } catch (e) { console.warn('AURA ERP:', e); r = R('Algo no salió bien al leer los datos. Prueba otra vez.', '', [], []); }
    if (r === null) { y.remove(); if (conversando) escuchar(true); return; } /* era el eco de su propia voz */
    estado(''); mostrar(r); if (!conversando) pintarMic();
  }
  function escuchar(seguido) {
    if (Voz.oyendo) return;
    mic.classList.add('oye'); btn.classList.add('oye');
    Voz[seguido ? 'escucharSeguido' : 'escuchar']({
      estado: function (tipo, m) { estado(tipo === 'parcial' ? '🟢 «' + String(m).slice(-40) + '»' : m, tipo === 'error'); if (tipo === 'error' || tipo === 'teclado') { pausar(m); if (tipo === 'teclado') inp.focus(); } },
      final: function (t) { mic.classList.remove('oye'); btn.classList.remove('oye'); reintento = 0; silencios = 0; responder(t); },
      nada: function (motivo) { mic.classList.remove('oye'); btn.classList.remove('oye');
        if (!conversando) { pintarMic(); return; }
        if (motivo === 'pausa-ios') { pausar('🎤 Toca «Hablar» para responderme'); return; }
        /* Aura b35: en Android, si hubo silencio, avisa una vez «acércate un poco» y vuelve a escuchar */
        if (!Voz.IOS && reintento < 1 && (motivo === 'silencio' || motivo === 'no-oyo')) { reintento++; estado('🔉 No te escuché bien. Acércate un poco al teléfono…');
          Voz.hablar('No te escuché bien. Acércate un poco al teléfono y vuelve a decirme.', function () { setTimeout(function () { if (conversando) escuchar(true); }, 300); }); return; }
        silencios++; reintento = 0;
        pausar(Voz.puedeOir ? '🎤 Micrófono en pausa · toca «Hablar» o escríbeme' : ''); }
    });
  }

  /* ---------- encendido / apagado (solo administrador, sin programar) ---------- */
  function cfg() { return window.auroConfiguracionCentro || {}; }
  function activo() { return txt(cfg().asistente_voz_activo).toUpperCase() !== 'NO'; }
  function actualizarVisible() { if (!btn) return; var ve = conSesion() && activo(); btn.classList.toggle('ve', ve); if (!ve) cerrarGlobo(); if (!ve && panel.classList.contains('abierto')) cerrar(); }
  function pintarCfg() {
    var pantalla = document.getElementById('configuracion'); if (!pantalla) return;
    var box = document.getElementById('auraErpCfg');
    if (rol() !== 'ADMINISTRADOR') { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'auraErpCfg'; box.className = 'cardx p-4'; box.style.marginTop = '16px';
      var ancla = document.getElementById('auroRecetasConfigCard') || document.getElementById('auroModulosCard'); if (ancla) ancla.insertAdjacentElement('afterend', box); else pantalla.appendChild(box); }
    box.innerHTML = '<h5 class="fw-bold mb-1"><i class="bi bi-mic me-2"></i>Asistente de voz «Aura»</h5><p class="text-muted mb-3">Responde por voz o escrito: citas, horarios libres, formulario, datos de pacientes y atenciones abiertas. <b>Solo lee</b>, no cambia ningún dato.</p>' +
      '<div class="aum-item' + (activo() ? '' : ' off') + '"><div><b>Aura · asistente de voz</b><small>' + (activo() ? 'Encendido' : 'Apagado') + ' · celular, iPhone y computadora</small></div><label class="aum-switch" title="' + (activo() ? 'Apagar' : 'Encender') + ' el asistente"><input type="checkbox" id="auraErpCfgSw"' + (activo() ? ' checked' : '') + '><span class="aum-slider"></span></label></div>';
    box.querySelector('#auraErpCfgSw').onchange = function () { guardarCfg(this.checked, this); };
  }
  async function guardarCfg(on, sw) {
    sw.disabled = true;
    try {
      var r = await fetch(api(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'guardarConfiguracion', data: { clave: 'asistente_voz_activo', valor: on ? 'SI' : 'NO', descripcion: 'Asistente de voz Aura (solo lectura) visible en el ERP', modulo: 'asistente', tipo_dato: 'texto', estado: 'Activo' } }) });
      var j = null; try { j = await r.json(); } catch (_) {}
      if (!j || j.success === false) throw new Error((j && j.message) || 'El servidor no confirmó el cambio.');
      if (window.auroConfiguracionCentro && typeof window.auroConfiguracionCentro === 'object') window.auroConfiguracionCentro.asistente_voz_activo = on ? 'SI' : 'NO'; else window.auroConfiguracionCentro = { asistente_voz_activo: on ? 'SI' : 'NO' };
      if (typeof window.auroAvisoPremiumV1 === 'function') window.auroAvisoPremiumV1('Asistente de voz ' + (on ? 'encendido' : 'apagado') + '.');
    } catch (e) { if (typeof window.auroAvisoPremiumV1 === 'function') window.auroAvisoPremiumV1('No se guardó el cambio: ' + e.message, { titulo: 'Asistente de voz', icono: '❌', color: '#b91c1c' }); }
    finally { sw.disabled = false; pintarCfg(); actualizarVisible(); }
  }

  function iniciar() {
    construir(); actualizarVisible();
    setTimeout(function () { actualizarVisible(); mostrarGlobo(); }, 4000);
    setInterval(actualizarVisible, 1500);
    var o = window.showScreen; if (typeof o === 'function' && !o.__auraErp) { var w = function (id) { var r = o.apply(this, arguments); if (id === 'configuracion') setTimeout(pintarCfg, 80); return r; }; w.__auraErp = true; window.showScreen = w; }
  }
  window.AuraERP = { version: VERSION, preguntar: function (t) { return preguntar(t); }, abrir: function () { abrir(); }, cerrar: function () { cerrar(); }, _buscarPaciente: buscarPaciente,
    _lecturasLibres: function () { return lecturasLibres; }, _lecturasHist: function () { return lecturasHist; }, _conversando: function () { return conversando; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
