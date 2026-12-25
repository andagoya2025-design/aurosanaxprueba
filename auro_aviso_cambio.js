/* AUROSANAX · Aviso antes de cambiar de paciente. Versión 1.0.0 — 23/12/2026
 * Si el médico escribió en Historia clínica y todavía no lo guardó, al ir a OTRA paciente
 * (lista, Pacientes, Agenda o historiales) pregunta antes. No guarda ni borra: solo decide
 * si se continúa. Sin texto pendiente, todo sigue igual.
 * 1.1.0 (Fase 13): también cuenta medicamentos, órdenes, interconsultas y diagnósticos agregados.
 * 1.2.0 (Fase 16): también pregunta al dejar la lista sin paciente, y cuenta el nombre de medicamento
 * o examen escrito sin agregar (antes se perdían sin aviso).
 * Frenos: localStorage auro_sin_aviso_cambio = '1' (todo) · auro_sin_aviso_plan = '1' (solo lo nuevo) */
(function (w, d) {
  'use strict';
  if (w.__auroAvisoCambio) return;
  w.__auroAvisoCambio = true;
  var pendientes = new Set(), dueno = '', paso = false, abierto = null;

  function t(v) { return String(v == null ? '' : v).trim(); }
  function frenado() { try { return localStorage.getItem('auro_sin_aviso_cambio') === '1'; } catch (_e) { return false; } }
  function selector() { return d.getElementById('hcPacienteSelect'); }
  function elegido() { var s = selector(); return t(s && s.value); }
  function lista() { try { return typeof patients !== 'undefined' && Array.isArray(patients) ? patients : []; } catch (_e) { return []; } }
  function nombre(id) {
    var p = lista().find(function (x) { return t(x.id_paciente) === id; });
    return p ? t(p.nombre || ((p.nombres || '') + ' ' + (p.apellidos || ''))) : 'esta paciente';
  }
  function marca(e) { return e.type === 'checkbox' || e.type === 'radio'; }
  function hayPendiente() {
    var si = false;
    pendientes.forEach(function (e) { if (marca(e) || t(e.isContentEditable ? e.textContent : e.value)) si = true; });
    return (si || listas.plan.sucio || listas.dx.sucio) && !!dueno;
  }
  function olvidar() { pendientes.clear(); dueno = ''; listas.plan.sucio = listas.dx.sucio = false; }

  /* Lo agregado con botones no queda en una casilla: se compara la lista antes y después de cada toque. */
  var listas = {
    plan: { sucio: false, base: '', at: '', foto: function () { return JSON.stringify([w.medicamentosPlanSeleccionados || [], w.ordenesMedicasPlanSeleccionadas || [], w.interconsultasPlanSeleccionadas || []]); } },
    dx: { sucio: false, base: '', at: '', foto: function () { return JSON.stringify(w.hcDiagnosticosSeleccionados || []); } }
  };
  function atencion() { try { return t(w.getIdAtencionActiva && w.getIdAtencionActiva()); } catch (_e) { return ''; } }
  function sinPlan() { try { return localStorage.getItem('auro_sin_aviso_plan') === '1'; } catch (_e) { return false; } }
  function tocar(ev) {
    if (!ev.isTrusted || sinPlan() || (ev.type === 'keydown' && ev.key !== 'Enter')) return;
    var p = d.querySelector('#historia .clinical-panel.active'), c = p && (p.id === 'hc_plan' ? 'plan' : p.id === 'hc_diagnostico' ? 'dx' : '');
    var e = ev.target;
    if (!c || !e || !e.closest || !(p.contains(e) || e.closest('.modal,[role=dialog],[role=alertdialog]'))) return;
    var l = listas[c], at = atencion(), id = elegido(), antes;
    if (!at || !id) return;
    antes = l.foto();
    if (!l.sucio || l.at !== at) { l.sucio = false; l.base = antes; l.at = at; }
    [120, 500].forEach(function (ms) {
      setTimeout(function () {
        if (atencion() !== at || elegido() !== id || l.at !== at) return;
        var ahora = l.foto();
        if (ahora === l.base) { l.sucio = false; return; }
        if (ahora === antes) return;
        if (id !== dueno) { pendientes.clear(); dueno = id; }
        l.sucio = true;
      }, ms);
    });
  }
  d.addEventListener('pointerdown', tocar, true);
  d.addEventListener('click', tocar, true);
  d.addEventListener('keydown', tocar, true);
  function guardado(c, at, foto) {
    var l = listas[c];
    if (l.at !== at) return;
    l.base = foto; l.sucio = l.foto() !== foto;
  }

  function anotar(ev) {
    var e = ev.target;
    if (!ev.isTrusted || !e || !e.closest || !e.closest('#historia .clinical-panel') || e.id === 'hcPacienteSelect') return;
    /* En texto basta «input»; «change» llega al salir de la casilla, a veces ya guardada. */
    if (ev.type === 'change' && !marca(e) && e.tagName !== 'SELECT') return;
    /* Fase 16: en el Plan, el nombre del medicamento y el del examen se escriben en su casilla «Buscar». */
    var esNombrePlan = (e.id === 'hcMedBusqueda' || e.id === 'hcOrdenBusqueda') && !sinPlan();
    if (!esNombrePlan && /buscar|filtro/i.test((e.id || '') + ' ' + (e.placeholder || ''))) return;
    var id = elegido();
    if (!id) return;
    if (id !== dueno) { pendientes.clear(); dueno = id; }
    pendientes.add(e);
  }
  d.addEventListener('input', anotar, true);
  d.addEventListener('change', anotar, true);

  /* Al enviarse un guardado de esa paciente, lo que va en él deja de estar pendiente. */
  var pedir = w.fetch;
  w.fetch = function (url, op) {
    var r = pedir.apply(this, arguments);
    try {
      if (op && String(op.method || '').toUpperCase() === 'POST' && typeof op.body === 'string') {
        var j = JSON.parse(op.body), dat = j.data || {};
        var clase = /^(guardar|editar)PlanClinico$/.test(j.accion || '') ? 'plan' : /^(guardarDiagnosticos|guardarDetalleExamenFisico)$/.test(j.accion || '') ? 'dx' : '';
        if (clase && t(dat.id_atencion)) {
          var fotoEnviada = listas[clase].foto(), atEnviada = t(dat.id_atencion);
          r.then(function (resp) {
            if (!resp || resp.type === 'opaque') { guardado(clase, atEnviada, fotoEnviada); return; }
            if (!resp.ok) return;
            resp.clone().json().then(function (x) { if (x && x.success !== false) guardado(clase, atEnviada, fotoEnviada); }, function () {});
          }, function () {});
        }
        if (/^(guardar|editar)/.test(j.accion || '') && t(dat.id_paciente) === dueno) {
          var enviados = Array.from(pendientes), texto = Object.keys(dat).map(function (k) { return String(dat[k]); }).join('\n');
          r.then(function () {
            enviados.forEach(function (e) {
              var v = t(e.isContentEditable ? e.textContent : e.value);
              if (marca(e) || e.tagName === 'SELECT' || (v && texto.indexOf(v) !== -1)) pendientes.delete(e);
            });
          }, function () {});
        }
      }
    } catch (_e) {}
    return r;
  };

  function preguntar(destino, seguir, quedarse) {
    if (abierto) return;
    var antes = d.activeElement, v = d.createElement('div');
    v.id = 'auroAvisoCambio';
    v.setAttribute('style', 'position:fixed;inset:0;z-index:2147483600;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:18px');
    v.innerHTML =
      '<div role="alertdialog" aria-modal="true" aria-labelledby="auroAvisoTitulo" style="background:#fff;border-radius:22px;max-width:400px;width:100%;box-shadow:0 24px 60px rgba(15,23,42,.35);overflow:hidden;text-align:center">' +
      '<div style="height:6px;background:var(--auro-primary,var(--primary,#0f766e))"></div>' +
      '<div style="padding:24px 22px 20px">' +
      '<div style="width:58px;height:58px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;background:#fff7e6;color:#b45309;font-size:30px;font-weight:800">!</div>' +
      '<h5 id="auroAvisoTitulo" style="margin:0 0 8px;font-weight:800;color:#172033;font-size:20px">Hay cambios sin guardar</h5>' +
      '<p style="margin:0 0 4px;color:#475569;font-size:15px">Escribió en la ficha de <b data-n></b>.</p>' +
      '<p style="margin:0 0 18px;color:#64748b;font-size:14px">Si cambia a <b data-m></b>, lo que no guardó se quita de la pantalla.</p>' +
      '<button type="button" data-quedar style="display:block;width:100%;min-height:50px;border:0;border-radius:14px;background:var(--auro-primary,var(--primary,#0f766e));color:#fff;font-weight:700;font-size:16px;padding:10px">Quedarme para guardar</button>' +
      '<button type="button" data-seguir style="display:block;width:100%;min-height:48px;margin-top:10px;border:1px solid #e2e8f0;border-radius:14px;background:#fff;color:#475569;font-weight:600;font-size:15px;padding:10px">Cambiar sin guardar</button>' +
      '</div></div>';
    v.querySelector('[data-n]').textContent = nombre(dueno);
    v.querySelector('[data-m]').textContent = destino ? nombre(destino) : 'otra paciente';
    if (destino === null) {   /* Fase 16: se deja la lista sin paciente. */
      v.querySelector('[data-m]').parentNode.textContent = 'Si deja la lista sin paciente, lo que no guardó se quita de la pantalla.';
      v.querySelector('[data-seguir]').textContent = 'Salir sin guardar';
    }
    function cerrar() { d.removeEventListener('keydown', tecla, true); v.remove(); abierto = null; }
    function no() { var c = abierto; cerrar(); quedarse(); if (antes && antes.focus) antes.focus(); return c; }
    function tecla(ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); no(); }
      if (ev.key === 'Tab') {
        var b = v.querySelectorAll('button'), i = d.activeElement === b[0] ? 1 : 0;
        ev.preventDefault(); b[i].focus();
      }
    }
    v.querySelector('[data-quedar]').addEventListener('click', no);
    v.querySelector('[data-seguir]').addEventListener('click', function () {
      var extra = abierto.despues;
      cerrar(); olvidar();
      w.__auroAvisoConfirmado = Date.now();
      seguir();
      extra.forEach(function (f) { setTimeout(f, 600); });
    });
    d.addEventListener('keydown', tecla, true);
    d.body.appendChild(v);
    abierto = { despues: [] };
    v.querySelector('[data-quedar]').focus();
  }

  /* Volver a la paciente donde se escribió. */
  function volver() {
    var s = selector();
    if (s && dueno && s.value !== dueno) s.value = dueno;
    if (typeof w.showScreen === 'function') w.showScreen('historia');
  }

  /* 1) Lista de Historia clínica. */
  d.addEventListener('change', function (ev) {
    var s = ev.target;
    if (!s || s.id !== 'hcPacienteSelect' || paso || frenado()) return;
    var nuevo = t(s.value);
    if (nuevo === dueno || !hayPendiente()) return;
    ev.stopImmediatePropagation();
    s.value = dueno;
    preguntar(nuevo || null, function () {
      paso = true;
      try { s.value = nuevo; s.dispatchEvent(new Event('change', { bubbles: true })); } finally { paso = false; }
    }, volver);
  }, true);

  /* 2) Los demás caminos: se pregunta antes de que cambien nada. */
  function proteger(n, destinoDe) {
    var base = w[n];
    if (typeof base !== 'function' || base.__auroAvisoCambio) return;
    var envuelta = function () {
      var yo = this, args = arguments, destino = '';
      if (!paso && !frenado() && hayPendiente()) {
        try { destino = t(destinoDe.apply(null, args)); } catch (_e) {}
        if (destino && destino !== dueno) {
          preguntar(destino, function () {
            paso = true;
            try { base.apply(yo, args); } finally { paso = false; }
          }, function () {});
          return;
        }
      }
      var previo = paso;
      paso = true;
      try { return base.apply(yo, args); } finally { paso = previo; }
    };
    Object.keys(base).forEach(function (k) { try { envuelta[k] = base[k]; } catch (_e) {} });
    envuelta.__auroAvisoCambio = true;
    w[n] = envuelta;
  }
  function instalar() {
    proteger('abrirHistoriaPaciente', function (id) { return id; });
    proteger('abrirHistoriaDesdeAgenda', function (i) {
      var c = citasAgendaWeb[i];
      if (!c || auroCitaBloqueadaParaAccionClinicaAgenda(c)) return '';
      var p = auroPacienteVinculadoAgenda(c);
      return p && p.id_paciente;
    });
    proteger('editarHistoriaClinicaModal', function (idH) {
      var h = historiasClinicas.find(function (x, i) { return t(x.id_historia || x.id || i) === t(idH); });
      return h && h.id_paciente;
    });
    /* «Atenciones abiertas» elige la atención un instante después: espera la respuesta. */
    var sa = w.seleccionarAtencion;
    if (typeof sa === 'function' && !sa.__auroAvisoCambio) {
      var envuelta = function () {
        var yo = this, args = arguments;
        if (abierto) { abierto.despues.push(function () { sa.apply(yo, args); }); return; }
        return sa.apply(yo, args);
      };
      envuelta.__auroAvisoCambio = true;
      w.seleccionarAtencion = envuelta;
    }
  }
  w.addEventListener('load', function () { setTimeout(instalar, 300); });
})(window, document);
