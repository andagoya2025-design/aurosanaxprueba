/* AUROSANAX · auro_avisos_ped_mas.js 1.0.0 · avisos suaves de Pediatría y Mastología.
   Solo avisa: no bloquea, no cambia datos ni guardados. Solo borrador.
   Freno: localStorage.auro_sin_avisos_ped_mas='1' y recargar. */
(function(){
'use strict';
if(window.__auroAvisosPedMas)return;
try{if(localStorage.getItem('auro_sin_avisos_ped_mas')==='1')return}catch(_){}
window.__auroAvisosPedMas=true;
var RED=/Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed/g;
var TXT='sin conexión con el servidor. Lo escrito sigue en pantalla: revise su internet y vuelva a intentar';
function traducir(v){return typeof v==='string'?v.replace(RED,TXT):v}
function envolver(n){var o=window[n];if(typeof o!=='function'||o.__apm)return;var w=function(){var a=[].slice.call(arguments);a[0]=traducir(a[0]);return o.apply(this,a)};w.__apm=true;window[n]=w}
function aviso(campo,msg){
  var caja=campo.parentNode,a=caja.querySelector('.apm-aviso[data-de="'+(campo.id||'fecha')+'"]');
  if(!msg){if(a)a.remove();return}
  if(!a){
    estilo();a=document.createElement('div');a.className='apm-aviso';a.setAttribute('data-de',campo.id||'fecha');a.setAttribute('role','status');
    a.innerHTML='<span class="apm-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg></span><span><b></b><small></small></span>';
    caja.appendChild(a);
  }
  var t=a.querySelector('b'),d=a.querySelector('small'),m=msg.split('|');
  if(t.textContent!==m[0])t.textContent=m[0];if(d.textContent!==m[1])d.textContent=m[1];
}
function estilo(){
  if(document.getElementById('apmEstilo'))return;var e=document.createElement('style');e.id='apmEstilo';
  e.textContent='.apm-aviso{display:flex;gap:10px;align-items:center;margin-top:8px;padding:10px 12px;border-radius:14px;background:linear-gradient(135deg,#fff,#fbf1f7);border:1px solid #ead5e2;box-shadow:0 8px 20px rgba(139,30,90,.10);color:#26222a;animation:apmIn .25s ease-out}'
   +'.apm-aviso .apm-ico{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#8b1e5a,#c23b83);box-shadow:0 0 0 3px #fbf4e7,0 0 0 4px #d6aa65}'
   +'.apm-aviso b{display:block;font-size:13.5px;font-weight:700;color:#7a174f;line-height:1.3}.apm-aviso small{display:block;font-size:12.5px;line-height:1.35;color:#64748b}'
   +'@keyframes apmIn{from{opacity:0;transform:translateY(-4px)}}@media (prefers-reduced-motion:reduce){.apm-aviso{animation:none}}';
  document.head.appendChild(e);
}
function hoy(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil'}).format(new Date())}
function consulta(){try{var c=window.AurosanaxMastologia.obtenerContexto(),f=String(c.fecha_atencion||'').slice(0,10);return /^\d{4}-\d\d-\d\d$/.test(f)?f:hoy()}catch(_){return hoy()}}
function revisar(){
  envolver('mostrarToast');envolver('auroAvisoPremiumV1');
  /* Nacimiento: usa los mismos límites que ya declara cada casilla. */
  [].forEach.call(document.querySelectorAll('#pediatria input[type=number][id^="pedNac"],#pediatria input[type=number][id^="pedApgar"]'),function(c){
    var v=c.value===''?NaN:Number(c.value),mn=Number(c.min),mx=Number(c.max);
    var mal=!isNaN(v)&&((c.min!==''&&v<mn)||(c.max!==''&&v>mx));
    aviso(c,mal?'Revise este dato|Lo habitual: '+c.min+' a '+c.max+'. Puede guardar.':'');
  });
  [].forEach.call(document.querySelectorAll('#mastologia #masBiopsiaFecha,#mastologia #masEstudiosBody input[type=date]'),function(c){
    aviso(c,c.value&&c.value>hoy()?'Fecha en el futuro|Revísela. Puede guardar.':'');
  });
  var p=document.querySelector('#mastologia #masProximoControl');
  if(p)aviso(p,p.value&&p.value<consulta()?'Control anterior a la consulta|Revise la fecha. Puede guardar.':'');
  ['pedEstadoModulo','masEstadoModulo'].forEach(function(id){var e=document.getElementById(id);if(e&&RED.test(e.textContent)){RED.lastIndex=0;e.textContent=traducir(e.textContent)}RED.lastIndex=0});
}
var pendiente=0;
function pronto(){if(pendiente)return;pendiente=setTimeout(function(){pendiente=0;revisar()},150)}
function iniciar(){
  ['pediatria','mastologia'].forEach(function(id){var s=document.getElementById(id);if(!s)return;
    s.addEventListener('input',pronto);s.addEventListener('change',pronto);
    /* Datos cargados desde el servidor (sin evento) y mensajes del módulo. */
    new MutationObserver(pronto).observe(s,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
  });
  envolver('mostrarToast');envolver('auroAvisoPremiumV1');pronto();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(iniciar,300)});else setTimeout(iniciar,300);
})();
