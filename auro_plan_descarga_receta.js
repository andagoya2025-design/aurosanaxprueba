/* AUROSANAX · Plan · botón «Descargar receta» (borrador). Adaptado de IASYN 2 (plan_firma_premium.js).
   Capa aparte: NO toca plan.js, recetas.js, la firma, el motor ni la receta impresa.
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
      return { id: idRec, clave: idPac + '|' + idAt + '|' + idRec, firma: f };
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

  async function descargar(){
    var c = contexto();
    if(!c || fase === 'yendo' || typeof window.auroRecetaDescargarPdfFirmadoPersistente !== 'function') return;
    var clave = c.clave;
    fase = 'yendo'; claveFase = clave; revisar();
    var r = null;
    try{ r = await window.auroRecetaDescargarPdfFirmadoPersistente(c.id); }catch(_e){ r = null; }
    var ahora = contexto();
    if(!ahora || ahora.clave !== clave){ fase = ''; claveFase = ''; revisar(); return; }
    fase = r ? 'ok' : 'mal'; revisar();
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
      b.title = 'Descargar el PDF firmado de esta receta';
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
