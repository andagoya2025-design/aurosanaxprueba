/* ============================================================
   AUROSANAX · CONFIGURACIÓN → «Motor de firma» (01/12/2026)
   Solo para el administrador. Archivo NUEVO y aislado:
   - Muestra qué motor de firma se usa y qué computadoras tienen el nuevo.
   - Botón «Generar clave del motor» (se muestra UNA vez para copiarla en el
     Configurador de cada computadora; el servidor guarda solo su huella).
   - Interruptor: «Usar motor nuevo» / «Volver al motor actual» (al instante).
   - Revisa si ESTA computadora tiene el motor nuevo encendido.
   Necesita el SCRIB 85. Para deshacer: quitar su línea en configuracion.html.
   12/12/2026 · PARTE 1 (como el panel de IASYN, sin tocar el motor): botón «Descargar AUROSANAX Firma»
   (descargas/AUROSANAX_Firma_Setup.exe, versión en descargas/firma-auro-ultima.json), datos del Configurador
   con «Copiar» (dirección del ERP y dominio), pasos claros y «Al día» por computadora. Motor propio de AURO.
   1.13.6 · Panel premium como IASYN 2: tarjeta «Esta computadora», «Conectar computadoras», «Instalar en 4 pasos»,
   tarjetas por computadora (en línea / al día / médicos / último aviso). «Al día» lee bien «AURO-1.0.2-motor…».
============================================================ */
(function auroFirmaMotorConfig(){
  'use strict';
  if(window.__auroFirmaMotorConfig) return;
  window.__auroFirmaMotorConfig = true;
  var LOCAL = 'http://127.0.0.1:48762';
  var ULTIMA = null;   /* descargas/firma-auro-ultima.json */
  function cargarUltima(){ return fetch('descargas/firma-auro-ultima.json?t=' + Date.now(), {cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ ULTIMA = j; return j; }).catch(function(){ return null; }); }
  function numVer(v){ var m = txt(v).match(/(\d+)\.(\d+)\.(\d+)/); return m ? [ +m[1], +m[2], +m[3] ] : [0]; } /* 1.13.6: «AURO-1.0.2-motor (base IASYN 4.1.8.19)» → 1.0.2 */
  /* 1.13.7: el Setup puede ser más nuevo que el motor (1.0.3 trae el mismo motor 1.0.2): «Al día» se compara con «motor» del json */
  function motorUlt(){ return ULTIMA ? txt(ULTIMA.motor || ULTIMA.version) : ''; }
  function comparar(a, b){ a = numVer(a); b = numVer(b); for(var i = 0; i < Math.max(a.length, b.length); i++){ var x = a[i] || 0, y = b[i] || 0; if(x !== y) return x > y ? 1 : -1; } return 0; }
  function copiar(valor, que){
    var ok = function(){ aviso(que + ': copiado. Péguelo en el Configurador.', 'ok'); };
    var a_mano = function(){ try{ if(document.execCommand('copy')) return ok(); }catch(_e){} aviso('No se pudo copiar solo: selecciónelo y cópielo con Ctrl + C.', 'error'); };
    try{ if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(valor).then(ok, a_mano); else a_mano(); }catch(_e){ a_mano(); }
  }

  function txt(v){ return String(v === null || v === undefined ? '' : v).trim(); }
  function esc(v){ return txt(v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function api(){
    try{ if(typeof API_URL !== 'undefined' && API_URL) return txt(API_URL); }catch(_e){}
    return txt(window.API_URL || '');
  }
  function token(){ try{ return txt(sessionStorage.getItem('aurosanax_seguridad_token')); }catch(_e){ return ''; } }
  function rol(){
    var leer = function(k){ try{ return JSON.parse(sessionStorage.getItem(k) || '{}') || {}; }catch(_e){ return {}; } };
    var s = leer('aurosanax_seguridad_sesion'), u = leer('aurosanax_seguridad_usuario');
    return txt((s.usuario && s.usuario.rol) || s.rol || u.rol || '');
  }
  async function post(accion, data){
    var url = api();
    if(!url) throw new Error('No se encontró la conexión con el servidor.');
    var r = await fetch(url, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, cache:'no-store',
      body:JSON.stringify({accion:accion, data:Object.assign({}, data || {}, {token:token()})})});
    if(!r.ok) throw new Error('El servidor respondió HTTP ' + r.status + '.');
    var j = await r.json();
    if(!j || j.success !== true){
      var m = txt(j && j.message);
      if(/no válida|no valida|reconoc/i.test(m)) m = 'Falta pegar el SCRIB 85 en el script del ERP.';
      throw new Error(m || 'El servidor no confirmó la operación.');
    }
    return j;
  }
  async function motorLocal(){
    var c = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = c ? setTimeout(function(){ c.abort(); }, 1500) : null;
    try{
      var r = await fetch(LOCAL + '/iasyn/v3/despertar', {method:'POST', mode:'cors', cache:'no-store', signal:c ? c.signal : undefined});
      return r.ok ? 'SI' : (r.status === 403 ? 'ORIGEN' : 'NO');
    }catch(_e){ return 'NO'; }finally{ if(t) clearTimeout(t); }
  }
  function confirmar(texto, si){
    if(typeof window.iasynSiNo === 'function') return window.iasynSiNo(texto, {si:si, no:'Cancelar', tipo:'aviso', titulo:'Motor de firma AUROSANAX'});
    return Promise.resolve(window.confirm(texto));
  }
  function aviso(texto, tipo){
    var caja = document.getElementById('afmAviso');
    /* 1.13.4 · aviso premium: caja con ícono en la pantalla + pastilla elegante que no interrumpe */
    var ic = {ok:'bi-check-circle-fill', error:'bi-x-octagon-fill', info:'bi-info-circle-fill'}[tipo || 'info'] || 'bi-info-circle-fill';
    if(caja){ caja.className = 'afm-aviso afm-' + (tipo || 'info'); caja.innerHTML = texto ? '<i class="bi ' + ic + '"></i><span>' + esc(texto) + '</span>' : ''; caja.style.display = texto ? '' : 'none'; }
    try{ if(texto && typeof window.iasynNotificar === 'function') window.iasynNotificar(texto, tipo === 'error' ? 'error' : (tipo === 'ok' ? 'ok' : 'info'), tipo === 'error' ? 5000 : 2800); }catch(_e){}
  }

  function estilos(){
    if(document.getElementById('afmEstilos')) return;
    var s = document.createElement('style');
    s.id = 'afmEstilos';
    s.textContent =
      '.afm-fila{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 4px;border-bottom:1px solid rgba(15,23,42,.07)}' +
      '.afm-fila:last-child{border-bottom:0}.afm-fila b{min-width:240px;font-size:1rem;color:#1f2937}' +
      '.afm-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;font-size:.85rem;font-weight:600;background:#f1f5f9;color:#334155}' +
      '.afm-pill.ok{background:#dcfce7;color:#166534}.afm-pill.nuevo{background:#ccfbf1;color:#115e59}.afm-pill.no{background:#fee2e2;color:#991b1b}' +
      '.afm-botones{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px}.afm-botones button{padding:11px 18px}' +
      '.afm-clave{display:flex;gap:8px;margin-top:12px}.afm-clave input{flex:1;font-family:ui-monospace,Consolas,monospace;font-size:.9rem}' +
      '.afm-aviso{margin-top:18px;padding:14px 18px;border-radius:14px;font-size:.93rem;display:flex;gap:10px;align-items:flex-start;box-shadow:0 8px 22px rgba(15,23,42,.06);border:1px solid transparent;line-height:1.45}.afm-aviso i{font-size:1.1rem;margin-top:1px}' +
      '.afm-info{background:linear-gradient(135deg,#eff6ff,#f8fbff);color:#1e3a8a;border-color:#dbeafe}.afm-ok{background:linear-gradient(135deg,#ecfdf5,#f7fffb);color:#065f46;border-color:#bbf7d0}.afm-error{background:linear-gradient(135deg,#fef2f2,#fff8f8);color:#991b1b;border-color:#fecaca}' +
      '.afm-clavecaja{margin-top:14px;padding:14px;border-radius:16px;border:1px solid rgba(139,30,90,.22);background:linear-gradient(180deg,#fff,#fbf5f9);box-shadow:0 10px 26px rgba(139,30,90,.08)}.afm-clavecaja b{display:block;margin-bottom:2px}' +
      '.afm-pcs{margin:10px 0 0;padding-left:20px;color:#475569;font-size:.92rem;line-height:1.9}' +
      '.afm-pasos{margin:8px 0 0;padding-left:18px;color:#475569}' +
      '.afm-inst{margin-top:28px;border:1px solid rgba(15,23,42,.09);border-radius:20px;padding:26px 28px;background:linear-gradient(180deg,#fff,#faf7fb)}' +
      '.afm-inst h5{margin:0 0 6px;font-weight:800;font-size:1.15rem}.afm-inst>p{margin-bottom:18px!important}' +
      '.afm-baja{display:inline-flex;align-items:center;gap:10px;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:800;color:#fff!important;background:linear-gradient(135deg,var(--iasyn-c1,#8b1e5a),#5b1240);box-shadow:0 10px 24px rgba(139,30,90,.28);transition:transform .15s ease,box-shadow .15s ease}.afm-baja:hover{transform:translateY(-1px);box-shadow:0 14px 30px rgba(139,30,90,.34)}.afm-baja i{font-size:1.1rem}' +
      '.afm-datos{display:grid;grid-template-columns:minmax(150px,200px) 1fr auto;gap:14px 14px;align-items:center;margin-top:22px;padding-top:20px;border-top:1px dashed rgba(15,23,42,.12)}.afm-datos input{padding:10px 12px}' +
      '.afm-datos label{font-weight:700;color:#334155;margin:0}.afm-datos input{font-family:ui-monospace,Consolas,monospace;font-size:.85rem}' +
      '.afm-pasos{margin:20px 0 0!important;padding-left:22px!important}.afm-pasos li{margin:10px 0;line-height:1.6;padding-left:4px}' +
      '@media(max-width:640px){.afm-datos{grid-template-columns:1fr}.afm-fila b{min-width:0}}' +
      /* 1.13.6 · PANEL PREMIUM como IASYN 2 */
      '.afm-hero{border-radius:24px;padding:26px 28px;color:#fff;background:linear-gradient(120deg,#3b1257 0%,#6d28a8 55%,#9b3fc4 100%);box-shadow:0 18px 40px rgba(91,42,134,.28)}' +
      '.afm-hero.no{background:linear-gradient(120deg,#4b5563,#6b7280)}.afm-hero.medio{background:linear-gradient(120deg,#92400e,#d97706)}' +
      '.afm-hero-top{display:flex;gap:18px;align-items:center}.afm-hero-ic{flex:0 0 64px;height:64px;border-radius:50%;border:2.5px solid rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;font-size:1.9rem}' +
      '.afm-hero h5{margin:0;font-weight:800;font-size:1.35rem;color:#fff}.afm-hero p{margin:4px 0 0;color:rgba(255,255,255,.85)}' +
      '.afm-hero-bot{display:flex;gap:12px;margin-top:20px;flex-wrap:wrap}.afm-hero-bot .afm-baja{flex:1;justify-content:center;background:#fff!important;color:#5b2a86!important;box-shadow:0 8px 20px rgba(0,0,0,.15)}' +
      '.afm-hero-bot .afm-otra{display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border-radius:999px;font-weight:700;color:#fff;background:rgba(255,255,255,.12);border:1.5px solid rgba(255,255,255,.55)}.afm-hero-bot .afm-otra:hover{background:rgba(255,255,255,.2)}' +
      '.afm-hero small{display:block;text-align:center;margin-top:10px;color:rgba(255,255,255,.78)}' +
      '.afm-card{margin-top:22px;border:1px solid rgba(15,23,42,.08);border-radius:22px;padding:22px 26px;background:#fff;box-shadow:0 8px 24px rgba(15,23,42,.04)}' +
      '.afm-card h5{margin:0;font-weight:800;font-size:1.12rem;color:#1f2937}.afm-card .afm-sub{color:#64748b;margin:4px 0 0;font-size:.93rem}' +
      '.afm-card-top{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}' +
      '.afm-btn-grande{display:inline-flex;align-items:center;gap:8px;padding:12px 22px;border-radius:999px;border:0;font-weight:800;color:#fff;background:linear-gradient(135deg,#5b2a86,#3b1257);box-shadow:0 10px 22px rgba(91,42,134,.25)}' +
      '.afm-paso{border:1px solid rgba(15,23,42,.07);border-radius:16px;margin-top:10px;background:#fcfaff}.afm-paso summary{list-style:none;cursor:pointer;display:flex;gap:14px;align-items:center;padding:12px 16px;font-weight:700;color:#1f2937}.afm-paso summary::-webkit-details-marker{display:none}' +
      '.afm-num{flex:0 0 34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;color:#fff;background:#6d28a8}.afm-paso .afm-paso-txt{padding:0 18px 14px 64px;color:#475569;line-height:1.6}' +
      '.afm-chips{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.afm-chip{padding:6px 14px;border-radius:999px;background:#f3eefa;color:#5b2a86;font-weight:700;font-size:.85rem}.afm-chip.ok{background:#dcfce7;color:#166534}.afm-chip.no{background:#fee2e2;color:#991b1b}' +
      '.afm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin-top:16px}' +
      '.afm-pc{border:1.5px solid rgba(91,42,134,.18);border-radius:20px;padding:18px;background:linear-gradient(180deg,#fff,#fbf8ff)}.afm-pc-top{display:flex;gap:12px;align-items:center}' +
      '.afm-pc-ic{flex:0 0 46px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:1.35rem;color:#fff;background:linear-gradient(135deg,#16a34a,#15803d)}.afm-pc-ic.off{background:linear-gradient(135deg,#9ca3af,#6b7280)}' +
      '.afm-pc b{font-size:1.05rem;color:#1f2937;display:block}.afm-pc code{font-size:.75rem;color:#94a3b8;background:none;padding:0;word-break:break-all}' +
      '.afm-pc-est{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 8px}.afm-pc ul{list-style:none;margin:0;padding:0;color:#475569;font-size:.9rem;line-height:1.9}.afm-pc ul i{color:#94a3b8;margin-right:6px}' +
      '.afm-vacio{margin-top:14px;padding:18px;border-radius:16px;background:#f8fafc;color:#64748b;text-align:center}' +
      '.afm-avanz{margin-top:22px}.afm-avanz>summary{cursor:pointer;font-weight:700;color:#64748b}';
    document.head.appendChild(s);
  }

  function nombrePc(id){ var t = txt(id).replace(/^AURO-/i, ''); var m = t.match(/^(.*)-[0-9a-f]{6,}$/i); return m ? m[1] : (t || 'Computadora'); }
  function hace(sg){ var n = Number(sg); if(!isFinite(n)) return '—'; if(n < 60) return 'hace un momento'; if(n < 3600) return 'hace ' + Math.round(n / 60) + ' min'; if(n < 86400) return 'hace ' + Math.round(n / 3600) + ' h'; return 'hace ' + Math.round(n / 86400) + ' día(s)'; }
  function pintar(estado, local){
    var caja = document.getElementById('afmEstado');
    if(!caja) return;
    var nuevo = estado && estado.motor_firma === 'NUEVO';
    /* 1.14.1 (SCRIB 97): si el script entrega también las apagadas, se muestran todas (encendidas primero).
       Con el SCRIB 96 se ve igual que antes. */
    var registradas = estado && Array.isArray(estado.computadoras_registradas) ? estado.computadoras_registradas : null;
    var pcs = registradas ? registradas.slice().sort(function(a, b){ return Number(a.ultimo_latido_hace_s) - Number(b.ultimo_latido_hace_s); })
      : ((estado && estado.computadoras_nuevo) || []);
    var ver = ULTIMA && ULTIMA.version ? ULTIMA.version : '';
    /* Tarjeta grande: ESTA computadora */
    var hero = document.getElementById('afmHero');
    if(hero){
      hero.className = 'afm-hero' + (local === 'SI' ? '' : (local === 'ORIGEN' ? ' medio' : ' no'));
      document.getElementById('afmHeroIc').innerHTML = local === 'SI' ? '<i class="bi bi-check-lg"></i>' : (local === 'ORIGEN' ? '<i class="bi bi-exclamation-lg"></i>' : '<i class="bi bi-plug"></i>');
      document.getElementById('afmHeroTit').textContent = local === 'SI' ? 'Esta computadora está lista para firmar'
        : local === 'ORIGEN' ? 'Falta un dato en esta computadora' : 'Esta computadora todavía no firma';
      document.getElementById('afmHeroSub').textContent = local === 'SI' ? 'El motor AUROSANAX Firma responde aquí.' + (ver ? ' Última versión disponible: ' + ver + '.' : '')
        : local === 'ORIGEN' ? 'En el Configurador ponga en «Dominio»: ' + location.origin
        : 'Instálelo con el botón de abajo. Si ya lo instaló, ábralo o reinicie la computadora.';
    }
    /* Computadoras de la clínica */
    var enLinea = pcs.filter(function(p){ return Number(p.ultimo_latido_hace_s) <= 120; }).length;
    var porAct = ULTIMA ? pcs.filter(function(p){ return txt(p.version_motor) && comparar(p.version_motor, motorUlt()) < 0; }).length : 0;
    var chips = '<div class="afm-chips"><span class="afm-chip">' + pcs.length + ' computadora' + (pcs.length === 1 ? '' : 's') + '</span>' +
      '<span class="afm-chip ' + (enLinea ? 'ok' : '') + '">' + enLinea + ' en línea</span>' +
      (porAct ? '<span class="afm-chip no">' + porAct + ' por actualizar</span>' : '') + '</div>';
    var grid = pcs.length ? '<div class="afm-grid">' + pcs.map(function(p){
      var on = Number(p.ultimo_latido_hace_s) <= 120;
      var dia = (ULTIMA && txt(p.version_motor)) ? (comparar(p.version_motor, motorUlt()) >= 0 ? '<span class="afm-pill ok">Al día</span>' : '<span class="afm-pill no"><i class="bi bi-arrow-up-circle"></i> Actualizar a ' + esc(ULTIMA.version) + '</span>') : '';
      var v = numVer(p.version_motor);
      return '<div class="afm-pc"><div class="afm-pc-top"><div class="afm-pc-ic' + (on ? '' : ' off') + '"><i class="bi bi-pc-display"></i></div><div><b>' + esc(nombrePc(p.id_equipo)) + '</b><code>' + esc(p.id_equipo) + '</code></div></div>' +
        '<div class="afm-pc-est">' + (on ? '<span class="afm-pill ok"><i class="bi bi-circle-fill" style="font-size:.5rem"></i> En línea</span>' : '<span class="afm-pill">Apagada o sin conexión</span>') + dia + '</div>' +
        '<ul><li><i class="bi bi-cpu"></i>Motor ' + esc(v.length === 3 ? v.join('.') : (p.version_motor || '—')) + '</li>' +
        '<li><i class="bi bi-person-badge"></i>' + esc(p.medicos) + ' médico' + (String(p.medicos) === '1' ? '' : 's') + ' con certificado</li>' +
        '<li><i class="bi bi-clock"></i>' + (on ? 'Último aviso: ' : 'Última vez conectada: ') + esc(hace(p.ultimo_latido_hace_s)) + '</li></ul>' +
        (registradas && !on ? '<button class="btn-soft afm-quitar" type="button" data-quitar="' + esc(p.id_equipo) + '" style="margin-top:10px"><i class="bi bi-x-circle me-1"></i> Quitar de la lista</button>' : '') + '</div>';
    }).join('') + '</div>' : '<div class="afm-vacio"><i class="bi bi-pc-display me-1"></i> Todavía no hay computadoras conectadas. Siga los 4 pasos de arriba.</div>';
    caja.innerHTML = chips + grid;
    caja.querySelectorAll('[data-quitar]').forEach(function(b){ b.onclick = function(){ quitarPc(b.getAttribute('data-quitar'), b); }; });
    /* Opciones avanzadas */
    var av = document.getElementById('afmAvanzEstado');
    if(av) av.innerHTML =
      '<div class="afm-fila"><b>Motor de firma en uso</b>' + (nuevo
        ? '<span class="afm-pill nuevo"><i class="bi bi-lightning-charge"></i> Motor nuevo (en las computadoras que lo tienen)</span>'
        : '<span class="afm-pill"><i class="bi bi-shield-check"></i> Motor actual</span>') + '</div>' +
      '<div class="afm-fila"><b>Clave del motor</b>' + (estado && estado.clave_motor_nuevo
        ? '<span class="afm-pill ok">Creada</span>' + (estado.clave_creada_en ? '<small class="text-muted">' + esc((function(v){ var d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleString('es-EC', {dateStyle:'short', timeStyle:'short'}); })(estado.clave_creada_en)) + '</small>' : '')
        : '<span class="afm-pill no">Falta crearla</span>') + '</div>';
    var bNuevo = document.getElementById('afmUsarNuevo'), bViejo = document.getElementById('afmVolver');
    if(bNuevo) bNuevo.style.display = nuevo ? 'none' : '';
    if(bViejo) bViejo.style.display = nuevo ? '' : 'none';
  }
  /* 1.14.1: quitar de la lista una computadora apagada (solo administrador; SCRIB 97). */
  async function quitarPc(id, boton){
    var ok = await confirmar('¿Quitar «' + nombrePc(id) + '» de la lista de computadoras?\n\nNo borra nada en esa computadora. Si se vuelve a encender con el motor, aparecerá otra vez sola.', 'Quitar');
    if(!ok) return;
    if(boton) boton.disabled = true;
    try{
      var r = await post('auroFirmaMotorQuitarEquipo', {id_equipo:id});
      aviso((r && r.message) || 'Computadora quitada de la lista.', 'ok');
      refrescar();
    }catch(e){ aviso(e.message, 'error'); if(boton) boton.disabled = false; }
  }
  async function refrescar(){
    var caja = document.getElementById('afmEstado');
    if(caja && !caja.innerHTML) caja.innerHTML = '<div class="text-muted">Consultando…</div>';
    try{
      var r = await Promise.all([post('auroFirmaMotorEstado', {}), motorLocal(), ULTIMA ? Promise.resolve(ULTIMA) : cargarUltima()]);
      pintarBajar();
      pintar(r[0], r[1]);
    }catch(e){
      if(caja) caja.innerHTML = '<div class="afm-aviso afm-error">' + esc(e.message) + '</div>';
    }
  }
  function pintarBajar(){
    var t = document.getElementById('afmBajarTxt');
    if(t) t.textContent = 'Descargar AUROSANAX Firma' + (ULTIMA && ULTIMA.version ? ' ' + ULTIMA.version : '');
  }
  function ocupado(b, si, texto){
    if(!b) return;
    if(si){ b.dataset.t = b.innerHTML; b.disabled = true; b.textContent = texto; }
    else { b.disabled = false; if(b.dataset.t) b.innerHTML = b.dataset.t; }
  }

  function montar(){
    var pestañas = document.querySelector('.config-tabs');
    var respaldo = document.getElementById('iasynRespaldo');
    if(!pestañas || !respaldo || document.getElementById('auroFirmaMotorTab')) return;
    if(!/ADMIN/i.test(rol())) return;
    estilos();
    var tab = document.createElement('button');
    tab.className = 'config-tab';
    tab.id = 'auroFirmaMotorTab';
    tab.type = 'button';
    tab.setAttribute('data-config-target', 'auroFirmaMotor');
    tab.innerHTML = '<i class="bi bi-pen me-1"></i> Motor de firma';
    tab.addEventListener('click', function(){
      if(typeof window.showConfig === 'function') window.showConfig('auroFirmaMotor', tab);
      refrescar();
    });
    pestañas.appendChild(tab);

    var sec = document.createElement('section');
    sec.className = 'screen';
    sec.id = 'auroFirmaMotor';
    sec.innerHTML =
      '<div class="cardx p-4" style="padding:30px 32px!important">' +
        '<h4 class="mb-3" style="font-weight:800;font-size:1.5rem"><i class="bi bi-pen me-2"></i>Motor de firma AUROSANAX</h4>' +
        '<div class="afm-hero no" id="afmHero"><div class="afm-hero-top"><div class="afm-hero-ic" id="afmHeroIc"><i class="bi bi-hourglass-split"></i></div><div><h5 id="afmHeroTit">Revisando esta computadora…</h5><p id="afmHeroSub">Un momento, por favor.</p></div></div>' +
          '<div class="afm-hero-bot"><a class="afm-baja" id="afmBajar" href="descargas/AUROSANAX_Firma_Setup.exe" download="AUROSANAX_Firma_Setup.exe"><i class="bi bi-download"></i><span id="afmBajarTxt">Descargar AUROSANAX Firma</span></a>' +
          '<button class="afm-otra" type="button" id="afmRefrescar"><i class="bi bi-arrow-repeat"></i> Probar de nuevo</button></div>' +
          '<small>Para Windows 10 y 11 · sirve para instalar y para actualizar.</small></div>' +
        '<div id="afmAviso" class="afm-aviso" style="display:none"></div>' +
        '<div class="afm-card"><div class="afm-card-top"><div><h5><i class="bi bi-key me-2"></i>Conectar computadoras</h5>' +
          '<p class="afm-sub">Cree un código y péguelo en <b>AUROSANAX Firma - Configurador</b>. Ojo: el código nuevo reemplaza al anterior, las computadoras ya conectadas deberán pegarlo también.</p></div>' +
          '<button class="afm-btn-grande" type="button" id="afmClave"><i class="bi bi-key-fill"></i> Código para conectar computadoras</button></div>' +
          '<div id="afmClaveCaja" style="display:none"></div></div>' +
        '<div class="afm-card"><h5><i class="bi bi-stars me-2"></i>Instalar en 4 pasos</h5><p class="afm-sub">Toque cada paso para ver cómo se hace.</p>' +
          '<details class="afm-paso"><summary><span class="afm-num">1</span> Descargue el instalador</summary><div class="afm-paso-txt">Pulse <b>«Descargar AUROSANAX Firma»</b> (arriba). Se guarda en su carpeta <b>Descargas</b>.</div></details>' +
          '<details class="afm-paso"><summary><span class="afm-num">2</span> Ábralo (y qué hacer si Windows avisa)</summary><div class="afm-paso-txt">Si Windows muestra <b>«Windows protegió su PC»</b>, pulse <b>«Más información» → «Ejecutar de todas formas»</b>.</div></details>' +
          '<details class="afm-paso"><summary><span class="afm-num">3</span> Pulse «Verificar» y luego «Instalar»</summary><div class="afm-paso-txt">Si ya tenía el motor, primero en el Configurador pulse <b>«Detener motor»</b>. Su configuración y su certificado se conservan.</div></details>' +
          '<details class="afm-paso"><summary><span class="afm-num">4</span> Conecte la computadora con su clínica</summary><div class="afm-paso-txt">Pulse <b>«Código para conectar computadoras»</b>, cópielo y péguelo en <b>«Código del ERP»</b> del Configurador. Elija el certificado <b>.p12 / .pfx</b> del médico y pulse <b>«Guardar y activar»</b>.' +
            '<div class="afm-datos"><label for="afmDatoErp">Dirección del ERP</label><input class="form-control" readonly id="afmDatoErp"><button class="btn-soft" type="button" data-copiar="afmDatoErp" data-que="Dirección del ERP"><i class="bi bi-clipboard"></i> Copiar</button>' +
            '<label for="afmDatoDom">Dominio del ERP</label><input class="form-control" readonly id="afmDatoDom"><button class="btn-soft" type="button" data-copiar="afmDatoDom" data-que="Dominio del ERP"><i class="bi bi-clipboard"></i> Copiar</button></div></div></details></div>' +
        '<div class="afm-card"><div class="afm-card-top"><div><h5><i class="bi bi-pc-display me-2"></i>Computadoras de la clínica</h5><p class="afm-sub">Cada computadora firma con el certificado de sus médicos.</p></div>' +
          '<button class="btn-soft" type="button" id="afmRefrescar2"><i class="bi bi-arrow-repeat me-1"></i> Actualizar lista</button></div>' +
          '<div id="afmEstado"></div></div>' +
        '<details class="afm-avanz"><summary>Opciones avanzadas</summary><div id="afmAvanzEstado"></div>' +
          '<div class="afm-botones"><button class="btn-main" type="button" id="afmUsarNuevo"><i class="bi bi-lightning-charge me-1"></i> Usar motor nuevo</button>' +
          '<button class="btn-soft" type="button" id="afmVolver" style="display:none"><i class="bi bi-arrow-counterclockwise me-1"></i> Volver al motor actual</button></div></details>' +
      '</div>';
    respaldo.parentNode.insertBefore(sec, respaldo.nextSibling);

    document.getElementById('afmRefrescar').onclick = refrescar;
    document.getElementById('afmRefrescar2').onclick = refrescar;
    document.getElementById('afmDatoErp').value = api();
    document.getElementById('afmDatoDom').value = location.origin;
    [].forEach.call(sec.querySelectorAll('[data-copiar]'), function(b){ b.onclick = function(){ var i = document.getElementById(b.getAttribute('data-copiar')); if(i){ i.select(); copiar(i.value, b.getAttribute('data-que')); } }; });
    cargarUltima().then(pintarBajar);
    document.getElementById('afmClave').onclick = async function(e){
      var ok = await confirmar('¿Crear un código nuevo para conectar computadoras?\n\nEl código anterior deja de funcionar: las computadoras ya conectadas deberán pegar el nuevo.', 'Crear código');
      if(!ok) return;
      var b = e.currentTarget; ocupado(b, true, 'Creando…');
      try{
        var r = await post('auroFirmaMotorGenerarClave', {});
        var caja = document.getElementById('afmClaveCaja');
        caja.style.display = '';
        /* 1.13.5 · CÓDIGO ÚNICO (AURO1.…): dirección + clave + dominio en un solo texto, para AUROSANAX Firma 1.0.3 o más nueva */
        var codigoUnico = (function(){ try{ var j = JSON.stringify({u:api(), t:r.clave_motor, d:location.origin}); return 'AURO1.' + btoa(unescape(encodeURIComponent(j))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }catch(_e){ return ''; } })();
        caja.innerHTML = (codigoUnico ? '<div class="afm-clavecaja"><b><i class="bi bi-magic me-1"></i> Código para el Configurador (un solo paso)</b><div class="afm-clave"><input class="form-control" readonly id="afmCodigoTexto"><button class="btn-main" type="button" id="afmCopiarCodigo"><i class="bi bi-clipboard me-1"></i> Copiar código</button></div>' +
          '<small class="text-muted">En «AUROSANAX Firma - Configurador» (versión 1.0.3 o más nueva) péguelo en <b>«Código del ERP»</b> y pulse <b>«Guardar y activar»</b>: llena solo la dirección, la clave y el dominio. Se muestra una sola vez.</small></div>' : '') +
          '<details class="mt-2"><summary style="cursor:pointer;font-weight:700;color:#64748b">Datos por separado (para el Configurador 1.0.2)</summary>' +
          '<div class="afm-clavecaja"><b><i class="bi bi-key-fill me-1"></i> Clave del motor (se muestra una sola vez)</b><div class="afm-clave"><input class="form-control" readonly id="afmClaveTexto"><button class="btn-main" type="button" id="afmCopiar"><i class="bi bi-clipboard me-1"></i> Copiar</button></div>' +
          '<small class="text-muted">Cópiela ahora en el Configurador de cada computadora y guárdela en un lugar seguro. Por seguridad no se volverá a mostrar.</small></div></details>';
        document.getElementById('afmClaveTexto').value = r.clave_motor;
        var ct = document.getElementById('afmCodigoTexto');
        if(ct){ ct.value = codigoUnico; document.getElementById('afmCopiarCodigo').onclick = function(){ ct.select(); copiar(ct.value, 'Código del Configurador'); }; }
        document.getElementById('afmCopiar').onclick = function(){
          var i = document.getElementById('afmClaveTexto'); i.select();
          copiar(i.value, 'Clave del motor');
        };
        aviso(r.message, 'info');
        pintar(r, await motorLocal());
      }catch(err){ aviso(err.message, 'error'); }finally{ ocupado(b, false); }
    };
    async function cambiar(motor, b){
      var texto = motor === 'NUEVO'
        ? '¿Usar el motor nuevo?\n\nLas computadoras que ya lo tienen firmarán con él. Las demás siguen con el motor actual.'
        : '¿Volver al motor actual en todas las computadoras?';
      if(!(await confirmar(texto, motor === 'NUEVO' ? 'Usar motor nuevo' : 'Volver al actual'))) return;
      ocupado(b, true, 'Guardando…');
      try{
        var r = await post('auroFirmaMotorCambiar', {motor:motor});
        aviso(r.message, 'ok');
        pintar(r, await motorLocal());
        try{ if(window.auroFirmaMotorNuevo) window.auroFirmaMotorNuevo.actualizar(); }catch(_e){}
      }catch(err){ aviso(err.message, 'error'); }finally{ ocupado(b, false); }
    }
    document.getElementById('afmUsarNuevo').onclick = function(e){ cambiar('NUEVO', e.currentTarget); };
    document.getElementById('afmVolver').onclick = function(e){ cambiar('AURO', e.currentTarget); };
    if(location.hash === '#motor-firma') tab.click();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar, {once:true});
  else montar();
})();
