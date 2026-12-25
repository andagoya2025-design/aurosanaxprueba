/* AUROSANAX FASE 15 (borrador) · Citas y horarios: el texto que llega de fuera no puede ejecutarse.
   Solo cambia un texto que parezca código; lo normal (incluido «presión <120») pasa igual.
   Fase 16: también una cita que ya trae id_atencion, y en las fichas SOLO nombres y contacto.
   No toca historias ni atenciones ni datos clínicos. Freno: localStorage.auro_sin_citas_limpias='1' */
(function(){
  'use strict';
  try{ if(localStorage.getItem('auro_sin_citas_limpias')==='1') return; }catch(e){}
  if(window.__auroCitasLimpiasF15 || !window.Response) return;
  window.__auroCitasLimpiasF15 = true;
  var RARO = /<[a-z!\/?]|["'`][^<>]*\bon[a-z]+\s*=/i;
  var CAMBIO = {'<':'‹','>':'›','"':'”',"'":'’','`':'‘'};
  function limpio(v){ return typeof v==='string' && RARO.test(v) ? v.replace(/[<>"'`]/g,function(c){return CAMBIO[c];}) : v; }
  var CONTACTO = ['nombres','apellidos','nombre','nombre_completo','nombre_paciente','numero_documento','cedula','documento','telefono','whatsapp','celular','email','correo','direccion'];
  function revisar(o,nivel){
    if(!o || typeof o!=='object' || nivel>5) return;
    var deAgenda = !Array.isArray(o) && (o.id_cita || o.id_disponibilidad) && (!o.id_atencion || o.estado_cita!==undefined || o.fecha_cita!==undefined);
    if(!Array.isArray(o) && !deAgenda && o.id_paciente && !o.id_atencion && !o.id_historia && (o.nombres!==undefined || o.apellidos!==undefined))
      CONTACTO.forEach(function(k){ if(o[k]) o[k]=limpio(o[k]); });
    Object.keys(o).forEach(function(k){
      var v=o[k];
      if(v && typeof v==='object') revisar(v,nivel+1);
      else if(deAgenda) o[k]=limpio(v);
    });
  }
  var original = Response.prototype.json;
  Response.prototype.json = function(){
    return original.apply(this,arguments).then(function(d){ try{ revisar(d,0); }catch(e){} return d; });
  };
})();
