/* ============================================================
   AUROSANAX · CONFIGURACIÓN → «Motor de firma» (01/12/2026)
   Solo para el administrador. Archivo NUEVO y aislado:
   - Muestra qué motor de firma se usa y qué computadoras tienen el nuevo.
   - Botón «Generar clave del motor» (se muestra UNA vez para copiarla en el
     Configurador de cada computadora; el servidor guarda solo su huella).
   - Interruptor: «Usar motor nuevo» / «Volver al motor actual» (al instante).
   - Revisa si ESTA computadora tiene el motor nuevo encendido.
   Necesita el SCRIB 85. Para deshacer: quitar su línea en configuracion.html.
============================================================ */
(function auroFirmaMotorConfig(){
  'use strict';
  if(window.__auroFirmaMotorConfig) return;
  window.__auroFirmaMotorConfig = true;
  var LOCAL = 'http://127.0.0.1:48762';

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
    if(typeof window.iasynSiNo === 'function') return window.iasynSiNo(texto, {si:si, no:'Cancelar', tipo:'aviso'});
    return Promise.resolve(window.confirm(texto));
  }
  function aviso(texto, tipo){
    var caja = document.getElementById('afmAviso');
    if(caja){ caja.className = 'afm-aviso afm-' + (tipo || 'info'); caja.textContent = texto; caja.style.display = texto ? '' : 'none'; }
  }

  function estilos(){
    if(document.getElementById('afmEstilos')) return;
    var s = document.createElement('style');
    s.id = 'afmEstilos';
    s.textContent =
      '.afm-fila{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.afm-fila:last-child{border-bottom:0}.afm-fila b{min-width:210px}' +
      '.afm-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:.85rem;font-weight:600;background:#f1f5f9;color:#334155}' +
      '.afm-pill.ok{background:#dcfce7;color:#166534}.afm-pill.nuevo{background:#ccfbf1;color:#115e59}.afm-pill.no{background:#fee2e2;color:#991b1b}' +
      '.afm-botones{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}' +
      '.afm-clave{display:flex;gap:8px;margin-top:12px}.afm-clave input{flex:1;font-family:ui-monospace,Consolas,monospace;font-size:.9rem}' +
      '.afm-aviso{margin-top:12px;padding:10px 12px;border-radius:10px;font-size:.92rem}' +
      '.afm-info{background:#eff6ff;color:#1e3a8a}.afm-ok{background:#ecfdf5;color:#065f46}.afm-error{background:#fef2f2;color:#991b1b}' +
      '.afm-pcs{margin:6px 0 0;padding-left:18px;color:#475569;font-size:.9rem}' +
      '.afm-pasos{margin:8px 0 0;padding-left:18px;color:#475569}';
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
          return '<li>' + esc(p.id_equipo) + ' · versión ' + esc(p.version_motor || '—') + ' · ' + esc(p.medicos) + ' médico(s) · último aviso hace ' + esc(p.ultimo_latido_hace_s) + ' s</li>';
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
      var r = await Promise.all([post('auroFirmaMotorEstado', {}), motorLocal()]);
      pintar(r[0], r[1]);
    }catch(e){
      if(caja) caja.innerHTML = '<div class="afm-aviso afm-error">' + esc(e.message) + '</div>';
    }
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
      '<div class="cardx p-4">' +
        '<h4 class="mb-1"><i class="bi bi-pen me-2"></i>Motor de firma AUROSANAX</h4>' +
        '<p class="text-muted mb-2">Firma rápida con certificado .p12 / .pfx. El motor actual no se borra: puede volver a él en cualquier momento.</p>' +
        '<div id="afmEstado"></div>' +
        '<div class="afm-botones">' +
          '<button class="btn-soft" type="button" id="afmClave"><i class="bi bi-key me-1"></i> Generar clave del motor</button>' +
          '<button class="btn-main" type="button" id="afmUsarNuevo"><i class="bi bi-lightning-charge me-1"></i> Usar motor nuevo</button>' +
          '<button class="btn-soft" type="button" id="afmVolver" style="display:none"><i class="bi bi-arrow-counterclockwise me-1"></i> Volver al motor actual</button>' +
          '<button class="btn-soft" type="button" id="afmRefrescar"><i class="bi bi-arrow-repeat me-1"></i> Actualizar</button>' +
        '</div>' +
        '<div id="afmClaveCaja" style="display:none"></div>' +
        '<div id="afmAviso" class="afm-aviso" style="display:none"></div>' +
        '<ol class="afm-pasos mt-3">' +
          '<li>Instale «AUROSANAX Firma» en la computadora y ábrala con el Configurador.</li>' +
          '<li>Pegue la clave del motor, la dirección del ERP y «Dominio del ERP» = <b>' + esc(location.origin) + '</b>; elija el certificado .p12 / .pfx de cada médico.</li>' +
          '<li>Pulse «Usar motor nuevo». Las computadoras que aún no lo tienen siguen firmando con el motor actual.</li>' +
        '</ol>' +
      '</div>';
    respaldo.parentNode.insertBefore(sec, respaldo.nextSibling);

    document.getElementById('afmRefrescar').onclick = refrescar;
    document.getElementById('afmClave').onclick = async function(e){
      var ok = await confirmar('¿Generar una clave nueva para el motor de firma?\n\nSi ya había una, deja de funcionar: habrá que pegar la nueva en cada computadora con el motor nuevo.', 'Generar clave');
      if(!ok) return;
      var b = e.currentTarget; ocupado(b, true, 'Generando…');
      try{
        var r = await post('auroFirmaMotorGenerarClave', {});
        var caja = document.getElementById('afmClaveCaja');
        caja.style.display = '';
        caja.innerHTML = '<div class="afm-clave"><input class="form-control" readonly id="afmClaveTexto"><button class="btn-main" type="button" id="afmCopiar"><i class="bi bi-clipboard me-1"></i> Copiar</button></div>' +
          '<small class="text-muted">Cópiela ahora en el Configurador de cada computadora. Por seguridad no se volverá a mostrar.</small>';
        document.getElementById('afmClaveTexto').value = r.clave_motor;
        document.getElementById('afmCopiar').onclick = function(){
          var i = document.getElementById('afmClaveTexto'); i.select();
          try{ navigator.clipboard.writeText(i.value).then(function(){ aviso('Clave copiada.', 'ok'); }); }catch(_e){ document.execCommand('copy'); aviso('Clave copiada.', 'ok'); }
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
