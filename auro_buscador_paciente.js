/* AUROSANAX (borrador) · Un solo buscador de pacientes e historias en Historia clínica. 1.0.0 — 29/12/2026
 * Nombre, cédula, teléfono, nacimiento o diagnóstico, sin importar tildes; recientes, páginas y «Cambiar paciente».
 * Elige por el mismo selector de siempre. Solo lee. Freno: localStorage auro_sin_buscador_paciente = '1'.
 * Necesita auro_historia_limpia.js antes. Para deshacer: quitar su línea. */
(function (w, d) {
  'use strict';
  var L = w.localStorage, CLAVE = 'auro_recientes_v1', PASO = 25, TAMANOS = [10, 25, 50], TAM = 'auro_por_pagina';
  try { if (L.getItem('auro_sin_buscador_paciente') === '1') return; } catch (e) {}
  try { var guardado = Number(L.getItem(TAM)); if (TAMANOS.indexOf(guardado) >= 0) PASO = guardado; } catch (e) {}
  function el(i) { return d.getElementById(i); }
  function crear(t, c, x) { var n = d.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
  function plano(v) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function bonito(n) { /* solo cómo se ve: si viene todo en mayúsculas o minúsculas */
    n = String(n || '').trim() || 'Paciente sin nombre';
    if (n !== n.toUpperCase() && n !== n.toLowerCase()) return n;
    return n.toLowerCase().replace(/(^|[\s\-'])([a-záéíóúñü])/g, function (m, a, b) { return a + b.toUpperCase(); });
  }
  w.auroNombreBonito = bonito;
  function lista() { try { return typeof patients !== 'undefined' && Array.isArray(patients) ? patients : []; } catch (e) { return []; } }
  function recientes() { try { var r = JSON.parse(L.getItem(CLAVE) || '[]'); return Array.isArray(r) ? r : []; } catch (e) { return []; } }
  function recordar(id) { if (id) try { L.setItem(CLAVE, JSON.stringify([String(id)].concat(recientes().filter(function (x) { return x !== String(id); })).slice(0, 5))); } catch (e) {} }
  function visual(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }

  var orig, sec, caja, panel, campo, fecha, filaFecha, zona, velo = null, pagina = 1, orden, contador, limpiar, pidiendo = false, indice = null, indiceDe = null;

  /* Última consulta y diagnóstico: las mismas dos lecturas que hacía «Buscar historias», solo al mostrarse el buscador. */
  function resumen() { return w.auroHistoriasResumenCache || {}; }
  function pedirResumen() {
    if (pidiendo || resumen().cargado || typeof w.auroCargarResumenBuscadorHistorias !== 'function') return;
    pidiendo = true;
    w.auroCargarResumenBuscadorHistorias(false).then(function () { pidiendo = false; pintar(); }, function () { pidiendo = false; });
  }
  function consultas() {
    var c = resumen();
    if (indice && indiceDe === c.atenciones) return indice;
    indice = {}; indiceDe = c.atenciones;
    var dx = {};
    (c.diagnosticos || []).forEach(function (x) { var k = String(x.id_atencion || '').trim(); if (k) (dx[k] = dx[k] || []).push(x); });
    (c.atenciones || []).forEach(function (a) {
      var id = String(a.id_paciente || '').trim(); if (!id) return;
      var f = String(a.fecha_atencion || '').slice(0, 10), orden = f + ' ' + String(a.hora_atencion || '').slice(0, 5);
      var r = indice[id] || (indice[id] = { orden: '', fecha: '', dx: '', dias: {} });
      if (f) r.dias[f] = 1;
      if (orden >= r.orden) {
        var l = dx[String(a.id_atencion || '').trim()] || [];
        var p = l.filter(function (x) { return /^(SI|SÍ|TRUE|1)$/i.test(String(x.principal || x.es_principal || x.diagnostico_principal || '').trim()); })[0] || l[0];
        r.orden = orden; r.fecha = f;
        r.dx = p && typeof w.auroTextoDiagnosticoHistoria === 'function' ? w.auroTextoDiagnosticoHistoria(p) : '';
      }
    });
    return indice;
  }

  function datos(p) {
    var partes = [], e = p.edad;
    if (p.cedula) partes.push('Cédula ' + p.cedula);
    if (!e && p.fecha_nacimiento) { try { e = calcularEdadDesdeFecha(normalizarFechaInput(p.fecha_nacimiento)); } catch (x) {} }
    if (e || e === 0) partes.push(e + (String(e) === '1' ? ' año' : ' años'));
    return partes.join(' · ') || 'Sin cédula registrada';
  }
  function fila(p) {
    var id = String(p.id_paciente || ''), b = crear('button', 'ibp-f'), r = consultas()[id], actual = orig.value === id;
    b.type = 'button'; b.setAttribute('data-id', id);
    b.appendChild(crear('i', '', bonito(p.nombre).split(' ').filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase()));
    var listo = resumen().cargado, dx = r && r.dx && r.dx !== 'Sin diagnóstico' ? r.dx : '';
    b.appendChild(crear('b', '', bonito(p.nombre)));
    b.appendChild(crear('small', 'ibp-d', datos(p)));
    var u = crear('small', 'ibp-u', !listo ? '' : r && r.fecha ? visual(r.fecha) : 'Sin consultas');
    if (listo && r && r.fecha) u.insertBefore(crear('span', '', 'Última consulta '), u.firstChild);
    b.appendChild(u);
    b.appendChild(crear('small', 'ibp-x2', dx));
    var act = crear('em', '', actual ? 'En pantalla' : 'Abrir'); b.appendChild(act);
    var hs = historiasDe(id);
    if (hs.length < 2) { b.addEventListener('click', function () { abrirPaciente(id); }); return b; }
    /* Paciente con más de una historia guardada: se elige cuál, como en la ventana anterior. */
    var g = crear('div'), h = crear('div', 'ibp-hs');
    act.textContent = hs.length + ' historias'; b.setAttribute('aria-expanded', 'false');
    hs.forEach(function (x) {
      var dia = visual(x.h.fecha_apertura || x.h.creado_en), o = crear('button', 'ibp-h', 'Abrir historia ' + (dia ? 'del ' + dia : x.id));
      o.type = 'button';
      o.addEventListener('click', function () { cerrar(); w.editarHistoriaClinicaModal(x.id); });
      h.appendChild(o);
    });
    h.hidden = true;
    b.addEventListener('click', function () { h.hidden = !h.hidden; b.setAttribute('aria-expanded', String(!h.hidden)); });
    g.appendChild(b); g.appendChild(h);
    return g;
  }
  function historiasDe(id) {
    var l; try { l = Array.isArray(historiasClinicas) ? historiasClinicas : []; } catch (e) { return []; }
    return l.map(function (h, i) { return { h: h, id: String(h.id_historia || h.id || i) }; })
      .filter(function (x) { return String(x.h.id_paciente || '') === id; })
      .sort(function (a, b) { return String(b.h.fecha_apertura || b.h.creado_en || '').localeCompare(String(a.h.fecha_apertura || a.h.creado_en || '')); });
  }
  function elegir(id) {
    if (!id) return;
    if (!Array.prototype.some.call(orig.options, function (o) { return o.value === id; }) && typeof w.actualizarSelectorPacientesHistoria === 'function') w.actualizarSelectorPacientesHistoria();
    if (!Array.prototype.some.call(orig.options, function (o) { return o.value === id; })) return;
    cerrar();
    if (orig.value === id) return;
    campo.value = ''; fecha.value = ''; pagina = 1;
    orig.value = id;
    orig.dispatchEvent(new Event('change', { bubbles: true })); /* mismo camino que el selector de siempre */
  }
  /* Con historia guardada se abre igual que antes con «Abrir / editar» (carga sus datos); sin historia, por el selector. */
  function abrirPaciente(id) {
    var hs = historiasDe(id);
    if (orig.value !== id && hs.length === 1 && typeof w.editarHistoriaClinicaModal === 'function') {
      cerrar(); campo.value = ''; fecha.value = ''; pagina = 1;
      w.editarHistoriaClinicaModal(hs[0].id);
      return;
    }
    elegir(id);
  }
  function ordenados() {
    return lista().filter(function (p) { return p.id_paciente; }).slice().sort(function (a, b) { return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }); });
  }
  function filtrados() {
    var partes = plano(campo.value).split(' ').filter(Boolean), dia = fecha.value, ix = consultas();
    var l = ordenados();
    if (orden.value === 'reciente') l.sort(function (a, b) { return ((ix[String(b.id_paciente)] || {}).orden || '').localeCompare((ix[String(a.id_paciente)] || {}).orden || ''); });
    return l.filter(function (p) {
      var r = ix[String(p.id_paciente)] || { dias: {} };
      if (dia && !r.dias[dia]) return false;
      var t = plano([p.nombre, p.cedula, p.telefono, visual(p.fecha_nacimiento), r.dx].join(' '));
      return partes.every(function (x) { return t.indexOf(x) >= 0; });
    });
  }
  function nota(x) { zona.appendChild(crear('p', 'ibp-n', x)); }
  function boton(x, f) { var b = crear('button', 'ibp-v', x); b.type = 'button'; b.addEventListener('click', f); zona.appendChild(b); }
  function numeros(total) { /* 1 … 4 5 6 … 20 */
    var l = [], i;
    for (i = 1; i <= total; i++) if (i === 1 || i === total || Math.abs(i - pagina) <= 1 || total <= 7) l.push(i); else if (l[l.length - 1] !== 0) l.push(0);
    return l;
  }
  function ir(n) { pagina = n; pintar(); (velo ? velo.querySelector('.ibp-ventana') : panel).scrollIntoView({ block: 'start' }); if (velo) velo.querySelector('.ibp-ventana').scrollTop = 0; }
  function porPagina(n) {
    PASO = n; pagina = 1; try { L.setItem(TAM, String(n)); } catch (e) {}
    pintar();
    var barra = zona.querySelector('.ibp-barra'); if (barra) barra.scrollIntoView({ block: 'nearest' });
  }
  function paginas(total) { /* barra siempre visible: cuántos ver y en qué página */
    var barra = crear('div', 'ibp-barra'), ver = crear('div', 'ibp-ver'), nav = crear('nav', 'ibp-pg');
    ver.setAttribute('role', 'group'); ver.setAttribute('aria-label', 'Pacientes por página');
    ver.appendChild(crear('span', '', 'Ver'));
    var seg = crear('div', 'ibp-seg');
    TAMANOS.forEach(function (n) {
      var b = crear('button', n === PASO ? 'on' : '', String(n)); b.type = 'button'; b.setAttribute('aria-pressed', String(n === PASO));
      b.addEventListener('click', function () { if (n !== PASO) porPagina(n); }); seg.appendChild(b);
    });
    ver.appendChild(seg); ver.appendChild(crear('span', '', 'por página'));
    nav.setAttribute('aria-label', 'Páginas');
    function uno(x, nombre, n, apagado, actual) {
      var b = crear('button', actual ? 'on' : '', x); b.type = 'button'; b.disabled = apagado; b.setAttribute('aria-label', nombre);
      if (actual) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', function () { if (!actual) ir(n); }); nav.appendChild(b);
    }
    uno('‹', 'Página anterior', pagina - 1, pagina === 1);
    numeros(total).forEach(function (n) { if (n) uno(String(n), 'Página ' + n, n, false, n === pagina); else nav.appendChild(crear('span', '', '…')); });
    uno('›', 'Página siguiente', pagina + 1, pagina === total);
    barra.appendChild(ver); barra.appendChild(nav); zona.appendChild(barra);
  }
  function tabla(arr) {
    var total = Math.max(1, Math.ceil(arr.length / PASO));
    pagina = Math.min(Math.max(1, pagina), total);
    var desde = (pagina - 1) * PASO, parte = arr.slice(desde, desde + PASO);
    contador.textContent = arr.length ? 'Mostrando ' + (desde + 1) + '–' + (desde + parte.length) + ' de ' + arr.length : '';
    var cab = crear('div', 'ibp-cab');
    ['', 'Paciente', 'Cédula y edad', 'Última consulta', 'Diagnóstico', ''].forEach(function (x) { cab.appendChild(crear('span', '', x)); });
    zona.appendChild(cab);
    parte.forEach(function (p) { zona.appendChild(fila(p)); });
    paginas(total);
  }
  function pintar() {
    if (!zona) return;
    zona.textContent = ''; contador.textContent = '';
    var todas = lista(), filtro = !!(campo.value.trim() || fecha.value);
    limpiar.disabled = !filtro && orden.value === 'nombre';
    if (!todas.length) { nota('Todavía no hay pacientes para mostrar.'); boton('Ir a Pacientes', irPacientes); return; }
    if (fecha.value && !resumen().cargado) { nota('Buscando las consultas…'); return; }
    var r = filtrados();
    if (!r.length) { nota('No encontramos coincidencias. Revise los filtros.'); boton('Ir a Pacientes', irPacientes); return; }
    if (!filtro && pagina === 1) {
      var rec = recientes().map(function (id) { return todas.filter(function (p) { return String(p.id_paciente) === id; })[0]; }).filter(Boolean);
      if (rec.length) {
        var cinta = crear('div', 'ibp-rec'); cinta.appendChild(crear('span', '', 'Recientes'));
        rec.forEach(function (p) {
          var id = String(p.id_paciente), c = crear('button', '', bonito(p.nombre)); c.type = 'button';
          c.addEventListener('click', function () {
            if (historiasDe(id).length < 2) { abrirPaciente(id); return; }
            campo.value = p.cedula || p.nombre || ''; cambio();
          });
          cinta.appendChild(c);
        });
        zona.appendChild(cinta);
      }
    }
    tabla(r);
  }
  function irPacientes() { cerrar(); if (typeof w.showScreen === 'function') w.showScreen('pacientes'); }
  function cambio() { pagina = 1; pintar(); }

  function visible() { return !!velo || (sec.classList.contains('active') && sec.classList.contains('auro-sin-pac')); }
  function revisar() { if (visible()) pedirResumen(); rotulo(); }
  function rotulo() {
    var b = sec.querySelector('.section-head button[onclick="openHistoriasModal()"]');
    if (!b || b.getAttribute('data-ibp')) return;
    b.setAttribute('data-ibp', '1'); b.classList.add('ibp-cambiar'); b.textContent = '⇄  Cambiar paciente';
  }
  function abrir() {
    if (typeof w.showScreen === 'function' && !sec.classList.contains('active')) w.showScreen('historia');
    if (!orig.value && sec.classList.contains('auro-sin-pac')) { pedirResumen(); pintar(); campo.focus(); return; }
    if (velo) return;
    velo = crear('div'); velo.id = 'ibpVelo';
    var v = crear('div', 'ibp-ventana'), x = crear('button', 'ibp-x', '✕');
    v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Cambiar paciente'); x.type = 'button'; x.setAttribute('aria-label', 'Cerrar');
    x.addEventListener('click', cerrar);
    v.appendChild(x); v.appendChild(panel); velo.appendChild(v); d.body.appendChild(velo);
    velo.addEventListener('click', function (e) { if (e.target === velo) cerrar(); });
    campo.value = ''; fecha.value = ''; pagina = 1; pedirResumen(); pintar(); campo.focus();
  }
  function cerrar() {
    if (!velo) return;
    caja.insertBefore(panel, caja.firstChild); velo.remove(); velo = null; campo.value = ''; fecha.value = ''; pagina = 1; pintar();
  }

  function iniciar() {
    sec = el('historia'); caja = el('auroBienvenida'); orig = el('hcPacienteSelect');
    if (!sec || !caja || !orig || el('ibpPanel')) return;
    var st = crear('style');
    st.textContent = '#auroBienvenida>h4,#auroBienvenida>p,#auroBienvenida .caja>input,#auroBienvenida .caja>.res,#auroBienvenida .caja>.rec{display:none!important}' +
      '#historia.auro-sin-pac{padding-bottom:72px}#historia.auro-sin-pac #auroBienvenida{max-width:1180px;margin:0 auto;padding:22px 20px}#historia.auro-sin-pac .section-head{display:none!important}' +
      
      '#ibpPanel{text-align:left}#ibpPanel h4{margin:0 0 2px;font-size:22px;font-weight:800;color:#1f2937}#ibpPanel .ibp-s{margin:0 0 16px;font-size:14px;color:#64748b}' +
      '.ibp-fil{display:grid;grid-template-columns:1fr;gap:10px;padding:14px;border-radius:16px;background:#fbf5f9}.ibp-fil label{display:block;margin:0 0 4px;font-size:13px;font-weight:700;color:#8b1e5a}' +
      '.ibp-fil .form-control,.ibp-fil .form-select{min-height:46px;border-radius:12px;font-size:15px}#ibpCampo{border:2px solid #c23b83}' +
      '.ibp-lim{align-self:end;min-height:46px;border:1px solid #e7cddb;border-radius:12px;background:#fff;color:#8b1e5a;font-weight:700;font-size:14px;padding:0 18px;cursor:pointer}.ibp-lim:disabled{opacity:.45;cursor:default}' +
      '.ibp-cont{margin:12px 2px 8px;font-size:13px;color:#64748b;min-height:18px}' +
      '.ibp-rec{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px}.ibp-rec span{font-size:13px;font-weight:700;color:#8b1e5a}.ibp-rec button{min-height:40px;border:0;border-radius:20px;background:#f8e9f1;color:#7a174f;font-weight:600;font-size:13px;padding:0 14px;cursor:pointer}' +
      '.ibp-cab{display:none}' +
      '.ibp-f{display:grid;grid-template-columns:40px minmax(0,1fr) auto;grid-template-areas:"av nom act" "av dat act" "av ult act" "av dx act";column-gap:12px;align-items:center;width:100%;min-height:60px;margin:0 0 8px;padding:9px 12px;border:1px solid #efe6ec;border-radius:14px;background:#fff;text-align:left;cursor:pointer}' +
      '.ibp-hs{margin:-2px 0 10px 52px}.ibp-hs[hidden]{display:none}.ibp-h{display:block;width:100%;min-height:44px;margin-bottom:6px;border:1px solid #efe6ec;border-radius:12px;background:#fdf6fa;color:#8b1e5a;font-weight:700;font-size:14px;cursor:pointer}' +
      '.ibp-f:hover,.ibp-f:focus-visible{border-color:#c23b83;background:#fdf6fa}' +
      '.ibp-f i{grid-area:av;width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff;font:700 14px Inter,system-ui,sans-serif}' +
      '.ibp-f b{grid-area:nom;font-size:15px;color:#1f2937;overflow-wrap:anywhere}.ibp-f small{font-size:13px;color:#64748b;overflow-wrap:anywhere}.ibp-d{grid-area:dat}.ibp-u{grid-area:ult}.ibp-f .ibp-x2{grid-area:dx;color:#7a174f}' +
      '.ibp-f em{grid-area:act;justify-self:end;font-style:normal;font-weight:700;font-size:13px;color:#8b1e5a;background:#f8e9f1;border-radius:10px;padding:8px 12px;white-space:nowrap}' +
      '.ibp-barra{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;margin:14px 0 2px;padding:10px 14px;border:1px solid #f0dfe9;border-radius:18px;background:linear-gradient(180deg,#fff,#fbf5f9);box-shadow:0 8px 22px rgba(139,30,90,.08)}' +
      '.ibp-ver{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#64748b}.ibp-seg{display:flex;padding:3px;border-radius:14px;background:#f4e6ee}' +
      '.ibp-seg button{min-width:46px;min-height:40px;border:0;border-radius:11px;background:transparent;color:#8b1e5a;font-weight:700;font-size:14px;cursor:pointer}.ibp-seg button.on{background:#fff;box-shadow:0 2px 8px rgba(139,30,90,.18)}' +
      '.ibp-pg{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px}.ibp-pg button{min-width:44px;min-height:44px;border:1px solid #efe6ec;border-radius:14px;background:#fff;color:#8b1e5a;font-weight:700;font-size:15px;padding:0 10px;cursor:pointer}.ibp-pg button:not(.on):not(:disabled):hover{border-color:#c23b83}.ibp-pg button.on{background:linear-gradient(135deg,#8b1e5a,#c23b83);border-color:transparent;color:#fff;box-shadow:0 6px 14px rgba(139,30,90,.28)}.ibp-pg button:disabled{opacity:.35;cursor:default}.ibp-pg span{color:#94a3b8}' +
      '@media(min-width:992px){.ibp-barra{justify-content:space-between}}' +
      '@media(max-width:420px){.ibp-f em{display:none}.ibp-f{grid-template-columns:40px minmax(0,1fr);grid-template-areas:"av nom" "av dat" "av ult" "av dx"}#historia.auro-sin-pac #auroBienvenida{padding:16px 12px}}' +
      '@media(min-width:992px){.ibp-fil{grid-template-columns:minmax(0,1fr) 200px 220px auto}' +
      '.ibp-cab,.ibp-f{display:grid;grid-template-columns:40px minmax(0,1.5fr) 215px 140px minmax(0,1.3fr) 104px;grid-template-areas:"av nom dat ult dx act";column-gap:12px}.ibp-cab{padding:0 13px 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8}.ibp-u span{display:none}.ibp-f{min-height:58px;margin-bottom:6px;padding:8px 12px}}' +
      '.ibp-v{display:block;width:100%;min-height:44px;border:0;background:none;color:#8b1e5a;font-weight:700;font-size:14px;cursor:pointer}.ibp-n{font-size:14px;color:#64748b;text-align:center;margin:14px 0 4px}' +
      '#ibpVelo{position:fixed;inset:0;z-index:2000;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:34px 12px 12px}' +
      '.ibp-ventana{position:relative;width:100%;max-width:1100px;max-height:100%;overflow:auto;background:#fff;border-radius:20px;padding:22px 20px;box-shadow:0 24px 60px rgba(15,23,42,.3)}' +
      '.ibp-x{z-index:1;position:absolute;top:10px;right:10px;width:44px;height:44px;border:0;border-radius:50%;background:#f4f0f3;color:#374151;font-size:16px;cursor:pointer}.ibp-ventana h4{padding-right:48px}';
    d.head.appendChild(st);
    panel = crear('div'); panel.id = 'ibpPanel';
    panel.appendChild(crear('h4', '', 'Buscar paciente'));
    panel.appendChild(crear('p', 'ibp-s', 'Nombre, cédula, teléfono, nacimiento o diagnóstico.'));
    var fil = crear('div', 'ibp-fil');
    function grupo(texto, n) { var g = crear('div'), et = crear('label', '', texto); et.htmlFor = n.id; g.appendChild(et); g.appendChild(n); fil.appendChild(g); }
    campo = crear('input', 'form-control'); campo.id = 'ibpCampo'; campo.type = 'search'; campo.placeholder = 'Escriba para buscar…'; campo.autocomplete = 'off';
    fecha = crear('input', 'form-control'); fecha.type = 'date'; fecha.id = 'ibpFecha';
    orden = crear('select', 'form-select'); orden.id = 'ibpOrden';
    [['nombre', 'Nombre (A–Z)'], ['reciente', 'Consulta más reciente']].forEach(function (o) { orden.appendChild(new Option(o[1], o[0])); });
    grupo('Buscar', campo); grupo('Fecha de consulta', fecha); grupo('Ordenar por', orden);
    limpiar = crear('button', 'ibp-lim', 'Limpiar filtros'); limpiar.type = 'button';
    limpiar.addEventListener('click', function () { campo.value = ''; fecha.value = ''; orden.value = 'nombre'; cambio(); campo.focus(); });
    fil.appendChild(limpiar);
    contador = crear('div', 'ibp-cont'); contador.setAttribute('aria-live', 'polite');
    zona = crear('div'); zona.id = 'ibpZona';
    [fil, contador, zona].forEach(function (n) { panel.appendChild(n); });
    caja.insertBefore(panel, caja.firstChild);
    campo.addEventListener('input', cambio);
    fecha.addEventListener('input', cambio);
    orden.addEventListener('change', function (e) { e.stopPropagation(); cambio(); });
    [campo, fecha].forEach(function (n) { n.addEventListener('change', function (e) { e.stopPropagation(); }); });
    campo.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var r = zona.querySelectorAll('.ibp-f');
      if (campo.value.trim() && r.length === 1) r[0].click();
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrar(); });
    orig.addEventListener('change', function () { recordar(orig.value); });
    if (w.MutationObserver) {
      new MutationObserver(pintar).observe(orig, { childList: true });
      var n = el('hcCardNombre');
      if (n) new MutationObserver(function () { if (orig.value) recordar(orig.value); pintar(); revisar(); }).observe(n, { childList: true, characterData: true, subtree: true });
      new MutationObserver(revisar).observe(sec, { attributes: true, attributeFilter: ['class'] });
    }
    w.openHistoriasModal = abrir; /* el botón y el acceso de Inicio usan este mismo buscador */
    var ini = d.querySelector('button[onclick*="setTimeout(openHistoriasModal"]');
    if (ini && ini.lastChild && ini.lastChild.nodeType === 3) ini.lastChild.textContent = ' Buscar paciente';
    pintar(); revisar();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(window, document);
