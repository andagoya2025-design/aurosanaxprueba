/* AUROSANAX (borrador) · La vista previa de la receta abría al 30 % cuando la ventana
   aún no tenía ancho. Cuando ya lo tiene, se vuelve a ajustar. Solo pantalla: no toca
   recetas_fase11.js, la receta impresa ni la firma. Freno: localStorage auro_sin_zoom_vista = '1' */
(function(){
  'use strict';
  if(window.__auroZoomVista) return;
  window.__auroZoomVista = true;
  var abrir = window.open;
  window.open = function(){
    var w = abrir.apply(window, arguments);
    try{ if(w && localStorage.getItem('auro_sin_zoom_vista') !== '1') vigilar(w); }catch(_e){}
    return w;
  };
  function vigilar(w){
    var n = 0, reloj = setInterval(function(){
      try{
        if(w.closed || ++n > 150){ clearInterval(reloj); return; }
        var et = w.document.getElementById('auroZoomValor');
        if(!et || typeof w.auroAjustarZoom !== 'function' || w.innerWidth < 300) return;
        if(et.textContent === '30%'){
          if(w.innerWidth <= 980) w.auroAjustarZoom();
          else w.auroCambiarZoom(70);   /* 30 + 70 = 100 % */
        }
        if(n > 40) clearInterval(reloj);
      }catch(_e){ clearInterval(reloj); }
    }, 200);
  }
})();
