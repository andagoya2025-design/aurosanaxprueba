/* AUROSANAX · Al cerrar «Nuevo paciente», la cita de Agenda no queda pegada al siguiente.
   Freno: localStorage auro_sin_agenda_cita_limpia = '1'. Para deshacer: quitar la línea del script. */
(function(w){
  'use strict';
  function instalar(){
    var base = w.closePatientModal;
    if(typeof base !== 'function' || base.__auroCitaLimpia) return;
    var nueva = function(){
      var r = base.apply(this, arguments);
      try{
        if(localStorage.getItem('auro_sin_agenda_cita_limpia') !== '1'){
          w.auroPacienteDesdeAgendaContexto = null;
          sessionStorage.removeItem('auro_paciente_desde_agenda');
        }
      }catch(_e){}
      return r;
    };
    nueva.__auroCitaLimpia = true;
    w.closePatientModal = nueva;
  }
  instalar();
  w.addEventListener('load', instalar);
})(window);
