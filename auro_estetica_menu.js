/* AUROSANAX · El menú «Estética funcional» no guardaba: ahora lleva a Historia › Estética.
   Freno: localStorage auro_sin_estetica_menu = '1'. Para deshacer: quitar la línea del script. */
(function(w,d){
  'use strict';
  function instalar(){
    try{ if(localStorage.getItem('auro_sin_estetica_menu')==='1') return; }catch(_e){}
    var s=d.getElementById('estetica'), card=s&&s.querySelector('.cardx');
    if(!card||d.getElementById('auroEsteticaIr')) return;
    var casillas=card.querySelector('.row.g-3'), boton=card.querySelector('.section-head .btn-auro');
    if(casillas) casillas.style.display='none';
    if(boton) boton.style.display='none';
    var caja=d.createElement('div');
    caja.style.cssText='border:1px solid rgba(0,0,0,.1);border-radius:14px;padding:18px;margin-top:8px;font-size:15px;line-height:1.5';
    caja.innerHTML='<p style="margin:0 0 12px">La evaluación de Estética se llena y se guarda en la <b>Historia clínica</b>, dentro de la consulta del paciente.</p>'+
      '<button type="button" class="btn-auro" id="auroEsteticaIr" style="font-size:15px;min-height:44px"><i class="bi bi-stars me-1"></i> Abrir Estética en la Historia</button>';
    card.appendChild(caja);
    d.getElementById('auroEsteticaIr').addEventListener('click',function(){
      if(typeof w.navegarAtencionActiva==='function') w.navegarAtencionActiva('hc_estetica');
    });
  }
  if(d.readyState==='loading') d.addEventListener('DOMContentLoaded',instalar,{once:true}); else instalar();
})(window,document);
