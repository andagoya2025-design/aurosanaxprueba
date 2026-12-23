/* AUROSANAX · Plan · botón «Descargar receta» (borrador). Adaptado de IASYN 2 (plan_firma_premium.js).
   Capa aparte: NO toca plan.js, recetas.js, la firma, el motor ni la receta impresa.
   Nombre del archivo como en IASYN 2 (2.35.1): «Receta · Nombre · cédula.pdf».
   Solo LEE el estado del botón oficial de firma y llama a la función que ya existe en Recetas
   (auroRecetaDescargarPdfFirmadoPersistente): baja el mismo PDF firmado archivado.
   El botón aparece solo si la receta de la atención activa está FIRMADA y es del paciente activo.
   Freno: localStorage auro_sin_descarga_receta = '1'. Para deshacer: quitar la línea del script en borrador-erp.html. */
(function(){
  'use strict';
  if(window.__auroPlanDescargaReceta) return;
  window.__auroPlanDescargaReceta = true;
  try{ if(localStorage.getItem('auro_sin_descarga_receta') === '1') return; }catch(_e){}

  var FIRMA_ID = 'btnFirmaElectronicaPlanReceta';
  var BAR_ID = 'auroPlanActionButtons';
  var MIO = 'auroPlanDescargaRecetaBtn';
  var fase = '', claveFase = '', timerFase = null, agendado = false;

  function estilos(){
    if(document.getElementById('auroPlanDescargaRecetaCss')) return;
    var s = document.createElement('style');
    s.id = 'auroPlanDescargaRecetaCss';
    s.textContent =
      '#' + BAR_ID + ' > #' + MIO + '{display:inline-flex!important;align-items:center;justify-content:center;gap:8px;' +
        'background:#7a1a4f!important;border:1px solid #7a1a4f!important;color:#fff!important;border-radius:13px!important;' +
        'box-shadow:0 6px 16px rgba(122,26,79,.28)!important;font-weight:800!important;white-space:normal!important;overflow-wrap:anywhere}' +
      '#' + BAR_ID + ' > #' + MIO + ':hover:not(:disabled){background:#5f123c!important}' +
      '#' + BAR_ID + ' > #' + MIO + ':focus-visible{outline:3px solid #e8b4d0;outline-offset:2px}' +
      '#' + BAR_ID + ' > #' + MIO + '[data-fase="ok"]{background:#f0fdf4!important;border-color:#86c79c!important;color:#14532d!important;box-shadow:none!important}' +
      '#' + BAR_ID + ' > #' + MIO + '[data-fase="mal"]{background:#fff7ed!important;border-color:#fdba74!important;color:#9a3412!important;box-shadow:none!important}' +
      '#' + BAR_ID + ' > #' + MIO + ':disabled{opacity:.7;cursor:wait}';
    document.head.appendChild(s);
  }

  /* Contexto vigente: atención activa del paciente seleccionado, receta guardada y firma oficial en FIRMADA. */
  function contexto(){
    try{
      var f = document.getElementById(FIRMA_ID);
      if(!f || f.disabled || f.style.display === 'none') return null;
      if(f.getAttribute('data-auro-estado-documental') !== 'FIRMADA') return null;
      if(f.getAttribute('data-auro-firma-sin-atencion') === '1') return null;
      var a = typeof window.getAtencionActiva === 'function' ? window.getAtencionActiva() : null;
      var idAt = String(a && a.id_atencion || '').trim();
      var sel = document.getElementById('hcPacienteSelect');
      var idPac = String(sel ? sel.value : (window.activePatientId || '')).trim();
      if(!idAt || !idPac || String(a.id_paciente || '').trim() !== idPac) return null;
      if(!window.auroRecetas || typeof window.auroRecetas.obtenerDocumentoFirmableActual !== 'function') return null;
      var r = window.auroRecetas.obtenerDocumentoFirmableActual();
      if(!r || r.success === false) return null;
      var d = r.documento && typeof r.documento === 'object' ? r.documento : r;
      var idRec = String(d.id_receta || '').trim();
      if(!idRec || String(d.id_atencion || '').trim() !== idAt) return null;
      return { id: idRec, idAt: idAt, clave: idPac + '|' + idAt + '|' + idRec, firma: f };
    }catch(_e){ return null; }
  }

  function textos(){
    return {
      '':    ['bi-download', 'Descargar receta'],
      yendo: ['bi-hourglass-split', 'Descargando…'],
      ok:    ['bi-check-lg', 'Descargada ✓'],
      mal:   ['bi-arrow-repeat', 'No se pudo · reintentar']
    }[fase] || ['bi-download', 'Descargar receta'];
  }

  function pintar(b){
    if(b.getAttribute('data-fase') === (fase || 'listo')) return;
    var t = textos();
    b.setAttribute('data-fase', fase || 'listo');
    b.disabled = fase === 'yendo';
    b.setAttribute('aria-busy', fase === 'yendo' ? 'true' : 'false');
    b.innerHTML = '<i class="bi ' + t[0] + '"></i> <span>' + t[1] + '</span>';
  }

  /* Nombre del archivo como en IASYN 2 (2.35.1): «Receta · Nombre Apellido · cédula.pdf».
     Si no hay paciente legible, se usa el nombre que ya trae el servidor. */
  function nombreArchivo(){
    try{
      var p = typeof window.getPacienteActivo === 'function' ? window.getPacienteActivo() : null;
      if(!p) return '';
      var limpio = function(x){ return String(x == null ? '' : x).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim(); };
      var nom = limpio(p.nombre || ((p.nombres || '') + ' ' + (p.apellidos || ''))).toLowerCase()
        .replace(/(^|\s)([a-záéíóúñü])/g, function(m, e, l){ return e + l.toUpperCase(); });
      if(!nom) return '';
      var ced = limpio(p.cedula || p.numero_documento || '');
      return ['Receta', nom].concat(ced ? [ced] : []).join(' \u00b7 ') + '.pdf';
    }catch(_e){ return ''; }
  }

  /* Baja los MISMOS bytes del PDF firmado archivado (misma lectura que «Ver receta firmada»), con nombre propio. */
  async function bajarConNombre(c, nombre){
    var motor = window.auroFirmaElectronica;
    var r = await motor.obtenerPdfFirmadoPersistente({ tipo_documento: 'RECETA', id_atencion: c.idAt, id_receta: c.id });
    var b64 = String(r && (r.pdf_firmado_base64 || r.archivo_base64) || '').replace(/^data:[^;]+;base64,/, '');
    if(!b64) throw new Error('El servidor no devolvió el PDF firmado.');
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    var a = document.createElement('a');
    a.href = url; a.download = nombre; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return r;
  }

  /* Aviso visible (en celular no hay cursor): solo informa, no toca nada. */
  function aviso(texto, ok){
    var d = document.getElementById('auroPlanDescargaRecetaAviso');
    if(!d){ d = document.createElement('div'); d.id = 'auroPlanDescargaRecetaAviso'; d.setAttribute('role', 'status'); document.body.appendChild(d); }
    d.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;width:max-content;max-width:min(92vw,520px);' +
      'padding:12px 18px;border-radius:12px;font:600 14px/1.35 Inter,Arial,sans-serif;color:#fff;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.25);' +
      'background:' + (ok ? '#15803d' : '#b42318');
    d.textContent = texto;
    clearTimeout(d.__t); d.__t = setTimeout(function(){ d.remove(); }, 7000);
  }

  async function descargar(){
    var c = contexto();
    if(!c || fase === 'yendo') return;
    var nombre = nombreArchivo();
    var motor = window.auroFirmaElectronica;
    var conNombre = !!nombre && !!motor && typeof motor.obtenerPdfFirmadoPersistente === 'function';
    if(!conNombre && typeof window.auroRecetaDescargarPdfFirmadoPersistente !== 'function') return;
    var clave = c.clave;
    fase = 'yendo'; claveFase = clave; revisar();
    var r = null;
    try{ r = conNombre ? await bajarConNombre(c, nombre) : await window.auroRecetaDescargarPdfFirmadoPersistente(c.id); }catch(_e){ r = null; }
    var ahora = contexto();
    if(!ahora || ahora.clave !== clave){ fase = ''; claveFase = ''; revisar(); return; }
    fase = r ? 'ok' : 'mal'; revisar();
    aviso(r ? '✓ Receta firmada descargada. Para conservar la firma, guarde siempre con «Descargar»: «Guardar como PDF» desde Imprimir no la conserva.'
            : '⚠ No se pudo descargar la receta firmada. Intente otra vez.', !!r);
    clearTimeout(timerFase);
    timerFase = setTimeout(function(){ if(fase !== 'yendo'){ fase = ''; revisar(); } }, 4000);
  }

  function revisar(){
    agendado = false;
    var bar = document.getElementById(BAR_ID);
    var b = document.getElementById(MIO);
    var c = bar ? contexto() : null;
    if(!c){
      if(b) b.remove();
      if(fase !== 'yendo'){ fase = ''; claveFase = ''; }
      return;
    }
    if(claveFase && claveFase !== c.clave && fase !== 'yendo'){ fase = ''; claveFase = ''; }
    estilos();
    if(!b){
      b = document.createElement('button');
      b.type = 'button';
      b.id = MIO;
      b.className = c.firma.className;
      b.title = 'Descargar el PDF firmado. Para conservar la firma, guarde siempre con «Descargar»: «Guardar como PDF» desde Imprimir no la conserva.';
      b.addEventListener('click', descargar);
    }
    if(b.parentNode !== bar || b.previousElementSibling !== c.firma){
      c.firma.insertAdjacentElement('afterend', b);
    }
    pintar(b);
  }

  function agendar(){
    if(agendado) return;
    agendado = true;
    (window.requestAnimationFrame || setTimeout)(revisar);
  }

  function iniciar(){
    new MutationObserver(agendar).observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ['data-auro-estado-documental', 'data-auro-firma-sin-atencion', 'disabled', 'style']
    });
    document.addEventListener('change', function(e){
      if(e.target && e.target.id === 'hcPacienteSelect'){ fase = ''; claveFase = ''; agendar(); }
    }, true);
    window.addEventListener('aurosanax:firma-electronica-completada', agendar);
    window.auroPlanDescargaRecetaPrueba = { revisar: revisar };
    revisar();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
