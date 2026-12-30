/* AUROSANAX · Receta al celular: ventana compacta y datos del médico. Solo lee. Freno: auro_sin_ventana_nueva. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_ventana_nueva') === '1') return; } catch (e) {}
  if (w.__auroVentanaRc) return; w.__auroVentanaRc = true;

  /* 1. Dirección de Max Salud (la lee receta_celular.js, por eso este archivo va antes) */
  if (!w.AURO_MAXSALUD_URL) w.AURO_MAXSALUD_URL = 'https://salud.iasyndigital.fyi/';

  /* 2. Datos del médico: los mismos de la receta impresa. Lo que falte se manda vacío. */
  function limpio(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, 60); }
  function conCero(t) { return /^9[\d\s-]{8,}$/.test(t) && t.replace(/\D/g, '').length === 9 ? '0' + t : t; }   /* celular guardado sin el 0 */
  w.AURO_RC_DATOS = function (r) {
    var cfg = w.auroConfiguracionCentro || w.configuracionCentro || {}, a = null, campo = d.getElementById('recMedico');
    if (cfg.datos && typeof cfg.datos === 'object') cfg = cfg.datos;
    try { a = w.getAtencionActiva && w.getAtencionActiva(); } catch (e) {}
    r = r || {}; a = a || {};
    return {
      medico: limpio(r.medico || r.nombre_medico || a.nombre_medico || a.medico || (campo && campo.value)),
      consultorio: limpio(cfg.nombre_clinica || cfg.nombre_centro || cfg.nombre_comercial || cfg.razon_social),
      tel: conCero(limpio(cfg.telefono_clinica || cfg.whatsapp_clinica || cfg.telefono || cfg.whatsapp))
    };
  };

  /* 3. Ventana compacta */
  var R = '#rc-fondo.rcv ';
  function estilos() {
    if (d.getElementById('rcv-css')) return;
    var s = d.createElement('style'); s.id = 'rcv-css';
    s.textContent = R + '.rc-caja{max-width:820px;border-radius:20px}'
      + R + '.rc-cab{background:color-mix(in srgb,var(--primary,#8b1e5a) 7%,#fff);color:var(--primary,#8b1e5a);border-bottom:3px solid var(--primary-2,#c23b83);border-radius:20px 20px 0 0;padding:14px 18px;position:sticky;top:0;z-index:3}'
      + R + '.rc-cuerpo{padding:12px 16px 16px}' + R + '.rc-cuerpo h4{color:var(--primary,#8b1e5a);font-size:13px;letter-spacing:.04em;text-transform:uppercase;margin:6px 0}'
      + R + '.rcv-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:stretch}' + R + '.rcv-g>*{grid-column:1/-1;min-width:0}' + R + '.rcv-g>.rc-med.rcv-corta{grid-column:auto}'
      + R + '.rc-med{background:#fff;border:1px solid color-mix(in srgb,var(--primary,#8b1e5a) 18%,#fff);border-left:4px solid var(--primary-2,#c23b83);border-radius:14px;padding:10px 12px;margin:0}'
      + R + '.rc-med.rcv-lista{border-left-color:#1d9e75}'
      + R + '.rc-med.off{opacity:1;background:#fffaf3;border-color:#f0c48a;border-left-color:#d9822b}'
      + R + '.rc-guard,' + R + '.rc-pista,' + R + '.rc-sincant{margin-left:0}' + R + '.rc-guard{color:#6b6470;margin-bottom:6px}'
      + R + '.rc-campos{grid-template-columns:1.1fr 1.3fr .6fr;margin-left:0;gap:8px}'
      + R + '.rc-campos label{font-size:11px;text-transform:uppercase;color:#6b6470;letter-spacing:.03em}'
      + R + '.rc-campos input{border-color:color-mix(in srgb,var(--primary,#8b1e5a) 18%,#fff);min-height:38px}'
      + R + '.rc-med.rcv-muchas .rc-chip{display:none}' + R + '.rcv-fuera{font:800 13px Inter,system-ui,sans-serif;color:#9a5300;background:#fff6e5;border:1px solid #f0c36d;border-radius:10px;padding:8px 10px;margin:4px 0 8px}'
      + R + '.rcv-no{display:inline-block;font:800 12px Inter,system-ui,sans-serif;color:#9a5300;margin-left:6px}'
      + R + '.rcv-res{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:#2b2430}'
      + R + '.rcv-res button{border:0;background:transparent;color:var(--primary,#8b1e5a);font-weight:800;cursor:pointer;padding:0;white-space:nowrap}'
      + R + '.rc-med.rcv-corta .rc-campos,' + R + '.rc-med.rcv-corta .rch,' + R + '.rc-med.rcv-corta .rc-pista{display:none}'
      + R + '.rch button[aria-pressed=true]{background:var(--primary,#8b1e5a)}' + R + '.rch-todas{background:color-mix(in srgb,var(--primary,#8b1e5a) 7%,#fff)}' + R + '.rch .rch-cab button,' + R + '.rch-flecha{color:var(--primary,#8b1e5a)}'
      + R + '.rcv-abajo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:8px;align-items:end}'
      + R + '.rcv-cod{display:flex;flex-direction:column;gap:6px}'
      + R + '.rcv-cod .rc-op{flex-wrap:wrap;justify-content:center;text-align:center;background:color-mix(in srgb,var(--primary,#8b1e5a) 7%,#fff);border:1.5px solid transparent;border-radius:14px;padding:8px 10px;cursor:pointer}'
      + R + '.rcv-cod .rc-op:has(input[type=radio]:checked){border-color:var(--primary-2,#c23b83);color:var(--primary,#8b1e5a);font-weight:700}'
      + R + '.rc-op input[type=radio]{accent-color:var(--primary,#8b1e5a)}'
      + R + '#rc-otro{width:150px;font-size:24px;font-weight:800;color:var(--primary,#8b1e5a)}'
      + R + '.rcv-cod .rc-op:not(:has(input[type=radio]:checked)) input[type=text],' + R + '.rcv-cod .rc-op:not(:has(input[type=radio]:checked)) #rc-gen{display:none}'
      + R + '.rcv-med{background:#fff;border:1px solid color-mix(in srgb,var(--primary,#8b1e5a) 18%,#fff);border-radius:12px;padding:8px 12px;font-size:14px}' + R + '.rcv-med small{display:block;color:#6b6470}'
      + R + '#rc-listo{width:100%;padding:13px;font-size:15px}'
      + R + '.rc-prim{background:linear-gradient(135deg,var(--primary,#8b1e5a),var(--primary-2,#c23b83))}'
      + '@media(max-width:700px){' + R + '.rcv-g,' + R + '.rcv-abajo{grid-template-columns:minmax(0,1fr)}' + R + '.rcv-g>.rc-med.rcv-corta{grid-column:1/-1}}'
      /* cabecera, cerrar y código */
      + R + '.rc-cab{flex-wrap:wrap;row-gap:8px}' + R + '.rc-cab h3{flex:1 1 0;min-width:0;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}'
      + R + '.rcv-esc{font:700 11px Inter,system-ui,sans-serif;border:1px solid color-mix(in srgb,var(--primary,#8b1e5a) 18%,#fff);border-radius:6px;padding:1px 6px;background:#fff}'
      + R + '.rc-x{background:#fff;color:var(--primary,#8b1e5a);border:1px solid color-mix(in srgb,var(--primary,#8b1e5a) 18%,#fff);border-radius:11px;width:36px;height:36px;font-size:16px;box-shadow:0 2px 6px rgba(60,20,70,.08);transition:background .15s,color .15s}'
      + R + '.rc-x:hover,' + R + '.rc-x:focus-visible{background:var(--primary,#8b1e5a);color:#fff;outline:none}'
      + R + '.rcv-pac{flex:1 1 100%;display:flex;gap:11px;align-items:center;min-width:0}'
      + R + '.rcv-ini{flex:none;width:44px;height:44px;border-radius:50%;background:#fff;border:2px solid var(--primary-2,#c23b83);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px}'
      + R + '.rcv-pac b{display:block;font-size:18px;line-height:1.25;overflow-wrap:anywhere}' + R + '.rcv-pac small{display:block;font-size:13px;font-weight:500;color:#6b6470;opacity:1}'
      + R + '.rcv-cod{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}'
      + R + '.rcv-cod .rc-op{align-content:center;background:#fff;border:2px solid color-mix(in srgb,var(--primary,#8b1e5a) 18%,#fff);margin:0}'
      + R + '.rcv-cod .rc-op:has(input[type=radio]:checked){background:color-mix(in srgb,var(--primary,#8b1e5a) 7%,#fff)}'
      + R + '.rcv-fecha{display:block;font-size:20px;font-weight:800;letter-spacing:1px;margin-top:4px}' + R + '.rcv-fecha small,' + R + '.rcv-sub{display:block;flex:1 1 100%;font-size:11px;font-weight:600;letter-spacing:0;color:#6b6470}'
      + R + '.rcv-sub{margin-top:4px}' + R + '.rcv-cod .rc-op:has(input[type=radio]:checked) .rcv-sub{display:none}'
      + R + '.rcv-cod #rc-otro{width:100%;max-width:150px;text-align:center;font-size:18px;margin-top:4px}' + R + '.rcv-cod #rc-gen{margin-top:4px;padding:6px 12px}'
      /* teléfonos (iPhone y Android): sin zoom al escribir, botones para el dedo y alto real de la pantalla */
      + R + '.rc-caja{max-height:94vh;max-height:94dvh;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}'
      + R + '.rcv-horas{grid-column:1/-1;font-size:13px;font-weight:600;color:#6b6470}'
      + '@media(max-width:700px),(pointer:coarse){' + R + '.rc-campos input,' + R + '#rc-otro{font-size:16px}' + R + '.rc-campos input[type=number],' + R + '.rc-campos input{min-height:44px}'
      + R + '.rcv-res button,' + R + '.an-pill{min-height:40px}' + R + '.rcv-res{align-items:center}' + R + '.rch button{min-height:40px}' + R + '.rc-x{width:40px;height:40px}' + R + '.rcv-esc{display:none}}'
      + '@media(max-width:480px){#rc-fondo.rcv{padding:8px 6px calc(8px + env(safe-area-inset-bottom))}' + R + '.rc-cuerpo{padding:10px 10px 14px}'
      + R + '.rc-campos{grid-template-columns:minmax(0,1fr) 84px}' + R + '.rc-campos>div:nth-child(2){grid-column:1/-1;grid-row:2}}';
    d.head.appendChild(s);
  }
  /* Max Salud admite como máximo 8 horas por medicina: con una sola de más rechaza TODA la receta */
  var MAX_HORAS = 8;
  function larga(f) { return val(f, 'horas').split(/[,;\s]+/).filter(Boolean).length > MAX_HORAS; }
  w.AURO_RC_REVISAR = function (receta) {
    var fuera = [];
    receta.meds = receta.meds.filter(function (m) { var no = (m.horas || []).length > MAX_HORAS; if (no) fuera.push(m.n); return !no; });
    w.AURO_RC_FUERA = fuera;
    return receta.meds.length ? '' : 'Ninguna medicina se puede enviar: Max Salud admite hasta 8 horas al día. Explique al paciente cómo tomarla y que use la alarma del teléfono.';
  };
  /* junto al QR: lo que NO viaja, para que la doctora se lo explique al paciente */
  function avisoFuera(caja) {
    var s = caja.querySelector('#rc-salida'), fuera = w.AURO_RC_FUERA || [];
    if (!s || !s.firstChild || !fuera.length || s.querySelector('.rcv-fuera')) return;
    var a = d.createElement('div'); a.className = 'rcv-fuera rc-noimp';
    a.textContent = 'NO viaja en este enlace: ' + fuera.join(', ') + '. Explíquele cómo tomarla.';
    s.insertBefore(a, s.firstChild);
  }
  function val(f, k) { var i = f.querySelector('input[data-k=' + k + ']'); return i ? i.value.trim() : ''; }

  function refrescar(caja) {
    var filas = caja.querySelectorAll('.rc-med'), van = 0;
    Array.prototype.forEach.call(filas, function (f) {
      var cb = f.querySelector('input[data-k=incluir]'), chip = f.querySelector('.rc-chip'), no = f.querySelector('.rcv-no:not(.rcv-larga)');
      var si = cb && cb.checked, ok = chip && chip.classList.contains('rc-ok'), lg = !!(si && larga(f)), av = f.querySelector('.rcv-larga');
      if (si && !lg) van++;
      f.classList.toggle('rcv-muchas', lg);
      if (lg && !av && chip) { av = d.createElement('span'); av.className = 'rcv-no rcv-larga'; av.textContent = 'No se enviará: más de 8 horas al día. Que use la alarma del teléfono.'; chip.parentNode.appendChild(av); }
      else if (!lg && av) av.remove();
      if (lg) ok = false;
      f.classList.toggle('rcv-lista', !!(si && ok));
      f.classList.toggle('off', !si);
      if (!si && !no && chip) { no = d.createElement('span'); no.className = 'rcv-no'; no.textContent = 'No se enviará'; chip.parentNode.appendChild(no); }
      else if (si && no) no.remove();
      if (f.classList.contains('rcv-corta') && !(si && ok)) f.classList.remove('rcv-corta');
      var res = f.querySelector('.rcv-res');
      if (res) { res.hidden = !f.classList.contains('rcv-corta'); res.style.display = res.hidden ? 'none' : ''; res.firstChild.textContent = [val(f, 'dosis'), val(f, 'horas'), val(f, 'dias') + (val(f, 'dias') === '1' ? ' día' : ' días')].join(' · '); }
    });
    /* si las horas no caben en el cuadro (cada 3 o 4 horas), se muestran completas debajo */
    Array.prototype.forEach.call(filas, function (f) {
      var i = f.querySelector('input[data-k=horas]'), campos = f.querySelector('.rc-campos'), t = f.querySelector('.rcv-horas');
      if (!i || !campos) return;
      if (i.value.split(',').length > 3) { if (!t) { t = d.createElement('div'); t.className = 'rcv-horas'; campos.appendChild(t); } if (t.textContent !== i.value) t.textContent = i.value; }
      else if (t) t.remove();
    });
    var b = caja.querySelector('#rc-listo');
    if (b && !b.disabled) { var t = 'Preparar receta · ' + van + ' de ' + filas.length + (filas.length === 1 ? ' medicina' : ' medicinas'); if (b.textContent !== t) b.textContent = t; }
  }

  function datosVisibles(caja) {
    var b = caja.querySelector('#rc-listo'); if (!b || caja.querySelector('.rcv-med')) return;
    var idAt = '', r = null;
    try { var a = w.getAtencionActiva(); idAt = String(a.id_atencion || a.id || ''); r = JSON.parse(w.localStorage.getItem('aurosanax_recetas_emitidas_v1') || '[]').filter(function (x) { return String(x.id_atencion || '') === idAt; })[0]; } catch (e) {}
    var x = w.AURO_RC_DATOS(r), c = d.createElement('div'), s = d.createElement('small'), t = d.createElement('div');
    c.className = 'rcv-med'; s.textContent = 'Viajan con la receta';
    t.textContent = [x.medico, x.consultorio, x.tel].filter(Boolean).join(' · ') || 'Sin datos del médico (complételos en Configuración).';
    c.appendChild(s); c.appendChild(t);
    var err = caja.querySelector('#rc-err'); err.parentNode.insertBefore(c, err);
  }

  /* fecha de nacimiento en números grandes: día, mes, año (el mismo código de 6 números) */
  function fechaGrande(op) {
    var t = Array.prototype.filter.call(op.childNodes, function (n) { return n.nodeType === 3 && /\d{6}/.test(n.textContent); })[0];
    if (!t) return;
    var num = t.textContent.match(/\d{6}/)[0], c = d.createElement('span');
    c.className = 'rcv-fecha'; c.textContent = [num.substr(0, 2), num.substr(2, 2), num.substr(4, 2)].join(' · ');
    var sm = d.createElement('small'); sm.textContent = 'día · mes · año'; c.appendChild(sm);
    t.textContent = ' Fecha de nacimiento'; op.appendChild(c);
  }
  /* cabecera: a quién se le envía (solo en esta pantalla; al paciente sigue viajando solo el primer nombre) */
  function cabecera(caja) {
    var h = caja.querySelector('.rc-cab h3'), x = caja.querySelector('.rc-cab .rc-x'), p = null, a = null;
    try { p = w.getPacienteActivo(); } catch (e) {}
    try { a = w.getAtencionActiva(); } catch (e) {}
    var nom = p && String(p.nombres ? p.nombres + ' ' + (p.apellidos || '') : p.nombre || '').replace(/\s+/g, ' ').trim();
    if (!h || !x || !nom) return;
    var partes = [], m = String(p.fecha_nacimiento || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) { var hoy = new Date(), an = hoy.getFullYear() - m[1] - (hoy.getMonth() + 1 < +m[2] || (hoy.getMonth() + 1 === +m[2] && hoy.getDate() < +m[3]) ? 1 : 0); if (an > 1) partes.push(an + ' años'); }
    if (a && a.numero_consulta) partes.push('Consulta #' + a.numero_consulta);
    var palabras = nom.split(' '), ini = (palabras[0].charAt(0) + (palabras.length > 2 ? palabras[palabras.length - 2] : palabras[1] || '').charAt(0)).toUpperCase();
    h.textContent = 'Receta al celular · prueba';
    var esc = d.createElement('span'); esc.className = 'rcv-esc'; esc.textContent = 'Esc'; h.parentNode.insertBefore(esc, x);
    var c = d.createElement('div'), av = d.createElement('span'), tx = d.createElement('div'), b = d.createElement('b'), s = d.createElement('small');
    c.className = 'rcv-pac'; av.className = 'rcv-ini'; av.textContent = ini; b.textContent = nom; s.textContent = partes.join(' · ');
    tx.appendChild(b); tx.appendChild(s); c.appendChild(av); c.appendChild(tx); h.parentNode.appendChild(c);
    x.title = 'Cerrar (Esc)';
    var sl = caja.querySelector('#rc-salida'), cb = caja.querySelector('.rc-cab'); if (sl && cb) sl.style.scrollMarginTop = (cb.offsetHeight + 8) + 'px';
  }
  /* Esc: cierra el calendario de horas si está abierto; si no, la ventana */
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var f = d.getElementById('rc-fondo'); if (!f) return;
    e.preventDefault(); e.stopPropagation();
    var cal = f.querySelector('.rch:not([hidden])');
    if (cal && cal.__flecha) { cal.__flecha.click(); return; }
    var x = f.querySelector('.rc-x'); if (x) x.click();
  }, true);

  /* dos columnas en computadora: medicinas listas de a dos; abajo, código a la izquierda y enviar a la derecha */
  function acomodar(caja) {
    var cod = caja.querySelector('.rcv-cod'); if (!cod) return;
    var cont = cod.parentNode, h = cod.previousElementSibling, ab = d.createElement('div'), iz = d.createElement('div'), de = d.createElement('div');
    cont.classList.add('rcv-g'); ab.className = 'rcv-abajo';
    cont.insertBefore(ab, h && h.tagName === 'H4' ? h : cod);
    if (h && h.tagName === 'H4') iz.appendChild(h);
    iz.appendChild(cod);
    ['.rcv-med', '#rc-err'].forEach(function (q) { var n = caja.querySelector(q); if (n) de.appendChild(n); });
    var b = caja.querySelector('#rc-listo'); if (b) de.appendChild(b.parentNode);
    ab.appendChild(iz); ab.appendChild(de);
  }

  function armar(caja) {
    if (!caja.querySelector('#rc-listo') || caja.querySelector('.rc-caja').__rcv) return;
    caja.querySelector('.rc-caja').__rcv = true;
    estilos(); caja.classList.add('rcv');
    var ops = caja.querySelectorAll('.rc-op');
    if (ops.length === 2) { var g = d.createElement('div'); g.className = 'rcv-cod'; ops[0].parentNode.insertBefore(g, ops[0]); g.appendChild(ops[0]); g.appendChild(ops[1]); }
    /* la medicina que ya está completa se pliega en una línea */
    Array.prototype.forEach.call(caja.querySelectorAll('.rc-med'), function (f) {
      var cb = f.querySelector('input[data-k=incluir]'), chip = f.querySelector('.rc-chip'), campos = f.querySelector('.rc-campos'), pista = f.querySelector('.rc-pista');
      if (!cb || !cb.checked || !chip || !chip.classList.contains('rc-ok') || (pista && pista.textContent)) return;
      var res = d.createElement('div'), sp = d.createElement('span'), bt = d.createElement('button');
      res.className = 'rcv-res'; bt.type = 'button'; bt.textContent = 'Cambiar';
      bt.addEventListener('click', function () { f.classList.remove('rcv-corta'); refrescar(caja); });
      res.appendChild(sp); res.appendChild(bt); campos.parentNode.insertBefore(res, campos); f.classList.add('rcv-corta');
    });
    datosVisibles(caja);
    if (ops.length === 2) {
      fechaGrande(ops[0]);
      var sub = d.createElement('span'); sub.className = 'rcv-sub'; sub.textContent = '6 números a elección'; ops[1].appendChild(sub);
      acomodar(caja);
    }
    cabecera(caja);
    var luego = function () { w.setTimeout(function () { refrescar(caja); }, 0); };
    ['input', 'change', 'click'].forEach(function (ev) { caja.addEventListener(ev, luego); });
    var b = caja.querySelector('#rc-listo');
    new w.MutationObserver(luego).observe(b, { childList: true, attributes: true });
    var sal = caja.querySelector('#rc-salida'); if (sal) new w.MutationObserver(function () { avisoFuera(caja); }).observe(sal, { childList: true });
    luego();
  }

  function arrancar() {
    if (!w.MutationObserver) return;
    new w.MutationObserver(function (cambios) {
      cambios.forEach(function (c) {
        Array.prototype.forEach.call(c.addedNodes, function (n) {
          if (n.nodeType !== 1 || n.id !== 'rc-fondo') return;
          new w.MutationObserver(function () { armar(n); }).observe(n, { childList: true });
          w.setTimeout(function () { armar(n); }, 0);
        });
      });
    }).observe(d.body, { childList: true });
  }
  if (d.body) arrancar(); else d.addEventListener('DOMContentLoaded', arrancar);
})(window, document);
