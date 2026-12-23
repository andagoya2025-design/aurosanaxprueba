/* AUROSANAX · Entrar por Agenda carga lo guardado. Versión 1.0.0 — 23/12/2026
 * Problema: Agenda marcaba la historia «en edición» antes de cargarla y la carga se saltaba:
 * antecedentes, medicación y alergias salían vacíos y al guardar se reemplazaban.
 * Qué hace: después de abrir desde Agenda, carga la historia de esa paciente con la misma
 * función que usan los demás caminos. No toca citas, estados ni horarios. No guarda nada.
 * Freno: localStorage auro_sin_agenda_carga = '1' */
(function (w, d) {
  'use strict';
  if (w.__auroAgendaCarga) return;
  w.__auroAgendaCarga = true;
  var turno = 0, escribio = '';

  function t(v) { return String(v == null ? '' : v).trim(); }
  function frenado() { try { return localStorage.getItem('auro_sin_agenda_carga') === '1'; } catch (_e) { return false; } }
  function elegido() { var s = d.getElementById('hcPacienteSelect'); return t(s && s.value); }
  function edicion() {
    try { if (typeof editingHistoryId !== 'undefined' && editingHistoryId) return t(editingHistoryId); } catch (_e) {}
    return t(w.editingHistoryId);
  }
  d.addEventListener('input', function (ev) {
    if (ev.isTrusted && ev.target && ev.target.closest && ev.target.closest('#hc_antecedentes')) escribio = elegido();
  }, true);

  function cargar(miTurno) {
    if (miTurno !== turno || frenado()) return true;
    var h = w.historiaActual, id = elegido();
    /* Si al cambiar de paciente el contexto se soltó, se toma la historia guardada en la lista. */
    if (!h || t(h.id_paciente) !== id) {
      try { var lh = (typeof historiasClinicas !== 'undefined' && Array.isArray(historiasClinicas)) ? historiasClinicas : [];
        h = lh.find(function (x) { return t(x.id_historia) && t(x.id_historia) === edicion() && t(x.id_paciente) === id; }) || h; } catch (_e) {}
    }
    if (!h || !id || t(h.id_paciente) !== id || !t(h.id_historia) || edicion() !== t(h.id_historia)) return false;
    if (escribio === id) return true;                 /* ya está escribiendo: no se pisa */
    try {
      var a = typeof w.getAtencionActiva === 'function' ? w.getAtencionActiva() : null;
      if (a && t(a.id_paciente) && t(a.id_paciente) !== id) return false;
    } catch (_e) {}
    if (typeof w.auroCargarAntecedentesCompletosGuardados !== 'function') return true;
    try { w.auroCargarAntecedentesCompletosGuardados(h); } catch (_e) {}
    return true;
  }

  function instalar() {
    var base = w.abrirHistoriaDesdeAgenda;
    if (typeof base !== 'function' || base.__auroAgendaCarga) return;
    var envuelta = function () {
      var r = base.apply(this, arguments);
      var mio = ++turno;
      escribio = '';
      setTimeout(function () { if (!cargar(mio)) setTimeout(function () { cargar(mio); }, 900); }, 500);
      return r;
    };
    envuelta.__auroAgendaCarga = true;
    w.abrirHistoriaDesdeAgenda = envuelta;
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', instalar); else instalar();
})(window, document);
