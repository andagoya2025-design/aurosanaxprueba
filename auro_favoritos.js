/* AUROSANAX · Favoritos del médico por diagnóstico (Plan de la Historia).
   La estrella guarda un medicamento como el médico suele indicarlo; con ese mismo diagnóstico aparece para agregarlo de un toque.
   Cada usuario ve solo los suyos (lo decide el Cloud). No envía ningún dato del paciente. Nada se agrega solo.
   Si el Cloud todavía no tiene esta función, no se muestra nada. No toca firma, impresos, guardado ni el protocolo.
   Para apagarlo en un equipo: localStorage.auro_sin_favoritos='1'. Para deshacer: quitar su línea en la página. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_favoritos') === '1') return; } catch (e) {}
  if (w.__auroFavoritos) return; w.__auroFavoritos = true;

  var favs = null, cargando = false, sinServicio = false, reintento = 0, reloj = null, volverA = null;
  var CAMPOS = { med: 'medicamento', pres: 'presentacion', via: 'via', cantidad: 'cantidad', frec: 'frecuencia', dur: 'duracion', ind: 'indicaciones', continuo: 'continuo' };

  function el(id) { return d.getElementById(id); }
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function esc(s) { return txt(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function clave(v) { return txt(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '); }
  function cie(v) { return txt(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function meds() { return Array.isArray(w.medicamentosPlanSeleccionados) ? w.medicamentosPlanSeleccionados : []; }
  function filas() { var c = el('hcMedicamentosTableBody'); return c ? Array.prototype.filter.call(c.children, function (tr) { return tr.tagName === 'TR' && tr.id !== 'hcMedicamentosEmpty'; }) : []; }
  function grupos() { try { return (w.auroPlanAgruparSugerenciasPorDiagnostico() || []).filter(Boolean); } catch (e) { return []; } }
  function api() { return txt(w.API_URL || (w.IASYN_CONFIG && w.IASYN_CONFIG.apiUrl)); }
  function mismo(f, med, pres) { return clave(f.medicamento) === clave(med) && clave(f.presentacion) === clave(pres); }
  function resumen(f) { return [f.presentacion, f.cantidad && 'Cantidad ' + f.cantidad, f.frecuencia, f.duracion].map(txt).filter(Boolean).join(' · '); }
  function aviso(t, tipo) { if (typeof w.iasynNotificar === 'function') w.iasynNotificar(t, tipo || 'ok', 3500); }
  function motivo(e) {
    if (w.navigator && w.navigator.onLine === false) return 'Sin internet. Revise la conexión e intente de nuevo.';
    var m = txt(e && e.message);
    return !m || /exception|typeerror|undefined|null|fetch|json|service |spreadsheet|timeout|lock/i.test(m) ? 'El Cloud no respondió. Intente en un minuto.' : m.slice(0, 160);
  }
  function pedir(accion, data) {
    return w.fetch(api(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, cache: 'no-store', body: JSON.stringify({ accion: accion, data: data || {} }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || j.success !== true) { var e = new Error((j && (j.message || j.error)) || ''); e.servidor = true; throw e; } return j; });
  }

  /* una sola lectura, y solo al abrir el Plan */
  function cargar() {
    if (favs || cargando || sinServicio || Date.now() < reintento || !api()) return;
    cargando = true;
    pedir('listarMedicamentosFavoritos').then(function (j) {
      cargando = false;
      if (Array.isArray(j.favoritos)) { favs = j.favoritos; luego(); } else sinServicio = true;
    }).catch(function (e) {
      cargando = false;
      if (e && e.servidor && !/sesi[oó]n/i.test(e.message)) sinServicio = true;
      else reintento = Date.now() + 60000;
    });
  }

  /* ---------- pintar ---------- */
  function pintarEstrellas(gs) {
    var codigos = gs.map(function (g) { return cie(g.codigo); });
    filas().forEach(function (tr, i) {
      var m = meds()[i], caja = tr.querySelector('.auro-plan-acciones-medicamento'); if (!m || !caja) return;
      var b = caja.querySelector('.afv-estrella');
      if (!b) { b = d.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm afv-estrella'; caja.insertBefore(b, caja.firstChild); }
      var si = favs.some(function (f) { return mismo(f, m.med, m.pres) && codigos.indexOf(cie(f.codigo_cie10)) > -1; });
      var firma = i + (si ? 's' : 'n') + m.med;
      if (b.getAttribute('data-f') === firma) return;
      b.setAttribute('data-f', firma); b.setAttribute('data-afv', 'estrella'); b.setAttribute('data-i', i);
      b.classList.toggle('si', si);
      b.title = si ? 'Está en sus favoritos' : 'Guardar en mis favoritos';
      b.setAttribute('aria-label', b.title + ': ' + txt(m.med));
      b.innerHTML = '<i class="bi ' + (si ? 'bi-star-fill' : 'bi-star') + '" aria-hidden="true"></i>';
    });
  }
  function pintarFavoritos(gs) {
    var visor = el('auroPlanSugerenciasDx'); if (!visor) return;
    Array.prototype.forEach.call(visor.querySelectorAll('[data-auro-dx-card-index]'), function (card) {
      var g = gs[+card.getAttribute('data-auro-dx-card-index')], c = card.querySelector('.afv-caja');
      var l = g ? favs.filter(function (f) { return cie(f.codigo_cie10) && cie(f.codigo_cie10) === cie(g.codigo); }) : [];
      if (!l.length) { if (c) c.remove(); return; }
      var h = '<div class="afv-t"><i class="bi bi-star-fill" aria-hidden="true"></i> Mis favoritos para ' + esc(g.descripcion || g.codigo) + '</div><div class="afv-l">'
        + l.map(function (f) {
          var ya = meds().some(function (m) { return mismo(f, m.med, m.pres); });
          return '<div class="afv-f"><button type="button" class="afv-ag" data-afv="agregar" data-id="' + esc(f.id_favorito) + '" data-g="' + esc(cie(g.codigo)) + '"' + (ya ? ' disabled' : '') + '><i class="bi ' + (ya ? 'bi-check2' : 'bi-plus-lg') + '" aria-hidden="true"></i><span><b>' + esc(f.medicamento) + (ya ? ' <em>EN PLAN</em>' : '') + '</b><small>' + esc(resumen(f)) + '</small></span></button>'
            + '<button type="button" class="afv-x" data-afv="quitar" data-id="' + esc(f.id_favorito) + '" aria-label="Quitar ' + esc(f.medicamento) + ' de mis favoritos" title="Quitar de mis favoritos"><i class="bi bi-x-lg" aria-hidden="true"></i></button></div>';
        }).join('') + '</div><div class="afv-n">Guardados por usted. Revise dosis y alergias antes de emitir la receta.</div>';
      if (!c) { c = d.createElement('div'); c.className = 'afv-caja'; card.insertBefore(c, card.querySelector('.auro-plan-dx-actions-row')); }
      if (c.__h !== h) { c.__h = h; c.innerHTML = h; }
    });
  }
  function pintar() {
    var plan = el('hc_plan'); if (!plan || !plan.offsetHeight) return;
    if (!meds().length && !grupos().length) return;
    cargar(); if (!favs) return;
    estilos(); var gs = grupos(); pintarEstrellas(gs); pintarFavoritos(gs);
  }
  function luego() { if (reloj) return; reloj = w.setTimeout(function () { reloj = null; try { pintar(); } catch (e) { if (w.console) w.console.warn('favoritos', e); } }, 260); }

  /* ---------- agregar al Plan (mismos pasos que el botón de siempre) ---------- */
  function agregar(id, codigo) {
    var f = favs.filter(function (x) { return x.id_favorito === id; })[0]; if (!f) return;
    var activa = '', plan = txt(w.planState && w.planState.atencionActual);
    try { activa = txt(w.auroPlanObtenerIdAtencionActivaSeguro()); } catch (e) {}
    if (activa && plan && activa !== plan) { aviso('El Plan visible es de otra atención. Abra de nuevo la consulta correcta.', 'error'); return; }
    if (meds().some(function (m) { return mismo(f, m.med, m.pres); })) { luego(); return; }
    var g = grupos().filter(function (x) { return cie(x.codigo) === codigo; })[0]; if (!g) return;
    var m = {};
    Object.keys(CAMPOS).forEach(function (k) { m[k] = txt(f[CAMPOS[k]]); });
    m.continuo = m.continuo || 'No'; m.codigo_cie10 = txt(g.codigo); m.id_diagnostico = txt(g.id_diagnostico); m.origen = 'FAVORITO_MEDICO';
    if (!Array.isArray(w.medicamentosPlanSeleccionados)) w.medicamentosPlanSeleccionados = [];
    w.medicamentosPlanSeleccionados.push(m);
    ['renderMedicamentosPlanTabla', 'sincronizarPlanConReceta', 'guardarPlanTemporal', 'auroPlanRenderSugerenciasDiagnosticas'].forEach(function (n) { if (typeof w[n] === 'function') w[n](); });
    aviso(m.med + ' agregado al Plan. Revise dosis y alergias.');
    luego();
  }

  /* ---------- ventana ---------- */
  function cerrar() { var f = el('afv-fondo'); if (!f) return; f.remove(); if (volverA && d.contains(volverA)) volverA.focus(); volverA = null; }
  function ventana(titulo, cuerpo, si, clase, hacer) {
    estilos(); cerrar(); volverA = d.activeElement;
    var f = d.createElement('div'); f.id = 'afv-fondo';
    f.innerHTML = '<div class="afv-v" role="dialog" aria-modal="true" aria-labelledby="afv-h"><b id="afv-h">' + esc(titulo) + '</b>' + cuerpo
      + '<div class="afv-err" aria-live="polite"></div><div class="afv-b"><button type="button" class="afv-no">Cancelar</button>' + (si ? '<button type="button" class="afv-si ' + clase + '">' + si + '</button>' : '') + '</div></div>';
    d.body.appendChild(f);
    var ocupado = false, bSi = f.querySelector('.afv-si'), bNo = f.querySelector('.afv-no');
    f.addEventListener('click', function (e) { if (!ocupado && (e.target === f || e.target === bNo)) cerrar(); });
    f.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !ocupado) { e.stopPropagation(); cerrar(); }
      if (e.key !== 'Tab') return;
      var l = Array.prototype.slice.call(f.querySelectorAll('button,input')), a = d.activeElement;
      if (e.shiftKey && a === l[0]) { e.preventDefault(); l[l.length - 1].focus(); }
      else if (!e.shiftKey && a === l[l.length - 1]) { e.preventDefault(); l[0].focus(); }
    });
    if (bSi) bSi.addEventListener('click', function () {
      if (ocupado) return;
      ocupado = true; bNo.disabled = true; f.querySelector('.afv-err').textContent = '';
      hacer(f).then(function () { w.setTimeout(function () { if (d.contains(f)) cerrar(); luego(); }, 650); luego(); })
        .catch(function (e) { ocupado = false; bNo.disabled = false; var x = f.querySelector('.afv-err'); if (x) x.textContent = motivo(e); });
    });
    (bSi || bNo).focus();
  }
  function ventanaGuardar(i) {
    var m = meds()[i]; if (!m) return;
    var gs = grupos().filter(function (g) { return cie(g.codigo); }), foto = {};
    Object.keys(CAMPOS).forEach(function (k) { foto[CAMPOS[k]] = txt(m[k]); });   /* foto de lo escrito, antes de cualquier espera */
    if (!gs.length) { ventana('Falta el diagnóstico', '<p>El favorito se guarda para un diagnóstico. Regístrelo primero en la pestaña Diagnóstico.</p>', '', '', null); return; }
    var pre = gs.map(function (g) { return cie(g.codigo); }).indexOf(cie(m.codigo_cie10)); if (pre < 0) pre = 0;
    var ya = favs.some(function (f) { return mismo(f, foto.medicamento, foto.presentacion) && gs.some(function (g) { return cie(g.codigo) === cie(f.codigo_cie10); }); });
    ventana(ya ? 'Actualizar mi favorito' : 'Guardar en mis favoritos',
      '<div class="afv-r"><b>' + esc(foto.medicamento) + '</b><small>' + esc(resumen(foto)) + '</small>' + (foto.indicaciones ? '<small>' + esc(foto.indicaciones) + '</small>' : '') + '</div>'
      + '<fieldset><legend>Para el diagnóstico</legend>' + gs.map(function (g, k) { return '<label><input type="radio" name="afvDx" value="' + k + '"' + (k === pre ? ' checked' : '') + '><span>' + esc(g.descripcion || g.codigo) + ' <small>' + esc(typeof w.auroPlanCodigoCieVisual === 'function' ? w.auroPlanCodigoCieVisual(g.codigo) || g.codigo : g.codigo) + '</small></span></label>'; }).join('') + '</fieldset>'
      + '<p>Lo usará con otros pacientes: no incluya datos personales en las indicaciones.</p>',
      ya ? 'Actualizar' : 'Guardar', '', function (f) {
        var g = gs[+f.querySelector('input:checked').value], data = Object.assign({ codigo_cie10: cie(g.codigo), diagnostico: txt(g.descripcion) }, foto);
        return pedir('guardarMedicamentoFavorito', data).then(function (j) {
          favs = favs.filter(function (x) { return x.id_favorito !== j.favorito.id_favorito; }).concat([j.favorito]);
        });
      });
  }
  function ventanaQuitar(id) {
    var f = favs.filter(function (x) { return x.id_favorito === id; })[0]; if (!f) return;
    ventana('Quitar de mis favoritos', '<div class="afv-r"><b>' + esc(f.medicamento) + '</b><small>' + esc(resumen(f)) + '</small></div><p>La receta actual no cambia.</p>', 'Quitar', 'rojo', function (v) {
      v.querySelector('.afv-si').textContent = 'Quitando…';
      return pedir('anularMedicamentoFavorito', { id_favorito: id }).then(function () { favs = favs.filter(function (x) { return x.id_favorito !== id; }); v.querySelector('.afv-si').textContent = '✓ Quitado'; },
        function (e) { v.querySelector('.afv-si').textContent = 'Quitar'; throw e; });
    });
  }

  function estilos() {
    if (el('afv-css')) return;
    var s = d.createElement('style'); s.id = 'afv-css';
    s.textContent = '#hc_plan .afv-estrella{border:1px solid #e6c98f;background:#fff;color:#8a5a00}#hc_plan .afv-estrella.si{background:#fff3d6;color:#8a5a00}#hc_plan .afv-estrella:hover{background:#fff3d6}'
      + '.afv-caja{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:6px 0 0;padding:6px 8px;border:1px solid #ecd9a8;border-radius:10px;background:#fff8e8;font:400 13px/1.4 Inter,system-ui,sans-serif;color:#2a1020}'
      + '.afv-t{font-weight:700;font-size:13px;color:var(--primary,#8b1e5a)}.afv-t i{color:#b97a00}.afv-n{margin-left:auto;font-size:11.5px;color:#6b5560}'
      + '.afv-l{order:3;width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,390px),1fr));gap:6px}.afv-ag b em{font:800 9px Inter,system-ui,sans-serif;color:#17703a;margin-left:4px}'
      + '@media(max-width:560px){.afv-l{grid-template-columns:minmax(0,1fr)}.afv-n{margin-left:0}}'
      + '.afv-f{display:flex;align-items:stretch;border:1px solid #d9b9c9;border-radius:12px;background:#fff;overflow:hidden;min-width:0}'
      + '.afv-ag{flex:1;min-width:0;display:flex;gap:6px;align-items:center;text-align:left;border:0;background:none;color:inherit;padding:3px 8px;min-height:34px;font:inherit;cursor:pointer}.afv-ag>i{color:var(--primary,#8b1e5a);font-size:13px;flex:none}'
      + '.afv-ag span{min-width:0;overflow-wrap:anywhere}.afv-ag b{display:block;font-size:13.5px;color:#111827}.afv-ag small{display:block;font-size:12.5px;line-height:1.25;color:#374151}.afv-ag:hover:not(:disabled){background:#fbeef5}.afv-ag:disabled{cursor:default;background:#f1faf4}.afv-ag:disabled>i{color:#17703a}'
      + 'html body #hc_plan#hc_plan .afv-ag,html body #hc_plan#hc_plan .afv-x{border-radius:0!important}.afv-x{flex:none;width:30px;border:0;border-left:1px solid #f0dfe8;background:none;color:#7d6070;font-size:14px;cursor:pointer}.afv-x:hover{background:#fdf0f0;color:#a3203f}'
      + '.afv-caja button:focus-visible,#afv-fondo button:focus-visible{outline:3px solid #c23b83;outline-offset:-3px}'
      + '#afv-fondo{position:fixed;inset:0;z-index:2147483000;background:rgba(20,10,20,.45);display:flex;align-items:center;justify-content:center;padding:14px;font:400 14px/1.45 Inter,system-ui,sans-serif}'
      + '.afv-v{background:#fff;border-radius:18px;padding:20px;width:440px;max-width:100%;max-height:88vh;overflow:auto;color:#2a1020;box-sizing:border-box}.afv-v>b{display:block;font-size:18px;color:var(--primary,#8b1e5a);margin-bottom:12px}.afv-v p{margin:12px 0 0;color:#6b5560;font-size:13px}'
      + '.afv-r{border:1px solid #ead5df;border-radius:12px;background:#fffafd;padding:10px 12px;overflow-wrap:anywhere}.afv-r b{display:block;font-size:15px}.afv-r small{display:block;font-size:13px;color:#6b5560}'
      + '.afv-v fieldset{border:0;padding:0;margin:14px 0 0}.afv-v legend{font-size:13px;font-weight:700;margin:0 0 2px;float:none}.afv-v label{display:flex;gap:12px;align-items:center;min-height:44px;border-top:1px solid #f3e3ec;cursor:pointer}.afv-v input{width:20px;height:20px;accent-color:#8b1e5a;flex:none}.afv-v label small{color:#6b5560;font-size:13px}'
      + '.afv-err{color:#a3203f;font-size:13px;font-weight:600;margin-top:10px}.afv-err:empty{display:none}'
      + '.afv-b{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-top:16px}.afv-b button{min-height:46px;border-radius:12px;border:1px solid #d9b9c9;background:#fff;color:#8b1e5a;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}.afv-b .afv-si{border:0;color:#fff;background:linear-gradient(135deg,#8b1e5a,#c23b83)}.afv-b .afv-si.rojo{background:#a3203f}.afv-b button:disabled{opacity:.5}'
      + '.afv-l{display:flex;flex-wrap:wrap;gap:6px}.afv-f{flex:0 1 auto;border-radius:10px}.afv-ag b em{display:none}'
      + '.afv-ag span{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px}.afv-ag{min-height:34px}'
      + '@media(max-width:899px){.afv-f{flex:1 1 100%}}'
      + '@media print{.afv-caja,.afv-estrella,#afv-fondo{display:none!important}}';
    d.head.appendChild(s);
  }

  d.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#hc_plan [data-afv]'); if (!b || b.disabled) return;
    var q = b.getAttribute('data-afv');
    if (!favs) return;
    e.preventDefault(); e.stopPropagation();
    if (q === 'estrella') ventanaGuardar(+b.getAttribute('data-i'));
    else if (q === 'agregar') agregar(b.getAttribute('data-id'), b.getAttribute('data-g'));
    else if (q === 'quitar') ventanaQuitar(b.getAttribute('data-id'));
  });
  function cambio() { cerrar(); luego(); }
  ['atencion-iniciada', 'atencion-limpiada', 'atencion-seleccionada', 'paciente-confirmado'].forEach(function (n) { d.addEventListener('aurosanax:' + n, cambio); });
  d.addEventListener('change', function (e) { if (e.target && e.target.id === 'hcPacienteSelect') cambio(); });

  function arrancar() {
    var plan = el('hc_plan'); if (!plan || !w.MutationObserver) return;
    new w.MutationObserver(luego).observe(plan, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    luego();
  }
  if (d.readyState === 'complete') arrancar(); else w.addEventListener('load', arrancar);
})(window, document);
