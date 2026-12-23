/* AUROSANAX · avisos suaves de fechas imposibles en OTROS campos (borrador). Adaptado de IASYN 2 avisos_fechas.js 1.0.0.
   Completa a auro_avisos_ped_mas.js (que ya cubre Mastología y Pediatría): aquí se agregan Nacimiento, FUM, antecedentes,
   vacunas, próximo control del Plan y de Obstetricia.
   Solo avisa: no bloquea, no cambia datos ni guardados. El aviso es una cajita ámbar debajo del campo.
   Freno: localStorage.auro_sin_avisos_fechas = '1' y recargar. Para deshacer: quitar la línea del script en borrador-erp.html. */
(function(){
'use strict';
if(window.__auroAvisosFechas)return;
try{if(localStorage.getItem('auro_sin_avisos_fechas')==='1')return}catch(_){}
window.__auroAvisosFechas=true;
/* Hechos que ya ocurrieron: no pueden ser futuros. */
var NO_FUTURAS='#pNacimiento,#obsFum,#pedVacunasBody input[type=date],#hc_antecedentes input[type=date]';
/* Citas por venir: no pueden ser anteriores a la consulta. */
var NO_PASADAS='#hcControl,#obsProximoControl';
function hoy(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil'}).format(new Date())}
function consulta(){try{var a=window.getAtencionActiva&&window.getAtencionActiva(),f=String((a&&a.fecha_atencion)||'').slice(0,10);return /^\d{4}-\d\d-\d\d$/.test(f)?f:hoy()}catch(_){return hoy()}}
function estilo(){
  if(document.getElementById('apmEstilo'))return;var e=document.createElement('style');e.id='apmEstilo';
  e.textContent='.apm-aviso{display:flex;gap:10px;align-items:center;margin-top:8px;padding:8px 10px;border-radius:12px;background:#fffbeb;border:1px solid #f1d38a;color:#26222a;text-align:left}'
   +'.apm-aviso i{flex:none;font-style:normal;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:#b7791f;color:#fff;font-weight:800;font-size:13px}'
   +'.apm-aviso b{display:block;font-size:13px;font-weight:700;color:#7c4a03;line-height:1.3}.apm-aviso small{display:block;font-size:12px;line-height:1.3;color:#6b5a3a}'
   +'@media print{.apm-aviso{display:none!important}}';
  document.head.appendChild(e);
}
function aviso(campo,titulo,detalle){
  var a=campo.nextElementSibling;
  if(!a||!a.classList.contains('apm-aviso')||a.hasAttribute('data-de'))a=null;
  if(!titulo){if(a)a.remove();return}
  if(!a){
    estilo();a=document.createElement('div');a.className='apm-aviso';a.setAttribute('role','status');
    a.innerHTML='<i aria-hidden="true">!</i><span><b></b><small></small></span>';
    campo.insertAdjacentElement('afterend',a);
  }
  var t=a.querySelector('b'),d=a.querySelector('small');
  if(t.textContent!==titulo)t.textContent=titulo;if(d.textContent!==detalle)d.textContent=detalle;
}
function fecha(c){return /^(19|20|21)\d\d-/.test(c.value)?c.value:''}
function cada(sel,fn){[].forEach.call(document.querySelectorAll(sel),fn)}
function revisar(){
  var h=hoy(),ref=consulta();
  cada(NO_FUTURAS,function(c){
    if(/Prog|Plan/.test(c.id))return; /* programadas y plan sí pueden ser futuras */
    var v=fecha(c);aviso(c,v&&v>h?'Fecha en el futuro':'','Revísela. Puede guardar.');
  });
  cada(NO_PASADAS,function(c){
    var v=fecha(c);aviso(c,v&&v<ref?'Control anterior a la consulta':'','Revise la fecha. Puede guardar.');
  });
}
function iniciar(){
  document.addEventListener('change',function(){setTimeout(revisar,50)},true);
  /* Los datos que llegan del servidor no disparan eventos: se revisa cada segundo (solo lectura y muy liviano). */
  setInterval(revisar,1000);revisar();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(iniciar,300)});else setTimeout(iniciar,300);
})();
