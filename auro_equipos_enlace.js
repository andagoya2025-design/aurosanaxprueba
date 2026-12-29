/* AUROSANAX · tarjeta «Equipos y tratamientos» en Configuración › Finanzas.
   No lee ni escribe nada de Finanzas. Para deshacer: quitar su <script>. Freno: localStorage.setItem('auro_sin_equipos','1') */
(function(w,d){
  'use strict';
  try{if(w.localStorage.getItem('auro_sin_equipos')==='1')return}catch(_e){}
  function montar(){
    var fin=d.getElementById('finanzas');
    if(!fin||d.getElementById('eqEnlace'))return;
    var c=d.createElement('div');c.id='eqEnlace';c.className='cardx p-4 mt-4';
    c.style.cssText='border-top:3px solid #c9a24d';
    c.innerHTML='<div class="section-head"><div><h4>✨ Equipos y tratamientos</h4><p>Rentabilidad de cada equipo, precios y tarjetas para redes y WhatsApp. Solo administrador.</p></div><button type="button" id="eqAbrir" class="btn-auro">Abrir Equipos</button></div>';
    fin.appendChild(c);
    d.getElementById('eqAbrir').addEventListener('click',function(){
      try{w.sessionStorage.setItem('auro_equipos_desde',w.location.href)}catch(_e){}
      w.location.href='equipos/equipos.html?v=auro1';
    });
  }
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',montar);else montar();
})(window,document);
