/* AUROSANAX · Tabla del Plan rápida (solo borrador). Versión 1.0.0 — 23/12/2026
 * En Historia → Plan → tabla de medicamentos: clic en Vía, Cantidad, Frecuencia, Duración o Indicaciones para escribir
 * en la misma fila (Enter guarda, Esc cancela, Tab sigue, ✕ Limpiar), listas rápidas, marca en ámbar lo que falta o es vago
 * y barra «Receta X % completa». Clic en Tto. continuo cambia Sí/No.
 * Al guardar usa el mismo camino que «Actualizar medicamento» (render de la tabla, sincronizar con Receta, guardar plan).
 * No toca plan.js, la firma, la receta impresa ni Google. Sin «Receta al celular» (otra fase).
 * Freno: localStorage auro_sin_plan_rapido = '1'. Para deshacer: quitar su línea en borrador-erp.html. */
(function (w) {
  'use strict';
  var d = w.document;
  if (w.__auroPlanRapido) return;
  try { if (localStorage.getItem('auro_sin_plan_rapido') === '1') return; } catch (e) {}
  w.__auroPlanRapido = true;
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sinTilde(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  /* ---------- traducción a horas, dosis y días (solo lo que se entiende; nada se inventa) ---------- */
  function horasDe(frec) {
    var f = sinTilde(frec), m;
    if ((m = f.match(/cada\s*(\d+)\s*h/))) {
      var n = +m[1];
      return { 4: ['06:00', '10:00', '14:00', '18:00', '22:00', '02:00'], 6: ['06:00', '12:00', '18:00', '00:00'], 8: ['06:00', '14:00', '22:00'], 12: ['08:00', '20:00'], 24: ['08:00'] }[n] || [];
    }
    if ((m = f.match(/(\d)\s*veces\s*(al|por)\s*dia/))) return { 1: ['08:00'], 2: ['08:00', '20:00'], 3: ['08:00', '14:00', '20:00'], 4: ['07:00', '12:00', '17:00', '22:00'] }[+m[1]] || [];
    if (/noche|acostar|dormir/.test(f)) return ['22:00'];
    if (/ayunas|manana/.test(f)) return ['07:00'];
    if (/una vez (al|por) dia|1 vez (al|por) dia|cada dia|diari/.test(f)) return ['08:00'];
    return [];
  }
  function diasDe(dur, frec) {
    var t = sinTilde(dur + ' ' + frec), m;
    if (/dosis unica/.test(t)) return 1;
    if ((m = t.match(/(\d+)\s*(dia|noche)/))) return +m[1];
    if ((m = t.match(/(\d+)\s*semana/))) return +m[1] * 7;
    if ((m = t.match(/(\d+)\s*mes/))) return +m[1] * 30;
    return 0;
  }

  /* ---------- tabla del Plan: marca lo que falta y permite editar en la misma fila (solo borrador de AUROSANAX) ----------
     No toca plan.js, la firma ni la receta impresa. Al guardar usa el mismo camino que el botón «Actualizar medicamento»
     (render de la tabla, sincronizar con Receta, guardar plan). Freno: localStorage.auro_sin_plan_rapido='1'. */
  var CAMPOS = { 2: 'via', 3: 'cantidad', 4: 'frec', 5: 'dur', 6: 'ind' };
  var ETIQ = { via: 'Vía', cantidad: 'Cantidad', frec: 'Frecuencia', dur: 'Duración', ind: 'Indicaciones' };
  var editando = null;

  function rapidoActivo() {
    try { return localStorage.getItem('auro_sin_plan_rapido') !== '1'; } catch (e) { return false; }
  }
  function cuerpoPlan() { return d.getElementById('hcMedicamentosTableBody'); }
  function listaMeds() { return Array.isArray(w.medicamentosPlanSeleccionados) ? w.medicamentosPlanSeleccionados : []; }
  function filasPlan() {
    var c = cuerpoPlan();
    return c ? Array.prototype.filter.call(c.children, function (tr) { return tr.tagName === 'TR' && tr.id !== 'hcMedicamentosEmpty'; }) : [];
  }
  function vago(v) { return /^(seg[uú]n\s+(la\s+)?(indicaci[oó]n|esquema|protocolo|criterio|evoluci[oó]n)|verificar\s+dosis)/i.test(String(v || '').trim()); }
  function problemaDe(m, campo) {
    var v = String(m[campo] || '').trim();
    if (campo === 'ind') return vago(v) ? 'raro' : '';
    if ((campo === 'frec' || campo === 'dur') && vago(v)) return 'raro';
    if (campo === 'frec') return !v ? 'vacio' : ((horasDe(v).length || /dosis\s+unica|segun\s+necesidad|\bsos\b|\bprn\b/.test(sinTilde(v))) ? '' : 'raro');
    if (campo === 'dur') return !v && !diasDe('', m.frec || '') ? 'vacio' : (diasDe(v, m.frec || '') ? '' : (v ? 'raro' : 'vacio'));
    return '';
  }
  function avance() {   /* % de casillas completas: vía, cantidad, frecuencia, duración, indicaciones */
    var meds = listaMeds(), tot = 0, ok = 0, falta = [];
    meds.forEach(function (m) {
      var mal = [];
      if (!String(m.via || '').trim()) mal.push('vía');
      if (!String(m.cantidad || '').trim() || /^pendiente$/i.test(String(m.cantidad).trim())) mal.push('cantidad');
      if (problemaDe(m, 'frec')) mal.push('frecuencia');
      if (problemaDe(m, 'dur')) mal.push('duración');
      if (!String(m.ind || '').trim() || vago(m.ind)) mal.push('indicaciones');
      tot += 5; ok += 5 - mal.length;
      if (mal.length) falta.push((String(m.med || '').split(/\s+/).slice(0, 2).join(' ') || 'Medicamento') + ': ' + mal.join(', '));
    });
    return { pct: tot ? Math.round(ok * 100 / tot) : 0, tot: tot, falta: falta };
  }
  function pintarAvance() {
    var cu = cuerpoPlan(), tabla = cu && cu.closest('table'), a = avance();
    if (!tabla) return;
    var caja = d.getElementById('apr-avance');
    if (!a.tot) { if (caja) caja.remove(); return; }
    var ref = tabla.closest('.table-responsive') || tabla;
    if (!caja) { caja = d.createElement('div'); caja.id = 'apr-avance'; caja.setAttribute('aria-live', 'polite'); ref.parentNode.insertBefore(caja, ref); }
    var html = '<div class="apr-av-t"><b>Receta ' + a.pct + ' % completa</b>' + (a.falta.length ? '<span>' + esc(a.falta.join(' · ')) + '</span>' : '<span>✓ Todo lleno</span>') + '</div><div class="apr-av-b"><i style="width:' + a.pct + '%"></i></div>';
    if (caja.getAttribute('data-h') !== html) { caja.setAttribute('data-h', html); caja.innerHTML = html; }
    caja.className = a.pct === 100 ? 'apr-av-ok' : '';
  }
  function pintarTabla() {
    var filas = filasPlan(), meds = listaMeds();
    if (!filas.length || !rapidoActivo()) {   /* sin medicamentos (otra consulta u otro paciente): no queda la barra de la anterior */
      var vieja = d.getElementById('apr-avance'); if (vieja && vieja.parentNode) vieja.parentNode.removeChild(vieja);
      return;
    }
    if (!d.getElementById('apr-rapido-css')) {
      var st = d.createElement('style'); st.id = 'apr-rapido-css';
      st.textContent = '#hcMedicamentosTableBody tr.apr-falta>td:first-child{box-shadow:inset 6px 0 0 #e07b00}'
        + '#hcMedicamentosTableBody tr.apr-falta{background:rgba(245,158,11,.10)}'
        + '#hcMedicamentosTableBody td.apr-ed{cursor:text}'
        + '#hcMedicamentosTableBody td.apr-ed:hover{background:rgba(139,30,90,.07);outline:1px dashed rgba(139,30,90,.35);outline-offset:-2px;border-radius:6px}'
        + '#hcMedicamentosTableBody td.apr-celfalta{background:#ffe0ad!important;box-shadow:inset 0 -3px 0 #e07b00}'
        + '#hcMedicamentosTableBody td.apr-celfalta .apr-raro,#hcMedicamentosTableBody td.apr-celfalta .apr-raro *{color:#7a3300!important;font-weight:800}'
        + '#hcMedicamentosTableBody td.apr-celfalta .apr-tag{background:#e07b00!important;color:#fff!important;border-color:#e07b00!important}'
        + '#hcMedicamentosTableBody td.apr-tog{cursor:pointer}'
        + '#hcMedicamentosTableBody td.apr-tog:hover{outline:1px dashed rgba(139,30,90,.45);outline-offset:-2px;border-radius:6px}'
        + '#hcMedicamentosTableBody .apr-input{width:100%;min-width:84px;font:600 14px Inter,system-ui,sans-serif;padding:5px 8px;border:2px solid #c23b83;border-radius:8px;background:#fff;color:#2a1020}'
        + '@media print{#hcMedicamentosTableBody tr.apr-falta{background:none}}';
      st.textContent += '#apr-avance{margin:8px 0;padding:8px 12px;border:1px solid #f0c27a;background:#fff6e6;border-radius:12px;font:600 13px Inter,system-ui,sans-serif;color:#7a3300}'
        + '#apr-avance.apr-av-ok{border-color:#9ad3ae;background:#eaf8ef;color:#17703a}'
        + '#apr-avance .apr-av-t{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}#apr-avance .apr-av-t b{font-size:14px}'
        + '#apr-avance .apr-av-b{height:8px;background:rgba(0,0,0,.08);border-radius:8px;margin-top:6px;overflow:hidden}'
        + '#apr-avance .apr-av-b i{display:block;height:100%;background:linear-gradient(90deg,#e07b00,#f2a33a);border-radius:8px;transition:width .35s}'
        + '#apr-avance.apr-av-ok .apr-av-b i{background:linear-gradient(90deg,#17703a,#3dae68)}'
        + '#hcMedicamentosTableBody .apr-limpiar{display:block;width:100%;box-sizing:border-box;white-space:nowrap;margin-top:4px;border:1px solid #d9b9c9;background:#fff;color:#8b1e5a;border-radius:8px;padding:3px 6px;font:700 13px Inter,system-ui,sans-serif;cursor:pointer;min-height:28px}'
        + '@media print{#apr-avance{display:none}}';
      d.head.appendChild(st);
    }
    pintarAvance();
    filas.forEach(function (tr, i) {
      var m = meds[i]; if (!m) return;
      var algo = !!tr.querySelector('.auro-plan-pendiente');
      Object.keys(CAMPOS).forEach(function (col) {
        var td = tr.children[col], campo = CAMPOS[col]; if (!td) return;
        td.classList.add('apr-ed');
        if (!td.getAttribute('title') && !td.querySelector('[title]')) td.setAttribute('title', 'Clic para escribir aquí');
        if (td.querySelector('input,select,textarea')) { return; }
        var pr = problemaDe(m, campo);
        td.classList.toggle('apr-celfalta', !!pr);
        if (pr) {
          algo = true;
          if (pr === 'vacio' && !td.textContent.trim() && !td.querySelector('.apr-tag')) td.innerHTML = '<span class="auro-plan-pendiente apr-tag">Falta</span>';
          if (pr === 'raro') { td.setAttribute('title', campo === 'ind' ? 'Texto genérico: escriba la indicación concreta. Clic para cambiar.' : 'Falta precisar. Escriba, por ejemplo: «cada 8 horas» o «7 días». Clic para cambiar.'); td.classList.add('apr-celfalta'); if (!td.querySelector('.apr-raro')) td.innerHTML = '<span class="apr-raro">' + String(td.innerHTML) + '</span>'; }
        }
      });
      var tc = tr.children[7]; if (tc && !tc.classList.contains('apr-tog')) { tc.classList.add('apr-tog'); tc.setAttribute('title', 'Clic para cambiar Sí / No'); }
      tr.classList.toggle('apr-falta', algo);
      var tv = tr.children[0]; if (tv) tv.setAttribute('title', algo ? 'Falta o no se entiende algún dato. Haga clic en la casilla marcada.' : (tv.getAttribute('title') || ''));
    });
  }
  function guardarCambio(idx, campo, valor) {
    var meds = listaMeds(); if (!meds[idx]) return;
    meds[idx][campo] = valor;
    if (w.auroPlanMedicamentoEditandoIndice === idx) {   /* si ese medicamento está abierto arriba, se actualiza también ahí */
      var idc = { continuo: 'hcMedContinuo', via: 'hcMedVia', cantidad: 'hcMedCantidad', frec: 'hcMedFrecuencia', dur: 'hcMedDuracion', ind: 'hcMedIndicaciones' }[campo], e = idc && d.getElementById(idc);
      if (e) { if (e.tagName === 'SELECT' && valor && !Array.prototype.some.call(e.options, function (o) { return o.value === valor; })) { var o = d.createElement('option'); o.value = valor; o.textContent = valor; e.appendChild(o); } e.value = valor; }
    }
    try { if (typeof w.renderMedicamentosPlanTabla === 'function') w.renderMedicamentosPlanTabla(); } catch (e1) {}
    try { if (typeof w.sincronizarPlanConReceta === 'function') w.sincronizarPlanConReceta(); } catch (e2) {}
    try { if (typeof w.guardarPlanTemporal === 'function') w.guardarPlanTemporal(); } catch (e3) {}
    try { if (typeof w.auroPlanRenderSugerenciasDiagnosticas === 'function') w.auroPlanRenderSugerenciasDiagnosticas(); } catch (e4) {}
  }
  var panel = null, panelT = 0;
  function listaRapida(campo) {
    try {
      if (campo === 'frec' && typeof AURO_PLAN_FRECUENCIAS_RAPIDAS !== 'undefined') return AURO_PLAN_FRECUENCIAS_RAPIDAS.slice();
      if (campo === 'dur' && typeof AURO_PLAN_DURACIONES_RAPIDAS !== 'undefined') return AURO_PLAN_DURACIONES_RAPIDAS.slice();
      if (campo === 'ind' && typeof AURO_PLAN_INDICACIONES_RAPIDAS !== 'undefined') return AURO_PLAN_INDICACIONES_RAPIDAS.slice();
    } catch (e) {}
    return [];
  }
  function quitarRapidas() { if (panel && panel.parentNode) panel.parentNode.removeChild(panel); panel = null; }
  function mostrarRapidas(ctl, campo, filtro) {
    quitarRapidas();
    var f = sinTilde(filtro || ''), ops = listaRapida(campo).filter(function (o) { return !f || sinTilde(o).indexOf(f) > -1; });
    if (!ops.length) return;
    var r = ctl.getBoundingClientRect(), alto = Math.min(240, ops.length * 38 + 12), abajo = (w.innerHeight - r.bottom) > alto + 8;
    panel = d.createElement('div'); panel.className = 'apr-rapidas'; panel.setAttribute('role', 'listbox');
    panel.style.cssText = 'position:fixed;z-index:100000;left:' + Math.max(6, Math.min(r.left, w.innerWidth - 270)) + 'px;' + (abajo ? 'top:' + (r.bottom + 4) : 'bottom:' + (w.innerHeight - r.top + 4)) + 'px;min-width:' + Math.max(r.width, 240) + 'px;max-width:' + (w.innerWidth - 12) + 'px;max-height:240px;overflow:auto;background:#fff;border:1px solid #e3c6d6;border-radius:12px;box-shadow:0 10px 28px rgba(80,10,50,.22);padding:6px;font:600 14px Inter,system-ui,sans-serif';
    ops.forEach(function (o) {
      var b = d.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.textContent = o;
      b.style.cssText = 'display:block;width:100%;text-align:left;border:0;background:none;padding:8px 10px;border-radius:8px;color:#2a1020;font:inherit;cursor:pointer;min-height:36px';
      b.onmouseenter = function () { b.style.background = '#f6e7ef'; }; b.onmouseleave = function () { b.style.background = 'none'; };
      b.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
      b.addEventListener('click', function () {
        if (!editando || editando.ctl !== ctl) return;
        if (campo === 'ind') {
          var act = String(ctl.value || '').trim();
          ctl.value = !act ? o : (sinTilde(act).indexOf(sinTilde(o)) > -1 ? act : act + ' ' + o);
          ctl.focus(); mostrarRapidas(ctl, campo, '');
        } else { ctl.value = o; cerrarEdicion(true); }
      });
      panel.appendChild(b);
    });
    d.body.appendChild(panel); panelT = Date.now();
  }
  function cerrarEdicion(guardar) {
    quitarRapidas();
    var e = editando; editando = null;
    if (!e || !e.ctl) return false;
    var nuevo = String(e.ctl.value || '').trim(), conectado = e.ctl.isConnected;
    if (!conectado) return false;
    var m = listaMeds()[e.idx];
    if (guardar && m && nuevo !== String(m[e.campo] || '').trim()) { guardarCambio(e.idx, e.campo, nuevo); return true; }
    e.td.innerHTML = e.html; pintarTabla(); return false;
  }
  function abrirCelda(idx, col) {
    if (!rapidoActivo()) return;
    if (editando) cerrarEdicion(true);
    var tr = filasPlan()[idx], m = listaMeds()[idx], campo = CAMPOS[col];
    if (!tr || !m || !campo) return;
    var td = tr.children[col]; if (!td) return;
    var ctl, v = String(m[campo] || '').trim(), sel = d.getElementById('hcMedVia');
    if (campo === 'via' && sel && sel.tagName === 'SELECT') {
      ctl = d.createElement('select');
      var ops = Array.prototype.map.call(sel.options, function (o) { return o.value; }).filter(function (x) { return x && x !== '__AURO_OTRA_VIA__'; });
      if (v && ops.indexOf(v) < 0) ops.push(v);
      ctl.innerHTML = '<option value="">Seleccione</option>' + ops.map(function (x) { return '<option value="' + String(x).replace(/"/g, '&quot;') + '">' + String(x).replace(/</g, '&lt;') + '</option>'; }).join('');
    } else if (campo === 'ind') { ctl = d.createElement('textarea'); ctl.rows = 2; ctl.style.resize = 'none'; ctl.style.minWidth = '170px'; }
    else { ctl = d.createElement('input'); ctl.type = 'text'; ctl.autocomplete = 'off'; }
    ctl.className = 'apr-input'; ctl.value = v; ctl.setAttribute('aria-label', ETIQ[campo] + ' del medicamento ' + (idx + 1));
    if (campo === 'frec') ctl.placeholder = 'Ej. cada 8 horas'; if (campo === 'dur') ctl.placeholder = 'Ej. 7 días'; if (campo === 'cantidad') ctl.placeholder = 'Ej. 30';
    var html = td.innerHTML;
    td.innerHTML = ''; td.appendChild(ctl);
    if (v) {   /* ✕ Limpiar: vacía la casilla de un clic */
      var lb = d.createElement('button'); lb.type = 'button'; lb.className = 'apr-limpiar'; lb.textContent = '✕ Limpiar';
      lb.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); });
      lb.addEventListener('click', function () { if (editando && editando.ctl === ctl) { ctl.value = ''; cerrarEdicion(true); } });
      td.appendChild(lb);
    }
    editando = { idx: idx, col: col, campo: campo, td: td, ctl: ctl, html: html };
    ctl.focus(); if (ctl.select) ctl.select();
    ctl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !(ctl.tagName === 'TEXTAREA' && ev.shiftKey)) { ev.preventDefault(); cerrarEdicion(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); cerrarEdicion(false); }
      else if (ev.key === 'Tab') {
        ev.preventDefault();
        var sig = col + (ev.shiftKey ? -1 : 1), fila = idx;
        if (sig > 6) { sig = 2; fila++; } else if (sig < 2) { sig = 6; fila--; }
        cerrarEdicion(true);
        if (fila >= 0 && fila < filasPlan().length) abrirCelda(fila, sig);
      }
    });
    if (listaRapida(campo).length) {
      mostrarRapidas(ctl, campo, '');
      ctl.addEventListener('input', function () { if (editando && editando.ctl === ctl) mostrarRapidas(ctl, campo, ctl.value); });
    }
    ctl.addEventListener('blur', function () { w.setTimeout(function () { if (editando && editando.ctl === ctl) cerrarEdicion(true); }, 0); });
    if (ctl.tagName === 'SELECT') ctl.addEventListener('change', function () { if (editando && editando.ctl === ctl) cerrarEdicion(true); });
  }
  (function () {
    var t = null;
    function luego() { if (t) return; t = w.setTimeout(function () { t = null; try { pintarTabla(); } catch (e) {} }, 120); }
    d.addEventListener('mousedown', function (e) {
      if (!rapidoActivo() || !e.target || !e.target.closest) return;
      var td = e.target.closest('#hcMedicamentosTableBody td');
      if (!td || e.target.closest('button,a,input,select')) return;
      var tr = td.parentNode, idx = filasPlan().indexOf(tr), col = td.cellIndex;
      if (idx >= 0 && col === 7 && listaMeds()[idx]) {   /* Tto. continuo: un clic cambia Sí / No */
        e.preventDefault(); if (editando) cerrarEdicion(true);
        guardarCambio(idx, 'continuo', String(listaMeds()[idx].continuo) === 'Sí' ? 'No' : 'Sí'); return;
      }
      if (idx < 0 || !CAMPOS[col]) return;
      e.preventDefault(); abrirCelda(idx, col);
    }, true);
    w.addEventListener('scroll', function (ev) { if (panel && Date.now() - panelT > 400 && !(ev.target && ev.target.closest && ev.target.closest('.apr-rapidas'))) quitarRapidas(); }, true);
    w.addEventListener('resize', quitarRapidas);
    if (w.MutationObserver) {
      var arrancar = function () { if (d.body) new w.MutationObserver(luego).observe(d.body, { childList: true, subtree: true }); };
      if (d.body) arrancar(); else d.addEventListener('DOMContentLoaded', arrancar);
    }
  })();


  /* colores sobrios: lo que falta en ámbar suave (el color de la clínica queda en bordes y botones) */
  (function () {
    if (d.getElementById('auroPlanRapidoSobrioCss')) return;
    var T = 'html body #hcMedicamentosTableBody ', L = '#e7e3e8', INK = '#1f2937';
    var css = [
      T + 'tr.apr-falta{background:transparent!important}',
      T + 'tr.apr-falta>td:first-child{box-shadow:inset 3px 0 0 #c7922b!important}',
      T + 'td.apr-celfalta{background:#fdf5e3!important;box-shadow:inset 0 -2px 0 #c7922b!important}',
      T + 'td.apr-celfalta .apr-raro,' + T + 'td.apr-celfalta .apr-raro *{color:#6f4e12!important;font-weight:700!important}',
      T + 'td.apr-celfalta .apr-tag{background:#f6e3b4!important;color:#5c3f0a!important;border-color:#e3c577!important}',
      'html body #apr-avance:not(.apr-av-ok){background:#fff!important;border:1px solid ' + L + '!important;border-left:4px solid #c7922b!important;color:#4b5563!important}',
      'html body #apr-avance:not(.apr-av-ok) .apr-av-t b{color:' + INK + '!important}',
      'html body #apr-avance .apr-av-b{height:5px!important}',
      'html body #apr-avance:not(.apr-av-ok) .apr-av-b i{background:#c7922b!important}'
    ].join('\n');
    var st = d.createElement('style'); st.id = 'auroPlanRapidoSobrioCss'; st.textContent = css; d.head.appendChild(st);
  })();
  w.auroPlanRapidoPrueba = { horasDe: horasDe, diasDe: diasDe, avance: avance, pintarTabla: pintarTabla, abrirCelda: abrirCelda, problemaDe: problemaDe };
})(window);
