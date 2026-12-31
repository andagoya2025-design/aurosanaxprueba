/* AUROSANAX · «Receta al celular» (Max Salud) 1.0.0 — 29/12/2026. Principal y borrador.
 * SOLO LEE la receta guardada: no la cambia, no toca firma, impresión ni el guardado.
 * La receta viaja cifrada dentro del enlace/QR; el código no se guarda ni va en el mensaje.
 * Freno: localStorage auro_sin_receta_celular = '1'. Para deshacer: quitar sus líneas. */
(function (w) {
  'use strict';
  var d = w.document;
  var URL_APP = w.AURO_MAXSALUD_URL || 'https://andagoya2025-design.github.io/maxsalud/public/';
  var DIAS_ENLACE = 7, CLAVE_RECETAS = 'aurosanax_recetas_emitidas_v1';
  var estado = null;

  function activo() {
    try {
      if (localStorage.getItem('auro_sin_receta_celular') === '1') return false;
      return true;   /* 1.18.5: también en la principal */
    } catch (e) { return false; }
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sinTilde(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(f) { return f.getFullYear() + '-' + pad(f.getMonth() + 1) + '-' + pad(f.getDate()); }

  /* ---------- lectura de la receta guardada (solo lectura) ---------- */
  function recetaActiva() {
    var idAt = '';
    try { var a = w.getAtencionActiva && w.getAtencionActiva(); idAt = String((a && (a.id_atencion || a.id)) || '').trim(); } catch (e) {}
    if (!idAt) return null;
    var lista = [];
    try { lista = JSON.parse(localStorage.getItem(CLAVE_RECETAS) || '[]'); } catch (e) {}
    if (!Array.isArray(lista)) return null;
    return lista.filter(function (r) { return String(r.id_atencion || '').trim() === idAt && sinTilde(r.estado).indexOf('anulada') < 0; })
      .sort(function (a, b) { return String(b.actualizado_en || b.creado_en || b.fecha_receta || '').localeCompare(String(a.actualizado_en || a.creado_en || a.fecha_receta || '')); })[0] || null;
  }
  function medsDe(r) {
    var v = r.medicamento != null ? r.medicamento : r.medicamentos, txt = typeof v === 'string' ? v.trim() : '', arr = [];
    if (Array.isArray(v)) arr = v;
    else if (txt && (txt[0] === '[' || txt[0] === '{')) { try { arr = JSON.parse(txt); if (!Array.isArray(arr)) arr = [arr]; } catch (e) { arr = []; } }
    else arr = txt.split(/\n+/).map(function (x) { return x.replace(/^\s*\d+\.\s*/, '').trim(); }).filter(Boolean);
    return arr.map(function (it) {
      if (typeof it === 'string') return deTexto(it);
      if (it && it.texto) return deTexto(String(it.texto));
      it = it || {};
      return { med: it.med || it.medicamento || it.nombre || '', pres: it.pres || it.presentacion || '', cantidad: it.cantidad || '', via: it.via || '', frec: it.frec || it.frecuencia || '', dur: it.dur || it.duracion || '', ind: it.ind || it.indicaciones || '' };
    }).filter(function (m) { return String(m.med || m.texto || '').trim(); });
  }
  function deTexto(linea) {
    var p = linea.split(' - ').map(function (x) { return x.trim(); }).filter(Boolean);
    if (p.length < 3) return { med: linea.trim(), pres: '', cantidad: '', via: '', frec: '', dur: '', ind: '' };
    var cant = /^Cantidad:/i.test(p[3] || '');
    return { med: p[0], pres: p[1], cantidad: cant ? p[3].replace(/^Cantidad:\s*/i, '').trim() : '', via: p[2], frec: cant ? (p[4] || '') : (p[3] || ''),
      dur: (p.filter(function (x) { return /^por\s+/i.test(x); })[0] || '').replace(/^por\s+/i, ''),
      ind: p.filter(function (x) { return !/^Cantidad:/i.test(x) && !/^por\s+/i.test(x); }).slice(4).filter(function (x) { return !/^tratamiento\s+continuo$/i.test(x); }).join(' - ') };
  }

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
  function dosisDe(pres) {
    var t = sinTilde(pres), m = t.match(/(tableta|capsula|ovulo|comprimido|gragea|sobre|ampolla|supositorio|parche)/);
    if (m) return '1 ' + ({ capsula: 'cápsula', ovulo: 'óvulo' }[m[1]] || m[1]);
    if (/crema|gel|pomada|unguento/.test(t)) return '1 aplicación';
    return '';
  }
  function nombreDe(m) {
    if (m.texto) return String(m.texto).trim();
    var p = String(m.pres || '').trim(), n = String(m.med || '').trim();
    return (p && sinTilde(n).indexOf(sinTilde(p)) < 0 ? n + ' ' + p : n);
  }
  function viaCorta(v) { return String(v || '').replace(/^v[ií]a\s+/i, '').trim().slice(0, 30); }

  function horaDeInd(ind) {   /* solo lo que el médico escribió en Indicaciones: «antes de dormir», «en ayunas» */
    var f = sinTilde(ind);
    if (/antes de dormir|al acostarse|por la noche|en la noche/.test(f)) return ['22:00'];
    if (/en ayunas/.test(f)) return ['07:00'];
    return [];
  }
  function armarFilas(r) {
    return medsDe(r).slice(0, 20).map(function (m, i) {
      var h = horasDe(m.frec), dd = diasDe(m.dur, m.frec), ds = dosisDe(m.pres), deInd = false;
      if (!h.length) { h = horaDeInd(m.ind); deInd = h.length > 0; }
      return { i: i, cantidad: String(m.cantidad || '').trim(), nombre: nombreDe(m).slice(0, 60), via: viaCorta(m.via), ind: String(m.ind || '').slice(0, 160), frec: m.frec || '', dur: m.dur || '',
        dosis: ds, horaInd: deInd, horas: h.join(', '), dias: dd || '', incluir: !!(ds && h.length && dd) };
    });
  }
  function textoFalta(v) { if (v.falta.indexOf('máximo 8 horas') > -1) return 'Max Salud admite hasta 8 horas al día'; return 'Falta ' + v.falta.map(function (x) { return x === 'hora' ? 'a qué hora tomarla' : x; }).join(', '); }
  function validarFila(f) {
    var hs = String(f.horas || '').split(/[,;\s]+/).filter(Boolean).map(function (h) { return /^\d:/.test(h) ? '0' + h : h; });
    var buenas = hs.length && hs.every(function (h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(h); });
    var dd = +f.dias, falta = [];
    if (!String(f.dosis || '').trim()) falta.push('dosis');
    if (!buenas) falta.push('hora'); else if (hs.length > 8 && typeof w.AURO_RC_REVISAR !== 'function') falta.push('máximo 8 horas');
    if (!(dd >= 1 && dd <= 366)) falta.push('días');
    return { ok: !falta.length, falta: falta, hs: hs };
  }

  /* ---------- paciente y código ---------- */
  function nacimientoCod(p) {
    var s = String((p && p.fecha_nacimiento) || '').trim(), m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return pad(+m[3]) + pad(+m[2]) + String(m[1]).slice(2);
    if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) return pad(+m[1]) + pad(+m[2]) + String(m[3]).slice(2);
    return '';
  }
  function telefono(p) {
    var t = String((p && (p.telefono || p.whatsapp || p.celular)) || '').replace(/\D/g, '');
    if (/^09\d{8}$/.test(t)) return '593' + t.slice(1);
    if (/^9\d{8}$/.test(t)) return '593' + t;
    return t;
  }
  function primerNombre(p) {
    var n = String((p && (p.nombres || p.nombre)) || '').trim().split(/\s+/)[0] || '';
    return n.slice(0, 40);
  }

  /* ---------- estilo (una sola vez) ---------- */
  function estilo() {
    if (d.getElementById('rc-estilo')) return;
    var s = d.createElement('style'); s.id = 'rc-estilo';
    s.textContent = '.rc-fondo{position:fixed;inset:0;z-index:100000;background:rgba(20,10,20,.55);display:flex;align-items:center;justify-content:center;padding:12px;font-family:Inter,system-ui,sans-serif}'
      + '.rc-caja{background:#fff;border-radius:18px;width:100%;max-width:640px;max-height:94vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.35)}'
      + '.rc-cab{background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff;padding:16px 18px;border-radius:18px 18px 0 0;display:flex;align-items:center;gap:10px}'
      + '.rc-cab h3{margin:0;font-size:18px;font-weight:800;flex:1}.rc-cab small{display:block;font-weight:500;opacity:.9;font-size:13px}'
      + '.rc-x{background:rgba(255,255,255,.2);border:0;color:#fff;width:34px;height:34px;border-radius:50%;font-size:18px;cursor:pointer}'
      + '.rc-cuerpo{padding:16px 18px;font-size:14px;color:#222}.rc-cuerpo h4{font-size:14px;font-weight:800;margin:14px 0 8px;color:#8b1e5a}'
      + '.rc-med{border:1px solid #ead3df;border-radius:14px;padding:10px 12px;margin-bottom:8px;background:#fff8fb}'
      + '.rc-med.off{opacity:.65;background:#f7f7f7;border-color:#ddd}.rc-med label.t{display:flex;gap:8px;align-items:flex-start;font-weight:700;font-size:14px;cursor:pointer}'
      + '.rc-guard{font-size:13px;color:#555;margin:2px 0 6px 26px}.rc-campos{display:grid;grid-template-columns:1.2fr 1.4fr .7fr;gap:8px;margin-left:26px}'
      + '.rc-campos label{font-size:13px;font-weight:600;color:#555;display:block}.rc-campos input{width:100%;font-size:14px;padding:6px 8px;border:1px solid #d9b9c9;border-radius:9px;box-sizing:border-box}'
      + '.rc-chip{display:inline-block;font-size:13px;font-weight:700;border-radius:20px;padding:2px 9px;margin-left:6px}.rc-ok{background:#e4f6ea;color:#17703a}.rc-falta{background:#fff0d6;color:#8a5a00}'
      + '.rc-op{display:flex;gap:8px;align-items:center;padding:8px 0;font-size:14px}.rc-op input[type=text]{width:110px;font-size:16px;letter-spacing:2px;padding:6px 8px;border:1px solid #d9b9c9;border-radius:9px}'
      + '.rc-btn{border:0;border-radius:12px;padding:10px 16px;font-weight:700;font-size:14px;cursor:pointer;background:#f3e3ec;color:#8b1e5a;text-decoration:none;display:inline-block}'
      + '.rc-prim{background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff}.rc-btn[disabled]{opacity:.45;cursor:not-allowed}'
      + '.rc-fila{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.rc-qr{text-align:center;margin:10px 0}.rc-qr svg{max-width:300px;width:100%;height:auto}'
      + '.rc-aviso{font-size:13px;color:#666;margin-top:10px}.rc-err{background:#fde8e8;color:#9b1c1c;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:14px}'
      + '.rc-clave{font-size:30px;font-weight:800;letter-spacing:6px;color:#8b1e5a;text-align:center;margin:6px 0}'
      + '.rc-campos input.rc-vacio{border:2px solid #e07b00!important;background:#fff3dc!important;box-shadow:0 0 0 3px rgba(224,123,0,.18)}'
      + '.rc-pista{margin:6px 0 0 26px;font-size:13px;font-weight:700;color:#8a4b00}.rc-pista:empty{display:none}'
      + '.rc-sincant{margin:6px 0 0 26px;font-size:13px;font-weight:600;color:#8a4b00;background:#fff0d6;border-radius:8px;padding:4px 8px;display:inline-block}'
      + '@media(max-width:480px){.rc-campos{grid-template-columns:1fr;margin-left:0}.rc-guard,.rc-pista,.rc-sincant{margin-left:0}}'
      + '@media print{body>*:not(.rc-fondo){display:none!important}.rc-fondo{position:static;background:none;padding:0}.rc-caja{box-shadow:none;max-height:none}.rc-cab,.rc-noimp{display:none!important}}';
    d.head.appendChild(s);
  }

  /* ---------- carga bajo demanda de candado y QR ---------- */
  function cargar(src) {
    return new Promise(function (ok, mal) { var s = d.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { mal(new Error('No se pudo cargar ' + src)); }; d.head.appendChild(s); });
  }
  function librerias() {
    var p = Promise.resolve();
    if (!w.MaxCandado) p = p.then(function () { return cargar('auro_candado_receta.js?v=1'); });
    if (!w.qrcode) p = p.then(function () { return cargar('auro_qr_receta.js?v=1'); });
    return p;
  }

  /* ---------- ventana ---------- */
  function cerrar() { var x = d.getElementById('rc-fondo'); if (x) x.remove(); estado = null; }
  function abrir() {
    if (!activo()) return;
    estilo(); cerrar();
    var r = recetaActiva(), p = null;
    try { p = w.getPacienteActivo && w.getPacienteActivo(); } catch (e) {}
    var f = d.createElement('div'); f.id = 'rc-fondo'; f.className = 'rc-fondo';
    f.addEventListener('click', function (e) { if (e.target === f) cerrar(); });
    d.body.appendChild(f);
    if (!r || !p) {
      f.innerHTML = '<div class="rc-caja"><div class="rc-cab"><h3>Receta al celular</h3><button class="rc-x" type="button" aria-label="Cerrar">✕</button></div><div class="rc-cuerpo">Primero guarde la receta de esta consulta. Este botón solo envía una receta ya guardada.<div class="rc-fila"><button class="rc-btn rc-prim" type="button" data-c="1">Entendido</button></div></div></div>';
      f.querySelector('.rc-x').onclick = cerrar; f.querySelector('[data-c]').onclick = cerrar; return;
    }
    estado = { r: r, p: p, filas: armarFilas(r), nac: nacimientoCod(p), modo: nacimientoCod(p) ? 'nac' : 'otro', otro: '', url: '' };
    pintar(f);
  }
  function pintar(f) {
    var e = estado, filas = e.filas, h = '';
    h += '<div class="rc-caja"><div class="rc-cab"><h3>Receta al celular<small>' + esc(primerNombre(e.p)) + ' · prueba</small></h3><button class="rc-x" type="button" aria-label="Cerrar">✕</button></div><div class="rc-cuerpo">';
    h += '<div class="rc-noimp"><h4>Medicinas de la receta guardada</h4>';
    if (!filas.length) h += '<div class="rc-err">La receta no tiene medicinas.</div>';
    filas.forEach(function (m) {
      var v = validarFila(m);
      h += '<div class="rc-med' + (m.incluir ? '' : ' off') + '" data-i="' + m.i + '"><label class="t"><input type="checkbox" data-k="incluir"' + (m.incluir ? ' checked' : '') + '> <span>' + esc(m.nombre)
        + '<span class="rc-chip ' + (v.ok ? 'rc-ok' : 'rc-falta') + '">' + (v.ok ? 'Lista' : textoFalta(v)) + '</span></span></label>'
        + '<div class="rc-guard">Guardado: ' + esc([m.via, m.frec, m.dur].filter(Boolean).join(' · ') || '—') + '</div>'
        + '<div class="rc-campos"><div><label>Dosis</label><input data-k="dosis" maxlength="40" value="' + esc(m.dosis) + '" placeholder="Ej.: 1 tableta"></div>'
        + '<div><label>Horas</label><input data-k="horas" value="' + esc(m.horas) + '" placeholder="Ej. 08:00"></div>'
        + '<div><label>Días</label><input data-k="dias" type="number" min="1" max="366" inputmode="numeric" value="' + esc(m.dias) + '"></div></div>'
        + '<div class="rc-pista"></div>' + (m.cantidad ? '' : '<div class="rc-sincant">Sin cantidad en la receta. Complétela en el Plan; no impide enviar.</div>') + '</div>';
    });
    h += '<h4>Código del paciente</h4>';
    h += '<label class="rc-op"><input type="radio" name="rc-modo" value="nac"' + (e.nac ? '' : ' disabled') + (e.modo === 'nac' ? ' checked' : '') + '> Fecha de nacimiento' + (e.nac ? ' (6 números: ' + esc(e.nac) + ')' : ' — no está registrada') + '</label>';
    h += '<label class="rc-op"><input type="radio" name="rc-modo" value="otro"' + (e.modo === 'otro' ? ' checked' : '') + '> Otro código <input type="text" id="rc-otro" inputmode="numeric" maxlength="6" value="' + esc(e.otro) + '" placeholder="6 números"> <button class="rc-btn" type="button" id="rc-gen">Generar</button></label>';
    h += '<div id="rc-err"></div><div class="rc-fila"><button class="rc-btn rc-prim" type="button" id="rc-listo">Preparar receta</button></div></div>';
    h += '<div id="rc-salida"></div></div></div>';
    f.innerHTML = h;
    f.querySelector('.rc-x').onclick = cerrar;
    f.querySelectorAll('.rc-med').forEach(function (div) {
      var fila = filas[+div.getAttribute('data-i')];
      refrescarChip(div, fila);
      div.querySelectorAll('[data-k]').forEach(function (inp) {
        inp.addEventListener('input', function () { leerCampo(fila, inp); limpiarSalida(); refrescarChip(div, fila); });
        inp.addEventListener('change', function () { leerCampo(fila, inp); if (inp.getAttribute('data-k') === 'incluir') div.classList.toggle('off', !fila.incluir); refrescarChip(div, fila); });
      });
    });
    f.querySelectorAll('input[name=rc-modo]').forEach(function (rd) { rd.addEventListener('change', function () { e.modo = rd.value; limpiarSalida(); }); });
    var otro = f.querySelector('#rc-otro');
    otro.addEventListener('input', function () { otro.value = otro.value.replace(/\D/g, '').slice(0, 6); e.otro = otro.value; e.modo = 'otro'; f.querySelector('input[value=otro]').checked = true; limpiarSalida(); });
    f.querySelector('#rc-gen').onclick = function () { librerias().then(function () { e.otro = w.MaxCandado.codigo(); otro.value = e.otro; e.modo = 'otro'; f.querySelector('input[value=otro]').checked = true; limpiarSalida(); }, function (er) { error(er.message); }); };
    f.querySelector('#rc-listo').onclick = preparar;
  }
  function leerCampo(fila, inp) {
    var k = inp.getAttribute('data-k');
    if (k === 'incluir') fila.incluir = inp.checked; else { fila[k] = inp.value; if (k === 'horas') fila.horaInd = false; }
  }
  function refrescarChip(div, fila) {
    var v = validarFila(fila), c = div.querySelector('.rc-chip');
    c.className = 'rc-chip ' + (v.ok ? 'rc-ok' : 'rc-falta'); c.textContent = v.ok ? 'Lista' : textoFalta(v);
    var K = { dosis: 'dosis', hora: 'horas', 'máximo 8 horas': 'horas', 'días': 'dias' }, pistas = [];
    if (v.falta.indexOf('máximo 8 horas') > -1) pistas.push('Deje 8 horas o menos, o quite esta medicina del envío.');
    ['dosis', 'horas', 'dias'].forEach(function (k) { var i = div.querySelector('[data-k=' + k + ']'); if (i) i.classList.remove('rc-vacio'); });
    v.falta.forEach(function (x) { var i = div.querySelector('[data-k=' + K[x] + ']'); if (i) i.classList.add('rc-vacio'); });
    if (v.falta.indexOf('hora') > -1) pistas.push(/dosis\s+unica/.test(sinTilde(fila.frec)) ? 'Es dosis única: escriba la hora en que la tomará (ej. 08:00).' : 'Escriba la hora en el cuadro naranja (ej. 08:00).');
    if (v.falta.indexOf('dosis') > -1) pistas.push('Escriba la dosis (ej. 1 tableta).');
    if (v.falta.indexOf('días') > -1) pistas.push('Escriba los días (ej. 7).');
    if (fila.horaInd && v.ok) pistas.push('Hora tomada de las indicaciones: confírmela o cámbiela.');
    var pi = div.querySelector('.rc-pista'); if (pi) pi.textContent = pistas.join(' ');
  }
  function limpiarSalida() { var s = d.getElementById('rc-salida'); if (s) s.innerHTML = ''; estado && (estado.url = ''); error(''); }
  function error(t) { var x = d.getElementById('rc-err'); if (x) x.innerHTML = t ? '<div class="rc-err">' + esc(t) + '</div>' : ''; }

  function freno(n) { try { return w.localStorage.getItem('auro_sin_' + n) === '1'; } catch (e) { return false; } }
  /* cantidad para Max Salud: lo escrito en la receta; la unidad solo si es un número y la dosis la dice claramente */
  function cantEnlace(m) {
    var c = String(m.cantidad || '').trim(), u;
    if (!c || /^pendiente$/i.test(c)) return '';
    if (/^\d{1,4}$/.test(c) && (u = sinTilde(m.dosis).toLowerCase().match(/(tableta|capsula|ovulo)/)))
      c += ' ' + { tableta: 'tableta', capsula: 'cápsula', ovulo: 'óvulo' }[u[1]] + (+c === 1 ? '' : 's');
    return c.slice(0, 40);
  }

  function preparar() {
    var e = estado; error('');
    var elegidas = e.filas.filter(function (m) { return m.incluir; });
    if (!elegidas.length) return error('Marque al menos una medicina.');
    var meds = [];
    for (var i = 0; i < elegidas.length; i++) {
      var m = elegidas[i], v = validarFila(m);
      if (v.falta.indexOf('máximo 8 horas') > -1) return error('«' + m.nombre + '» tiene más de 8 horas al día y Max Salud rechazaría toda la receta. Deje 8 o menos, o quítela del envío.');
      if (!v.ok) return error('Complete ' + v.falta.join(', ') + ' de «' + m.nombre + '» o quítela del envío.');
      var o = { n: m.nombre, d: String(m.dosis).trim().slice(0, 40), horas: v.hs, desde: iso(new Date()), dias: +m.dias };
      if (m.via) o.via = m.via; if (m.ind) o.ind = m.ind;
      if (!freno('cant') && cantEnlace(m)) o.cant = cantEnlace(m);
      if (!freno('enlace_corto')) delete o.desde;   /* Max Salud usa la fecha de la receta */
      meds.push(o);
    }
    var clave = e.modo === 'nac' ? e.nac : e.otro;
    if (!/^\d{6}$/.test(clave || '')) return error(e.modo === 'nac' ? 'El paciente no tiene fecha de nacimiento registrada. Use «Otro código».' : 'Escriba o genere un código de 6 números.');
    var fin = new Date(); fin.setDate(fin.getDate() + DIAS_ENLACE);
    var receta = { v: 1, tipo: 'receta-inteligente', id: String(e.r.id_receta || e.r.id || '').slice(0, 40), vence: iso(fin), paciente: primerNombre(e.p), medico: '', consultorio: '', fecha: iso(new Date()), meds: meds };
    if (!freno('enlace_corto')) { delete receta.medico; delete receta.consultorio; }
    if (typeof w.AURO_RC_DATOS === 'function') { try { var dm = w.AURO_RC_DATOS(e.r) || {}; ['medico', 'consultorio', 'tel'].forEach(function (k) { if (dm[k]) receta[k] = dm[k]; }); } catch (z) {} }   /* solo borrador: datos del médico */
    if (typeof w.AURO_RC_REVISAR === 'function') { var no = w.AURO_RC_REVISAR(receta); if (no) return error(no); }   /* más de 8 horas: esa medicina no viaja */
    if (!receta.id) return error('La receta no tiene identificador. Guárdela de nuevo.');
    var b = d.getElementById('rc-listo'); b.disabled = true; b.textContent = 'Preparando…';
    librerias().then(function () { return w.MaxCandado.cerrar(receta, clave); }).then(function (cif) {
      var url = URL_APP + '#segura=' + cif, directo = url + '.' + clave, qr, svg = '';
      try { qr = w.qrcode(0, 'L'); qr.addData(directo); qr.make(); svg = qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); } catch (z) { svg = ''; }
      e.url = url; mostrarSalida(url, svg, clave, fin, e.modo);
    }).catch(function (er) { error('No se pudo preparar: ' + (er && er.message || 'error')); })
      .then(function () { b.disabled = false; b.textContent = 'Preparar receta'; });
  }
  function mostrarSalida(url, svg, clave, fin, modo) {
    var e = estado, tel = telefono(e.p), meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var txt = modo === 'nac'
      ? 'Su receta para Max Salud (prueba). Toque el enlace y escriba su fecha de nacimiento en 6 números: día, mes y año. Ejemplo: 050381. ' + url
      : 'Su receta para Max Salud (prueba). Toque el enlace y escriba el código de 6 números que le dio su médico: ' + url;
    var h = '<div style="padding:0"><h4 style="font-size:14px;font-weight:800;color:#8b1e5a;margin:6px 0">Receta lista</h4>';
    h += svg ? '<div class="rc-qr">' + svg + '<div class="rc-aviso">En el consultorio: el paciente escanea con su cámara y toca «Acepto». Quien tenga esta hoja puede abrir la receta.</div></div>'
      : '<div class="rc-err">La receta es muy larga para un QR. Use el enlace.</div>';
    h += '<div class="rc-fila rc-noimp">' + (svg ? '<button class="rc-btn" type="button" id="rc-imp">🖨️ Imprimir el QR</button>' : '')
      + (tel ? '<a class="rc-btn rc-prim" target="_blank" rel="noopener" href="https://wa.me/' + tel + '?text=' + encodeURIComponent(txt) + '">💬 WhatsApp</a>' : '<span class="rc-aviso">El paciente no tiene teléfono registrado.</span>')
      + '<button class="rc-btn" type="button" id="rc-copiar">📋 Copiar enlace</button></div>';
    h += '<div class="rc-noimp">' + (modo === 'nac' ? '<div class="rc-aviso">Si envía el enlace, el paciente lo abre con su fecha de nacimiento.</div>'
      : '<div class="rc-aviso">Si envía el enlace, dígale este código por teléfono o en persona (no va en el mensaje):</div><div class="rc-clave">' + clave.slice(0, 3) + ' ' + clave.slice(3) + '</div>')
      + '<div class="rc-aviso">El enlace vence el ' + fin.getDate() + ' de ' + meses[fin.getMonth()] + '. Envíela solo si el paciente está de acuerdo.</div></div></div>';
    d.getElementById('rc-salida').innerHTML = h;
    var qs = d.querySelector('#rc-salida .rc-qr svg'); if (qs && !freno('qr_grande')) qs.style.maxWidth = '360px';
    var imp = d.getElementById('rc-imp'); if (imp) imp.onclick = function () { w.print(); };
    d.getElementById('rc-copiar').onclick = function () {
      var b = this; (w.navigator.clipboard ? w.navigator.clipboard.writeText(url) : Promise.reject()).then(function () { b.textContent = '✅ Copiado'; }, function () { w.prompt('Copie el enlace:', url); });
    };
    d.getElementById('rc-salida').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------- botón en Plan ---------- */
  w.auroRecetaCelularAbrir = abrir;
  w.auroRecetaCelularBoton = function () {
    if (!activo()) return '';
    return '<button type="button" class="btn-soft" id="auroBtnRecetaCelular" onclick="auroRecetaCelularAbrir()" title="Envía la receta guardada al celular del paciente (Max Salud). No cambia la receta."><i class="bi bi-phone me-1"></i> Receta al celular</button>';
  };

  /* Botón en la barra de acciones del Plan */
  function ponerBoton() {
    var barra = d.getElementById('auroPlanActionButtons');
    if (!barra || !activo() || d.getElementById('auroBtnRecetaCelular')) return;
    var t = d.createElement('div'); t.innerHTML = w.auroRecetaCelularBoton();
    if (t.firstChild) barra.appendChild(t.firstChild);
  }
  (function () {
    var t = null;
    function luego() { if (t) return; t = w.setTimeout(function () { t = null; try { ponerBoton(); } catch (e) {} }, 300); }
    function arrancar() { if (w.MutationObserver) new w.MutationObserver(luego).observe(d.getElementById('historia') || d.body, { childList: true, subtree: true }); luego(); }
    if (d.body) arrancar(); else d.addEventListener('DOMContentLoaded', arrancar);
  })();
  w.auroRecetaCelularPrueba = { horasDe: horasDe, diasDe: diasDe, dosisDe: dosisDe, armarFilas: armarFilas, nacimientoCod: nacimientoCod, deTexto: deTexto };
})(window);
