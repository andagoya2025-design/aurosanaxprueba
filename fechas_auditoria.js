/* ==========================================================================
 * AUROSANAX 1.14.4 · FECHAS Y AUDITORÍA · BLOQUE AGREGADO (14/12/2026)
 * --------------------------------------------------------------------------
 * 1) Fechas de emisión automáticas: «Fecha de emisión» de Receta y Certificado
 *    quedan de solo lectura (se ponen solas). «Reposo desde» lo decide el médico
 *    (desde el día de la consulta o después; reglas en certificado.js).
 * 2) Aviso al GUARDAR en una consulta ABIERTA de OTRO día (solo módulos
 *    clínicos por atención). Se pregunta UNA vez por consulta:
 *      · «Seguir en esta consulta» → se guarda normal y, desde ahí, cada
 *        guardado lleva la marca auro_fuera_dia (el Cloud lo anota en la
 *        Auditoría clínica; un Cloud anterior la ignora).
 *      · «Finalizarla e iniciar la de hoy» → NO se guarda (lo escrito sigue en
 *        pantalla), se abre el «Finalizar» de siempre.
 * No toca firma, motor, Aura ni voz. No cambia datos guardados.
 * Si algo falla, el guardado sigue como antes (nunca bloquea).
 * Freno sin publicar: localStorage auro_sin_aviso_dia = 1
 * Para deshacer: quitar la línea <script src="fechas_auditoria.js"> de index.html.
 * ========================================================================== */
