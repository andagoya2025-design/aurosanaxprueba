/* AUROSANAX · Plan limpio al cambiar de consulta (solo borrador). 1.0.0 — 23/12/2026
 * Al pasar a OTRA consulta, borra lo que antes se quedaba pegado: Próximo control, Estado
 * y lo escrito sin agregar en las casillas de medicamento y de orden.
 * Si la consulta nueva tiene Plan guardado, sus datos se cargan normalmente.
 * No guarda, no lee ni cambia nada en Google. En la misma consulta no borra nada.
 * Freno: localStorage auro_sin_plan_limpio = '1' */
(function (w, d) {
  'use strict';
  if (w.__auroPlanLimpio) return;
  try { if (localStorage.getItem('auro_sin_plan_limpio') === '1') return; } catch (e) {}
  w.__auroPlanLimpio = true;

  var ultima = '';
  function activa() {
    try { return String((w.auroPlanObtenerIdAtencionActivaSeguro || w.getIdAtencionActiva || function () { return ''; })() || '').trim(); }
    catch (e) { return ''; }
  }
  function poner(id, v) { var e = d.getElementById(id); if (e) e.value = v; }
  function revisar(pedida) {
    var id = activa();
    if (pedida !== undefined && String(pedida || '').trim() !== id) return;   /* respuesta de otra consulta: no tocar */
    if (!id || id === ultima) return;
    var habia = !!ultima; ultima = id;
    if (!habia) return;
    poner('hcControl', ''); poner('hcEstadoHistoria', 'Control'); poner('auroPlanIndicacionRapida', '');
    try { if (typeof w.limpiarFormularioMedicamento === 'function') w.limpiarFormularioMedicamento(); } catch (e) {}
    try { if (typeof w.limpiarFormularioOrdenMedica === 'function') w.limpiarFormularioOrdenMedica(); } catch (e) {}
    try { if (typeof w.updateClinicalSummary === 'function') w.updateClinicalSummary(); } catch (e) {}
  }
  function envolver(nombre, conId) {
    var base = w[nombre];
    if (typeof base !== 'function') return;
    var f = function (id) {
      try { revisar(conId && id ? id : undefined); } catch (e) {}
      return base.apply(this, arguments);
    };
    Object.keys(base).forEach(function (k) { try { f[k] = base[k]; } catch (e) {} });
    w[nombre] = f;
  }
  envolver('limpiarPlanTemporal', false);
  envolver('cambiarPlanPorAtencion', true);
  envolver('cargarPlanClinicoDesdeSheets', true);
})(window, document);
