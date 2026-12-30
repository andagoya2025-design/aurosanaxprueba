/* AUROSANAX (borrador) · Receta del Plan clara: un solo cuadro «Por revisar». 1.0.0 — 29/12/2026
 * No toca firma, receta impresa, PDF ni guardado. Freno: localStorage auro_sin_receta_clara = '1'. Para deshacer: quitar su línea. */
/* COPIA «_via» (30/12/2026), solo en el borrador: ya no borra sola la indicación «tomar/alimentos» de cremas y óvulos; la Revisión avisa y decide el médico. Freno: auro_sin_via_indicacion='1' (vuelve a lo anterior). */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_receta_clara') === '1') return; } catch (e) {}
  if (w.__auroRecetaClara) return; w.__auroRecetaClara = true;

  var GENERICO = /^(seg[uú]n\s+(la\s+|el\s+)?(indicaci[oó]n|esquema|protocolo|criterio|evoluci[oó]n|diagn[oó]stico|control)(\s+(m[eé]dic[ao]|indicad[ao]|cl[ií]nic[ao]|reproductivo))?(\s*(y|\/|o)\s*(la\s+)?(evoluci[oó]n|protocolo)(\s+cl[ií]nico)?)?\.?|verificar\s+dosis.*)$/i;
  var LOCAL = /vaginal|t[oó]pic|cut[aá]ne|oft[aá]lm|[oó]tic|nasal|crema|pomada|ung[uü]ento|colirio|champ[uú]|[oó]vulo/i;
  var COMIDA = /^tomar\b.*(alimentos|comidas?)|alimentos/i;
  var NOMBRES = { 2: 'vía', 3: 'cantidad', 4: 'frecuencia', 5: 'duración', 6: 'indicaciones' };
  var CAMPOS = { 2: 'via', 3: 'cantidad', 4: 'frec', 5: 'dur', 6: 'ind' };
  var verDetalle = false, formAbierto = false, atencionVista = '';

  function meds() { return Array.isArray(w.medicamentosPlanSeleccionados) ? w.medicamentosPlanSeleccionados : []; }
  function el(id) { return d.getElementById(id); }
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function corto(m) { return txt(m.med).split(/\s+/).slice(0, 2).join(' ') || 'Medicamento'; }
  function esLocal(m) { return LOCAL.test(txt(m.via) + ' ' + txt(m.pres)); }
  function filas() { var c = el('hcMedicamentosTableBody'); return c ? Array.prototype.filter.call(c.children, function (tr) { return tr.tagName === 'TR' && tr.id !== 'hcMedicamentosEmpty'; }) : []; }
  function atencion() { try { var a = w.getAtencionActiva && w.getAtencionActiva(); return String((a && (a.id_atencion || a.id)) || ''); } catch (e) { return ''; } }

  function avisaVia() { var A = w.auroAnalizadorReceta; return !!(A && A.conVia && A.conVia() && w.localStorage.getItem('auro_sin_analizador') !== '1'); }
  /* ---------- textos genéricos y vía ---------- */
  function limpiarNuevo(m) {
    var cambio = false;
    ['frec', 'dur', 'ind'].forEach(function (c) { if (GENERICO.test(txt(m[c]))) { m[c] = ''; cambio = true; } });
    if (!avisaVia() && esLocal(m) && COMIDA.test(txt(m.ind))) { m.ind = ''; cambio = true; }
    return cambio;
  }
  function repintarPlan() {
    ['renderMedicamentosPlanTabla', 'sincronizarPlanConReceta', 'guardarPlanTemporal', 'auroPlanRenderSugerenciasDiagnosticas'].forEach(function (f) {
      try { if (typeof w[f] === 'function') w[f](); } catch (e) {}
    });
  }
  /* solo se revisa lo que se acaba de agregar; lo ya guardado no se toca */
  function trasAgregar(antes) {
    var nuevos = meds().filter(function (m) { return antes.indexOf(m) < 0; });
    if (!nuevos.length) return;
    var cambio = false; nuevos.forEach(function (m) { if (limpiarNuevo(m)) cambio = true; });
    if (cambio) repintarPlan();
    var g = familias().filter(function (grupo) { return grupo.some(function (m) { return nuevos.indexOf(m) > -1; }); });
    if (g.length) escoger(g[0]);
  }
  function envolver(nombre) {
    var original = w[nombre]; if (typeof original !== 'function' || original.__clara) return;
    var nueva = function () {
      var antes = meds().slice(), r = original.apply(this, arguments);
      if (r && typeof r.then === 'function') return r.then(function (x) { trasAgregar(antes); return x; });
      trasAgregar(antes); return r;
    };
    nueva.__clara = true; w[nombre] = nueva;
  }
  function envolverCatalogo() {
    var original = w.seleccionarMedicamentoSugerido; if (typeof original !== 'function' || original.__clara) return;
    var nueva = function () {
      var r = original.apply(this, arguments);
      var via = el('hcMedVia'), pres = el('hcMedPresentacion'), local = LOCAL.test(((via && via.value) || '') + ' ' + ((pres && pres.value) || ''));
      ['hcMedFrecuencia', 'hcMedDuracion', 'hcMedIndicaciones'].forEach(function (id) {
        var c = el(id); if (c && (GENERICO.test(txt(c.value)) || (id === 'hcMedIndicaciones' && !avisaVia() && local && COMIDA.test(txt(c.value))))) c.value = '';
      });
      return r;
    };
    nueva.__clara = true; w.seleccionarMedicamentoSugerido = nueva;
  }

  /* ---------- alternativas de la misma familia (usa la misma lista de la Revisión inteligente) ---------- */
  function familias() {
    var A = w.auroAnalizadorReceta, l = meds(), grupos = [];
    if (!A) return grupos;
    for (var i = 0; i < l.length; i++) for (var j = i + 1; j < l.length; j++) {
      if (!A.analizar([l[i], l[j]], '').some(function (a) { return a.titulo === 'Duplicado'; })) continue;
      var g = null;
      grupos.forEach(function (x) { if (x.indexOf(l[i]) > -1 || x.indexOf(l[j]) > -1) g = x; });
      if (!g) { g = []; grupos.push(g); }
      if (g.indexOf(l[i]) < 0) g.push(l[i]);
      if (g.indexOf(l[j]) < 0) g.push(l[j]);
    }
    return grupos;
  }
  var CLAVE_OK = 'auro_analizador_revisados', CLAVE_FAM = 'auro_familias_mantenidas';
  function leer(k) { try { return JSON.parse(w.localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
  function marca(clave) { var s = atencion() + '|' + clave, h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'k' + h; }
  function firmaGrupo(g) { return g.map(function (m) { return txt(m.med) + ' ' + txt(m.pres); }).sort().join('|'); }
  function mantener(g) { var o = leer(CLAVE_FAM); o[marca(firmaGrupo(g))] = 1; try { w.localStorage.setItem(CLAVE_FAM, JSON.stringify(o)); } catch (e) {} luego(); }
  function cerrarVentana() { var f = el('rcl-fondo'); if (f) f.remove(); }
  function escoger(grupo) {
    estilos(); cerrarVentana();
    var f = d.createElement('div'); f.id = 'rcl-fondo';
    f.innerHTML = '<div class="rcl-ventana" role="dialog" aria-modal="true" aria-label="Escoja una"><b>Escoja una</b><small>Son de la misma familia</small>'
      + grupo.map(function (m, i) { return '<label><input type="radio" name="rclOp" value="' + i + '"><span><strong>' + esc(txt(m.med)) + '</strong>' + esc([m.pres, m.via].map(txt).filter(Boolean).join(' · ')) + '</span></label>'; }).join('')
      + '<div class="rcl-bts"><button type="button" class="p" data-rcl="una" disabled>Dejar la escogida</button><button type="button" data-rcl="todas">Mantener todas</button></div></div>';
    d.body.appendChild(f);
    f.addEventListener('change', function () { f.querySelector('[data-rcl="una"]').disabled = false; });
    f.addEventListener('click', function (e) {
      if (e.target === f) { cerrarVentana(); return; }
      var b = e.target.closest('button[data-rcl]'); if (!b) return;
      e.preventDefault();
      if (b.getAttribute('data-rcl') === 'todas') { cerrarVentana(); mantener(grupo); return; }
      var op = f.querySelector('input:checked'); if (!op) return;
      var queda = grupo[+op.value];
      for (var i = meds().length - 1; i >= 0; i--) {
        var m = meds()[i];
        if (m !== queda && grupo.indexOf(m) > -1 && typeof w.eliminarMedicamentoPlan === 'function') w.eliminarMedicamentoPlan(i);
      }
      cerrarVentana(); luego();
    });
  }

  /* ---------- cantidades ---------- */
  function sinCantidad(m) { var v = txt(m.cantidad); return !v || /^pendiente$/i.test(v); }
  function sugerida(m, porToma) { try { return w.auroSugiereCantidad ? w.auroSugiereCantidad(m, porToma) : null; } catch (e) { return null; } }
  function abrirCelda(i, col) { var tr = filas()[i], td = tr && tr.children[col]; if (!td) return false; td.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true, cancelable: true })); return true; }
  function poner(i, n) {
    if (!abrirCelda(i, 3)) return;
    var c = filas()[i] && filas()[i].children[3].querySelector('input'); if (!c) return;
    c.value = String(n); c.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }
  function completar() {
    meds().forEach(function (m, i) { var s = sinCantidad(m) && sugerida(m); if (s) poner(i, s.cantidad); });
    luego();
  }
  function pintarCeldas() {
    filas().forEach(function (tr, i) {
      var m = meds()[i], td = tr.children[3]; if (!m || !td) return;
      var editando = td.querySelector('input'), s = sugerida(m), firma = '', html = '';
      if (s && editando && s.elegible) {
        var dos = sugerida(m, 2);
        firma = 'e' + s.cantidad + '/' + (dos && dos.cantidad);
        html = '<button type="button" data-rcl="vez" data-n="' + s.cantidad + '">1 cada vez: ' + s.cantidad + '</button>' + (dos ? '<button type="button" data-rcl="vez" data-n="' + dos.cantidad + '">2 cada vez: ' + dos.cantidad + '</button>' : '');
      } else if (s && !editando && sinCantidad(m)) {
        firma = 's' + s.cantidad;
        html = '<button type="button" data-rcl="usar" data-n="' + s.cantidad + '">Usar ' + s.cantidad + '</button>';
      }
      var c = td.querySelector('.rcl-sug');
      if (!html) { if (c) c.remove(); return; }
      if (!c) { c = d.createElement('div'); c.className = 'rcl-sug'; td.appendChild(c); }
      if (c.getAttribute('data-f') !== firma) { c.setAttribute('data-f', firma); c.innerHTML = html; }
      c.setAttribute('data-i', i);
    });
  }

  /* ---------- cuadro «Por revisar» ---------- */
  function faltas() {
    var fs = filas(), res = [];
    meds().forEach(function (m, i) {
      var tr = fs[i]; if (!tr) return;
      var cols = [2, 3, 4, 5, 6].filter(function (col) {
        var v = txt(m[CAMPOS[col]]), td = tr.children[col];
        if (col === 3) return sinCantidad(m);
        if (col === 5 && !v && /d[oó]sis [uú]nica/i.test(txt(m.frec))) return false;
        return !v || GENERICO.test(v) || !!(td && td.classList.contains('apr-celfalta'));
      });
      if (cols.length) res.push({ i: i, m: m, cols: cols });
    });
    return res;
  }
  function alergias() {
    var h = el('hcAlergias'), p = null;
    try { p = w.getPacienteActivo && w.getPacienteActivo(); } catch (e) {}
    return String((h && h.value.trim()) || (p && p.alergias) || '');
  }
  function revision() {
    var A = w.auroAnalizadorReceta; if (!A) return [];
    var ok = leer(CLAVE_OK);
    return A.analizar(meds(), alergias()).filter(function (a) { return !ok[marca(a.clave)] && a.titulo !== 'Duplicado'; });
  }
  function fila(icono, titulo, detalle, boton, accion, extra) {
    return '<div class="rcl-f' + (extra || '') + '"><i aria-hidden="true">' + icono + '</i><div><b>' + esc(titulo) + '</b><small>' + esc(detalle) + '</small></div><button type="button" data-rcl="' + accion + '">' + boton + '</button></div>';
  }
  var grupos = [];
  function pintarBoton(pct) {
    var bt = el('auroBtnRecetaCelular'); if (!bt) return;
    var s = bt.querySelector('.rcl-pct');
    if (pct === null) { if (s) s.remove(); return; }
    if (!s) { s = d.createElement('span'); s.className = 'rcl-pct'; bt.appendChild(s); }
    var t = ' · ' + pct + ' % completa'; if (s.textContent !== t) s.textContent = t;
  }
  function pintarCuadro() {
    var cu = el('hcMedicamentosTableBody'), tabla = cu && cu.closest('table'), c = el('rcl-caja');
    if (!tabla) return;
    if (!meds().length) { if (c) c.remove(); pintarBoton(null); return; }
    var ref = tabla.closest('.table-responsive') || tabla;
    if (!c) { c = d.createElement('div'); c.id = 'rcl-caja'; c.setAttribute('aria-live', 'polite'); ref.parentNode.insertBefore(c, ref); }
    var av = revision(), rojos = av.filter(function (a) { return a.tipo === 'rojo'; }), otros = av.filter(function (a) { return a.tipo !== 'rojo'; });
    var ok = leer(CLAVE_FAM);
    grupos = familias().filter(function (g) { return !ok[marca(firmaGrupo(g))]; });
    var f = faltas(), datos = f.reduce(function (n, x) { return n + x.cols.length; }, 0);
    var h = '', n = rojos.length + grupos.length + (datos ? 1 : 0) + (otros.length ? 1 : 0);
    rojos.forEach(function (a) { h += fila('⛔', 'Alergia registrada', a.msg.split(':')[0], 'Ver', 'revision', ' rojo'); });
    grupos.forEach(function (g, k) { h += fila('⚠️', 'Misma familia', g.map(corto).join(' y '), 'Escoger', 'fam" data-g="' + k); });
    if (datos) {
      h += fila('✏️', datos === 1 ? 'Falta 1 dato' : 'Faltan ' + datos + ' datos', 'en ' + f.length + (f.length === 1 ? ' medicina' : ' medicinas'), verDetalle ? 'Cerrar' : 'Ver', 'detalle');
      if (verDetalle) h += '<div class="rcl-det">' + f.map(function (x) {
        return '<div><strong>' + esc(corto(x.m)) + '</strong>' + x.cols.map(function (col) { return '<button type="button" data-rcl="ir" data-i="' + x.i + '" data-col="' + col + '">' + NOMBRES[col] + '</button>'; }).join('') + '</div>';
      }).join('') + '</div>';
    }
    if (otros.length) h += fila('✨', otros.length === 1 ? '1 sugerencia' : otros.length + ' sugerencias', otros.map(function (a) { return corto(meds()[a.idx] || {}); }).filter(function (x, i, l) { return l.indexOf(x) === i; }).join(', '), 'Ver', 'revision');
    var porCompletar = meds().filter(function (m) { return sinCantidad(m) && sugerida(m); }).length;
    /* el porcentaje de siempre; los textos genéricos no cuentan como llenos */
    var pct = Math.floor((meds().length * 5 - datos) * 100 / (meds().length * 5));
    var avance = '<div class="rcl-av' + (pct === 100 ? ' bien' : '') + '"><b>Receta ' + pct + ' % completa</b><div><i style="width:' + pct + '%"></i></div></div>';
    pintarBoton(pct);
    var todo = avance + (n ? '<div class="rcl-t">Por revisar · ' + n + '</div>' + h : '<div class="rcl-t bien">✓ Todo revisado</div>')
      + (porCompletar ? '<button type="button" class="rcl-completar" data-rcl="completar">Completar cantidades (' + porCompletar + ')</button>' : '');
    if (c.getAttribute('data-h') !== todo) { c.setAttribute('data-h', todo); c.innerHTML = todo; }
  }

  /* ---------- la tabla más arriba: el formulario se abre cuando se necesita ---------- */
  function pintarFormulario() {
    var caja = d.querySelector('#hc_plan .receta-medicamentos-box'); if (!caja) return;
    var fila1 = caja.querySelector(':scope > .row'); if (!fila1) return;
    var b = el('rcl-agregar'), busca = el('hcMedBusqueda');
    var editandoForm = Number.isInteger(w.auroPlanMedicamentoEditandoIndice) || (busca && busca.value.trim()) || fila1.contains(d.activeElement);
    var cerrar = meds().length > 0 && !formAbierto && !editandoForm;
    if (!meds().length) { if (b) b.remove(); caja.classList.remove('rcl-cerrado'); return; }
    if (!b) { b = d.createElement('button'); b.type = 'button'; b.id = 'rcl-agregar'; b.setAttribute('data-rcl', 'form'); fila1.parentNode.insertBefore(b, fila1); }
    var t = cerrar ? '＋ Agregar medicamento' : 'Ocultar formulario';
    if (b.textContent !== t) b.textContent = t;
    b.hidden = !!editandoForm;
    caja.classList.toggle('rcl-cerrado', cerrar);
  }

  /* ---------- indicaciones rápidas según la vía ---------- */
  function sirve(opcion, local, oral) {
    if (local) return !/^tomar|alimentos|agitar/i.test(opcion);
    if (oral) return !/^aplicar|uso externo/i.test(opcion);
    return true;
  }
  function esOral(via, pres) { return /^(vo|oral|v[ií]a oral)$/i.test(txt(via)) && !LOCAL.test(txt(pres)); }
  function filtrarSelector() {
    var s = el('auroPlanIndicacionRapida'); if (!s) return;
    var via = (el('hcMedVia') || {}).value || '', pres = (el('hcMedPresentacion') || {}).value || '';
    var local = LOCAL.test(via + ' ' + pres), oral = esOral(via, pres);
    Array.prototype.forEach.call(s.options, function (o) { if (o.value) { o.hidden = !sirve(o.value, local, oral); o.disabled = o.hidden; } });
  }
  function filtrarLista(panel) {
    var t = d.querySelector('#hcMedicamentosTableBody textarea.apr-input'); if (!t) return;
    var m = meds()[filas().indexOf(t.closest('tr'))]; if (!m) return;
    var local = esLocal(m), oral = esOral(m.via, m.pres);
    Array.prototype.forEach.call(panel.querySelectorAll('button'), function (b) { if (!sirve(b.textContent, local, oral)) b.remove(); });
  }

  /* ---------- nombres claros en la Revisión ---------- */
  function nombrar(f) {
    Array.prototype.forEach.call(f.querySelectorAll('.an-bts button'), function (b) {
      var t = b.textContent, n = t === 'Dejar así' ? 'No cambiar' : t === 'Corregir' ? 'Cambiar yo' : t === 'Poner sugerido' ? 'Aplicar sugerencia' : /^Poner \d/.test(t) ? t.replace('Poner', 'Aplicar') : '';
      if (n) b.textContent = n;
    });
  }

  function estilos() {
    if (el('rcl-css')) return;
    var s = d.createElement('style'); s.id = 'rcl-css';
    s.textContent = '#apr-avance,#auroBtnRecetaCelular .apr-pct{display:none!important}'
      + '#rcl-caja{margin:10px 0;border:1px solid #ead5df;border-radius:14px;overflow:hidden;background:#fff;font:400 13px/1.4 Inter,system-ui,sans-serif;color:#2a1020}'
      + '.rcl-av{padding:10px 14px;background:#fff6e6;color:#7a3300}.rcl-av b{display:block;font-size:15px}.rcl-av div{height:8px;background:rgba(0,0,0,.08);border-radius:8px;margin-top:6px;overflow:hidden}.rcl-av i{display:block;height:100%;background:linear-gradient(90deg,#e07b00,#f2a33a);border-radius:8px;transition:width .35s}'
      + '.rcl-av.bien{background:#eaf8ef;color:#17703a}.rcl-av.bien i{background:linear-gradient(90deg,#17703a,#3dae68)}'
      + '.rcl-t{padding:11px 14px;background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff;font-weight:700;font-size:14px}.rcl-t.bien{background:#eaf8ef;color:#17703a}'
      + '.rcl-f{display:flex;gap:10px;align-items:center;padding:10px 14px;border-top:1px solid #f3e3ec}.rcl-f.rojo{background:#fdf0f0}.rcl-f i{font-style:normal}.rcl-f div{flex:1;min-width:0}'
      + '.rcl-f b{display:block;font-size:14px}.rcl-f small{display:block;font-size:13px;color:#6b5560}'
      + '#rcl-caja button,.rcl-sug button,#rcl-agregar,.rcl-bts button{border:1px solid #d9b9c9;background:#fff;color:#8b1e5a;border-radius:10px;min-height:40px;padding:6px 14px;font:700 13px Inter,system-ui,sans-serif;cursor:pointer}'
      + '.rcl-det{padding:4px 14px 12px}.rcl-det>div{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}.rcl-det strong{flex:1 1 100%}'
      + '#rcl-caja .rcl-det button{background:#ffe9c4;border-color:#f0c27a;color:#7a3300}'
      + '#rcl-caja .rcl-completar{display:block;width:calc(100% - 24px);margin:10px 12px 12px;background:linear-gradient(135deg,#8b1e5a,#c23b83);border:0;color:#fff}'
      + '.rcl-sug{display:flex;flex-direction:column;gap:4px;margin-top:6px}.rcl-sug button{color:#17703a;border-color:#9ad3ae;white-space:nowrap}'
      + '#rcl-agregar{display:block;width:100%;margin:0 0 10px}.rcl-cerrado>.row{display:none!important}'
      + '#rcl-fondo{position:fixed;inset:0;z-index:2147483000;background:rgba(20,10,20,.45);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Inter,system-ui,sans-serif}'
      + '.rcl-ventana{background:#fff;border-radius:18px;padding:18px;width:420px;max-width:100%;max-height:88vh;overflow:auto;color:#2a1020}.rcl-ventana>b{display:block;font-size:17px;color:#8b1e5a}.rcl-ventana>small{display:block;font-size:13px;color:#6b5560;margin-bottom:8px}'
      + '.rcl-ventana label{display:flex;gap:12px;align-items:center;padding:12px 4px;border-top:1px solid #f3e3ec;cursor:pointer}.rcl-ventana input{width:20px;height:20px;accent-color:#8b1e5a;flex:none}.rcl-ventana label span{font-size:13px;color:#6b5560}.rcl-ventana label strong{display:block;font-size:14px;color:#2a1020}'
      + '.rcl-bts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.rcl-bts button.p{background:linear-gradient(135deg,#8b1e5a,#c23b83);border:0;color:#fff}.rcl-bts button:disabled{opacity:.45;cursor:default}'
      + '@media screen and (max-width:1200px){html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table,html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table tbody{display:block!important;width:auto!important;min-width:0!important;max-width:100%!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table tr{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);width:auto!important;min-width:0!important;box-sizing:border-box}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td{display:block!important;width:auto!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;overflow-wrap:anywhere}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:first-child,html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(7),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(9),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td[colspan]{grid-column:1/-1}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table thead{display:none!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table tr{border:1px solid #ead5df;border-radius:14px;margin:0 0 10px;padding:8px 4px;background:#fff}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td{border:0!important;padding:4px 10px!important;text-align:left!important;white-space:normal!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:first-child{font-size:15px;font-weight:700}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(2)::before{content:"Presentación";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(3)::before{content:"Vía";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(4)::before{content:"Cantidad";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(5)::before{content:"Frecuencia";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(6)::before{content:"Duración";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(7)::before{content:"Indicaciones";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(8)::before{content:"Trat. continuo";display:block;font-size:13px;font-weight:700;color:#8b1e5a}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td[colspan]::before{content:none!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(9){display:flex!important;gap:10px}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(9) button{min-width:44px;min-height:44px}#hc_plan .receta-medicamentos-box .table-responsive{overflow:visible!important;border:0!important;box-shadow:none!important}}'
      + '@media screen and (min-width:1201px){html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table{table-layout:fixed!important;width:100%!important;min-width:0!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(1),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(1){width:22%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(2),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(2){width:11%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(3),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(3){width:9%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(4),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(4){width:10%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(5),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(5){width:12%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(6),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(6){width:8%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(7),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(7){width:13%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(8),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(8){width:6%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(9),html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(9){width:9%!important;min-width:0!important;max-width:none!important;padding-left:6px!important;padding-right:6px!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:first-child{line-height:1.35}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table th:nth-child(8){font-size:11px;white-space:normal}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(9){white-space:nowrap}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td:nth-child(9) button{margin:0 1px}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td[colspan]{width:auto!important}}'
      + '@media screen{html body #hc_plan#hc_plan .auro-plan-indicacion-tabla{display:block!important;-webkit-line-clamp:unset!important;line-clamp:unset!important;max-height:none!important;overflow:visible!important}}@media screen and (max-width:1200px){html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td{background-color:transparent!important}html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table td.apr-celfalta{background-color:#fdf3df!important}}'
      + '@media screen and (min-width:1201px){html body #hc_plan#hc_plan .receta-medicamentos-box table.receta-table thead th:nth-child(8){font-size:10.5px!important;letter-spacing:-.2px;padding-left:1px!important;padding-right:1px!important;white-space:normal!important;word-break:keep-all;overflow-wrap:normal!important}}'
      + '@media print{#rcl-caja,#rcl-fondo,.rcl-sug,#rcl-agregar{display:none!important}}';
    d.head.appendChild(s);
  }

  var t = null;
  function pintar() {
    if (!el('hcMedicamentosTableBody')) return;
    estilos();
    var a = atencion(); if (a !== atencionVista) { atencionVista = a; verDetalle = false; formAbierto = false; cerrarVentana(); }
    pintarCeldas(); pintarCuadro(); filtrarSelector();
  }
  function luego() { if (t) return; t = w.setTimeout(function () { t = null; try { pintar(); } catch (e) { if (w.console) w.console.warn('receta clara', e); } }, 300); }

  d.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#rcl-caja button,#rcl-agregar,.rcl-sug button'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var q = b.getAttribute('data-rcl');
    if (q === 'completar') completar();
    else if (q === 'usar' || q === 'vez') poner(+b.parentNode.getAttribute('data-i'), +b.getAttribute('data-n'));
    else if (q === 'detalle') verDetalle = !verDetalle;
    else if (q === 'form') formAbierto = !formAbierto;
    else if (q === 'fam' && grupos[+b.getAttribute('data-g')]) escoger(grupos[+b.getAttribute('data-g')]);
    else if (q === 'ir') {
      var i = +b.getAttribute('data-i'), col = +b.getAttribute('data-col'), tr = filas()[i];
      if (tr) { tr.children[col].scrollIntoView({ block: 'center', inline: 'center' }); abrirCelda(i, col); }
    } else if (q === 'revision') {
      var p = d.querySelector('#apr-avance [data-an="abrir"]'); if (p) p.click();
    }
    luego();
  });
  /* que tocar una opción de la casilla no la cierre antes de tiempo */
  d.addEventListener('mousedown', function (e) { if (e.target && e.target.closest && e.target.closest('.rcl-sug')) e.preventDefault(); });
  d.addEventListener('change', function (e) { if (e.target && /^hcMed(Via|Presentacion)$/.test(e.target.id)) filtrarSelector(); });

  function arrancar() {
    envolver('auroPlanAplicarSeleccionadosSugerenciasDx');
    envolver('auroCie10InteligenteAplicarAlPlan');
    
    envolverCatalogo();
    var plan = el('hc_plan'); if (!plan || !w.MutationObserver) return;
    new w.MutationObserver(luego).observe(plan, { childList: true, subtree: true });
    new w.MutationObserver(function (cambios) {
      cambios.forEach(function (c) {
        Array.prototype.forEach.call(c.addedNodes, function (n) {
          if (n.nodeType !== 1) return;
          if (n.className === 'apr-rapidas') filtrarLista(n);
          if (n.id === 'an-fondo') { nombrar(n); new w.MutationObserver(function () { nombrar(n); luego(); }).observe(n, { childList: true, subtree: true }); }
        });
        Array.prototype.forEach.call(c.removedNodes, function (n) { if (n.id === 'an-fondo') luego(); });
      });
    }).observe(d.body, { childList: true });
    luego();
  }
  if (d.readyState === 'complete') arrancar(); else w.addEventListener('load', arrancar);
})(window, document);
