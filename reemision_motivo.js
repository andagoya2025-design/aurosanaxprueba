/* ==========================================================================
 * AUROSANAX 1.14.6 · MOTIVO AL REEMITIR CERTIFICADO O RECOMENDACIÓN (14/12/2026)
 * --------------------------------------------------------------------------
 * Si se vuelve a guardar un CERTIFICADO o una RECOMENDACIÓN que se emitió
 * OTRO DÍA (sale con la fecha de hoy), se pide el motivo, igual que en la
 * receta. Sin motivo no se reemite (lo escrito sigue en pantalla).
 * - Mismo día, documento nuevo o «Nueva recomendación»: no pregunta nada.
 * - El motivo queda guardado DENTRO del documento (detalle_json → reemisiones:
 *   motivo, fecha anterior, fecha nueva, hora y usuario).
 * - 1.14.8: también viaja como motivo_auditoria → el Cloud 98 lo pone como
 *   «Motivo» en Configuración → Auditoría clínica (sin SCRIB nuevo).
 * - No cambia lo que se imprime ni la firma. No toca firma, motor, Aura ni voz.
 * - Si algo falla al revisar, el guardado sigue como antes (nunca bloquea por error).
 * Freno sin publicar: localStorage auro_sin_motivo_reemision = 1
 * Para deshacer: quitar la línea <script src="reemision_motivo.js"> de index.html.
 * ========================================================================== */