(function(){
  'use strict';
  if(window.__auroFechasAuditoria1144) return;
  window.__auroFechasAuditoria1144 = true;

  var DESTINO = /^https:\/\/script\.google\.com\/macros\/s\//;
  var ACCIONES = /^(guardar|editar)(Receta|PlanClinico|Diagnosticos|Certificado|Recomendacion|OrdenMedica|Mastologia|Pediatria|Obstetricia|Estetica|ExamenFisico|DetalleExamenFisico|AnamnesisAtencion)$/;
  var ABIERTA = /^(abierta|en curso|iniciada|en proceso)$/;
  var decididas = {};   /* id_atencion → 'seguir' (solo esta sesión de la página) */
  var pendiente = {};   /* id_atencion → promesa de la ventana ya abierta */

  function txt(v){ return String(v === null || v === undefined ? '' : v).trim(); }

  function diaEcuador(v){
    var s = txt(v);
    if(!s) return '';
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if(/^\d{4}-\d{2}-\d{2}T00:00(?::00(?:\.0+)?)?Z$/.test(s)) return s.slice(0,10);   /* 1.14.10: «AAAA-MM-DDT00:00:00Z» = fecha sin hora guardada por Google a medianoche de Greenwich → se toma el día tal cual (antes restaba 5 h y salía un día antes). */
    if(/^\d{4}-\d{2}-\d{2}T/.test(s) && /(Z|[+-]\d{2}:?\d{2})$/.test(s)){
      var d = new Date(s);
      if(!isNaN(d)){
        try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(d); }catch(_e){}
      }
    }
    var m = s.match(/^(\d{4}-\d{2}-\d{2})/); if(m) return m[1];
    var m2 = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if(m2) return m2[3]+'-'+m2[2]+'-'+m2[1];
    return '';
  }
  function hoyEcuador(){
    try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
    catch(_e){ return new Date().toISOString().slice(0,10); }
  }
  function visual(dia){ var p = txt(dia).split('-'); return p.length === 3 ? p[2]+'/'+p[1] : dia; }
  function esc(v){ return txt(v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  /* ---------- 1) campos de fecha automáticos ---------- */
  var CAMPOS = [
    ['recFecha','Fecha de emisión automática: se pone sola el día en que se guarda o firma.'],
    ['acFecha','Fecha de emisión automática: se pone sola el día en que se guarda o firma.']
  ];
  function fijarCampos(){
    for(var i = 0; i < CAMPOS.length; i++){
      var el = document.getElementById(CAMPOS[i][0]);
      if(el && el.dataset.auro1144 !== '1'){
        el.dataset.auro1144 = '1';
        el.readOnly = true;
        el.title = CAMPOS[i][1];
        el.style.background = '#f8fafc';
        el.style.cursor = 'default';
      }
    }
  }
  var marcoPendiente = false;
  function programarFijar(){
    if(marcoPendiente) return;
    marcoPendiente = true;
    (window.requestAnimationFrame || setTimeout)(function(){ marcoPendiente = false; try{ fijarCampos(); }catch(_e){} });
  }
  function iniciarCampos(){
    fijarCampos();
    try{ new MutationObserver(programarFijar).observe(document.body, {childList:true, subtree:true}); }catch(_e){}
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarCampos, {once:true});
  else iniciarCampos();

  /* ---------- 2) aviso de consulta abierta de otro día ---------- */
  function buscarAtencion(id){
    try{
      var a = typeof window.getAtencionActiva === 'function' ? window.getAtencionActiva() : null;
      if(a && txt(a.id_atencion) === id) return a;
    }catch(_e){}
    try{
      var lista = JSON.parse(localStorage.getItem('aurosanax_atenciones_local_v1') || '[]') || [];
      for(var i = 0; i < lista.length; i++){ if(lista[i] && txt(lista[i].id_atencion) === id) return lista[i]; }
    }catch(_e2){}
    return null;
  }

  function ventana(dia, numero){
    return new Promise(function(resolve){
      var previo = document.getElementById('auro1144Aviso');
      if(previo) previo.remove();
      var o = document.createElement('div');
      o.id = 'auro1144Aviso';
      o.setAttribute('role','dialog');
      o.setAttribute('aria-modal','true');
      o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.45);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)';
      o.innerHTML =
        '<div style="width:min(460px,100%);background:#fff;border-radius:22px;box-shadow:0 26px 70px rgba(15,23,42,.25);font-family:inherit;color:#172033;overflow:hidden">' +
          '<div style="padding:20px 22px 14px;background:linear-gradient(135deg,#fff 0%,#fff7fb 100%);border-bottom:1px solid #f0e6ec">' +
            '<div style="font-size:17px;font-weight:800;margin-bottom:6px">Consulta abierta de otro día</div>' +
            '<div style="font-size:14px;line-height:1.5;color:#475467">Esta consulta' + (numero ? ' (#'+esc(numero)+')' : '') +
            ' es del <b>' + esc(visual(dia)) + '</b> y sigue abierta. ¿Seguir en ella o finalizarla e iniciar la de hoy?</div>' +
          '</div>' +
          '<div style="padding:16px 22px 20px;display:flex;flex-direction:column;gap:10px">' +
            '<button type="button" data-r="seguir" style="border:0;border-radius:13px;padding:12px;font-weight:750;font-size:14px;background:#8b1e5a;color:#fff;cursor:pointer">Seguir en esta consulta</button>' +
            '<button type="button" data-r="finalizar" style="border:1px solid #d0d5dd;border-radius:13px;padding:12px;font-weight:700;font-size:14px;background:#fff;color:#344054;cursor:pointer">Finalizarla e iniciar la de hoy</button>' +
            '<div style="font-size:12px;color:#667085;line-height:1.4">Si sigue, este cambio queda anotado en la auditoría. Si la finaliza, lo escrito sigue en pantalla: inicie la consulta de hoy y guarde ahí.</div>' +
          '</div>' +
        '</div>';
      function cerrar(r){ try{ o.remove(); }catch(_e){} resolve(r); }
      o.addEventListener('click', function(e){
        var b = e.target && e.target.closest ? e.target.closest('[data-r]') : null;
        if(b) cerrar(b.getAttribute('data-r'));
      });
      document.body.appendChild(o);
      try{ o.querySelector('[data-r="seguir"]').focus(); }catch(_e){}
    });
  }

  function respuestaCancelada(dia){
    var cuerpo = JSON.stringify({
      success:false, cancelado_por_usuario:true,
      message:'No se guardó: la consulta del ' + visual(dia) + ' sigue abierta. Finalícela, inicie la consulta de hoy y guarde ahí.'
    });
    try{ return new Response(cuerpo, {status:200, headers:{'Content-Type':'application/json'}}); }
    catch(_e){ return {ok:true, status:200, json:function(){ return Promise.resolve(JSON.parse(cuerpo)); }, text:function(){ return Promise.resolve(cuerpo); }}; }
  }

  function conMarca(url, id, dia){
    if(/[?&]auro_fuera_dia=/.test(url)) return url;
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'auro_fuera_dia=' + encodeURIComponent(id + '|' + dia);
  }

  var fetchAnterior = window.fetch;
  if(typeof fetchAnterior !== 'function') return;

  window.fetch = function(input, init){
    var revisar = null;
    try{
      var freno = false; try{ freno = localStorage.getItem('auro_sin_aviso_dia') === '1'; }catch(_f){}
      var url = typeof input === 'string' ? input : (input && typeof input.href === 'string' ? input.href : '');
      var metodo = String((init && init.method) || 'GET').toUpperCase();
      if(!freno && url && DESTINO.test(url) && metodo === 'POST' && init && typeof init.body === 'string' && init.body.charAt(0) === '{'){
        var cuerpo = JSON.parse(init.body);
        var accion = txt(cuerpo && (cuerpo.accion || cuerpo.action));
        var datos = (cuerpo && cuerpo.data && typeof cuerpo.data === 'object') ? cuerpo.data : (cuerpo || {});
        var id = txt(datos.id_atencion);
        if(ACCIONES.test(accion) && id){
          var a = buscarAtencion(id);
          var estado = txt(a && (a.estado_atencion || a.estado)).toLowerCase();
          var dia = diaEcuador(a && (a.fecha_atencion || a.fecha_consulta));
          var hoy = hoyEcuador();
          if(a && ABIERTA.test(estado) && dia && dia < hoy){
            revisar = {url:url, id:id, dia:dia, numero:txt(a.numero_consulta)};
          }
        }
      }
    }catch(_e){ revisar = null; }

    if(!revisar) return fetchAnterior.call(window, input, init);

    var r = revisar;
    if(decididas[r.id] === 'seguir'){
      return fetchAnterior.call(window, conMarca(r.url, r.id, r.dia), init);
    }
    if(!pendiente[r.id]){
      pendiente[r.id] = ventana(r.dia, r.numero).then(function(res){
        if(res === 'seguir') decididas[r.id] = 'seguir';
        setTimeout(function(){ delete pendiente[r.id]; }, 0);
        if(res === 'finalizar'){
          setTimeout(function(){
            try{ if(typeof window.finalizarAtencionActual === 'function') window.finalizarAtencionActual(); }catch(_e){}
          }, 50);
        }
        return res;
      }, function(){ delete pendiente[r.id]; return 'seguir'; });
    }
    return pendiente[r.id].then(function(res){
      if(res === 'seguir') return fetchAnterior.call(window, conMarca(r.url, r.id, r.dia), init);
      return respuestaCancelada(r.dia);
    });
  };
})();
