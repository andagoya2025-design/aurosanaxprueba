/* ============================================================
   AUROSANAX · nombre_centro.js · 1.0.0 (18/12/2026)
   El nombre del centro es configurable (Configuración › Datos del centro,
   campo «nombre_clinica»). Este archivo evita que una pantalla muestre un
   nombre fijo mientras carga: recuerda el último nombre leído de ese MISMO
   campo y lo pinta al instante en Configuración.
   - No hace ningún pedido nuevo a la base de datos.
   - No guarda nada en la base de datos. Solo recuerda el nombre en este navegador.
   - Nunca escribe un nombre fijo: si no hay nombre recordado, no cambia nada.
   FRENO: localStorage.setItem('auro_nombre_centro','no') y recargar.
   Para quitarlo: borrar su <script> en index.html, secretaria.html y configuracion.html.
============================================================ */
(function(){
'use strict';
if(window.AuroNombreCentro)return;
const CLAVE='auro_nombre_centro_v1';
try{if(localStorage.getItem('auro_nombre_centro')==='no')return}catch(_){}
const txt=v=>String(v??'').trim();
function leer(){try{const o=JSON.parse(localStorage.getItem(CLAVE)||'null');return o&&txt(o.n)?txt(o.n):''}catch(_){return ''}}
function guardar(n){n=txt(n);if(!n)return;try{if(leer()!==n)localStorage.setItem(CLAVE,JSON.stringify({n:n,t:Date.now()}))}catch(_){}}
/* El nombre se aprende en el ERP principal y en Secretaría (ya lo leen del campo nombre_clinica).
   En Configuración NO se aprende, para no guardar un nombre a medio escribir. */
function nombreActual(){
  try{
    if(txt(window.auroNombreCentro))return txt(window.auroNombreCentro);            /* ERP principal */
    if(txt(window.auroNombreCentroSecretaria))return txt(window.auroNombreCentroSecretaria); /* Secretaría */
  }catch(_){}
  return '';
}
/* Configuración: pintar al instante el último nombre conocido. */
function pintarConfiguracion(n){
  const h1=document.querySelector('#sidebar .brand h1');
  if(!h1||!n)return;
  if(txt(h1.textContent)!==n)h1.textContent=n;
  const peq=document.querySelector('.auro-banner small');
  if(peq&&!/Centro:/i.test(peq.textContent)&&txt(peq.textContent)!==n)peq.textContent=n;
  const tarjeta=Array.from(document.querySelectorAll('.stat')).find(c=>{const l=c.querySelector('small');return l&&txt(l.textContent).toLowerCase()==='centro'});
  const v=tarjeta&&tarjeta.querySelector('h3');
  if(v&&txt(v.textContent)!==n){v.textContent=n;v.title=n}
  if(tarjeta&&!tarjeta.classList.contains('auro-centro-nombre')){
    tarjeta.classList.add('auro-centro-nombre');
    if(!document.getElementById('auroNombreCentroCSS')){const st=document.createElement('style');st.id='auroNombreCentroCSS';st.textContent='html body .stat.auro-centro-nombre h3{font-size:clamp(17px,1.7vw,22px)!important;line-height:1.2!important;word-break:normal!important;overflow-wrap:break-word!important}';document.head.appendChild(st)}
  }
  try{if(!/Configuraci/i.test(document.title)||document.title.indexOf(n)!==0)document.title=n+' - Configuración'}catch(_){}
}
const esConfiguracion=()=>!!document.getElementById('seguridadAccesos');
function iniciar(){
  if(esConfiguracion()){const n=leer();if(n)pintarConfiguracion(n)}
  let veces=0;
  const t=setInterval(()=>{
    veces++;
    const n=nombreActual();
    if(n){guardar(n);if(veces>=3)clearInterval(t)}
    if(veces>=30)clearInterval(t);
  },1000);
}
window.AuroNombreCentro={version:'1.0.0',leer};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
})();
