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
============================================================ */
(function auroFirmaMotorConfig(){
  'use strict';
  if(window.__auroFirmaMotorConfig) return;
  window.__auroFirmaMotorConfig = true;
  var LOCAL = 'http://127.0.0.1:48762';
  var ULTIMA = null;   /* descargas/firma-auro-ultima.json */
  function cargarUltima(){ return fetch('descargas/firma-auro-ultima.json?t=' + Date.now(), {cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ ULTIMA = j; return j; }).catch(function(){ return null; }); }
  function numVer(v){ var m = txt(v).match(/(\d+)\.(\d+)\.(\d+)/); return m ? [ +m[1], +m[2], +m[3] ] : [0]; } /* 1.13.6: «AURO-1.0.2-motor (base IASYN 4.1.8.19)» → 1.0.2 */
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
      '@media(max-width:640px){.afm-datos{grid-template-columns:1fr}.afm-fila b{min-width:0}}';
    document.head.appendChild(s);
  }

  function pintar(estado, local){
    var caja = document.getElementById('afmEstado');
    if(!caja) return;
    var nuevo = estado && estado.motor_firma === 'NUEVO';
    var pcs = (estado && estado.computadoras_nuevo) || [];
    var localTxt = local === 'SI' ? '<span class="afm-pill ok"><i class="bi bi-check-circle"></i> Encendido</span>'
      : local === 'ORIGEN' ? '<span class="afm-pill no">Encendido, pero falta poner «Dominio del ERP» = ' + esc(location.origin) + ' en el Configurador</span>'
      : '<span class="afm-pill">No instalado o apagado</span>';
    caja.innerHTML =
      '<div class="afm-fila"><b>Motor de firma en uso</b>' + (nuevo
        ? '<span class="afm-pill nuevo"><i class="bi bi-lightning-charge"></i> Motor nuevo (en las computadoras que lo tienen)</span>'
        : '<span class="afm-pill"><i class="bi bi-shield-check"></i> Motor actual</span>') + '</div>' +
      '<div class="afm-fila"><b>Clave del motor nuevo</b>' + (estado && estado.clave_motor_nuevo
        ? '<span class="afm-pill ok">Creada</span>' + (estado.clave_creada_en ? '<small class="text-muted">' + esc((function(v){ var d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleString('es-EC', {dateStyle:'short', timeStyle:'short'}); })(estado.clave_creada_en)) + '</small>' : '')
        : '<span class="afm-pill no">Falta crearla</span>') + '</div>' +
      '<div class="afm-fila"><b>Computadoras con el motor nuevo</b><span class="afm-pill ' + (pcs.length ? 'ok' : '') + '">' + pcs.length + ' conectada' + (pcs.length === 1 ? '' : 's') + '</span>' +
        (pcs.length ? '<ul class="afm-pcs" style="flex-basis:100%">' + pcs.map(function(p){
          var dia = (ULTIMA && txt(p.version_motor)) ? (comparar(p.version_motor, ULTIMA.version) >= 0 ? ' <span class="afm-pill ok">Al día</span>' : ' <span class="afm-pill no">Actualizar a ' + esc(ULTIMA.version) + '</span>') : '';
          return '<li>' + esc(p.id_equipo) + ' · versión ' + esc(p.version_motor || '—') + dia + ' · ' + esc(p.medicos) + ' médico(s) · último aviso hace ' + esc(p.ultimo_latido_hace_s) + ' s</li>';
        }).join('') + '</ul>' : '') + '</div>' +
      '<div class="afm-fila"><b>En ESTA computadora</b>' + localTxt + '</div>';
    var bNuevo = document.getElementById('afmUsarNuevo'), bViejo = document.getElementById('afmVolver');
    if(bNuevo) bNuevo.style.display = nuevo ? 'none' : '';
    if(bViejo) bViejo.style.display = nuevo ? '' : 'none';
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
      '<div class="cardx p-4" style="padding:32px 34px!important">' +
        '<h4 class="mb-2" style="font-weight:800;font-size:1.55rem"><i class="bi bi-pen me-2"></i>Motor de firma AUROSANAX</h4>' +
        '<p class="text-muted" style="margin-bottom:18px">Firma rápida con certificado .p12 / .pfx. El motor actual no se borra: puede volver a él en cualquier momento.</p>' +
        '<div id="afmEstado"></div>' +
        '<div class="afm-botones">' +
          '<button class="btn-soft" type="button" id="afmClave"><i class="bi bi-key me-1"></i> Generar clave del motor</button>' +
          '<button class="btn-main" type="button" id="afmUsarNuevo"><i class="bi bi-lightning-charge me-1"></i> Usar motor nuevo</button>' +
          '<button class="btn-soft" type="button" id="afmVolver" style="display:none"><i class="bi bi-arrow-counterclockwise me-1"></i> Volver al motor actual</button>' +
          '<button class="btn-soft" type="button" id="afmRefrescar"><i class="bi bi-arrow-repeat me-1"></i> Actualizar</button>' +
        '</div>' +
        '<div id="afmClaveCaja" style="display:none"></div>' +
        '<div id="afmAviso" class="afm-aviso" style="display:none"></div>' +
        '<div class="afm-inst">' +
          '<h5><i class="bi bi-laptop me-2"></i>Instalar en una computadora</h5>' +
          '<p class="text-muted mb-2">Hágalo en cada computadora donde se firma. Es el motor propio de AUROSANAX.</p>' +
          '<a class="afm-baja" id="afmBajar" href="descargas/AUROSANAX_Firma_Setup.exe" download="AUROSANAX_Firma_Setup.exe"><i class="bi bi-download"></i><span id="afmBajarTxt">Descargar AUROSANAX Firma</span></a>' +
          '<ol class="afm-pasos mt-3">' +
            '<li>Pulse <b>«Descargar AUROSANAX Firma»</b>. Se guarda en su carpeta <b>Descargas</b>.</li>' +
            '<li>Ábralo y siga los pasos. Si Windows muestra <b>«Windows protegió su PC»</b>, pulse <b>«Más información» → «Ejecutar de todas formas»</b>.</li>' +
            '<li>Abra <b>«AUROSANAX Firma - Configurador»</b> y pegue los datos de abajo (botón <b>Copiar</b>). La <b>clave del motor</b> es la que se muestra una sola vez al generarla.</li>' +
            '<li>Elija el certificado <b>.p12 / .pfx</b> del médico y guarde. Luego pulse <b>«Actualizar»</b> aquí: debe decir <b>«1 conectada»</b>.</li>' +
          '</ol>' +
          '<div class="afm-datos">' +
            '<label for="afmDatoErp">Dirección del ERP</label><input class="form-control" readonly id="afmDatoErp"><button class="btn-soft" type="button" data-copiar="afmDatoErp" data-que="Dirección del ERP"><i class="bi bi-clipboard"></i> Copiar</button>' +
            '<label for="afmDatoDom">Dominio del ERP</label><input class="form-control" readonly id="afmDatoDom"><button class="btn-soft" type="button" data-copiar="afmDatoDom" data-que="Dominio del ERP"><i class="bi bi-clipboard"></i> Copiar</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    respaldo.parentNode.insertBefore(sec, respaldo.nextSibling);

    document.getElementById('afmRefrescar').onclick = refrescar;
    document.getElementById('afmDatoErp').value = api();
    document.getElementById('afmDatoDom').value = location.origin;
    [].forEach.call(sec.querySelectorAll('[data-copiar]'), function(b){ b.onclick = function(){ var i = document.getElementById(b.getAttribute('data-copiar')); if(i){ i.select(); copiar(i.value, b.getAttribute('data-que')); } }; });
    cargarUltima().then(pintarBajar);
    document.getElementById('afmClave').onclick = async function(e){
      var ok = await confirmar('¿Generar una clave nueva para el motor de firma?\n\nSi ya había una, deja de funcionar: habrá que pegar la nueva en cada computadora con el motor nuevo.', 'Generar clave');
      if(!ok) return;
      var b = e.currentTarget; ocupado(b, true, 'Generando…');
      try{
        var r = await post('auroFirmaMotorGenerarClave', {});
        var caja = document.getElementById('afmClaveCaja');
        caja.style.display = '';
        /* 1.13.5 · CÓDIGO ÚNICO (AURO1.…): dirección + clave + dominio en un solo texto, para AUROSANAX Firma 1.0.3 o más nueva */
        var codigoUnico = (function(){ try{ var j = JSON.stringify({u:api(), t:r.clave_motor, d:location.origin}); return 'AURO1.' + btoa(unescape(encodeURIComponent(j))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }catch(_e){ return ''; } })();
        caja.innerHTML = (codigoUnico ? '<div class="afm-clavecaja"><b><i class="bi bi-magic me-1"></i> Código para el Configurador (un solo paso)</b><div class="afm-clave"><input class="form-control" readonly id="afmCodigoTexto"><button class="btn-main" type="button" id="afmCopiarCodigo"><i class="bi bi-clipboard me-1"></i> Copiar código</button></div>' +
          '<small class="text-muted">En «AUROSANAX Firma - Configurador» (versión 1.0.3 o más nueva) péguelo en <b>«Web App /exec»</b> y pulse <b>«Guardar y activar»</b>: llena solo la dirección, la clave y el dominio. Se muestra una sola vez.</small></div>' : '') +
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
