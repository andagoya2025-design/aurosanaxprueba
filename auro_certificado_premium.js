/* AUROSANAX · Certificados premium. Solo visual.
   Capa aparte: no toca certificado.js, el certificado impreso, datos, firma ni guardado.
   Solo agrupa los mismos campos bajo 4 títulos y da estilo.
   Freno: localStorage auro_sin_certificado_premium = '1'.
   Para deshacer: quitar la línea del script en borrador-erp.html. */
(function(){
  'use strict';
  if(window.__auroCertPremium) return;
  window.__auroCertPremium = true;
  try{ if(localStorage.getItem('auro_sin_certificado_premium') === '1') return; }catch(_e){}

  var C = '#auroCertificadosApp.icp';
  var MARCA = 'linear-gradient(135deg,#8b1e5a,#c23b83)';
  var BLOQUES = [
    ['bi-card-text', 'Datos del certificado', ['acTipo','acFecha']],
    ['bi-calendar2-week', 'Reposo', ['acDias','acContingencia','acDesde','acHasta']],
    ['bi-briefcase', 'Trabajo y contacto', ['acContacto','acEmpresa','acActividad','acDireccionTrabajo']],
    ['bi-clipboard2-pulse', 'Diagnóstico y texto', ['acDx','acResumen','acObservaciones']]
  ];

  function estilos(){
    if(document.getElementById('auroCertPremiumCss')) return;
    var s = document.createElement('style');
    s.id = 'auroCertPremiumCss';
    s.textContent = [
      C+' .ac-head{background:'+MARCA+';color:#fff;border:0;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:52px}',
      C+' .ac-head #acActualizar{width:auto;float:none!important;background:#fff;color:#7a1a4f;border:0;min-height:36px;padding:6px 14px!important;font-size:13px}',
      C+' .ac-card{border-color:#ead7e2}',
      C+' .ac-form{gap:12px 14px}',
      C+' .dp-bloque{grid-column:1/-1;display:flex;align-items:center;gap:10px;margin-top:10px;padding:9px 13px;border-radius:12px;background:#fbe9f3;color:#7a1a4f;font-size:14.5px;font-weight:800}',
      C+' .dp-bloque:first-child{margin-top:0}',
      C+' .dp-bloque i{font-size:17px}',
      C+' .ac-field label{font-size:13px}',
      C+' .ac-field input,'+C+' .ac-field select,'+C+' .ac-field textarea{min-height:46px}',
      C+' .ac-field textarea{min-height:110px}',
      C+' .ac-field input:disabled,'+C+' .ac-field select:disabled{background:#eef0f3;color:#6b7280}',
      C+' .ac-expand{font-size:13px}',
      C+' #acDx:empty::after{content:"Aquí aparecen los diagnósticos de la atención.";display:block;font-size:13px;color:#64748b;border:1px dashed #d9d2d8;border-radius:12px;padding:12px}',
      C+' .dp-acciones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:18px}',
      C+' .dp-acciones .ac-btn{min-height:46px;width:100%;font-size:13.5px}',
      C+' .dp-acciones #acGuardar{grid-column:1/-1;order:-1;min-height:52px;font-size:15px}',
      C+' .dp-acciones .ac-soft{background:#fff;color:#374151;border:1px solid #d9d2d8}',
      C+' #acHistorial:empty::after{content:"Aún no hay certificados.";display:block;text-align:center;font-size:13px;color:#64748b;border:1px dashed #d9d2d8;border-radius:12px;padding:20px}',
      '@media(max-width:700px){'+C+' .dp-acciones{grid-template-columns:1fr}'+C+' .ac-hero{padding:14px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* Ordena los campos existentes (no los crea ni los copia) y les pone título.
     Si falta algún campo, no se mueve nada y la pantalla queda como estaba. */
  function agrupar(app){
    var form = app.querySelector('.ac-form');
    if(!form || form.dataset.dp) return;
    var grupos = [];
    for(var i = 0; i < BLOQUES.length; i++){
      var cajas = BLOQUES[i][2].map(function(id){
        var el = document.getElementById(id);
        var caja = el && el.closest('.ac-field');
        return caja && caja.parentNode === form ? caja : null;
      });
      if(cajas.indexOf(null) > -1) return;
      grupos.push(cajas);
    }
    form.dataset.dp = '1';
    var activo = document.activeElement;
    grupos.forEach(function(cajas, i){
      var h = document.createElement('div');
      h.className = 'dp-bloque';
      h.innerHTML = '<i class="bi ' + BLOQUES[i][0] + '" aria-hidden="true"></i><span></span>';
      h.lastChild.textContent = BLOQUES[i][1];
      form.appendChild(h);
      cajas.forEach(function(c){ form.appendChild(c); });
    });
    if(activo && form.contains(activo)) activo.focus();
  }

  function mejorar(){
    var app = document.getElementById('auroCertificadosApp');
    if(!app) return;
    app.classList.add('icp');
    agrupar(app);
    var g = document.getElementById('acGuardar');
    if(g) g.parentNode.classList.add('dp-acciones');
  }

  function iniciar(){
    var panel = document.getElementById('hc_certificados');
    if(!panel) return;
    estilos();
    new MutationObserver(mejorar).observe(panel, { childList:true, subtree:true });
    mejorar();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
