/* AUROSANAX (borrador) · Línea pequeña junto a los botones del Plan y en «Receta al celular»: «Clindamicina: por revisar». 1.0.0 — 30/12/2026
 * Solo para la vía que no concuerda con la indicación y para pocos días con «continuo». Una sola vez: si ya salió al guardar, no se repite en el QR.
 * No detiene, no pregunta y no cambia datos. Freno: localStorage.auro_sin_via_indicacion='1'. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  if (w.__auroAvisoVia) return; w.__auroAvisoVia = true;
  var A = w.auroAnalizadorReceta, visto = {}, t = null;
  if (!A || !A.pendientes || !A.conVia()) return;
  try { if (w.localStorage.getItem('auro_sin_analizador') === '1') return; } catch (e) {}

  function limpio(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  function meds() { return Array.isArray(w.medicamentosPlanSeleccionados) ? w.medicamentosPlanSeleccionados : []; }
  function atencion() { try { var a = w.getAtencionActiva && w.getAtencionActiva(); return String((a && (a.id_atencion || a.id)) || '').trim(); } catch (e) { return ''; } }
  function clave(m) { return atencion() + '|' + limpio(m.med) + '|' + limpio(m.ind); }
  function corto(m) { return String(m.med || '').trim().split(/\s+/)[0]; }
  function texto(l) { var n = l.map(corto).filter(function (x, i, o) { return o.indexOf(x) === i; }); return (n.length > 2 ? n.length + ' medicinas' : n.join(' y ')) + ': por revisar'; }
  function propias() {
    var M = meds();
    return A.pendientes(M).filter(function (a) { return a.titulo === 'Vía e indicación' || a.titulo === 'Duración y continuo'; }).map(function (a) { return M[a.idx]; });
  }
  function estilo() {
    if (d.getElementById('avi-css')) return;
    var s = d.createElement('style'); s.id = 'avi-css';
    s.textContent = '.avi{display:flex;align-items:center;gap:6px;border:0;background:none;padding:4px 2px;margin:0;font:500 12.5px/1.3 Inter,system-ui,sans-serif;color:#7a5a2a;text-align:left}'
      + '.avi::before{content:"";width:6px;height:6px;border-radius:50%;background:#c7922b;flex:none}button.avi{cursor:pointer}button.avi:hover{text-decoration:underline}'
      + '@media(pointer:coarse){button.avi{min-height:36px}}@media print{.avi{display:none!important}}';
    d.head.appendChild(s);
  }
  function pintar() {
    var barra = d.getElementById('auroPlanActionButtons'), linea = d.getElementById('avi-plan'), caja = d.getElementById('rcl-caja');
    if (!barra || !barra.offsetHeight) return;
    var l = propias().filter(function (m) { return !visto[clave(m)]; });
    /* si «Por revisar» se ve en la misma pantalla que los botones, la línea sobra */
    if (l.length && caja && caja.offsetHeight) { var b = barra.getBoundingClientRect(), c = caja.getBoundingClientRect(); if (c.bottom - b.top < w.innerHeight * 0.85) l = []; }
    if (!l.length) { if (linea) linea.remove(); return; }
    estilo();
    if (!linea) {
      linea = d.createElement('button'); linea.type = 'button'; linea.id = 'avi-plan'; linea.className = 'avi'; linea.title = 'Ver la sugerencia';
      linea.addEventListener('click', function () { var p = d.querySelector('#apr-avance [data-an="abrir"]'); if (p) p.click(); });
      barra.insertAdjacentElement('afterend', linea);
    }
    var x = texto(l); if (linea.textContent !== x) linea.textContent = x;
  }
  /* «Receta al celular»: mira la receta GUARDADA de esta consulta */
  function enQR(fondo) {
    var P = w.auroRecetaCelularPrueba, err = fondo.querySelector('#rc-err'), id = atencion(), r = null;
    if (!P || !err || !id || fondo.querySelector('.avi')) return;
    try {
      r = JSON.parse(w.localStorage.getItem('aurosanax_recetas_emitidas_v1') || '[]').filter(function (x) { return String(x.id_atencion || '').trim() === id && limpio(x.estado).indexOf('anulada') < 0; })
        .sort(function (a, b) { return String(b.actualizado_en || b.creado_en || b.fecha_receta || '').localeCompare(String(a.actualizado_en || a.creado_en || a.fecha_receta || '')); })[0];
    } catch (e) {}
    if (!r) return;
    var M = meds(), pend = propias();
    var l = P.armarFilas(r).map(function (f) { return { med: f.nombre, via: f.via, ind: f.ind }; }).filter(function (m) {
      if (!A.viaMal(m)) return false;
      var i = limpio(m.ind), n = limpio(m.med), plan = M.filter(function (p) { return limpio(p.med) && n.indexOf(limpio(p.med)) === 0 && limpio(p.ind).slice(0, 160) === i; })[0];
      return !plan || (pend.indexOf(plan) > -1 && !visto[clave(plan)]);   /* «Dejar así» o ya avisado al guardar: no se repite */
    });
    if (!l.length) return;
    estilo(); var s = d.createElement('div'); s.className = 'avi rc-noimp'; s.textContent = texto(l) + ' en el Plan'; err.parentNode.insertBefore(s, err);
  }

  d.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#auroPlanActionButtons button'); if (!b || !d.getElementById('avi-plan')) return;
    if (!b.hasAttribute('data-auro-receta-plan-btn') && !/guardar|actualizar/i.test(b.textContent)) return;
    var l = propias(); w.setTimeout(function () { l.forEach(function (m) { visto[clave(m)] = 1; }); luego(); }, 6000);
  }, true);
  function luego() { if (t) return; t = w.setTimeout(function () { t = null; try { pintar(); } catch (e) { if (w.console) w.console.warn('aviso via', e); } }, 400); }
  function arrancar() {
    if (!w.MutationObserver) return;
    var plan = d.getElementById('hc_plan'); if (plan) new w.MutationObserver(luego).observe(plan, { childList: true, subtree: true });
    new w.MutationObserver(function (cs) { cs.forEach(function (c) {
      Array.prototype.forEach.call(c.addedNodes, function (n) { if (n.id === 'rc-fondo') w.setTimeout(function () { try { enQR(n); } catch (e) {} }, 80); });
      Array.prototype.forEach.call(c.removedNodes, function (n) { if (n.id === 'an-fondo') luego(); });
    }); }).observe(d.body, { childList: true });
    luego();
  }
  if (d.readyState === 'complete') arrancar(); else w.addEventListener('load', arrancar);
})(window, document);