(function(){
  'use strict';
  if(window.__auroReemisionMotivo1146) return;
  window.__auroReemisionMotivo1146 = true;

  var fetchAnterior = window.fetch;
  if(typeof fetchAnterior !== 'function') return;

  var DESTINO = /^https:\/\/script\.google\.com\/macros\/s\//;
  var LIMITE_DIAS = 30;   /* 1.14.12: reposo largo (aviso, no bloquea) */
  function diasEntre(a, b){
    var x = String(a).split('-').map(Number), y = String(b).split('-').map(Number);
    return Math.round((Date.UTC(y[0],y[1]-1,y[2]) - Date.UTC(x[0],x[1]-1,x[2])) / 864e5);
  }
  var MOTIVOS_CERT = [
    'Certificado pedido después de la consulta',
    'Solicitud del paciente o de su empresa',
    'El paciente perdió el documento',
    'Reposo indicado según la evolución',
    'Corrección de datos',
    'Error de digitación',
    'Otro'
  ];
  var MOTIVOS = [
    'El paciente perdió el documento',
    'Corrección de datos',
    'Solicitud del paciente o de su empresa',
    'Error de digitación',
    'Otro'
  ];

  function txt(v){ return String(v === null || v === undefined ? '' : v).trim(); }
  function esc(v){ return txt(v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function parse(v){ if(v && typeof v === 'object') return v; try{ return JSON.parse(txt(v) || '{}') || {}; }catch(_e){ return {}; } }

  function diaEcuador(v){
    var s = txt(v);
    if(!s) return '';
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if(/^\d{4}-\d{2}-\d{2}T00:00(?::00(?:\.0+)?)?Z$/.test(s)) return s.slice(0,10);   /* 1.14.10: «AAAA-MM-DDT00:00:00Z» = fecha sin hora guardada por Google a medianoche de Greenwich → se toma el día tal cual (antes restaba 5 h y salía un día antes). */
    if(/^\d{4}-\d{2}-\d{2}T/.test(s) && /(Z|[+-]\d{2}:?\d{2})$/.test(s)){
      var d = new Date(s);
      if(!isNaN(d)){ try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(d); }catch(_e){} }
    }
    var m = s.match(/^(\d{4}-\d{2}-\d{2})/); if(m) return m[1];
    var m2 = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if(m2) return m2[3]+'-'+m2[2]+'-'+m2[1];
    return '';
  }
  function hoyEcuador(){
    try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
    catch(_e){ return new Date().toISOString().slice(0,10); }
  }
  function visual(dia){ var p = txt(dia).split('-'); return p.length === 3 ? p[2]+'/'+p[1]+'/'+p[0] : dia; }
  function ahoraEcuador(){
    try{
      var p = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date())
        .reduce(function(a,x){ a[x.type] = x.value; return a; }, {});
      return p.year+'-'+p.month+'-'+p.day+' '+(p.hour === '24' ? '00' : p.hour)+':'+p.minute;
    }catch(_e){ return new Date().toISOString().slice(0,16).replace('T',' '); }
  }
  function usuarioActual(){
    try{ var u = JSON.parse(sessionStorage.getItem('aurosanax_seguridad_usuario') || '{}') || {}; return txt(u.nombre_completo || u.usuario); }catch(_e){ return ''; }
  }

  /* ---------- documento ya guardado (lo que la pantalla tiene cargado) ---------- */
  function certificadoGuardado(id){
    try{
      var lista = (window.auroCertificados && window.auroCertificados.estado && window.auroCertificados.estado.certificados) || [];
      for(var i = 0; i < lista.length; i++){ if(txt(lista[i].id_certificado) === id) return lista[i]; }
    }catch(_e){}
    return null;
  }
  function recomendacionGuardada(id){
    try{
      var st = (window.auroRecomendaciones && window.auroRecomendaciones.estado) || {};
      if(st.registro && txt(st.registro.id_recomendacion) === id) return st.registro;
      var lista = st.registros || [];
      for(var i = 0; i < lista.length; i++){ if(lista[i] && txt(lista[i].id_recomendacion) === id) return lista[i]; }
    }catch(_e){}
    return null;
  }

  /* Devuelve {tipo, dia, original} si es una reemisión de otro día; si no, null. */
  function revisar(accion, datos){
    var hoy = hoyEcuador(), reg, det, dia;
    if(accion === 'editarCertificado' || accion === 'guardarCertificado'){
      /* 1.14.12: también certificados NUEVOS o corregidos el mismo día, si la consulta es de
         otro día, el reposo empieza antes de hoy o dura más de LIMITE_DIAS. No bloquea. */
      var razones = [], reemision = false;
      det = {};
      var idc = txt(datos.id_certificado);
      if(accion === 'editarCertificado' && idc){
        reg = certificadoGuardado(idc);
        if(reg){
          det = parse(reg.detalle_json);
          dia = diaEcuador(reg.fecha_emision || det.fecha_emision);
          if(dia && dia < hoy){ reemision = true; razones.push('Se emitió el ' + visual(dia) + ' y saldrá con la fecha de hoy.'); }
        }
      }
      var nuevo = parse(datos.detalle_json);
      /* 1.14.12: «Guardar como certificado nuevo» (reemplaza_a): se trata como reemisión si el anterior es de otro día. */
      var idReemp = txt(nuevo.reemplaza_a);
      if(accion === 'guardarCertificado' && idReemp){
        reg = certificadoGuardado(idReemp);
        if(reg){
          det = parse(reg.detalle_json);
          dia = diaEcuador(reg.fecha_emision || det.fecha_emision);
          if(dia && dia < hoy){ reemision = true; razones.push('El anterior se emitió el ' + visual(dia) + '. Se crea uno nuevo con la fecha de hoy y el anterior se conserva.'); }
        }
      }
      var diaAt = diaEcuador(datos.fecha_atencion || nuevo.fecha_atencion);
      if(diaAt && diaAt < hoy) razones.push('La consulta es del ' + visual(diaAt) + ' (hace ' + diasEntre(diaAt, hoy) + ' días).');
      var dias = Number(datos.dias_reposo != null ? datos.dias_reposo : nuevo.dias_reposo) || 0;
      var desde = diaEcuador(datos.reposo_desde || nuevo.reposo_desde);
      if(dias > 0 && desde && desde < hoy) razones.push('El reposo empieza el ' + visual(desde) + ', antes de hoy (reposo pasado).');
      if(dias > LIMITE_DIAS) razones.push('Reposo largo: ' + dias + ' días.');
      /* Decisión del dueño (15/12 12:00): solo en consultas de DÍAS ANTERIORES (o reemisión de otro día).
         En la consulta de hoy no se pregunta nada. */
      if(!reemision && !(diaAt && diaAt < hoy)) return null;
      if(!razones.length) return null;
      return {tipo:'certificado', art:'el', este:'Este', dia:reemision ? dia : '', det:det, razones:razones, reemision:reemision, certificado:true};
    }
    if(accion === 'guardarRecomendacion' || accion === 'editarRecomendacion'){
      var idr = txt(datos.id_recomendacion);
      if(!idr || txt(datos.forzar_nueva_recomendacion).toUpperCase() === 'SI') return null;
      reg = recomendacionGuardada(idr);
      if(!reg) return null;
      det = parse(reg.detalle_json);
      dia = diaEcuador(det.fecha_emision || reg.actualizado_en || reg.creado_en);
      return dia && dia < hoy ? {tipo:'recomendación', art:'la', este:'Esta', dia:dia, det:det} : null;
    }
    return null;
  }

  /* ---------- ventana del motivo (abajo, sin oscurecer toda la pantalla) ---------- */
  function pedirMotivo(info){
    var tipo = info.tipo, dia = info.dia;
    return new Promise(function(resolve){
      var previo = document.getElementById('auro1146Motivo');
      if(previo) previo.remove();
      var o = document.createElement('div');
      o.id = 'auro1146Motivo';
      o.setAttribute('role','dialog');
      o.setAttribute('aria-modal','true');
      o.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;justify-content:center;padding:12px;pointer-events:none';
      var lista = info.certificado ? MOTIVOS_CERT : MOTIVOS;
      var titulo = info.razones ? (info.reemision ? '⚠ Revise antes de volver a emitir este certificado' : '⚠ Revise antes de guardar este certificado')
                                : '⚠ ' + info.este + ' ' + tipo + ' es del ' + visual(dia);
      var detalle = info.razones ? '<ul style="margin:6px 0 0;padding-left:18px;font-size:12.8px;color:#5b4630">' + info.razones.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><div style="font-size:13px;color:#5b4630;margin-top:6px;font-weight:700">¿Por qué?</div>'
                                 : '<div style="font-size:13px;color:#5b4630;margin-top:3px">Se volverá a emitir con la fecha de hoy. ¿Por qué?</div>';
      var opciones = lista.map(function(m){ return '<option value="'+esc(m)+'">'+esc(m)+'</option>'; }).join('');
      o.innerHTML =
        '<div style="pointer-events:auto;width:min(520px,100%);background:#fff;border:1px solid #f3c58a;border-radius:18px;box-shadow:0 18px 50px rgba(15,23,42,.22);font-family:inherit;color:#172033;overflow:hidden">' +
          '<div style="padding:14px 18px 10px;background:#fff8ef;border-bottom:1px solid #f6e2c6">' +
            '<div style="font-size:15px;font-weight:800;color:#8a4b00">'+esc(titulo)+'</div>' + detalle +
          '</div>' +
          '<div style="padding:12px 18px 6px">' +
            '<select data-m="sel" style="width:100%;height:42px;border:1px solid #d0d5dd;border-radius:11px;padding:0 10px;font:inherit;font-size:14px;background:#fff">' +
              '<option value="">Elija el motivo…</option>' + opciones +
            '</select>' +
            '<input data-m="otro" type="text" maxlength="200" placeholder="Escriba el motivo" style="display:none;width:100%;box-sizing:border-box;margin-top:8px;height:40px;border:1px solid #d0d5dd;border-radius:11px;padding:0 10px;font:inherit;font-size:14px">' +
            '<div data-m="err" style="display:none;margin-top:6px;font-size:12px;color:#b42318;font-weight:650">Elija el motivo para continuar.</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;padding:8px 18px 14px">' +
            '<button type="button" data-r="no" style="border:1px solid #d0d5dd;border-radius:11px;padding:9px 14px;font-weight:700;font-size:14px;background:#fff;color:#344054;cursor:pointer">Cancelar</button>' +
            '<button type="button" data-r="si" style="border:0;border-radius:11px;padding:9px 16px;font-weight:750;font-size:14px;background:#8b1e5a;color:#fff;cursor:pointer">'+(info.razones && !info.reemision ? 'Guardar' : 'Reemitir')+'</button>' +
          '</div>' +
          '<div style="padding:0 18px 12px;font-size:11.5px;color:#667085">'+(info.razones && !info.reemision ? 'El motivo queda guardado dentro del certificado.' : 'El motivo queda guardado con el documento y en la auditoría.')+'</div>' +
        '</div>';
      var sel = o.querySelector('[data-m="sel"]'), otro = o.querySelector('[data-m="otro"]'), err = o.querySelector('[data-m="err"]');
      sel.addEventListener('change', function(){ otro.style.display = sel.value === 'Otro' ? 'block' : 'none'; err.style.display = 'none'; if(sel.value === 'Otro') try{ otro.focus(); }catch(_e){} });
      function cerrar(r){ try{ o.remove(); }catch(_e){} resolve(r); }
      o.addEventListener('click', function(e){
        var b = e.target && e.target.closest ? e.target.closest('[data-r]') : null;
        if(!b) return;
        if(b.getAttribute('data-r') === 'no') return cerrar(null);
        var m = sel.value;
        if(m === 'Otro'){ var t = txt(otro.value); if(t.length < 3){ err.textContent = 'Escriba el motivo (mínimo 3 letras).'; err.style.display = 'block'; return; } m = 'Otro: ' + t; }
        if(!m){ err.textContent = 'Elija el motivo para continuar.'; err.style.display = 'block'; return; }
        cerrar(m);
      });
      document.body.appendChild(o);
      try{ sel.focus(); }catch(_e){}
    });
  }

  function respuestaCancelada(info){
    var cuerpo = JSON.stringify({ success:false, cancelado_por_usuario:true, message:(info.razones && !info.reemision ? 'No se guardó el certificado' : 'No se volvió a emitir ' + info.art + ' ' + info.tipo) + ': falta el motivo. Lo escrito sigue en pantalla.' });
    try{ return new Response(cuerpo, {status:200, headers:{'Content-Type':'application/json'}}); }
    catch(_e){ return {ok:true, status:200, json:function(){ return Promise.resolve(JSON.parse(cuerpo)); }, text:function(){ return Promise.resolve(cuerpo); }}; }
  }

  function conMotivo(cuerpo, datos, info, motivo){
    var hoy = hoyEcuador();
    var nuevoDet = parse(datos.detalle_json);
    if(info.certificado){
      /* 1.14.12: motivo y razones dentro del certificado (y en Auditoría si es reemisión). */
      var avisos = Array.isArray(info.det && info.det.avisos_emision) ? info.det.avisos_emision.slice(-20) : [];
      avisos.push({ motivo:motivo, razones:info.razones, en:ahoraEcuador(), usuario:usuarioActual() });
      nuevoDet.avisos_emision = avisos;
      if(info.reemision){
        var prev = Array.isArray(info.det && info.det.reemisiones) ? info.det.reemisiones.slice(-20) : [];
        prev.push({ motivo:motivo, emitido_antes:info.dia, emitido_ahora:hoy, en:ahoraEcuador(), usuario:usuarioActual() });
        nuevoDet.reemisiones = prev;
      }
      datos.detalle_json = JSON.stringify(nuevoDet);
      datos.motivo_auditoria = (info.reemision ? 'Reemisión: ' : 'Certificado: ') + motivo;
      cuerpo.data = datos;
      return JSON.stringify(cuerpo);
    }
    var previas = Array.isArray(info.det && info.det.reemisiones) ? info.det.reemisiones.slice(-20) : [];
    previas.push({ motivo:motivo, emitido_antes:info.dia, emitido_ahora:hoy, en:ahoraEcuador(), usuario:usuarioActual() });
    nuevoDet.reemisiones = previas;
    datos.detalle_json = JSON.stringify(nuevoDet);
    /* 1.14.8: el Cloud 98 ya anota la reemisión en Auditoría clínica y usa este campo
       como motivo (auroControlClinicoMotivo_). No se guarda en la hoja del documento. */
    datos.motivo_auditoria = 'Reemisión: ' + motivo;
    cuerpo.data = datos;
    return JSON.stringify(cuerpo);
  }

  window.fetch = function(input, init){
    var r = null, cuerpo = null, datos = null;
    try{
      var freno = false; try{ freno = localStorage.getItem('auro_sin_motivo_reemision') === '1'; }catch(_f){}
      var url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
      var metodo = String((init && init.method) || 'GET').toUpperCase();
      if(!freno && url && DESTINO.test(url) && metodo === 'POST' && init && typeof init.body === 'string' && init.body.charAt(0) === '{'){
        cuerpo = JSON.parse(init.body);
        var accion = txt(cuerpo && (cuerpo.accion || cuerpo.action));
        datos = (cuerpo && cuerpo.data && typeof cuerpo.data === 'object') ? cuerpo.data : null;
        if(datos) r = revisar(accion, datos);
      }
    }catch(_e){ r = null; }

    if(!r) return fetchAnterior.apply(this, arguments);

    var self = this;
    return pedirMotivo(r).then(function(motivo){
      if(!motivo) return respuestaCancelada(r);
      var nuevoInit = Object.assign({}, init);
      try{ nuevoInit.body = conMotivo(cuerpo, Object.assign({}, datos), r, motivo); }catch(_e){ nuevoInit = init; }
      return fetchAnterior.call(self, input, nuevoInit);
    });
  };
})();
