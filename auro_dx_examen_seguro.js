/* AUROSANAX · Guardar el Examen físico ya no borra ni cambia los diagnósticos de la consulta. 1.0.0 — 30/12/2026
 * Falla que corrige: al reabrir una consulta, el Examen vaciaba la lista de diagnósticos (o ponía una vieja) y al guardar el Cloud borraba los buenos.
 * Regla: si el médico NO tocó los diagnósticos en esta consulta, el Examen envía los que están guardados. Si los agregó, quitó o cambió, se envía lo suyo, igual que antes.
 * Si no se puede saber qué hay guardado (sin internet), no guarda y avisa; lo escrito sigue en pantalla.
 * No toca el Cloud, la firma, impresos, Plan ni recetas. Freno: localStorage auro_sin_dx_seguro = '1'. Para deshacer: quitar su línea. */
(function (w) {
  'use strict';
  if (w.__auroDxSeguro || !w.fetch || !w.Response) return;
  try { if (w.localStorage.getItem('auro_sin_dx_seguro') === '1') return; } catch (e) {}
  w.__auroDxSeguro = true;

  var pedir = w.fetch, GUARDADOS = {}, TOCADO = {}, FRESCO = {};
  function t(v) { return String(v == null ? '' : v).trim(); }
  function atencion() {
    try { var a = t(w.getIdAtencionActiva && w.getIdAtencionActiva()); if (a) return a; } catch (e) {}
    return t(w.examenFisicoState && w.examenFisicoState.atencionActual);
  }
  function editor() { try { return hcDiagnosticosSeleccionados || []; } catch (e) { return w.hcDiagnosticosSeleccionados || []; } }
  function direccion(u) { return typeof u === 'string' ? u : t(u && (u.url || u.href)); }
  function parametro(u, n) { var x = new RegExp('[?&]' + n + '=([^&]*)').exec(u); try { return x ? decodeURIComponent(x[1]) : ''; } catch (e) { return ''; } }
  function filas(j) { return Array.isArray(j) ? j : j && j.success !== false && Array.isArray(j.data) ? j.data : j && Array.isArray(j.registros) ? j.registros : null; }
  function codigo(r) { return t(r.codigo_cie10 || r.diagnostico_cie10 || r.codigo).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function si(v) { return v === true || /^(si|sí|true|1)$/i.test(t(v)); }
  function anotar(id, j) {
    var l = filas(j); if (!id || !l) return false;
    l = l.filter(function (r) { return r && !/anulad|inactiv|eliminad/i.test(t(r.estado)) && (codigo(r) || t(r.descripcion)) && (!t(r.id_atencion) || t(r.id_atencion) === id); });
    GUARDADOS[id] = { lista: l, hora: Date.now() }; return true;
  }
  function leer(base, id) {
    var corte = new Promise(function (_, no) { w.setTimeout(function () { no(new Error('tiempo')); }, 15000); });
    return Promise.race([pedir.call(w, base + '?accion=listarDiagnosticosPorAtencion&id_atencion=' + encodeURIComponent(id) + '&_=' + Date.now(), { cache: 'no-store' }), corte])
      .then(function (r) { if (!r.ok) throw new Error('lectura'); return r.json(); })
      .then(function (j) { if (!anotar(id, j)) throw new Error('lectura'); });
  }

  /* los guardados, en la forma en que los manda el Examen */
  function paraDetalle(l, base) {
    return l.map(function (r, i) {
      var o = {}; ['id_examen', 'id_cita', 'id_paciente', 'id_historia', 'id_medico', 'fecha_atencion'].forEach(function (k) { if (base[k] !== undefined) o[k] = base[k]; });
      o.id_atencion = base.id_atencion; if (t(r.id_diagnostico)) o.id_diagnostico = t(r.id_diagnostico);
      o.tipo_diagnostico = t(r.tipo_diagnostico || r.tipo) || 'Presuntivo'; o.cie10 = 'CIE-10'; o.codigo_cie10 = codigo(r);
      o.descripcion = t(r.descripcion || r.nombre || r.diagnostico); o.principal = si(r.principal) || (i === 0 && !l.some(function (x) { return si(x.principal); })) ? 'SI' : 'NO';
      o.estado = t(r.estado) || 'Activo'; o.observaciones = t(r.observaciones); return o;
    });
  }
  function paraEditor(l) {
    return paraDetalle(l, {}).map(function (d) { return { codigo: d.codigo_cie10, nombre: d.descripcion, principal: d.principal === 'SI', tipo: /^definitivo$/i.test(d.tipo_diagnostico) ? 'Definitivo' : 'Presuntivo' }; });
  }
  function textos(l, data) {
    var e = paraEditor(l), p = e.filter(function (d) { return d.principal; })[0] || e[0], s = e.filter(function (d) { return d.codigo !== p.codigo; });
    data.diagnosticos_cie10 = e.map(function (d) { return (d.principal ? 'Principal' : 'Secundario') + ': ' + d.codigo + ' ' + d.nombre + ' (' + d.tipo + ')'; }).join(' || ');
    data.diagnostico_cie10 = p.codigo; data.diagnostico_principal = p.nombre;
    data.cie10_secundario = s.map(function (d) { return d.codigo; }).join('; ');
    data.diagnostico_secundario = s.map(function (d) { return d.codigo + ' ' + d.nombre + ' (' + d.tipo + ')'; }).join('; ');
  }
  function noGuardado() {
    var m = 'No se guardó el Examen: no se pudo comprobar los diagnósticos de esta consulta. Lo escrito sigue en pantalla; revise el internet e intente otra vez.';
    if (typeof w.iasynNotificar === 'function') w.iasynNotificar(m, 'aviso', 9000);
    return new w.Response(JSON.stringify({ success: false, message: m, auro_dx_seguro: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  w.fetch = function (url, op) {
    var u = direccion(url), post = op && t(op.method).toUpperCase() === 'POST', self = this, args = arguments;
    if (!post) {
      if (parametro(u, 'accion') !== 'listarDiagnosticosPorAtencion') return pedir.apply(self, args);
      var idl = t(parametro(u, 'id_atencion'));
      return pedir.apply(self, args).then(function (r) {
        if (r.ok) r.clone().json().then(function (j) { if (anotar(idl, j)) w.setTimeout(function () { mostrar(idl); }, 0); }, function () {});
        return r;
      });
    }
    if (typeof op.body !== 'string' || op.body.indexOf('iagnosticos') < 0) return pedir.apply(self, args);
    var c; try { c = JSON.parse(op.body); } catch (e) { return pedir.apply(self, args); }
    var a = t(c && c.accion), data = c && c.data; if (!data || typeof data !== 'object') return pedir.apply(self, args);
    var id = t(data.id_atencion), base = u.split('?')[0]; if (!id) return pedir.apply(self, args);

    if (a === 'guardarDiagnosticos') {   /* guardado propio de Diagnóstico: lo de memoria ya no vale */
      return pedir.apply(self, args).then(function (r) {
        r.clone().json().then(function (j) { if (j && j.success !== false) { delete GUARDADOS[id]; delete TOCADO[id]; } }, function () {});
        return r;
      });
    }
    if (a !== 'guardarExamenFisico' && a !== 'editarExamenFisico' && a !== 'guardarDetalleExamenFisico') return pedir.apply(self, args);

    var detalle = a === 'guardarDetalleExamenFisico';
    var enviar = function () {
      var g = GUARDADOS[id], tocado = !!TOCADO[id], cuerpo = op;
      if (!tocado && g && g.lista.length) {
        if (detalle) data.diagnosticos = paraDetalle(g.lista, (data.diagnosticos || [])[0] || (data.sistemas || [])[0] || (data.regionales || [])[0] || data);
        else textos(g.lista, data);
        cuerpo = Object.assign({}, op, { body: JSON.stringify(c) });
      }
      return pedir.call(self, url, cuerpo).then(function (r) {
        if (detalle && tocado) r.clone().json().then(function (j) { if (j && j.success !== false) { delete GUARDADOS[id]; delete TOCADO[id]; } }, function () {});
        return r;
      });
    };
    if (TOCADO[id]) return enviar();
    if (!GUARDADOS[id]) return leer(base, id).then(enviar, noGuardado);
    if (detalle) return FRESCO[id] ? FRESCO[id].then(enviar) : enviar();
    /* ya se sabe lo guardado: si tiene más de un minuto se vuelve a mirar a la vez, sin demorar el guardado */
    FRESCO[id] = Date.now() - GUARDADOS[id].hora > 60000 ? leer(base, id).catch(function () {}).then(function () { delete FRESCO[id]; }) : null;
    return enviar();
  };

  /* la pantalla también vuelve a mostrar los guardados cuando el Examen los vacía o pone unos viejos */
  function mostrar(id) {
    var g = GUARDADOS[id]; if (!g || !g.lista.length || TOCADO[id] || id !== atencion()) return;
    if (t(w.examenFisicoState && w.examenFisicoState.atencionActual) !== id) return;
    try { if (w.auroDiagnosticos && w.auroDiagnosticos.state && w.auroDiagnosticos.state.edicionDiagnosticoAbierto === true) return; } catch (e) {}
    var e = paraEditor(g.lista), firma = function (l) { return JSON.stringify((l || []).map(function (d) { return [d.codigo, d.nombre, !!d.principal, d.tipo]; })); };
    if ((firma(editor()) !== firma(e) || firma(w.hcDiagnosticosSeleccionados) !== firma(e)) && typeof w.auroExamenFisicoAplicarDiagnosticos === 'function') w.auroExamenFisicoAplicarDiagnosticos(e);
  }
  function envolver() {
    var cargar = w.auroCargarExamenFisicoDesdeSheetsPorAtencion;
    if (typeof cargar === 'function' && !cargar.__auroDxSeguro) {
      var nueva = function (idAt) {
        var id = t(idAt) || atencion(), r = cargar.apply(this, arguments);
        return Promise.resolve(r).then(function (x) { mostrar(id); return x; });
      };
      Object.keys(cargar).forEach(function (k) { nueva[k] = cargar[k]; });
      nueva.__auroDxSeguro = true; w.auroCargarExamenFisicoDesdeSheetsPorAtencion = nueva;
    }
    ['agregarDiagnosticoCie10', 'eliminarDiagnosticoCie10', 'marcarDiagnosticoPrincipal', 'cambiarTipoDiagnostico'].forEach(function (n) {
      var f = w[n]; if (typeof f !== 'function' || f.__auroDxSeguro) return;
      var g = function () {
        var antes = JSON.stringify(editor()), id = atencion(), r = f.apply(this, arguments);
        var ver = function () { if (id && id === atencion() && JSON.stringify(editor()) !== antes) TOCADO[id] = 1; };
        ver(); if (r && typeof r.then === 'function') r.then(ver, function () {});   /* a veces pregunta antes de agregar */
        return r;
      };
      Object.keys(f).forEach(function (k) { g[k] = f[k]; }); g.__auroDxSeguro = true; w[n] = g;
    });
    var cancelar = w.auroDxCancelarEdicionDiagnosticoAbierto;
    if (typeof cancelar === 'function' && !cancelar.__auroDxSeguro) {
      var h = function () { var r = cancelar.apply(this, arguments); if (r !== false) delete TOCADO[atencion()]; return r; };
      h.__auroDxSeguro = true; w.auroDxCancelarEdicionDiagnosticoAbierto = h;
    }
  }
  envolver(); w.addEventListener('load', envolver); [500, 1500, 3500].forEach(function (ms) { w.setTimeout(envolver, ms); });
})(window);
