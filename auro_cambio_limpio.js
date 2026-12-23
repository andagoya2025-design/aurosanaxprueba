/* AUROSANAX · Cambio de paciente sin cruces. Versión 1.0.0 — 23/12/2026
 * Problema: al cambiar de paciente en la lista, casillas de Historia clínica conservaban
 * lo escrito o marcado del paciente anterior y «Guardar» lo enviaba con el nuevo.
 * Qué hace: SOLO cuando cambia a OTRO paciente, ANTES de cargar al nuevo, deja cada casilla
 * de Historia como estaba al abrir la pantalla. No guarda, no borra registros, no dispara
 * eventos (así no activa guardados automáticos) y no toca el mismo paciente.
 * Freno: localStorage auro_sin_cambio_limpio = '1' */
(function (w, d) {
  'use strict';
  if (w.__auroCambioLimpio) return;
  w.__auroCambioLimpio = true;
  var CAMPOS = '#historia .clinical-panel input, #historia .clinical-panel textarea, #historia .clinical-panel select';
  var EDITABLES = '#historia .clinical-panel [contenteditable="true"]';
  var inicial = new Map(), ultimo = '', escribio = false;

  function frenado() { try { return localStorage.getItem('auro_sin_cambio_limpio') === '1'; } catch (_e) { return false; } }
  function paciente() { var s = d.getElementById('hcPacienteSelect'); return String((s && s.value) || '').trim(); }
  function marcaDe(e) { return e.type === 'checkbox' || e.type === 'radio'; }
  function valorDe(e) { return marcaDe(e) ? e.checked : e.value; }
  function esCampo(e) { return e && e.id !== 'hcPacienteSelect' && e.type !== 'file' && e.type !== 'button' && e.type !== 'submit'; }

  function fotografiar() {
    d.querySelectorAll(CAMPOS).forEach(function (e) { if (esCampo(e) && !inicial.has(e)) inicial.set(e, valorDe(e)); });
  }
  function restaurar(e) {
    if (inicial.has(e)) { if (marcaDe(e)) e.checked = inicial.get(e); else e.value = inicial.get(e); return; }
    if (marcaDe(e)) { e.checked = e.defaultChecked; return; }
    if (e.tagName === 'SELECT') {
      var i = Array.prototype.findIndex.call(e.options, function (o) { return o.defaultSelected; });
      e.selectedIndex = i < 0 ? 0 : i; return;
    }
    e.value = e.defaultValue;
  }
  function limpiar(nuevo) {
    d.querySelectorAll(CAMPOS).forEach(function (e) { if (esCampo(e)) { try { restaurar(e); } catch (_e) {} } });
    d.querySelectorAll(EDITABLES).forEach(function (e) { e.innerHTML = ''; });
    /* Campos de la receta que el Plan copia solo (observaciones, indicaciones, CIE-10, diagnóstico): también eran de la paciente anterior. */
    ['recRecomendaciones', 'recIndicaciones', 'recCie10', 'recDiagnostico'].forEach(function (id) {
      var e = d.getElementById(id);
      if (e && 'value' in e && e.value) { try { e.value = ''; } catch (_e) {} }
    });
    /* Mismos limpiadores que ya usa «abrir historia» desde Pacientes. */
    try { if (typeof w.auroLimpiarHistoriaDeOtroPaciente === 'function') w.auroLimpiarHistoriaDeOtroPaciente(nuevo); } catch (_e) {}
    try { if (Array.isArray(w.diagnosticosSeleccionados)) w.diagnosticosSeleccionados.length = 0; } catch (_e) {}
    ['auroLimpiarAntecedentesVisualesPaciente', 'auroLimpiarPlanVisualAntesDeCambiarAtencion', 'auroLimpiarDiagnosticos', 'auroExamenFisicoLimpiarFormulario',
      'limpiarFormularioGinecologia', 'limpiarFormularioObstetricia', 'limpiarFormularioEstetica', 'limpiarFormularioDocumentos'
    ].forEach(function (n) { try { if (typeof w[n] === 'function') w[n](); } catch (_e) {} });
    if (escribio && !(Date.now() - (w.__auroAvisoConfirmado || 0) < 3000) && typeof w.iasynNotificar === 'function') {
      w.iasynNotificar('Cambió de paciente: se limpiaron las casillas para que nada pase de uno a otro.', 'aviso', 5000);
    }
    escribio = false;
  }
  /* Contexto de historia que quedó apuntando a OTRO paciente: se suelta. Nunca toca el del paciente elegido. */
  function soltarContextoAjeno() {
    var id = paciente();
    if (!id || frenado()) return;
    ['historiaActual', 'currentHistoria'].forEach(function (k) {
      var h = w[k];
      if (h && h.id_paciente && String(h.id_paciente).trim() !== id) w[k] = null;
    });
  }
  /* «Editando historia X» que pertenece a OTRA paciente: se suelta, para que Guardar no escriba sobre la historia ajena. */
  function soltarEdicionAjena() {
    var id = paciente();
    if (!id || frenado()) return;
    var lista = [];
    try { if (typeof historiasClinicas !== 'undefined' && Array.isArray(historiasClinicas)) lista = historiasClinicas; } catch (_e) {}
    function dePaciente(idH) {
      var h = lista.find(function (x) { return String(x.id_historia || x.id || '').trim() === String(idH).trim(); });
      return h ? String(h.id_paciente || '').trim() : '';
    }
    try {
      if (typeof editingHistoryId !== 'undefined' && editingHistoryId) {
        var dueno = dePaciente(editingHistoryId);
        if (dueno && dueno !== id) editingHistoryId = null;
      }
    } catch (_e) {}
    try {
      if (w.auroHistoriaSeleccionadaId) {
        var d2 = dePaciente(w.auroHistoriaSeleccionadaId);
        if (d2 && d2 !== id) w.auroHistoriaSeleccionadaId = '';
      }
    } catch (_e) {}
    /* Si quedó «editando» la historia de ESTA paciente pero el contexto se soltó, se vuelve a enlazar (igual que hace «abrir historia»). */
    try {
      var ed = (typeof editingHistoryId !== 'undefined' && editingHistoryId) ? String(editingHistoryId).trim() : '';
      if (ed && !w.historiaActual) {
        var hh = lista.find(function (x) { return String(x.id_historia || x.id || '').trim() === ed && String(x.id_paciente || '').trim() === id; });
        if (hh) { w.historiaActual = hh; w.currentHistoria = hh; }
      }
    } catch (_e) {}
  }
  function revisar() {
    var nuevo = paciente();
    if (!nuevo) return;                       /* quitar la selección no decide nada */
    if (ultimo && nuevo !== ultimo && !frenado()) limpiar(nuevo);
    ultimo = nuevo;
  }

  d.addEventListener('input', function (ev) {
    if (ev.isTrusted && ev.target && ev.target.closest && ev.target.closest('#historia .clinical-panel')) escribio = true;
  }, true);

  function instalar() {
    fotografiar();
    var base = w.seleccionarPacienteHistoria;
    if (typeof base !== 'function' || base.__auroCambioLimpio) return;
    var envuelta = function () {
      try { revisar(); } catch (_e) {}
      var r = base.apply(this, arguments);
      try { soltarContextoAjeno(); soltarEdicionAjena(); setTimeout(function () { soltarContextoAjeno(); soltarEdicionAjena(); }, 450); } catch (_e2) {}
      return r;
    };
    Object.keys(base).forEach(function (k) { try { envuelta[k] = base[k]; } catch (_e) {} });
    envuelta.__auroCambioLimpio = true;
    w.seleccionarPacienteHistoria = envuelta;
    ultimo = paciente();
  }
  /* Obstetricia puede escribir tarde la historia anterior: se vuelve a soltar justo antes de guardar. */
  function protegerGuardar() {
    var actual = w.guardarHistoriaClinicaERP;
    if (typeof actual !== 'function' || actual.__auroCambioLimpio) return;
    var envuelta = function () { try { soltarContextoAjeno(); soltarEdicionAjena(); } catch (_e) {} return actual.apply(this, arguments); };
    Object.keys(actual).forEach(function (k) { try { envuelta[k] = actual[k]; } catch (_e) {} });
    envuelta.__auroCambioLimpio = true;
    w.guardarHistoriaClinicaERP = envuelta;
  }
  w.addEventListener('load', function () { setTimeout(protegerGuardar, 1800); });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', instalar); else instalar();
})(window, document);
