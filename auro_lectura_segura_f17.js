/* AUROSANAX FASE 17 (borrador) · Lectura segura de la consulta. 1.0.0 — 24/12/2026
 * 1) Mientras una pestaña trae lo guardado, no se puede escribir en ella (antes se borraba lo escrito).
 * 2) Si no se pudo traer lo guardado, avisa y ofrece «Cargar otra vez».
 * 3) Si se guarda así, primero mira la base: si ya había datos que no están en pantalla, no los pisa.
 * 4) Anamnesis: si la base no confirma el guardado, avisa y ofrece «Guardar otra vez».
 * Con la lectura normal no cambia nada de lo que se envía. No toca firma, receta ni certificado.
 * Freno: localStorage auro_sin_lectura_segura = '1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  if (w.__auroLecturaSegura || !w.fetch || !w.Response) return;
  try { if (localStorage.getItem('auro_sin_lectura_segura') === '1') return; } catch (_e) {}
  w.__auroLecturaSegura = true;

  function t(v) { return String(v == null ? '' : v).trim(); }
  function atencion() { try { return t(w.getIdAtencionActiva && w.getIdAtencionActiva()); } catch (_e) { return ''; } }
  function epoca() { try { return t(w.getContextoAtencionEpoch && w.getContextoAtencionEpoch()); } catch (_e) { return ''; } }
  function clave(m, id) { return m + '|' + id + '|' + epoca(); }

  var M = {
    plan: { panel: 'hc_plan', nombre: 'el Plan', lee: ['buscarPlanPorAtencion'], guarda: ['guardarPlanClinico', 'editarPlanClinico'], espera: true,
      campos: ['medicamentos_plan', 'ordenes_medicas', 'interconsulta', 'plan_terapeutico', 'receta_medica', 'evaluaciones_plan', 'indicaciones_paciente', 'proximo_control'],
      cargar: function (id) { w.__auroPlanAtencionRenderizada = ''; return w.cambiarPlanPorAtencion(id); } },
    examen: { panel: 'hc_examen', nombre: 'el Examen físico', lee: ['buscarExamenFisicoPorAtencion'], guarda: ['guardarExamenFisico', 'editarExamenFisico'], espera: true, id: 'id_examen',
      campos: ['peso_kg', 'talla_cm', 'presion_arterial', 'frecuencia_cardiaca', 'frecuencia_respiratoria', 'temperatura', 'saturacion', 'examen_fisico', 'examen_general'],
      cargar: function (id) { return w.auroCargarExamenFisicoDesdeSheetsPorAtencion(id); } },
    dx: { panel: 'hc_diagnostico', nombre: 'el Diagnóstico', lee: ['listarDiagnosticosPorAtencion'], guarda: ['guardarDiagnosticos'], lista: true,
      enEdicion: function () { var b = d.getElementById('auroDxGuardarCambiosAbiertosBtn'); return !!(b && b.offsetParent); },
      cargar: function (id) { try { w.auroDxCancelarEdicionDiagnosticoAbierto(); } catch (_e) {} return w.auroDiagnosticos.cargar(id, true); } },
    anamnesis: { panel: 'hc_anamnesis', nombre: 'la Anamnesis', lee: ['buscarAnamnesisPorAtencion'], guarda: ['guardarAnamnesisAtencion', 'editarAnamnesisAtencion'],
      campos: ['motivo_consulta', 'enfermedad_actual', 'narrativa_generada'],
      cargar: function (id) { return w.auroAnamnesis.cargarAnamnesisTemporal(id); } },
    obstetricia: { panel: 'hc_obstetricia', nombre: 'Obstetricia', lee: ['listarObstetricia'], espera: true, global: true, cierra: true,
      cargar: function () { return w.AurosanaxObstetricia.cargar(true); } },
    estetica: { panel: 'hc_estetica', nombre: 'Estética', lee: ['listarEstetica'], espera: true, global: true, cierra: true,
      cargar: function () { return w.auroEsteticaCargarContextoActual({ forzar: true }); } },
    pediatria: { panel: 'hc_pediatria', nombre: 'Pediatría', lee: ['iasynHistorialPaciente', 'obtenerPediatriaAtencion', 'listarPediatriaPaciente'], espera: true, global: true, sinAviso: true }
  };
  var POR_LECTURA = {}, POR_GUARDADO = {};
  Object.keys(M).forEach(function (k) {
    M[k].lee.forEach(function (a) { POR_LECTURA[a] = k; });
    (M[k].guarda || []).forEach(function (a) { POR_GUARDADO[a] = k; });
  });

  /* estado por pestaña + consulta + entrada: n = lecturas en camino, lista = ya se leyó una vez, falla = no se pudo leer */
  var E = {}, sinConfirmar = '';
  function est(k) { return E[k] || (E[k] = { n: 0, lista: false, falla: false, desde: Date.now(), fin: 0 }); }

  /* ---------- lo que se ve ---------- */
  function aviso(m, id, texto, boton, alPulsar) {
    var p = d.getElementById(M[m].panel); if (!p) return;
    var a = d.getElementById(id);
    if (!texto) { if (a) a.remove(); return; }
    if (a && a.getAttribute('data-x') === texto) return;
    if (a) a.remove();
    a = d.createElement('div'); a.id = id; a.setAttribute('role', 'status'); a.setAttribute('data-x', texto);
    a.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 12px;padding:10px 14px;border:1px solid #f0d9a8;border-left:4px solid #d9a441;' +
      'border-radius:12px;background:#fffaf0;color:#5b4312;font-size:14px;line-height:1.4';
    var s = d.createElement('span'); s.style.cssText = 'flex:1 1 220px'; s.textContent = texto; a.appendChild(s);
    if (boton) {
      var b = d.createElement('button'); b.type = 'button'; b.textContent = boton;
      b.style.cssText = 'border:1px solid #d9a441;border-radius:999px;background:#fff;color:#5b4312;padding:8px 14px;font-size:14px;cursor:pointer';
      b.onclick = alPulsar; a.appendChild(b);
    }
    p.parentNode.insertBefore(a, p);
  }
  function visible(m) { var p = d.getElementById(M[m].panel); return !!(p && p.classList.contains('active')); }
  function pintar() {
    var id = atencion();
    Object.keys(M).forEach(function (m) {
      var p = d.getElementById(M[m].panel); if (!p) return;
      var e = id && E[clave(m, id)], ver = visible(m);
      var cargando = !!(e && M[m].espera && !e.lista && (e.n > 0 || Date.now() - e.fin < 250) && Date.now() - e.desde < 20000);
      var cerrada = !!(e && M[m].cierra && e.falla && !cargando);
      if (cargando || cerrada) { if (!p.hasAttribute('data-auro-f17')) { p.setAttribute('data-auro-f17', ''); p.setAttribute('inert', ''); p.style.opacity = '.55'; p.style.pointerEvents = 'none'; } }
      else if (p.hasAttribute('data-auro-f17')) { p.removeAttribute('data-auro-f17'); p.removeAttribute('inert'); p.style.opacity = ''; p.style.pointerEvents = ''; }
      if (e && !cargando && !e.lista && e.n === 0) e.lista = true;
      var texto = '', boton = '';
      if (ver && cargando && Date.now() - e.desde > 400) texto = 'Cargando lo guardado… un momento.';
      else if (ver && e && e.falla && !cargando && !M[m].sinAviso) {
        texto = 'No se pudo cargar lo guardado de ' + M[m].nombre.replace(/^el /, '') + '. Puede que esta consulta ya tenga datos: cárguela otra vez antes de escribir.';
        boton = 'Cargar otra vez';
      }
      aviso(m, 'auroF17_' + m, texto, boton, function () { recargar(m); });
    });
    var ana = sinConfirmar && sinConfirmar === id + '|' + epoca() && visible('anamnesis');
    aviso('anamnesis', 'auroF17_confirma', ana ? 'La base no confirmó el guardado de la Anamnesis. Lo escrito sigue en pantalla.' : '', 'Guardar otra vez', function () {
      sinConfirmar = ''; pintar(); try { w.guardarAnamnesisPorAtencion(); } catch (_e) {}
    });
  }
  function recargar(m) {
    var id = atencion(); if (!id) return;
    var k = clave(m, id), p = d.getElementById(M[m].panel);
    var escrito = !M[m].cierra && p && Array.prototype.some.call(p.querySelectorAll('textarea,input[type=text],input[type=number]'), function (e) { return e.__auroF17 === k && t(e.value); });
    var seguir = function (si) {
      if (!si || clave(m, atencion()) !== k) return;
      /* el aviso de falla se quita solo cuando la lectura nueva llega bien */
      var e = est(k); e.lista = false; e.recarga = true; e.desde = Date.now(); pintar();
      try { Promise.resolve(M[m].cargar(id)).catch(function () {}); } catch (_e) {}
    };
    if (M[m].enEdicion && M[m].enEdicion()) escrito = true;
    if (!escrito) return seguir(true);
    var q = 'Se mostrará lo guardado y se quitará lo que acaba de escribir en esta pestaña. ¿Continuar?';
    Promise.resolve(typeof w.iasynSiNo === 'function' ? w.iasynSiNo(q) : w.confirm(q)).then(seguir);
  }
  d.addEventListener('input', function (ev) {
    var id = atencion(), p = ev.target && ev.target.closest && ev.target.closest('.clinical-panel'); if (!id || !p) return;
    Object.keys(M).forEach(function (m) { if (M[m].panel === p.id) ev.target.__auroF17 = clave(m, id); });
  }, true);

  /* ---------- lo guardado frente a lo que se envía ---------- */
  function limpioTxt(v) { return t(typeof v === 'object' && v ? JSON.stringify(v) : v).toLowerCase(); }
  function vacio(x) { return ['', '[]', '{}', '""', 'null', '[""]', '0'].indexOf(x) >= 0; }
  function codigo(r) { return t(r && (r.codigo_cie10 || r.codigo || r.diagnostico_cie10)).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function registros(j) { return Array.isArray(j) ? j : j && Array.isArray(j.data) ? j.data : j && Array.isArray(j.registros) ? j.registros : null; }
  /* true = hay datos guardados que la pantalla no conoce */
  function pisaria(m, j, data) {
    if (M[m].lista) {
      var g = (registros(j) || []).filter(function (r) { return !/anulad|inactiv/i.test(t(r.estado)); }).map(codigo).filter(Boolean);
      var env = (data.registros || data.diagnosticos || []).map(codigo);
      return g.length > 0 && !g.some(function (c) { return env.indexOf(c) >= 0; });
    }
    var r = j && (j.data || j.anamnesis) || j || {};
    if (M[m].id && t(r[M[m].id]) && t(data[M[m].id]) === t(r[M[m].id])) return false;
    var llenos = M[m].campos.filter(function (c) { return !vacio(limpioTxt(r[c])); });
    if (!llenos.length) return false;
    return !llenos.some(function (c) { return m !== 'examen' && limpioTxt(data[c]).indexOf(limpioTxt(r[c]).slice(0, 60)) >= 0; });
  }
  function fallo(j) { return !!(j && j.success === false); }

  /* ---------- pedidos ---------- */
  var pedir = w.fetch;
  function direccion(u) { return typeof u === 'string' ? u : t(u && (u.url || u.href)); }
  function parametro(u, n) { var x = new RegExp('[?&]' + n + '=([^&]*)').exec(u); try { return x ? decodeURIComponent(x[1]) : ''; } catch (_e) { return ''; } }
  function noGuardado(mensaje) {
    if (typeof w.iasynNotificar === 'function') w.iasynNotificar(mensaje, 'aviso', 9000);
    return new Response(JSON.stringify({ success: false, message: mensaje, auro_f17: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  w.fetch = function (url, op) {
    var u = direccion(url), post = op && String(op.method || '').toUpperCase() === 'POST', self = this, args = arguments;
    if (!post) {
      var m = POR_LECTURA[parametro(u, 'accion')]; if (!m) return pedir.apply(self, args);
      var id = M[m].global ? atencion() : parametro(u, 'id_atencion');
      if (!id || id !== atencion()) return pedir.apply(self, args);
      var e = est(clave(m, id)); if (!e.n && !e.lista) e.desde = Date.now();
      e.n++; if (!e.lista) pintar();
      var termina = function (mal) { if (mal && (!e.lista || e.recarga)) e.falla = true; if (!mal && e.recarga) { e.falla = false; e.recarga = false; } e.n--; e.fin = Date.now(); setTimeout(pintar, 260); };
      return pedir.apply(self, args).then(function (r) {
        if (!r.ok && r.type !== 'opaque') { termina(true); return r; }
        r.clone().json().then(function (j) { termina(fallo(j)); }, function () { termina(true); });
        return r;
      }, function (x) { termina(true); throw x; });
    }
    if (typeof op.body !== 'string') return pedir.apply(self, args);
    var c; try { c = JSON.parse(op.body); } catch (_e) { return pedir.apply(self, args); }
    var g = POR_GUARDADO[t(c && c.accion)]; if (!g) return pedir.apply(self, args);
    var data = c.data || {}; if (data.data && typeof data.data === 'object') data = Object.assign({}, data, data.data);
    var idg = t(data.id_atencion), k = clave(g, idg), eg = E[k];
    if (!idg || !eg || !eg.falla) return pedir.apply(self, args);
    /* No se pudo leer al abrir: se mira la base antes de enviar. */
    return pedir.call(w, u.split('?')[0] + '?accion=' + M[g].lee[0] + '&id_atencion=' + encodeURIComponent(idg) + '&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) {
        if (fallo(j)) throw 0;
        if (pisaria(g, j, data)) return noGuardado('No se guardó: esta consulta ya tenía datos en ' + M[g].nombre + ' que no están en pantalla. Copie lo que escribió, pulse «Cargar otra vez» y agréguelo.');
        return pedir.apply(self, args).then(function (r) { if (r.ok || r.type === 'opaque') { eg.falla = false; setTimeout(pintar, 0); } return r; });
      }, function () { throw 0; })
      .catch(function (x) { if (x !== 0) throw x; return noGuardado('No se guardó: todavía no se pudo leer lo guardado de esta consulta. Lo escrito sigue en pantalla; revise el internet e intente otra vez.'); });
  };

  /* ---------- Anamnesis: ¿de verdad quedó? ---------- */
  function igualAnamnesis(j) {
    var r = j && (j.data || j.anamnesis) || j || {};
    return ['hcMotivoConsulta:motivo_consulta', 'hcEnfermedadActual:enfermedad_actual'].every(function (x) {
      var y = x.split(':'), el = d.getElementById(y[0]); return t(el && el.value).replace(/\s+/g, ' ') === t(r[y[1]]).replace(/\s+/g, ' ');
    });
  }
  w.addEventListener('aurosanax:anamnesis-sincronizacion-pendiente', function (ev) {
    var id = t(ev.detail && ev.detail.id_atencion), k = id + '|' + epoca(); if (!id || id !== atencion()) return;
    var poner = function () { if (k === atencion() + '|' + epoca()) { sinConfirmar = k; pintar(); } };
    var api = t(w.API_URL || (w.AUROSANAX_CONFIG && w.AUROSANAX_CONFIG.API_URL)); if (!api) return poner();
    pedir.call(w, api + '?accion=buscarAnamnesisPorAtencion&id_atencion=' + encodeURIComponent(id) + '&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(function (j) { if (!igualAnamnesis(j)) poner(); }, poner);
  });
  w.addEventListener('aurosanax:anamnesis-confirmada', function () { sinConfirmar = ''; pintar(); });
  setInterval(function () { if (!d.hidden) pintar(); }, 500);
})(window, document);
