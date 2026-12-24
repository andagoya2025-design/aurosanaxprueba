/***********************************************************************
 AUROSANAX ERP DEMO
 Archivo: recomendaciones.js
 Módulo: Recomendaciones clínicas por atención
 Versión: 1.3.2
 Fecha: 2026-08-12
 -----------------------------------------------------------------------
 ARQUITECTURA
 - Módulo funcional independiente.
 - Una sola fila por id_atencion en la hoja recomendaciones.
 - detalle_json compacto para contenido variable.
 - Contexto clínico derivado desde la atención real.
 - Diagnósticos solo se leen; NO se duplican ni se modifican.
 - Consulta histórica: solo lectura.
 - Atención activa: editable.
 - Responsive: escritorio, tablet, iPhone y Android.
 - No modifica Plan, Recetas, Diagnóstico, Examen Físico ni Historia.
************************************************************************/

(function(){
  'use strict';

  if(window.auroRecomendaciones && window.auroRecomendaciones.version){
    console.warn('AUROSANAX RECOMENDACIONES: módulo ya cargado.');
    return;
  }

  const MODULO = 'AUROSANAX RECOMENDACIONES';
  const VERSION = '1.3.6-MULTIPLES-ANTIRREGRESIVA-SOBRE-1.3.5';
  const JSON_VERSION = 'AUROSANAX_RECOMENDACIONES_JSON_V1';

  const state = {
    idAtencion: '',
    idRecomendacion: '',
    contexto: null,
    diagnosticos: [],
    configuracionImpresion: null,
    medicosImpresion: [],
    registro: null,
    registros: [],
    modoNuevo: false,
    cargando: false,
    guardando: false,
    inicializado: false,
    tokenCarga: 0,
    // Estados confirmados por el servidor, asociados al ID exacto del documento.
    firmasPorDocumento: Object.create(null),
    firma:{
      estado:'SIN_FIRMA',
      id_solicitud:'',
      documento:null,
      error:'',
      token:0
    }
  };

  const ALERTAS = [
    ['fiebre','Fiebre que no cede'],
    ['dolor','Dolor intenso o que no cede'],
    ['sangrado','Sangrado anormal o abundante'],
    ['dificultad_respiratoria','Dificultad respiratoria'],
    ['vomito','Vómitos persistentes'],
    ['diarrea','Diarrea persistente'],
    ['mareo_desmayo','Mareo intenso o desmayo'],
    ['deterioro_general','Deterioro del estado general']
  ];

  const INFECCION = [
    ['fiebre_infeccion','Fiebre o escalofríos'],
    ['dolor_local','Dolor local en aumento'],
    ['enrojecimiento','Enrojecimiento progresivo'],
    ['inflamacion','Inflamación importante'],
    ['secrecion','Secreción anormal o purulenta'],
    ['mal_olor','Mal olor'],
    ['calor_local','Aumento de calor local']
  ];

  function txt(v){ return String(v === null || v === undefined ? '' : v).trim(); }

  function norm(v){
    return txt(v)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g,'')
      .toLowerCase()
      .replace(/\s+/g,' ')
      .trim();
  }

  function esc(v){
    return String(v || '')
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;')
      .replace(/'/g,'&#039;');
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return txt(API_URL);
    }catch(e){}
    return txt(window.API_URL || document.getElementById('appsScriptUrl')?.value);
  }

  async function apiGet(accion, params){
    const base = apiUrl();
    if(!base) throw new Error('API_URL no está definida.');

    const q = new URLSearchParams({accion:accion, _:String(Date.now())});
    Object.keys(params || {}).forEach(k=>{
      const v = params[k];
      if(v !== undefined && v !== null && txt(v)) q.append(k, v);
    });

    const r = await fetch(base + '?' + q.toString(), {
      method:'GET',
      cache:'no-store'
    });

    if(!r.ok) throw new Error('Error HTTP ' + r.status + ' en ' + accion);
    return await r.json();
  }

  async function apiPost(accion, data){
    const base = apiUrl();
    if(!base) throw new Error('API_URL no está definida.');

    const r = await fetch(base, {
      method:'POST',
      body:JSON.stringify({
        accion:accion,
        data:data || {}
      })
    });

    if(!r.ok) throw new Error('Error HTTP ' + r.status + ' en ' + accion);
    return await r.json();
  }

  function atencionActiva(){
    try{
      if(typeof window.getAtencionActiva === 'function'){
        const a = window.getAtencionActiva();
        if(a && txt(a.id_atencion)) return a;
      }
    }catch(e){}

    try{
      if(typeof window.obtenerContextoAtencionActual === 'function'){
        const c = window.obtenerContextoAtencionActual();
        if(c && txt(c.id_atencion)) return c;
      }
    }catch(e){}

    return window.atencionesState?.atencionActual ||
           window.currentAttention ||
           window.atencionActual ||
           null;
  }

  function idAtencionActiva(){
    try{
      if(typeof window.getIdAtencionActiva === 'function'){
        const id = txt(window.getIdAtencionActiva());
        if(id) return id;
      }
    }catch(e){}

    const a = atencionActiva();
    return txt(
      a?.id_atencion ||
      window.planState?.atencionActual ||
      window.examenFisicoState?.atencionActual ||
      window.auroDiagnosticosState?.atencionActual
    );
  }

  function atencionesLocales(){
    try{
      const raw = localStorage.getItem('aurosanax_atenciones_local_v1');
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    }catch(e){
      return [];
    }
  }

  function tiempoAtencion(a){
    const raw = txt(
      a?.fecha_atencion || a?.fecha_consulta || a?.fecha ||
      a?.creado_en || a?.fecha_creacion || a?.actualizado_en
    );
    const n = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(n) ? n : 0;
  }

  function contextoAtencion(){
    const actual = atencionActiva() || {};
    const id = txt(actual.id_atencion || idAtencionActiva());
    if(!id) return {id:'', atencion:{}, editable:false, historica:false, cerrada:false};

    /*
      AUROSANAX FIX QUIRÚRGICO 2026-08-12:
      La autoridad clínica es la atención seleccionada/activa del ERP.
      localStorage se usa únicamente como respaldo descriptivo y NUNCA
      para decidir que una atención abierta es histórica solo porque
      otra fila local tenga fecha o número de consulta superior.
      Este criterio replica el patrón estable del Plan: una atención
      seleccionada es editable mientras no esté explícitamente cerrada.
    */
    const local = atencionesLocales();
    const localRegistro = local.find(a=>txt(a?.id_atencion) === id) || {};
    const registro = Object.assign({}, localRegistro, actual);

    const idPaciente = txt(registro.id_paciente || actual.id_paciente);
    const estado = norm(
      actual.estado_atencion ||
      actual.estado ||
      actual.estado_consulta ||
      registro.estado_atencion ||
      registro.estado ||
      registro.estado_consulta
    );

    /*
      AUROSANAX RECOMENDACIONES 2026-08-12:
      El cierre clínico de la atención NO equivale al cierre documental
      de Recomendaciones. Una atención finalizada/cerrada/completada
      puede todavía requerir emisión o corrección de recomendaciones.

      Solo se bloquean estados que invalidan la atención como documento
      clínico operativo: anulada, cancelada o archivada.
    */
    const finalizada = /(cerrad|finaliz|complet)/.test(estado);
    const bloqueada = /(anulad|cancelad|archivad)/.test(estado);
    const editable = !!id && !bloqueada;

    return {
      id:id,
      atencion:registro,
      idPaciente:idPaciente,
      numeroConsulta:txt(
        actual.numero_consulta ||
        actual.numero_atencion ||
        registro.numero_consulta ||
        registro.numero_atencion
      ),
      estadoAtencion:estado,
      finalizada:finalizada,
      bloqueada:bloqueada,
      editable:editable,
      historica:!!id && bloqueada
    };
  }

  function primerTexto(){
    for(let i=0;i<arguments.length;i++){
      const v=txt(arguments[i]);
      if(v) return v;
    }
    return '';
  }

  function valorCampo(){
    for(let i=0;i<arguments.length;i++){
      const el=document.getElementById(arguments[i]);
      if(!el) continue;

      if(el.tagName === 'SELECT'){
        const opcion=el.options?.[el.selectedIndex];
        const t=txt(opcion?.textContent);
        if(t && !/^seleccione/i.test(t)) return t;
      }

      const v=txt(el.value || el.textContent);
      if(v) return v;
    }
    return '';
  }

  function nombreMedicoDesdeContexto(atencion){
    const a=atencion || {};
    const activa=atencionActiva() || {};

    return primerTexto(
      a.nombre_medico,
      a.medico_nombre,
      a.nombre_profesional,
      a.profesional_nombre,
      a.doctor_nombre,
      activa.nombre_medico,
      activa.medico_nombre,
      activa.nombre_profesional,
      activa.profesional_nombre,
      activa.doctor_nombre,
      window.currentAttention?.nombre_medico,
      window.currentAttention?.medico_nombre,
      window.atencionActual?.nombre_medico,
      window.atencionActual?.medico_nombre,
      valorCampo('hcProfesional','hcMedico','atencionProfesional','atencionMedico'),
      document.querySelector('.doctor-pill strong')?.textContent,
      document.querySelector('.doctor-pill b')?.textContent
    );
  }

  function nombrePacienteDesdeContexto(atencion){
    const a=atencion || {};
    const activa=atencionActiva() || {};

    return primerTexto(
      a.nombre_paciente,
      a.paciente_nombre,
      activa.nombre_paciente,
      activa.paciente_nombre,
      window.currentAttention?.nombre_paciente,
      window.atencionActual?.nombre_paciente,
      valorCampo('hcPacienteNombre','hcNombrePaciente')
    );
  }

  async function enriquecerContextoDesdeServidor(ctx){
    if(!ctx || !ctx.id) return ctx;

    const a=ctx.atencion || {};
    const faltaMedico=!nombreMedicoDesdeContexto(a);
    const faltaPaciente=!nombrePacienteDesdeContexto(a);
    const faltaNumero=!txt(ctx.numeroConsulta);

    if(!faltaMedico && !faltaPaciente && !faltaNumero) return ctx;

    try{
      const data=await apiGet('listarAtenciones');
      const lista=Array.isArray(data)
        ? data
        : (Array.isArray(data?.registros) ? data.registros : []);

      const encontrada=lista.find(item=>txt(item?.id_atencion)===txt(ctx.id));
      if(!encontrada) return ctx;

      ctx.atencion=Object.assign({}, a, encontrada);
      ctx.numeroConsulta=primerTexto(
        encontrada.numero_consulta,
        encontrada.numero_atencion,
        ctx.numeroConsulta
      );
      return ctx;
    }catch(error){
      console.warn(MODULO+': no se pudo enriquecer el contexto descriptivo.',error);
      return ctx;
    }
  }

  function parseDetalle(valor){
    if(valor && typeof valor === 'object') return valor;
    const raw = txt(valor);
    if(!raw) return {};
    try{
      const d = JSON.parse(raw);
      return d && typeof d === 'object' ? d : {};
    }catch(e){
      return {};
    }
  }

  function fechaVisual(valor){
    const raw = txt(valor);
    if(!raw) return '—';
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if(m){
      return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ' · '+m[4]+':'+m[5] : ''}`;
    }
    const d = new Date(raw);
    if(!Number.isNaN(d.getTime())){
      return d.toLocaleString('es-EC',{
        day:'2-digit',month:'2-digit',year:'numeric',
        hour:'2-digit',minute:'2-digit',hour12:false
      });
    }
    return raw;
  }

  /*
    AUROSANAX RECOMENDACIONES V1.1.4 — PRESENTACIÓN VISUAL
    -------------------------------------------------------
    - El decimal CIE-10 se aplica SOLO al mostrar el código.
    - Fecha atención compone fecha_atencion + hora_atencion.
    - No modifica persistencia, payloads, endpoints ni otros módulos.
  */
  function cie10Visual(valor){
    const raw=txt(valor);
    if(!raw) return '';

    const limpio=raw.toUpperCase().replace(/\s+/g,'');
    if(/^([A-Z]\d{2})\.([0-9A-Z]{1,4})$/.test(limpio)) return limpio;
    if(/^([A-Z]\d{2})$/.test(limpio)) return limpio;

    const m=limpio.match(/^([A-Z]\d{2})([0-9A-Z]{1,4})$/);
    return m ? `${m[1]}.${m[2]}` : raw;
  }

  function fechaAtencionVisual(fecha, hora){
    const rawFecha=txt(fecha);
    if(!rawFecha) return '—';

    const mFecha=rawFecha.match(/^(\d{4})-(\d{2})-(\d{2})/);
    let fechaBase='';

    if(mFecha){
      fechaBase=`${mFecha[3]}/${mFecha[2]}/${mFecha[1]}`;
    }else{
      const d=new Date(rawFecha);
      if(!Number.isNaN(d.getTime())){
        fechaBase=d.toLocaleDateString('es-EC',{
          day:'2-digit',month:'2-digit',year:'numeric'
        });
      }else{
        fechaBase=rawFecha;
      }
    }

    const rawHora=txt(hora);
    if(!rawHora) return fechaBase;

    const mHora=rawHora.match(/(?:^|[ T])(\d{1,2}):(\d{2})(?::\d{2})?$/) ||
                rawHora.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);

    if(!mHora) return fechaBase;

    const hh=String(mHora[1]).padStart(2,'0');
    const mm=mHora[2];
    return `${fechaBase} · ${hh}:${mm}`;
  }

  // Avisos premium solo dentro de Recomendaciones de una atención activa.
  // La carga automática, cambio de atención y navegación nunca generan toast.
  let auroRecToastTimer=null;
  function recSeccionVisible(){
    const mount=document.getElementById('auroRecomendacionesMount');
    if(!mount || !mount.isConnected || !idAtencionActiva()) return false;
    if(!mount.getClientRects().length) return false;
    for(let n=mount;n && n!==document.body;n=n.parentElement){
      if(n.hidden || n.getAttribute('aria-hidden')==='true' || n.inert) return false;
      const s=window.getComputedStyle(n);
      if(s.display==='none' || s.visibility==='hidden') return false;
    }
    return true;
  }
  function recMensajeAutomatico(texto){
    return /^(Seleccione una atención|Cargando recomendaciones|Recomendaciones cargadas|Recomendaciones históricas cargadas|Esta atención todavía no tiene recomendaciones|Esta atención está bloqueada|Se precargaron las indicaciones)/i.test(txt(texto));
  }
  function toastPremiumRecomendacion(tipo,texto){
    if(!recSeccionVisible() || recMensajeAutomatico(texto)) return;
    let zona=document.getElementById('auroRecToastZone');
    if(!zona){
      zona=document.createElement('div');
      zona.id='auroRecToastZone';
      zona.className='auro-rec-toast-zone';
      zona.setAttribute('aria-live','polite');
      document.body.appendChild(zona);
    }
    if(auroRecToastTimer) clearTimeout(auroRecToastTimer);
    const tipos={
      ok:['ok','✓','Operación completada'],
      warn:['warn','!','Firma electrónica'],
      info:['info','•','AUROSANAX'],
      error:['error','×','Atención requerida']
    };
    const c=tipos[tipo]||tipos.info;
    zona.innerHTML='<div class="auro-rec-toast auro-rec-toast-'+c[0]+'" role="status"><div class="auro-rec-toast-icon">'+c[1]+'</div><div><div class="auro-rec-toast-title">'+esc(c[2])+'</div><div class="auro-rec-toast-text">'+esc(txt(texto))+'</div></div></div>';
    auroRecToastTimer=setTimeout(()=>{zona.remove();auroRecToastTimer=null;},3600);
  }
  function recLimpiarToast(){
    if(auroRecToastTimer){clearTimeout(auroRecToastTimer);auroRecToastTimer=null;}
    document.getElementById('auroRecToastZone')?.remove();
  }
  function setMsg(texto, tipo){
    const el = document.getElementById('auroRecMensaje');
    if(el){
      el.className = 'auro-rec-msg ' + (tipo || 'info');
      el.innerHTML = texto ? esc(texto) : '';
      el.hidden = !texto;
    }
    if(texto) toastPremiumRecomendacion(tipo,texto);
  }

  function instalarEstilos(){
    if(document.getElementById('auroRecomendacionesStyles')) return;

    const style=document.createElement('style');
    style.id='auroRecomendacionesStyles';
    style.textContent=`
      .auro-rec-toast-zone{position:fixed;top:18px;right:18px;z-index:2147483000;width:min(390px,calc(100vw - 28px));pointer-events:none}
      .auro-rec-toast{display:grid;grid-template-columns:42px minmax(0,1fr);gap:11px;align-items:center;padding:13px 15px;border-radius:16px;color:#fff;box-shadow:0 18px 45px rgba(15,23,42,.22);border:1px solid rgba(255,255,255,.22);animation:auroRecToastIn .22s ease-out both}
      .auro-rec-toast-icon{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:rgba(255,255,255,.17);font-size:22px;font-weight:900}
      .auro-rec-toast-title{font-size:13.5px;font-weight:900}
      .auro-rec-toast-text{font-size:12px;line-height:1.4;margin-top:3px;overflow-wrap:anywhere}
      .auro-rec-toast-ok{background:linear-gradient(135deg,#047857,#059669)}
      .auro-rec-toast-warn{background:linear-gradient(135deg,#9a6700,#b7791f)}
      .auro-rec-toast-info{background:linear-gradient(135deg,#6c1749,#8b1e5a)}
      .auro-rec-toast-error{background:linear-gradient(135deg,#8f1d18,#b42318)}
      @keyframes auroRecToastIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
      @media(prefers-reduced-motion:reduce){.auro-rec-toast{animation:none}}
      #auroRecomendacionesApp{width:100%;max-width:1180px;margin:0 auto;color:#1f2937}
      #auroRecomendacionesApp *{box-sizing:border-box}
      .auro-rec-shell{display:grid;gap:16px}
      .auro-rec-hero{border:1px solid #ead7e2;border-radius:22px;background:linear-gradient(135deg,#fff,#fff7fb);box-shadow:0 12px 34px rgba(139,30,90,.07);overflow:hidden}
      .auro-rec-hero-main{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center;padding:17px 18px}
      .auro-rec-icon{width:48px;height:48px;border-radius:15px;display:grid;place-items:center;background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff;font-size:22px;box-shadow:0 9px 20px rgba(139,30,90,.2)}
      .auro-rec-kicker{font-size:10px;letter-spacing:.08em;font-weight:950;color:#8b1e5a;text-transform:uppercase}
      .auro-rec-title{font-size:20px;font-weight:950;line-height:1.2;margin-top:2px;color:#111827}
      .auro-rec-sub{font-size:12px;color:#64748b;font-weight:700;margin-top:4px;overflow-wrap:anywhere}
      .auro-rec-state{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:8px 11px;font-size:11px;font-weight:900;white-space:nowrap}
      .auro-rec-state.edit{background:#dcfce7;color:#166534}
      .auro-rec-state.read{background:#f1f5f9;color:#475569}
      .auro-rec-context{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid #f0e1e9;background:rgba(255,255,255,.72)}
      .auro-rec-context-item{padding:11px 14px;border-right:1px solid #f0e1e9;min-width:0}
      .auro-rec-context-item:last-child{border-right:0}
      .auro-rec-context-item span{display:block;color:#8b7280;font-size:10px;text-transform:uppercase;font-weight:900;letter-spacing:.05em}
      .auro-rec-context-item b{display:block;margin-top:3px;font-size:12px;overflow-wrap:anywhere}
      .auro-rec-card{border:1px solid #e5e7eb;border-radius:20px;background:#fff;overflow:hidden;box-shadow:0 8px 25px rgba(15,23,42,.04)}
      .auro-rec-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:13px 15px;background:#2f1f3a;color:#fff}
      .auro-rec-card-head b{font-size:13px}
      .auro-rec-card-head small{display:block;opacity:.8;font-size:11px;margin-top:2px;line-height:1.35}
      .auro-rec-card-body{padding:15px}
      .auro-rec-grid-2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .auro-rec-field label{display:block;font-size:12px;font-weight:850;color:#374151;margin-bottom:6px}
      .auro-rec-field input,.auro-rec-field textarea,.auro-rec-field select{width:100%;border:1px solid #dbe1e8;border-radius:13px;padding:10px 11px;font:inherit;color:#111827;background:#fff}
      .auro-rec-field textarea{min-height:110px;resize:vertical;line-height:1.55}
      #auroRecDieta,#auroRecGenerales{text-align:justify;white-space:pre-wrap}
      .auro-rec-expand-row{display:flex;justify-content:flex-end;margin:6px 0 7px}
      .auro-rec-expand-btn{border:1px solid #e5b7d0;background:#fff7fb;color:#8b1e5a;border-radius:9px;padding:6px 11px;font-size:12px;font-weight:800;cursor:pointer}
      .auro-rec-expand-btn:disabled{opacity:.5;cursor:not-allowed}
      .auro-rec-expand-dialog{width:min(1000px,96vw);max-height:94vh;padding:0;border:0;border-radius:18px;box-shadow:0 20px 70px #0005}
      .auro-rec-expand-dialog::backdrop{background:rgba(17,24,39,.65)}
      .auro-rec-expand-panel{padding:18px;display:grid;gap:11px;background:#fff}
      .auro-rec-expand-panel h3{margin:0;font-size:18px;color:#374151}
      .auro-rec-expand-help{font-size:12px;color:#64748b}
      .auro-rec-expand-text{width:100%;min-height:52vh;max-height:69vh;resize:vertical;padding:14px;border:1px solid #cbd5e1;border-radius:12px;font:15px/1.62 Arial,sans-serif;text-align:justify;white-space:pre-wrap;color:#111827}
      .auro-rec-expand-actions{display:flex;gap:9px;justify-content:flex-end;flex-wrap:wrap}
      .auro-rec-expand-actions button{border:1px solid #ded5dd;border-radius:10px;padding:9px 16px;background:#fff;color:#475569;font-weight:800;cursor:pointer}
      .auro-rec-expand-actions .aplicar{background:linear-gradient(135deg,#8b1e5a,#c23b83);border-color:#8b1e5a;color:#fff}
      @media(max-width:640px){.auro-rec-expand-panel{padding:12px}.auro-rec-expand-text{min-height:55vh;font-size:16px}}

      .auro-rec-field input:focus,.auro-rec-field textarea:focus,.auro-rec-field select:focus{outline:none;border-color:#c23b83;box-shadow:0 0 0 3px rgba(194,59,131,.12)}
      .auro-rec-check-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
      .auro-rec-check{display:flex;align-items:flex-start;gap:8px;padding:9px 10px;border:1px solid #edf0f3;border-radius:13px;background:#fff;min-height:44px;font-size:13px;font-weight:650;line-height:1.3}
      .auro-rec-check input{width:17px;height:17px;accent-color:#8b1e5a;flex:0 0 auto;margin-top:1px}
      .auro-rec-dx-list{display:grid;gap:8px}
      .auro-rec-dx{display:grid;grid-template-columns:86px minmax(0,1fr) 96px;gap:10px;align-items:center;padding:10px 11px;border:1px solid #e8edf1;border-radius:13px;background:#f8fafc}
      .auro-rec-dx-code{display:inline-flex;align-items:center;justify-content:center;min-height:30px;padding:5px 8px;border-radius:10px;background:#fff0f7;border:1px solid #f3c7df;font-size:12px;font-weight:950;color:#8b1e5a;text-align:center;white-space:nowrap}
      .auro-rec-dx-name{min-width:0;font-size:13px;font-weight:750;line-height:1.35;overflow-wrap:anywhere}
      .auro-rec-dx-tag{display:inline-flex;align-items:center;justify-content:center;min-height:28px;font-size:10px;font-weight:900;padding:4px 7px;border-radius:999px;background:#fff;border:1px solid #dbe1e8;color:#475569;text-align:center}
      .auro-rec-empty{padding:12px;border:1px dashed #cbd5e1;border-radius:13px;color:#64748b;font-size:12px;text-align:center}
      .auro-rec-saved{display:grid;gap:8px}
      .auro-rec-saved-item{border:1px solid #e5e7eb;border-radius:13px;padding:11px;background:#fff}
      .auro-rec-saved-item.activo{border-color:#c23b83;background:#fff8fc}
      .auro-rec-btn.nuevo{border-color:#c23b83;color:#8b1e5a;background:#fff7fb}
      .auro-rec-saved-top{display:flex;justify-content:space-between;gap:10px;align-items:center}
      .auro-rec-saved-meta{font-size:12px;color:#6b7280;margin-top:4px;overflow-wrap:anywhere}
      .auro-rec-saved-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
      .auro-rec-actions{display:flex;justify-content:flex-end;gap:9px;flex-wrap:wrap;position:static;padding:12px;border:1px solid #ead7e2;border-radius:18px;background:rgba(255,255,255,.96);backdrop-filter:blur(10px);box-shadow:0 12px 30px rgba(15,23,42,.08)}
      .auro-rec-btn.firma{background:#6c1d52;color:#fff;border-color:#6c1d52}
      .auro-rec-btn.firma.ok{background:#166534;color:#fff;border-color:#166534}
      .auro-rec-btn.firma.proceso{background:#7c3aed;color:#fff;border-color:#7c3aed}
      .auro-rec-btn.cancelar-firma{background:#fff7ed;color:#9a3412;border-color:#fed7aa}
      .auro-rec-btn{border:1px solid #e5e7eb;background:#fff;color:#374151;border-radius:13px;padding:10px 13px;font-weight:850;cursor:pointer}
      .auro-rec-btn.primary{border:0;background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff}
      .auro-rec-btn:disabled{opacity:.5;cursor:not-allowed}
      .auro-rec-msg{padding:10px 12px;border-radius:13px;font-size:12px;font-weight:750}
      .auro-rec-msg.info{background:#eff6ff;color:#1e3a8a;border:1px solid #bfdbfe}
      .auro-rec-msg.ok{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}
      .auro-rec-msg.error{background:#fff1f2;color:#9f1239;border:1px solid #fecdd3}
      .auro-rec-readonly input,.auro-rec-readonly textarea,.auro-rec-readonly select{background:#f8fafc!important;color:#475569!important}
      .auro-rec-readonly [data-auro-solo-lectura]{cursor:text;user-select:text;-webkit-user-select:text}
      @media(max-width:900px){
        .auro-rec-context{grid-template-columns:repeat(2,minmax(0,1fr))}
        .auro-rec-context-item{border-bottom:1px solid #f0e1e9}
        .auro-rec-context-item:nth-child(2n){border-right:0}
      }
      @media(max-width:640px){
        html,body{max-width:100%;overflow-x:hidden}
        #hc_recomendaciones,#auroRecomendacionesMount,#auroRecomendacionesApp{width:100%!important;max-width:100%!important;min-width:0!important;overflow-x:hidden!important}
        .auro-rec-shell{gap:11px}
        .auro-rec-hero{border-radius:17px}
        .auro-rec-hero-main{grid-template-columns:auto minmax(0,1fr);padding:13px;gap:10px}
        .auro-rec-icon{width:42px;height:42px;border-radius:13px}
        .auro-rec-title{font-size:18px}
        .auro-rec-state{grid-column:1/-1;width:100%;justify-content:center;white-space:normal;text-align:center}
        .auro-rec-context{grid-template-columns:1fr}
        .auro-rec-context-item{border-right:0;border-bottom:1px solid #f0e1e9;padding:9px 12px}
        .auro-rec-grid-2,.auro-rec-check-grid{grid-template-columns:1fr}
        .auro-rec-card{border-radius:16px}
        .auro-rec-card-head{padding:11px 12px}
        .auro-rec-card-body{padding:12px}
        .auro-rec-field input,.auro-rec-field textarea,.auro-rec-field select{font-size:16px;min-height:44px}
        .auro-rec-field textarea{min-height:135px}
        .auro-rec-check{min-height:48px;font-size:13px;padding:10px}
        .auro-rec-actions{display:grid;grid-template-columns:1fr;padding:9px}
        .auro-rec-btn{width:100%;min-height:46px;font-size:14px}
        .auro-rec-dx{grid-template-columns:78px minmax(0,1fr);align-items:start}
        .auro-rec-dx-code{width:78px}
        .auro-rec-dx-tag{grid-column:2;width:max-content;max-width:100%;margin-top:-2px}
        .auro-rec-saved-top{display:grid;grid-template-columns:1fr}
        .auro-rec-saved-actions{display:grid;grid-template-columns:1fr;width:100%}
      }
    `;
    document.head.appendChild(style);
  }

  function checksHtml(lista, prefijo){
    return lista.map(([key,label])=>`
      <label class="auro-rec-check">
        <input type="checkbox" data-auro-rec-check="${esc(prefijo)}" value="${esc(key)}">
        <span>${esc(label)}</span>
      </label>
    `).join('');
  }

  function appHtml(){
    return `
      <div id="auroRecomendacionesApp">
        <div class="auro-rec-shell">
          <section class="auro-rec-hero">
            <div class="auro-rec-hero-main">
              <div class="auro-rec-icon"><i class="bi bi-heart-pulse"></i></div>
              <div>
                <div class="auro-rec-kicker">Recomendaciones clínicas</div>
                <div class="auro-rec-title" id="auroRecPaciente">Sin atención seleccionada</div>
                <div class="auro-rec-sub" id="auroRecAtencion">Seleccione una atención para trabajar sus recomendaciones.</div>
              </div>
              <div class="auro-rec-state read" id="auroRecEstado"><i class="bi bi-lock"></i> Sin atención</div>
            </div>
            <div class="auro-rec-context">
              <div class="auro-rec-context-item"><span>Consulta</span><b id="auroRecConsulta">—</b></div>
              <div class="auro-rec-context-item"><span>Médico</span><b id="auroRecMedico">—</b></div>
              <div class="auro-rec-context-item"><span>Fecha atención</span><b id="auroRecFecha">—</b></div>
              <div class="auro-rec-context-item"><span>Última actualización</span><b id="auroRecActualizado">—</b></div>
            </div>
          </section>

          <div id="auroRecMensaje" class="auro-rec-msg info" hidden></div>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Diagnósticos de esta atención</b><small>Lectura automática. Recomendaciones no modifica el módulo Diagnóstico.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div id="auroRecDiagnosticos" class="auro-rec-dx-list">
                <div class="auro-rec-empty">Sin diagnósticos cargados.</div>
              </div>
            </div>
          </section>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Seguimiento</b><small>Próxima revisión y motivo del control.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div class="auro-rec-grid-2">
                <div class="auro-rec-field">
                  <label for="auroRecProximaCita">Próxima cita / control</label>
                  <input id="auroRecProximaCita" type="date">
                </div>
                <div class="auro-rec-field">
                  <label for="auroRecMotivoControl">Motivo de próxima cita</label>
                  <input id="auroRecMotivoControl" type="text" placeholder="Ej.: control de resultados, revisión, procedimiento...">
                </div>
              </div>
            </div>
          </section>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Signos de alerta</b><small>Marque las opciones aplicables. Use “Otros signos / observaciones” para escribir indicaciones adicionales.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div class="auro-rec-check-grid">${checksHtml(ALERTAS,'alerta')}</div>
              <div class="auro-rec-field" style="margin-top:12px">
                <label for="auroRecAlertaOtros">Otros signos / observaciones</label>
                <textarea id="auroRecAlertaOtros" placeholder="Otros signos de alarma o aclaraciones específicas."></textarea>
              </div>
            </div>
          </section>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Signos de infección</b><small>Marque las opciones aplicables y escriba aclaraciones libres en el campo de observaciones.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div class="auro-rec-check-grid">${checksHtml(INFECCION,'infeccion')}</div>
              <div class="auro-rec-field" style="margin-top:12px">
                <label for="auroRecInfeccionOtros">Otros signos / observaciones</label>
                <textarea id="auroRecInfeccionOtros" placeholder="Observaciones relacionadas con infección o cuidados locales."></textarea>
              </div>
            </div>
          </section>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Dieta y cuidados</b><small>Indicaciones dietéticas, actividad, higiene y cuidados domiciliarios.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div class="auro-rec-field">
                <label for="auroRecDieta">Dieta / cuidados recomendados</label>
                <div class="auro-rec-expand-row"><button type="button" class="auro-rec-expand-btn" data-auro-rec-expand="auroRecDieta">⛶ Ampliar editor</button></div>
                <textarea id="auroRecDieta" placeholder="Ej.: hidratación, dieta, reposo relativo, higiene, cuidados del procedimiento..."></textarea>
              </div>
            </div>
          </section>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Recomendaciones generales</b><small>Texto final entregable al paciente. Debe ser revisado por el profesional.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div class="auro-rec-field">
                <label for="auroRecGenerales">Recomendaciones para el paciente</label>
                <div class="auro-rec-expand-row"><button type="button" class="auro-rec-expand-btn" data-auro-rec-expand="auroRecGenerales">⛶ Ampliar editor</button></div>
                <textarea id="auroRecGenerales" style="min-height:180px" placeholder="Escriba las recomendaciones finales de esta atención."></textarea>
                <div style="margin-top:10px;display:flex;justify-content:flex-end">
                  <button type="button" class="auro-rec-btn" id="auroRecBtnAgregarPlan">
                    <i class="bi bi-plus-circle me-1"></i> Añadir indicaciones del Plan
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section class="auro-rec-card">
            <div class="auro-rec-card-head">
              <div><b>Recomendaciones guardadas</b><small>Historial de documentos independientes de la atención seleccionada.</small></div>
            </div>
            <div class="auro-rec-card-body">
              <div id="auroRecGuardadas" class="auro-rec-saved">
                <div class="auro-rec-empty">No existen recomendaciones guardadas para esta atención.</div>
              </div>
            </div>
          </section>

          <div class="auro-rec-actions">
            <button type="button" class="auro-rec-btn nuevo" id="auroRecBtnNueva"><i class="bi bi-plus-circle me-1"></i> Nueva recomendación</button>
             <button type="button" class="auro-rec-btn" id="auroRecBtnRecargar"><i class="bi bi-arrow-repeat me-1"></i> Actualizar</button>
            <button type="button" class="auro-rec-btn" id="auroRecBtnVista"><i class="bi bi-printer me-1"></i> Imprimir recomendaciones</button>
            <button type="button" class="auro-rec-btn cancelar-firma" id="auroRecBtnCancelarFirma" hidden><i class="bi bi-x-circle me-1"></i> Cancelar firma</button>
            <!-- V1.3.1 ANTIRREGRESIÓN:
                 Control técnico original conservado en DOM para no alterar
                 el contrato de firma V1.2.0. Se oculta visualmente porque la
                 acción de firma se presenta en "Recomendaciones guardadas". -->
            <button type="button" class="auro-rec-btn firma" id="auroRecBtnFirma" disabled hidden aria-hidden="true" tabindex="-1"><i class="bi bi-pen me-1"></i> Firmar recomendación</button>
            <button type="button" class="auro-rec-btn primary" id="auroRecBtnGuardar"><i class="bi bi-save2 me-1"></i> Guardar recomendaciones</button>
          </div>
        </div>
      </div>
    `;
  }

  function asegurarMount(){
    const mount = document.getElementById('auroRecomendacionesMount');
    if(!mount) return null;
    if(!document.getElementById('auroRecomendacionesApp')){
      mount.innerHTML = appHtml();
    }
    return mount;
  }

  function setText(id, valor){
    const el=document.getElementById(id);
    if(el) el.textContent=valor;
  }

  function setValue(id, valor){
    const el=document.getElementById(id);
    if(el) el.value=valor || '';
  }

  function getValue(id){
    return txt(document.getElementById(id)?.value);
  }

  /* V1.3.5 — Edición ampliada estrictamente local, sin persistencia automática.
     La atención y el estado de firma se revalidan al aplicar. */
  function ampliarEditorRecomendaciones(id){
    if(!['auroRecDieta','auroRecGenerales'].includes(id)) return;
    const origen=document.getElementById(id);
    const contextoInicial=state.contexto||contextoAtencion();
    const idInicial=txt(contextoInicial?.id);
    const firmado=['FIRMADA','FIRMADO'].includes(txt(estadoFirma().estado).toUpperCase());
    if(!origen || !idInicial) return;
    /* 1.14.5: firmado o atención no editable → se abre SOLO para leer y copiar. */
    if(origen.disabled || origen.readOnly || !contextoInicial?.editable || firmado){ recAmpliarLectura1145(origen, id); return; }
    const titulo=id==='auroRecDieta'?'Dieta / cuidados recomendados':'Recomendaciones para el paciente';
    const dialog=document.createElement('dialog');
    dialog.className='auro-rec-expand-dialog';
    const panel=document.createElement('div');
    panel.className='auro-rec-expand-panel';
    const encabezado=document.createElement('h3');
    encabezado.textContent=titulo;
    const ayuda=document.createElement('div');
    ayuda.className='auro-rec-expand-help';
    ayuda.textContent='Edición ampliada · el texto se aplica al editor original solo al confirmar. Aplicar no guarda en el servidor.';
    const campo=document.createElement('textarea');
    campo.className='auro-rec-expand-text';
    campo.value=origen.value;
    campo.setAttribute('aria-label',titulo);
    const acciones=document.createElement('div');
    acciones.className='auro-rec-expand-actions';
    const cancelar=document.createElement('button');
    cancelar.type='button'; cancelar.textContent='Cancelar';
    const aplicar=document.createElement('button');
    aplicar.type='button'; aplicar.className='aplicar'; aplicar.textContent='Aplicar texto';
    acciones.append(cancelar,aplicar);
    panel.append(encabezado,ayuda,campo,acciones);
    dialog.append(panel);
    document.body.append(dialog);
    const cerrar=()=>{ if(dialog.open && typeof dialog.close==='function') dialog.close(); else dialog.remove(); };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    cancelar.addEventListener('click',cerrar);
    aplicar.addEventListener('click',()=>{
      const contextoActual=contextoAtencion();
      if(txt(contextoActual.id)!==idInicial || !contextoActual.editable ||
         ['FIRMADA','FIRMADO'].includes(txt(estadoFirma().estado).toUpperCase()) || origen.disabled){
        cerrar();
        setMsg('La atención o el estado de firma cambió. No se aplicó el texto.','error');
        return;
      }
      origen.value=campo.value;
      origen.dispatchEvent(new Event('input',{bubbles:true}));
      cerrar();
      origen.focus();
    });
    if(typeof dialog.showModal==='function') dialog.showModal();
    else {dialog.setAttribute('open','');campo.focus();}
  }

  function recAmpliarLectura1145(origen, id){
    const titulo=id==='auroRecDieta'?'Dieta / cuidados recomendados':'Recomendaciones para el paciente';
    const dialog=document.createElement('dialog');
    dialog.className='auro-rec-expand-dialog';
    const panel=document.createElement('div');
    panel.className='auro-rec-expand-panel';
    const encabezado=document.createElement('h3');
    encabezado.textContent=titulo;
    const ayuda=document.createElement('div');
    ayuda.className='auro-rec-expand-help';
    ayuda.textContent='Solo lectura · puede seleccionar y copiar el texto. El documento no cambia.';
    const campo=document.createElement('textarea');
    campo.className='auro-rec-expand-text';
    campo.value=origen.value;
    campo.readOnly=true;
    campo.setAttribute('aria-label',titulo);
    const acciones=document.createElement('div');
    acciones.className='auro-rec-expand-actions';
    const cerrarBtn=document.createElement('button');
    cerrarBtn.type='button'; cerrarBtn.textContent='Cerrar';
    const copiar=document.createElement('button');
    copiar.type='button'; copiar.className='aplicar'; copiar.textContent='Copiar texto';
    acciones.append(cerrarBtn,copiar);
    panel.append(encabezado,ayuda,campo,acciones);
    dialog.append(panel);
    document.body.append(dialog);
    const cerrar=()=>{ if(dialog.open && typeof dialog.close==='function') dialog.close(); else dialog.remove(); };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    cerrarBtn.addEventListener('click',cerrar);
    copiar.addEventListener('click',async()=>{
      let ok=false;
      try{ if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(campo.value); ok=true; } }catch(_){}
      if(!ok){ try{ campo.focus(); campo.select(); ok=document.execCommand('copy'); }catch(_){} }
      copiar.textContent=ok?'Copiado ✓':'Seleccione y copie';
      setTimeout(()=>{copiar.textContent='Copiar texto';},1800);
    });
    if(typeof dialog.showModal==='function') dialog.showModal();
    else dialog.setAttribute('open','');
  }

  function checksSeleccionados(tipo){
    return Array.from(document.querySelectorAll(`[data-auro-rec-check="${tipo}"]:checked`))
      .map(el=>txt(el.value))
      .filter(Boolean);
  }

  function aplicarChecks(tipo, valores){
    const set=new Set(Array.isArray(valores) ? valores.map(txt) : []);
    document.querySelectorAll(`[data-auro-rec-check="${tipo}"]`).forEach(el=>{
      el.checked=set.has(txt(el.value));
    });
  }

  function limpiar(){
    state.idRecomendacion='';
    state.registro=null;
    state.modoNuevo=false;
    state.firma={estado:'SIN_FIRMA',id_solicitud:'',documento:null,error:'',token:(state.firma?.token||0)+1};
    setValue('auroRecProximaCita','');
    setValue('auroRecMotivoControl','');
    setValue('auroRecAlertaOtros','');
    setValue('auroRecInfeccionOtros','');
    setValue('auroRecDieta','');
    setValue('auroRecGenerales','');
    aplicarChecks('alerta',[]);
    aplicarChecks('infeccion',[]);
    setText('auroRecActualizado','Sin guardar aún');
    renderRecomendacionGuardada();
  }

  function renderDiagnosticos(){
    const box=document.getElementById('auroRecDiagnosticos');
    if(!box) return;

    if(!state.diagnosticos.length){
      box.innerHTML='<div class="auro-rec-empty">Sin diagnósticos registrados para esta atención.</div>';
      return;
    }

    box.innerHTML=state.diagnosticos.map((d,i)=>{
      const codigo=cie10Visual(d.codigo_cie10 || d.codigo || d.cie10);
      const nombre=txt(d.descripcion || d.nombre || d.diagnostico);
      const principal = d.principal === true || ['si','sí','true','1'].includes(norm(d.principal)) || i===0;
      return `<div class="auro-rec-dx">
        <div class="auro-rec-dx-code">${esc(codigo || '—')}</div>
        <div class="auro-rec-dx-name">${esc(nombre || 'Diagnóstico sin descripción')}</div>
        <div class="auro-rec-dx-tag">${principal ? 'Principal' : esc(txt(d.tipo_diagnostico || d.tipo || 'Asociado'))}</div>
      </div>`;
    }).join('');
  }

  function precargarSeguimientoDesdePlanSiVacio(){
    if(state.idRecomendacion) return false;
    if(getValue('auroRecMotivoControl')) return false;

    const candidatos = [
      'hcProximoControl',
      'hcControl',
      'hcSeguimiento'
    ];

    /* 1.14.4: solo si el Plan visible es de la MISMA atención; una fecha va a
       «Próxima cita / control» (antes se copiaba como texto en «Motivo»). */
    const idCtx1144=txt((state.contexto||contextoAtencion())?.id);
    const idPlan1144=txt(window.planState?.atencionActual);
    if(!idCtx1144||!idPlan1144||idCtx1144!==idPlan1144) return false;

    for(const id of candidatos){
      const el=document.getElementById(id);
      const valor=txt(el?.value || el?.textContent);
      if(!valor) continue;

      const dia1144=/^\d{4}-\d{2}-\d{2}/.test(valor)?valor.slice(0,10):'';
      if(dia1144){
        if(getValue('auroRecProximaCita')) return false;
        setValue('auroRecProximaCita',dia1144);
        return true;
      }
      setValue('auroRecMotivoControl',valor);
      return true;
    }

    return false;
  }

  /*
    AUROSANAX RECOMENDACIONES V1.1.3 — PLAN → RECOMENDACIONES
    ----------------------------------------------------------
    Integración quirúrgica y antirregresiva.

    REGLAS:
    - La autoridad de contexto siempre es la MISMA id_atencion.
    - Si Recomendaciones generales está vacío, puede precargarse desde Plan.
    - Si ya existe texto, nunca se modifica automáticamente.
    - "Añadir indicaciones del Plan" agrega solo líneas nuevas.
    - Nada se persiste hasta que el profesional pulse Guardar recomendaciones.
    - Nunca modifica Plan, Apps Script, Sheets ni otros módulos.
  */

  function valorClinicoPlanATexto(valor){
    if(valor === null || valor === undefined) return '';

    if(Array.isArray(valor)){
      return valor.map(item=>{
        if(typeof item === 'string') return txt(item);
        if(item && typeof item === 'object'){
          return txt(
            item.texto ||
            item.descripcion ||
            item.indicacion ||
            item.recomendacion ||
            ''
          );
        }
        return '';
      }).filter(Boolean).join('\n');
    }

    if(typeof valor === 'object'){
      return txt(
        valor.texto ||
        valor.descripcion ||
        valor.indicacion ||
        valor.recomendacion ||
        ''
      );
    }

    const raw=txt(valor);
    if(!raw) return '';

    if(raw.startsWith('[') || raw.startsWith('{')){
      try{
        return valorClinicoPlanATexto(JSON.parse(raw));
      }catch(e){
        /* Compatibilidad histórica: conservar texto si no es JSON válido. */
      }
    }

    return raw;
  }

  function lineasClinicasUnicas(texto){
    const vistas=new Set();
    const salida=[];

    String(texto || '')
      .split(/\r?\n+/)
      .map(x=>txt(x))
      .filter(Boolean)
      .forEach(linea=>{
        const clave=norm(linea);
        if(!clave || vistas.has(clave)) return;
        vistas.add(clave);
        salida.push(linea);
      });

    return salida;
  }

  async function obtenerIndicacionesPlanMismaAtencion(idAtencionEsperada){
    const idEsperada=txt(idAtencionEsperada);
    if(!idEsperada) return '';

    const ctxInicial=state.contexto || contextoAtencion();
    const idInicial=txt(ctxInicial?.id || state.idAtencion);

    if(!idInicial || idInicial !== idEsperada) return '';

    /*
      Camino principal: función pública ya existente del Plan.
      Respaldo: mismo endpoint GET ya existente, sin escritura.
    */
    let plan=null;

    try{
      if(typeof window.buscarPlanClinicoPorAtencionDesdeSheets === 'function'){
        plan=await window.buscarPlanClinicoPorAtencionDesdeSheets(idEsperada);
      }else{
        plan=await apiGet('buscarPlanPorAtencion',{id_atencion:idEsperada});
      }
    }catch(error){
      console.warn(MODULO+': no se pudieron leer indicaciones del Plan.',error);
      return '';
    }

    /*
      Revalidación posterior al await:
      una respuesta tardía jamás puede aplicarse sobre otra atención.
    */
    const ctxActual=state.contexto || contextoAtencion();
    const idActual=txt(ctxActual?.id || state.idAtencion);
    if(!idActual || idActual !== idEsperada) return '';

    const valor=valorClinicoPlanATexto(
      plan?.indicaciones_paciente ??
      plan?.indicaciones ??
      plan?.indicacionesPaciente ??
      ''
    );

    if(valor) return valor;

    /*
      Respaldo visual únicamente si Plan visible pertenece exactamente
      a la misma atención.
    */
    const idPlanVisible=txt(window.planState?.atencionActual);
    if(idPlanVisible !== idEsperada) return '';

    const campoPlan=document.getElementById('hcIndicacionesPaciente');
    return txt(campoPlan?.value || campoPlan?.textContent);
  }

  async function precargarIndicacionesDesdePlanSiVacio(idAtencionEsperada){
    if(getValue('auroRecGenerales')) return false;

    const idEsperada=txt(idAtencionEsperada);
    const ctx=state.contexto || contextoAtencion();
    const idRec=txt(ctx?.id || state.idAtencion);

    if(!idEsperada || !idRec || idEsperada !== idRec) return false;

    const valor=await obtenerIndicacionesPlanMismaAtencion(idEsperada);

    /*
      Revalidación final y protección contra escritura del usuario
      mientras la lectura del Plan estaba pendiente.
    */
    const ctxFinal=state.contexto || contextoAtencion();
    const idFinal=txt(ctxFinal?.id || state.idAtencion);

    if(idFinal !== idEsperada) return false;
    if(getValue('auroRecGenerales')) return false;
    if(!valor) return false;

    setValue('auroRecGenerales',valor);
    return true;
  }

  async function agregarIndicacionesPlanManualmente(){
    const ctx=state.contexto || contextoAtencion();

    if(!ctx?.id){
      setMsg('Seleccione una atención antes de añadir indicaciones del Plan.','error');
      return false;
    }

    if(!ctx.editable){
      setMsg('La atención seleccionada está protegida contra edición.','error');
      return false;
    }

    const idEsperada=txt(ctx.id);
    const valorPlan=await obtenerIndicacionesPlanMismaAtencion(idEsperada);

    const ctxActual=state.contexto || contextoAtencion();
    if(txt(ctxActual?.id) !== idEsperada) return false;

    if(!valorPlan){
      setMsg('El Plan de esta atención no tiene indicaciones para paciente disponibles.','info');
      return false;
    }

    const actuales=getValue('auroRecGenerales');
    const lineasActuales=lineasClinicasUnicas(actuales);
    const clavesActuales=new Set(lineasActuales.map(norm));

    const nuevas=lineasClinicasUnicas(valorPlan)
      .filter(linea=>!clavesActuales.has(norm(linea)));

    if(!nuevas.length){
      setMsg('Las indicaciones disponibles en Plan ya están incluidas en Recomendaciones generales.','info');
      return false;
    }

    const combinado=[
      actuales,
      nuevas.join('\n')
    ].filter(Boolean).join(actuales ? '\n' : '');

    setValue('auroRecGenerales',combinado);

    setMsg(
      'Se añadieron únicamente indicaciones nuevas del Plan. Revise el texto antes de guardar recomendaciones.',
      'info'
    );
    return true;
  }

  function detalleActual(){
    return {
      version:JSON_VERSION,
      seguimiento:{
        proxima_cita:getValue('auroRecProximaCita'),
        motivo:getValue('auroRecMotivoControl')
      },
      signos_alerta:{
        seleccionados:checksSeleccionados('alerta'),
        otros:getValue('auroRecAlertaOtros')
      },
      signos_infeccion:{
        seleccionados:checksSeleccionados('infeccion'),
        otros:getValue('auroRecInfeccionOtros')
      },
      dieta_cuidados:getValue('auroRecDieta'),
      recomendaciones_generales:getValue('auroRecGenerales')
    };
  }

  function tieneContenido(detalle){
    const d=detalle || {};
    return !!(
      txt(d?.seguimiento?.proxima_cita) ||
      txt(d?.seguimiento?.motivo) ||
      (Array.isArray(d?.signos_alerta?.seleccionados) && d.signos_alerta.seleccionados.length) ||
      txt(d?.signos_alerta?.otros) ||
      (Array.isArray(d?.signos_infeccion?.seleccionados) && d.signos_infeccion.seleccionados.length) ||
      txt(d?.signos_infeccion?.otros) ||
      txt(d?.dieta_cuidados) ||
      txt(d?.recomendaciones_generales)
    );
  }

  function aplicarRegistro(registro){
    state.registro=registro || null;
    state.idRecomendacion=txt(registro?.id_recomendacion);

    const d=parseDetalle(registro?.detalle_json);
    setValue('auroRecProximaCita',d?.seguimiento?.proxima_cita);
    setValue('auroRecMotivoControl',d?.seguimiento?.motivo);
    aplicarChecks('alerta',d?.signos_alerta?.seleccionados);
    setValue('auroRecAlertaOtros',d?.signos_alerta?.otros);
    aplicarChecks('infeccion',d?.signos_infeccion?.seleccionados);
    setValue('auroRecInfeccionOtros',d?.signos_infeccion?.otros);
    setValue('auroRecDieta',d?.dieta_cuidados);
    setValue('auroRecGenerales',d?.recomendaciones_generales);

    setText(
      'auroRecActualizado',
      fechaVisual(registro?.actualizado_en || registro?.creado_en)
    );
    renderRecomendacionGuardada();
  }



  /* ============================================================
     AUROSANAX RECOMENDACIONES V1.3.1 — SIN DUPLICIDAD DE FIRMA
     ------------------------------------------------------------
     CORRECCIÓN QUIRÚRGICA / ANTIRREGRESIVA:
     - La firma queda visible únicamente en "Recomendaciones guardadas".
     - El botón técnico V1.2.0 se conserva oculto en el DOM para mantener
       intactas renderFirma(), firmarRecomendacion() y cancelarFirmaRecomendacion().
     - NO modifica motor, Apps Script, BD, PDF ni paginación A4.
     ============================================================ */

  /* ============================================================
     AUROSANAX RECOMENDACIONES V1.3.0 — TARJETA GUARDADA
     ADHESIÓN ANTIRREGRESIVA SOBRE FIRMA V1.2.0
     ------------------------------------------------------------
     - NO altera el contrato de firma V1.2.0.
     - NO altera motor, Apps Script, Sheets ni paginación A4 V1.1.5.
     - La hoja actual conserva una sola fila por id_atencion.
     - Representa esa fila guardada como tarjeta documental, siguiendo
       el patrón funcional validado de "Certificados emitidos".
     ============================================================ */

  /* V1.3.6: historial independiente. La firma se muestra con su estado
     comprobado únicamente para el documento seleccionado; nunca se presupone
     la firma de otros registros. La UI heredada permanece intacta. */
  function renderRecomendacionGuardada(){
    const box=document.getElementById('auroRecGuardadas');
    if(!box) return;
    const registros=Array.isArray(state.registros)?state.registros:[];
    const seleccionado=txt(state.idRecomendacion);
    const atencionTarjetas=txt((state.contexto||{}).id);
    if(state.firmasAtencion!==atencionTarjetas){
      state.firmasPorDocumento=Object.create(null);
      state.firmasAtencion=atencionTarjetas;
    }
    if(!registros.length){
      box.innerHTML='<div class="auro-rec-empty">No existen recomendaciones guardadas para esta atención.</div>';
      return;
    }
    const f=estadoFirma();
    const e=txt(f.estado).toUpperCase();
    // Solo el documento abierto puede usar el estado de la firma en curso.
    // Los demás muestran exclusivamente verificaciones persistentes individuales.
    box.innerHTML=registros.map(r=>{
      const id=txt(r.id_recomendacion);
      if(!id) return '';
      const activa=seleccionado===id&&!state.modoNuevo;
      const estadoVerificado=state.firmasPorDocumento[id];
      const firmada=(activa&&['FIRMADA','FIRMADO'].includes(e)) || estadoVerificado==='FIRMADA';
      const proceso=activa&&['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(e);
      const label=firmada?'Ver recomendación firmada ✓':(proceso?'Firma en proceso…':(activa?'Firmar recomendación':'Abrir para firmar'));
      const indicador=firmada?'Firmada ✓':(proceso?'Firma en proceso…':(estadoVerificado==='SIN_FIRMA'?'Sin firma':'Firma sin verificar'));
      return `<div class="auro-rec-saved-item${activa?' activo':''}">
        <div class="auro-rec-saved-top"><div><b>Recomendaciones médicas${activa?' · Abierto ✓':''}</b>
        <div class="auro-rec-saved-meta">${esc(fechaVisual(r.actualizado_en||r.creado_en))} · ${esc(id)} · <strong>${esc(indicador)}</strong></div></div>
        <div class="auro-rec-saved-actions">
          <button type="button" class="auro-rec-btn" data-auro-rec-abrir="${esc(id)}">${activa?'Abierto ✓':'Abrir'}</button>
          <button type="button" class="auro-rec-btn firma${firmada?' ok':(proceso?' proceso':'')}" data-auro-rec-firmar="${esc(id)}" ${proceso?'disabled aria-busy="true"':''}>${label}</button>
          ${activa&&proceso&&txt(f.id_solicitud)?`<button type="button" class="auro-rec-btn cancelar-firma" data-auro-rec-cancelar="${esc(id)}">Cancelar firma</button>`:''}
        </div></div></div>`;
    }).join('');
    box.querySelectorAll('[data-auro-rec-abrir]').forEach(btn=>btn.addEventListener('click',async()=>{
      // Mantener la posición del usuario al cambiar de recomendación.
      await abrirDocumentoRecomendacion(btn.dataset.auroRecAbrir);
    }));
    box.querySelectorAll('[data-auro-rec-firmar]').forEach(btn=>btn.addEventListener('click',async()=>{
      const id=txt(btn.dataset.auroRecFirmar);
      if(id!==txt(state.idRecomendacion)||state.modoNuevo){
        if(!(await abrirDocumentoRecomendacion(id))) return;
      }
      return firmarRecomendacion();
    }));
    box.querySelectorAll('[data-auro-rec-cancelar]').forEach(btn=>btn.addEventListener('click',cancelarFirmaRecomendacion));
    verificarFirmasTarjetas();
  }

  // Lecturas independientes, sin modificar la firma del documento abierto.
  // Máximo una solicitud por documento y atención; evita bucles de renderizado.
  const verificacionesFirmaEnCurso=new Set();
  function verificarFirmasTarjetas(){
    const ctx=state.contexto||contextoAtencion();
    const atencion=txt(ctx.id);
    if(!atencion) return;
    (state.registros||[]).forEach(reg=>{
      const id=txt(reg.id_recomendacion);
      if(!id||txt(reg.id_atencion)!==atencion||
         Object.prototype.hasOwnProperty.call(state.firmasPorDocumento,id)||
         verificacionesFirmaEnCurso.has(atencion+'|'+id)) return;
      verificacionesFirmaEnCurso.add(atencion+'|'+id);
      postFirma('consultarDocumentosFirmados',{
        tipo_documento:'RECOMENDACION',id_documento_origen:id,
        id_recomendacion:id,id_atencion:atencion,id_receta:'',id_certificado:''
      }).then(res=>{
        if(!Array.isArray(res?.documentos)) throw new Error('Respuesta de firma no verificable');
        const docs=res.documentos;
        const firmado=docs.some(d=>
          txt(d?.tipo_documento).toUpperCase()==='RECOMENDACION'&&
          txt(d?.id_documento_origen||d?.id_recomendacion)===id&&
          txt(d?.id_atencion)===atencion&&
          txt(d?.estado_firma).toUpperCase()==='FIRMADO'
        );
        if(txt((state.contexto||{}).id)!==atencion) return;
        state.firmasPorDocumento[id]=firmado?'FIRMADA':'SIN_FIRMA';
        if(txt((state.contexto||{}).id)===atencion) renderRecomendacionGuardada();
      }).catch(error=>{
        // Una falla de red no significa que el documento esté sin firmar.
        console.warn(MODULO+': estado de firma sin verificar para '+id,error);
      }).finally(()=>verificacionesFirmaEnCurso.delete(atencion+'|'+id));
    });
  }

  function hayCambiosEnDocumento(){
    if(!state.registro) return tieneContenido(detalleActual());
    const anterior=parseDetalle(state.registro.detalle_json);
    const actual=detalleActual();
    const normalizar=(d)=>JSON.stringify({
      seguimiento:{proxima_cita:txt(d?.seguimiento?.proxima_cita),motivo:txt(d?.seguimiento?.motivo)},
      signos_alerta:{seleccionados:d?.signos_alerta?.seleccionados||[],otros:txt(d?.signos_alerta?.otros)},
      signos_infeccion:{seleccionados:d?.signos_infeccion?.seleccionados||[],otros:txt(d?.signos_infeccion?.otros)},
      dieta_cuidados:txt(d?.dieta_cuidados),recomendaciones_generales:txt(d?.recomendaciones_generales)
    });
    return normalizar(actual)!==normalizar(anterior);
  }

  function confirmarCambioDocumento(){
    return !hayCambiosEnDocumento()||window.confirm('Hay cambios sin guardar. Si continúa, se perderán. ¿Desea continuar?');
  }

  async function abrirDocumentoRecomendacion(id){
    id=txt(id);
    if(!id||state.guardando||state.cargando) return false;
    // Protección: una firma pendiente no puede cambiar de documento ni perder su token.
    if(['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(txt(estadoFirma().estado).toUpperCase())){
      if(id===txt(state.idRecomendacion) && !state.modoNuevo) return true;
      setMsg('Hay una firma en proceso. Espere o cancele antes de abrir otra recomendación.','error');
      return false;
    }
    const ctx=state.contexto||contextoAtencion();
    const r=state.registros.find(x=>txt(x.id_recomendacion)===id);
    if(!r||txt(r.id_atencion)!==txt(ctx.id)){
      setMsg('El documento no pertenece a esta atención. Recargue el historial.','error');
      return false;
    }
    if(state.idRecomendacion!==id&&!confirmarCambioDocumento()) return false;
    ++state.firma.token; // Invalida consultas previas de firma
    aplicarRegistro(r);
    state.modoNuevo=false;
    state.firma={estado:'SIN_FIRMA',id_solicitud:'',documento:null,error:'',token:state.firma.token};
    aplicarModo();
    await consultarFirmaPersistenteRecomendacion();
    if(txt(state.idRecomendacion)!==id||txt((state.contexto||{}).id)!==txt(ctx.id)) return false;
    aplicarModo();
    renderRecomendacionGuardada();
    setMsg('Documento '+id+' abierto para revisión.','ok');
    return true;
  }

  function nuevaRecomendacion(){
    const ctx=state.contexto||contextoAtencion();
    if(!ctx.id||!ctx.editable||state.cargando||state.guardando){
      setMsg('Seleccione una atención editable antes de crear una recomendación.','error');
      return;
    }
    if(['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(txt(estadoFirma().estado).toUpperCase())){
      setMsg('Hay una firma en proceso. Espere o cancele la solicitud antes de cambiar de documento.','error');
      return;
    }
    if(!confirmarCambioDocumento()) return;
    limpiar();
    state.modoNuevo=true;
    precargarSeguimientoDesdePlanSiVacio();
    aplicarModo();
    renderRecomendacionGuardada();
    setMsg('Nueva recomendación independiente. Complete los campos y pulse Guardar. No se modificará ninguna anterior.','info');
  }

  /* ============================================================
     AUROSANAX RECOMENDACIONES V1.2.0 — FIRMA ELECTRÓNICA
     ADHESIÓN ANTIRREGRESIVA
     ------------------------------------------------------------
     - Autoridad documental: id_recomendacion + id_atencion exactos.
     - Usa el mismo backend/cola/motor/documentos_firmados.
     - No modifica detalle_json ni el contrato de guardado.
     - El HTML firmado usa EXACTAMENTE recDocumentoHTML() +
       recEstilosImpresion(), es decir, el A4 V1.1.5 ya validado.
     - Un documento confirmado como FIRMADO queda protegido contra
       edición para impedir que el contenido vivo diverja del PDF firmado.
     ============================================================ */

  function tokenSesionFirma(){
    try{return txt(sessionStorage.getItem('aurosanax_seguridad_token'));}catch(e){return '';}
  }

  async function postFirma(accion,data){
    const base=apiUrl();
    if(!base) throw new Error('No se encontró la conexión segura con el servidor del ERP.');
    const payload=Object.assign({},data||{},{token:tokenSesionFirma()});
    const r=await fetch(base,{
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion,data:payload}),
      cache:'no-store'
    });
    if(!r.ok) throw new Error('El servidor de firma respondió HTTP '+r.status+'.');
    const j=await r.json();
    if(!j||j.success!==true) throw new Error(txt(j?.message)||'El servidor no confirmó la operación de firma.');
    return j;
  }

  function estadoFirma(){
    return state.firma||{estado:'SIN_FIRMA',id_solicitud:'',documento:null,error:'',token:0};
  }

  function fijarFirma(estado,extra){
    state.firma=Object.assign({},estadoFirma(),extra||{},{estado:estado||'SIN_FIRMA'});
    renderFirma();
    renderRecomendacionGuardada();
  }

  function recomendacionFirmable(){
    const ctx=state.contexto||contextoAtencion();
    const r=state.registro||{};
    const id=txt(state.idRecomendacion||r.id_recomendacion);
    const idAtencion=txt(r.id_atencion||ctx.id);

    if(!id) return {success:false,message:'Guarde las recomendaciones antes de firmarlas electrónicamente.'};
    if(!idAtencion||idAtencion!==txt(ctx.id)) return {success:false,message:'La recomendación no pertenece a la atención actualmente seleccionada.'};
    if(!tieneContenido(detalleActual())) return {success:false,message:'No existen recomendaciones clínicas para firmar.'};

    const a=ctx.atencion||{};
    return {
      success:true,
      tipo_documento:'RECOMENDACION',
      id_documento_origen:id,
      id_documento_clinico:id,
      id_recomendacion:id,
      id_receta:'',
      id_certificado:'',
      id_atencion:idAtencion,
      numero_consulta:txt(r.numero_consulta||ctx.numeroConsulta),
      id_paciente:txt(r.id_paciente||ctx.idPaciente||a.id_paciente),
      nombre_paciente:txt(r.nombre_paciente||nombrePacienteDesdeContexto(a)),
      id_historia:txt(r.id_historia||ctx.idHistoria||a.id_historia),
      id_medico:txt(r.id_medico||ctx.idMedico||a.id_medico),
      nombre_medico:txt(r.nombre_medico||nombreMedicoDesdeContexto(a)),
      nombre_archivo:'RECOMENDACION_'+id+'_FIRMADO.pdf',
      html_documento:`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recomendaciones médicas AUROSANAX</title>
<style>
${recEstilosImpresion()}
</style>
</head>
<body>
${recDocumentoHTML()}
</body>
</html>`
    };
  }

  function renderFirma(){
    const f=estadoFirma();
    const btn=document.getElementById('auroRecBtnFirma');
    const cancelar=document.getElementById('auroRecBtnCancelarFirma');
    const ctx=state.contexto||contextoAtencion();
    const guardada=!!txt(state.idRecomendacion);
    const e=txt(f.estado).toUpperCase();

    if(btn){
      btn.classList.remove('ok','proceso');
      btn.disabled=!ctx.id||!guardada||['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(e);
      if(e==='FIRMADA'||e==='FIRMADO'){
        btn.disabled=false;
        btn.classList.add('ok');
        btn.innerHTML='<i class="bi bi-file-earmark-check me-1"></i> Ver recomendación firmada ✓';
      }else if(['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(e)){
        btn.classList.add('proceso');
        btn.innerHTML='<i class="bi bi-hourglass-split me-1"></i> Firma en proceso…';
      }else{
        btn.innerHTML='<i class="bi bi-pen me-1"></i> Firmar recomendación';
      }
    }

    if(cancelar){
      cancelar.hidden=!(['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(e)&&!!txt(f.id_solicitud));
      cancelar.disabled=cancelar.hidden;
    }

    /* Protección documental: si existe PDF firmado persistente, el contenido
       clínico firmado no puede sobrescribirse con el mismo id_recomendacion. */
    const firmado=e==='FIRMADA'||e==='FIRMADO';
    if(firmado){
      document.querySelectorAll(
        '#auroRecomendacionesApp input,#auroRecomendacionesApp textarea,#auroRecomendacionesApp select'
      ).forEach(el=>{recBloquearCampo1145(el, true);});
      const guardar=document.getElementById('auroRecBtnGuardar');
      const agregar=document.getElementById('auroRecBtnAgregarPlan');
      if(guardar) guardar.disabled=true;
      if(agregar) agregar.disabled=true;
    }
  }

  async function consultarFirmaPersistenteRecomendacion(){
    const ctx=state.contexto||contextoAtencion();
    const id=txt(state.idRecomendacion||state.registro?.id_recomendacion);
    const idAtencion=txt(state.registro?.id_atencion||ctx.id);
    if(!id||!idAtencion||idAtencion!==txt(ctx.id)) return null;
    const token=++state.firma.token;
    try{
      const r=await postFirma('consultarDocumentosFirmados',{
        tipo_documento:'RECOMENDACION',
        id_documento_origen:id,
        id_recomendacion:id,
        id_atencion:idAtencion,
        id_receta:'',
        id_certificado:''
      });
      if(token!==state.firma.token) return null;
      if(!Array.isArray(r?.documentos)) throw new Error('Respuesta de firma no verificable');
      const docs=r.documentos;
      const encontrado=docs.find(x=>
        txt(x?.tipo_documento).toUpperCase()==='RECOMENDACION' &&
        txt(x?.id_documento_origen||x?.id_recomendacion)===id &&
        txt(x?.id_atencion)===idAtencion &&
        txt(x?.estado_firma).toUpperCase()==='FIRMADO'
      )||null;
      if(encontrado){
        state.firmasPorDocumento[id]='FIRMADA';
        fijarFirma('FIRMADA',{documento:encontrado,id_solicitud:txt(encontrado.id_solicitud),error:''});
        return encontrado;
      }
      state.firmasPorDocumento[id]='SIN_FIRMA';
      fijarFirma('SIN_FIRMA',{documento:null,id_solicitud:'',error:''});
    }catch(e){
      console.warn(MODULO+': no se pudo consultar la firma persistente de Recomendaciones.',e);
      renderFirma();
    }
    return null;
  }

  async function abrirRecomendacionFirmada(){
    const doc=recomendacionFirmable();
    if(!doc.success){setMsg(doc.message,'error');return null;}
    const ventana=window.open('','_blank');
    if(!ventana){
      setMsg('Habilite ventanas emergentes para ver la recomendación firmada.','error');
      return null;
    }
    try{
      ventana.document.title='Cargando recomendación firmada…';
      ventana.document.body.innerHTML='<p style="font-family:Arial,sans-serif;padding:20px">Cargando recomendación firmada…</p>';
      const r=await postFirma('obtenerPdfFirmadoPersistente',{
        tipo_documento:'RECOMENDACION',
        id_documento_origen:doc.id_recomendacion,
        id_recomendacion:doc.id_recomendacion,
        id_atencion:doc.id_atencion,
        id_receta:'',
        id_certificado:''
      });
      const b64=txt(r?.pdf_firmado_base64||r?.archivo_base64).replace(/^data:application\/pdf;base64,/i,'');
      if(!b64) throw new Error('El servidor no devolvió el PDF firmado de la recomendación.');
      const bin=atob(b64);
      const bytes=new Uint8Array(bin.length);
      for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
      const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      ventana.location.replace(url);
      setTimeout(()=>URL.revokeObjectURL(url),5*60*1000);
      return r;
    }catch(e){
      try{ventana.close();}catch(_e){}
      setMsg(txt(e.message||e),'error');
      return null;
    }
  }

  /* V1.3.8 VELOCIDAD + ESTABILIDAD (adhesión antirregresiva):
     - Consulta cada 1 s, igual que Receta y Certificado (antes 2,5 s).
     - Un corte breve de red NO reinicia a "Sin firma": reintenta y conserva
       la solicitud, evitando que el médico cree una segunda firma.
     - Límite de espera de 35 min, igual que Órdenes médicas. Al vencer, la
       solicitud se conserva visible para Cancelar; no se crea otra. */
  const REC_FIRMA_INTERVALO_MS=1000;
  const REC_FIRMA_ESPERA_MAX_MS=35*60*1000;

  function recErrorRedTransitorio(error){
    if(error instanceof TypeError) return true; // fetch sin conexión
    return /HTTP (408|425|429|5\d\d)\b/.test(txt(error&&error.message));
  }

  async function esperarFirmaRecomendacion(idSolicitud,doc,tokenOperacion){
    const inicio=Date.now();
    while(tokenOperacion===state.firma.token){
      if(Date.now()-inicio>REC_FIRMA_ESPERA_MAX_MS) return {estado_firma:'TIEMPO_AGOTADO'};
      let r;
      try{
        r=await postFirma('obtenerEstadoFirmaElectronica',{
          id_solicitud:idSolicitud,
          tipo_documento:'RECOMENDACION',
          id_documento_origen:doc.id_recomendacion,
          id_recomendacion:doc.id_recomendacion,
          id_atencion:doc.id_atencion,
          id_receta:'',
          id_certificado:''
        });
      }catch(error){
        if(!recErrorRedTransitorio(error)) throw error;
        console.warn(MODULO+': corte temporal al consultar la firma; se reintenta.',error);
        await new Promise(resolve=>setTimeout(resolve,REC_FIRMA_INTERVALO_MS*2));
        continue;
      }
      if(tokenOperacion!==state.firma.token) return null;
      const e=txt(r?.estado_firma).toUpperCase();
      if(e==='FIRMADO') return r;
      if(e==='CANCELADA'||e==='CANCELADO') return r;
      if(e==='ERROR') throw new Error(txt(r?.error)||'El motor local informó un error al firmar la recomendación.');
      if(e==='EXPIRADA') throw new Error(txt(r?.error)||'La solicitud de firma expiró.');
      if(!['PENDIENTE','TOMADA'].includes(e)) throw new Error('El servidor devolvió un estado de firma no reconocido.');
      fijarFirma(e,{id_solicitud:idSolicitud,error:''});
      await new Promise(resolve=>setTimeout(resolve,REC_FIRMA_INTERVALO_MS));
    }
    return null;
  }

  /* V1.3.7 MULTIEQUIPO — Lee el ID real del motor local (mismo servicio que Órdenes).
     Nunca inventa un equipo: si el motor local no responde, bloquea el envío. */
  async function obtenerEquipoLocalRecomendacion(){
    const servicio=window.auroFirmaElectronica;
    if(!servicio || typeof servicio.obtenerEquipoLocal!=='function'){
      throw new Error('No está disponible la identificación del motor de firma local.');
    }
    const equipo=txt(await servicio.obtenerEquipoLocal());
    if(!equipo) throw new Error('No se identificó esta computadora. Verifique el motor de firma local.');
    return equipo;
  }

  async function firmarRecomendacion(){
    const f=estadoFirma();
    if(['FIRMADA','FIRMADO'].includes(txt(f.estado).toUpperCase())) return abrirRecomendacionFirmada();
    if(['PREPARANDO','PENDIENTE','TOMADA','PROCESO'].includes(txt(f.estado).toUpperCase())) return;

    const doc=recomendacionFirmable();
    if(!doc.success){setMsg(doc.message,'error');return null;}
    // El PDF firmado debe corresponder al último contenido guardado.
    if(hayCambiosEnDocumento()){
      setMsg('Existen cambios sin guardar. Guarde la recomendación antes de firmarla.','error');
      return null;
    }

    const tokenOperacion=++state.firma.token;
    let nv=null;try{nv=window.AURO_NOTIFICACIONES?.nvBegin?.('firma_recomendacion','firma',doc.id_recomendacion);}catch(_){}
    fijarFirma('PREPARANDO',{id_solicitud:'',documento:null,error:''});
    setMsg('Preparando recomendación para firma electrónica…','info');

    try{
      /* V1.4.0 — NO FIRMAR DOS VECES: si esta recomendación aún no fue
         verificada en el servidor (p. ej. se pulsó Firmar antes de que
         terminara la consulta), se verifica ahora. Si ya está firmada, se
         muestra como firmada y NO se crea otra solicitud. Si ya se verificó
         "sin firma", no se repite la consulta (no se pierde velocidad). */
      if(state.firmasPorDocumento[doc.id_recomendacion]!=='SIN_FIRMA'){
        setMsg('Verificando que la recomendación no esté firmada…','info');
        const previa=await postFirma('consultarDocumentosFirmados',{
          tipo_documento:'RECOMENDACION',
          id_documento_origen:doc.id_recomendacion,
          id_recomendacion:doc.id_recomendacion,
          id_atencion:doc.id_atencion,
          id_receta:'',
          id_certificado:''
        });
        if(tokenOperacion!==state.firma.token) return null;
        if(!Array.isArray(previa?.documentos)) throw new Error('No se pudo verificar si la recomendación ya está firmada. Intente de nuevo.');
        const yaFirmado=previa.documentos.find(x=>
          txt(x?.tipo_documento).toUpperCase()==='RECOMENDACION' &&
          txt(x?.id_documento_origen||x?.id_recomendacion)===doc.id_recomendacion &&
          txt(x?.id_atencion)===doc.id_atencion &&
          txt(x?.estado_firma).toUpperCase()==='FIRMADO'
        )||null;
        if(yaFirmado){
          state.firmasPorDocumento[doc.id_recomendacion]='FIRMADA';
          fijarFirma('FIRMADA',{documento:yaFirmado,id_solicitud:txt(yaFirmado.id_solicitud),error:''});
          setMsg('Esta recomendación ya estaba firmada. Use "Ver recomendación firmada ✓".','ok');
          return yaFirmado;
        }
        state.firmasPorDocumento[doc.id_recomendacion]='SIN_FIRMA';
        setMsg('Preparando recomendación para firma electrónica…','info');
      }

      /* V1.3.8: se elimina la consulta previa redundante, igual que Receta V2.6.
         El servidor valida el motor al crear la solicitud y responde el mismo error. */

      /* V1.3.7 MULTIEQUIPO: la firma se dirige SOLO al motor de ESTA computadora,
         igual que Receta, Certificado y Orden médica. Sin equipo local no se envía. */
      const equipoLocal=await obtenerEquipoLocalRecomendacion();
      const creada=await postFirma('firmarDocumento',Object.assign({},doc,{
        id_equipo_destino:equipoLocal,
        id_equipo_origen:equipoLocal
      }));
      if(tokenOperacion!==state.firma.token) return null;

      const idSolicitud=txt(creada?.id_solicitud);
      const inicial=txt(creada?.estado_firma).toUpperCase();

      if(inicial==='FIRMADO'){
        state.firmasPorDocumento[doc.id_recomendacion]='FIRMADA';
        fijarFirma('FIRMADA',{id_solicitud:idSolicitud,documento:creada,error:''});
        setMsg('Recomendación firmada electrónicamente.','ok');
        return creada;
      }

      if(inicial!=='PENDIENTE'||!idSolicitud) throw new Error('El servidor no creó correctamente la solicitud de firma.');

      fijarFirma('PENDIENTE',{id_solicitud:idSolicitud,error:''});
      setMsg('Recomendación enviada al motor de firma.','info');

      const resultado=await esperarFirmaRecomendacion(idSolicitud,doc,tokenOperacion);
      if(!resultado) return null;
      const estado=txt(resultado?.estado_firma).toUpperCase();

      if(estado==='TIEMPO_AGOTADO'){
        // Se conserva la solicitud: el médico puede Cancelar; no se crea otra.
        fijarFirma('PENDIENTE',{id_solicitud:idSolicitud,error:''});
        setMsg('La firma sigue pendiente después de 35 minutos. Revise el motor de ESTA computadora o use "Cancelar firma". No se creará otra solicitud.','error');
        return null;
      }

      if(estado==='FIRMADO'){
        const persistido=await consultarFirmaPersistenteRecomendacion();
        state.firmasPorDocumento[doc.id_recomendacion]='FIRMADA';
        if(!persistido) fijarFirma('FIRMADA',{id_solicitud:idSolicitud,documento:resultado,error:''});
        setMsg('Recomendación firmada electrónicamente.','ok');
        try{if(nv)window.AURO_NOTIFICACIONES?.nvConfirm?.(nv,{kind:'firma_recomendacion',action:'firma',success:true,confirmed:(state.firma.token===tokenOperacion||state.firma.token===tokenOperacion+1)&&txt(state.idRecomendacion||state.registro?.id_recomendacion||doc.id_recomendacion)===doc.id_recomendacion,id:doc.id_recomendacion,attention:txt(doc.id_atencion||persistido?.id_atencion),request:txt(persistido?.id_solicitud),originalRequest:idSolicitud,persisted:true});}catch(_){}
        return resultado;
      }

      if(['CANCELADA','CANCELADO'].includes(estado)){
        fijarFirma('SIN_FIRMA',{id_solicitud:'',documento:null,error:''});
        setMsg('Firma de la recomendación cancelada.','info');
        return resultado;
      }

      throw new Error('El servidor no confirmó la firma de la recomendación.');
    }catch(e){
      if(tokenOperacion===state.firma.token){
        fijarFirma('SIN_FIRMA',{id_solicitud:'',documento:null,error:txt(e.message||e)});
        setMsg('No se pudo firmar: '+txt(e.message||e),'error');
      }
      return null;
    }
  }

  async function cancelarFirmaRecomendacion(){
    const f=estadoFirma();
    const idSolicitud=txt(f.id_solicitud);
    const doc=recomendacionFirmable();
    if(!doc.success){setMsg(doc.message,'error');return null;}
    if(!idSolicitud){setMsg('No existe una solicitud de firma pendiente para cancelar.','error');return null;}

    try{
      const r=await postFirma('firmarDocumento',{
        operacion_frontend:'CANCELAR',
        id_solicitud:idSolicitud,
        tipo_documento:'RECOMENDACION',
        id_documento_origen:doc.id_recomendacion,
        id_recomendacion:doc.id_recomendacion,
        id_atencion:doc.id_atencion,
        id_receta:'',
        id_certificado:''
      });
      const e=txt(r?.estado_firma).toUpperCase();
      if(!['CANCELADA','CANCELADO'].includes(e)) throw new Error('El servidor no confirmó la cancelación de la recomendación.');
      state.firma.token++;
      fijarFirma('SIN_FIRMA',{id_solicitud:'',documento:null,error:''});
      setMsg('Firma de la recomendación cancelada.','info');
      return r;
    }catch(e){
      setMsg('No se pudo cancelar la firma: '+txt(e.message||e),'error');
      return null;
    }
  }

  /* 1.14.5: en solo lectura los TEXTOS quedan readOnly (se pueden seleccionar y copiar, no editar).
     Casillas, listas y botones siguen apagados como antes. Nada firmado cambia. */
  function recBloquearCampo1145(el, bloquear){
    const tipo=String(el.type||'').toLowerCase();
    const esTexto=el.tagName==='TEXTAREA' || (el.tagName==='INPUT' && ['','text','search','date','number','email','tel','url'].includes(tipo));
    if(esTexto){ el.disabled=false; el.readOnly=!!bloquear; el.toggleAttribute('data-auro-solo-lectura', !!bloquear); }
    else el.disabled=!!bloquear;
  }

  function aplicarModo(){
    const ctx=state.contexto || contextoAtencion();
    const editable=ctx.editable === true && !['FIRMADA','FIRMADO'].includes(txt(estadoFirma().estado).toUpperCase());
    const app=document.getElementById('auroRecomendacionesApp');
    if(app) app.classList.toggle('auro-rec-readonly',!editable);

    document.querySelectorAll(
      '#auroRecomendacionesApp input,#auroRecomendacionesApp textarea,#auroRecomendacionesApp select'
    ).forEach(el=>{
      recBloquearCampo1145(el, !editable);
    });

    const guardar=document.getElementById('auroRecBtnGuardar');
    if(guardar) guardar.disabled=!editable || !ctx.id;

    const agregarPlan=document.getElementById('auroRecBtnAgregarPlan');
    if(agregarPlan) agregarPlan.disabled=!editable || !ctx.id;
    const nueva=document.getElementById('auroRecBtnNueva');
    if(nueva) nueva.disabled=!ctx.editable || !ctx.id;
    /* 1.14.5: «Ampliar» también en solo lectura (abre para leer y copiar). */
    document.querySelectorAll('[data-auro-rec-expand]').forEach(btn=>{btn.disabled=!ctx.id;});

    const estado=document.getElementById('auroRecEstado');
    if(estado){
      estado.className='auro-rec-state ' + (editable ? 'edit' : 'read');

      if(!ctx.id){
        estado.innerHTML='<i class="bi bi-lock"></i> Sin atención';
      }else if(ctx.bloqueada){
        estado.innerHTML='<i class="bi bi-lock"></i> Atención anulada/cancelada · Solo lectura';
      }else if(ctx.finalizada){
        estado.innerHTML='<i class="bi bi-check2-circle"></i> Atención finalizada · Recomendaciones editables';
      }else{
        estado.innerHTML='<i class="bi bi-pencil-square"></i> Atención activa · Editable';
      }
    }
      renderFirma();
  }

  function renderContexto(){
    const ctx=state.contexto || contextoAtencion();
    const a=ctx.atencion || {};

    setText('auroRecPaciente',nombrePacienteDesdeContexto(a) || 'Paciente de la atención');
    setText('auroRecAtencion',ctx.id ? 'Atención: '+ctx.id : 'Sin atención seleccionada');
    setText('auroRecConsulta',ctx.numeroConsulta ? 'Consulta #'+ctx.numeroConsulta : '—');
    setText('auroRecMedico',nombreMedicoDesdeContexto(a) || '—');
    setText(
      'auroRecFecha',
      fechaAtencionVisual(
        a.fecha_atencion || a.fecha_consulta || a.creado_en,
        a.hora_atencion || a.hora_consulta || ''
      )
    );

    aplicarModo();
  }

  async function cargarDiagnosticos(id){
    try{
      const data=await apiGet('listarDiagnosticosPorAtencion',{id_atencion:id});
      state.diagnosticos=Array.isArray(data) ? data : (Array.isArray(data?.registros) ? data.registros : []);
    }catch(e){
      console.warn(MODULO+': no se pudieron cargar diagnósticos.',e);
      state.diagnosticos=[];
    }
    renderDiagnosticos();
  }

  async function cargar(forzar,fotoF13){
    if(state.cargando) return null;
    let ctx=contextoAtencion();

    state.contexto=ctx;
    renderContexto();

    if(!ctx.id){
      state.registros=[];
      limpiar();
      state.diagnosticos=[];
      renderDiagnosticos();
      setMsg('Seleccione una atención antes de trabajar Recomendaciones.','info');
      return null;
    }

    const idInicioF12=txt(ctx.id);
    const token=++state.tokenCarga;
    state.cargando=true;
    setMsg('Cargando recomendaciones de esta atención...','info');

    try{
      const [respuestaHistorial, contextoEnriquecido] = await Promise.all([
        apiGet('listarRecomendacionesPorAtencion',{id_atencion:ctx.id}),
        enriquecerContextoDesdeServidor(ctx),
        cargarDiagnosticos(ctx.id),
        recCargarDatosImpresion()
      ]).then(resultados => [resultados[0], resultados[1]]);

      if(token !== state.tokenCarga) return null;

      ctx=contextoEnriquecido || ctx;
      state.contexto=ctx;

      const documentos=Array.isArray(respuestaHistorial)?respuestaHistorial:(Array.isArray(respuestaHistorial?.registros)?respuestaHistorial.registros:[]);
      const docs= documentos.filter(x=>txt(x?.id_atencion)===txt(ctx.id)&&txt(x?.id_recomendacion));
      const idAnterior=(txt(state.idAtencion)===txt(ctx.id))?txt(state.idRecomendacion):'';
      const nuevoAnterior=(txt(state.idAtencion)===txt(ctx.id))&&state.modoNuevo;
      const registro=docs.find(x=>txt(x.id_recomendacion)===idAnterior)||docs[0]||null;
      /* AUROSANAX FASE 13: relectura tras guardar; si se siguió escribiendo, no se borra lo nuevo. */
      if(fotoF13!==undefined && recFotoFormulario()!==fotoF13){
        state.registros=docs;
        if(registro){ state.registro=registro; state.idRecomendacion=txt(registro.id_recomendacion); }
        state.idAtencion=ctx.id;
        renderContexto(); renderFirma(); renderRecomendacionGuardada();
        setMsg('Recomendaciones guardadas. Lo que escribió después todavía no: guarde otra vez.','info');
        return registro || null;
      }
      limpiar();
      state.registros=docs;
      if(nuevoAnterior){state.modoNuevo=true;}

      if(!nuevoAnterior && registro && registro.id_recomendacion){
        aplicarRegistro(registro);
        await consultarFirmaPersistenteRecomendacion();
        if(token !== state.tokenCarga) return null;

        let precargadasIndicaciones=false;
        if(ctx.editable && !getValue('auroRecGenerales')){
          precargadasIndicaciones=await precargarIndicacionesDesdePlanSiVacio(ctx.id);
          if(token !== state.tokenCarga) return null;
        }

        setMsg(
          ctx.editable
            ? (precargadasIndicaciones
                ? 'Recomendaciones cargadas. El campo general estaba vacío y se precargaron indicaciones del Plan para revisión.'
                : 'Recomendaciones cargadas. Puede revisarlas y actualizarlas.')
            : 'Recomendaciones históricas cargadas en modo solo lectura.',
          precargadasIndicaciones ? 'info' : 'ok'
        );
      }else if(!nuevoAnterior){
        const precargadoSeguimiento = ctx.editable
          ? precargarSeguimientoDesdePlanSiVacio()
          : false;

        const precargadasIndicaciones = ctx.editable
          ? await precargarIndicacionesDesdePlanSiVacio(ctx.id)
          : false;

        if(token !== state.tokenCarga) return null;

        setMsg(
          ctx.editable
            ? ((precargadoSeguimiento || precargadasIndicaciones)
                ? 'Esta atención todavía no tiene recomendaciones guardadas. Se precargó información disponible en Plan para revisión y edición.'
                : 'Esta atención todavía no tiene recomendaciones guardadas.')
            : 'Esta atención está bloqueada y no tiene recomendaciones registradas.',
          'info'
        );
      }

      state.idAtencion=ctx.id;
      renderContexto();
      renderFirma();
      renderRecomendacionGuardada();
      state.recFotoFormulario=recFotoFormulario(); // V1.3.9: referencia para detectar cambios sin guardar
      return nuevoAnterior?null:(registro || null);
    }catch(e){
      console.error(MODULO+':',e);
      setMsg('No se pudieron cargar las recomendaciones: '+txt(e.message || e),'error');
      return null;
    }finally{
      state.cargando=false;
      /* AUROSANAX FASE 12: si se cambió de consulta mientras cargaba, se carga la que se ve (antes quedaba bloqueada). */
      const idVistaF12=txt(idAtencionActiva());
      if(token!==state.tokenCarga && idVistaF12 && idVistaF12!==idInicioF12) setTimeout(()=>cargar(true),0);
    }
  }

  /* V1.3.9 ACTUALIZAR SEGURO (manual, nunca automático)
     - No interrumpe un guardado, una carga ni una firma en proceso.
     - Si hay cambios sin guardar, pregunta antes de recargar.
     - Si no hay cambios, hace exactamente lo mismo que el botón Recargar anterior. */
  function recFotoFormulario(){
    try{ return JSON.stringify(detalleActual()); }catch(_e){ return ''; }
  }
  async function recActualizarSeguro(){
    if(state.guardando||state.cargando){
      setMsg('Espere: se está guardando o cargando la información.','info');
      return null;
    }
    const estado=txt(estadoFirma().estado).toUpperCase();
    if(['PREPARANDO','PENDIENTE','TOMADA','PROCESO','EN_PROCESO','PROCESANDO'].includes(estado)){
      setMsg('Hay una firma en proceso. Espere a que termine antes de actualizar.','info');
      return null;
    }
    const ctx=contextoAtencion();
    const foto=txt(state.recFotoFormulario);
    const cambios=!!(ctx.editable && foto && foto!==recFotoFormulario());
    if(cambios && !window.confirm('Tiene cambios sin guardar en Recomendaciones.\n\n¿Actualizar de todas formas? Se perderán esos cambios.')){
      setMsg('Actualización cancelada. Sus cambios siguen en pantalla.','info');
      return null;
    }
    return cargar(true);
  }

  function datosGuardar(){
    const ctx=state.contexto || contextoAtencion();
    const a=ctx.atencion || {};
    /* 1.14.4: la emisión es el día en que se guarda; se marca el documento con las reglas nuevas. */
    const detalle=Object.assign({},detalleActual(),{reglas_fechas:'1.14.4',fecha_emision:recHoy1144()});

    return {
      id_recomendacion:state.idRecomendacion || '',
      ...(state.modoNuevo?{forzar_nueva_recomendacion:'SI'}:{}),
      id_atencion:ctx.id || '',
      id_cita:txt(a.id_cita),
      id_paciente:txt(a.id_paciente),
      id_historia:txt(a.id_historia),
      id_medico:txt(a.id_medico),
      fecha_atencion:a.fecha_atencion || '',
      detalle_json:JSON.stringify(detalle),
      estado:'Activo'
    };
  }

  async function guardar(){
    if(state.guardando) return;

    const ctx=contextoAtencion();
    state.contexto=ctx;

    if(!ctx.id){
      setMsg('No existe una atención activa para guardar recomendaciones.','error');
      return;
    }

    if(['FIRMADA','FIRMADO'].includes(txt(estadoFirma().estado).toUpperCase())){
      setMsg('La recomendación ya está firmada y no se puede sobrescribir.','error');
      return;
    }

    if(!ctx.editable){
      setMsg('La consulta seleccionada es histórica y está protegida contra edición.','error');
      return;
    }

    const detalle=detalleActual();
    if(!tieneContenido(detalle)){
      setMsg('Ingrese al menos una recomendación, seguimiento, signo de alerta o cuidado antes de guardar.','error');
      return;
    }

    /* AUROSANAX FASE 12: si al terminar ya se ve otra consulta, no se toca lo escrito en ella. */
    const sigueF12=()=>txt(idAtencionActiva())===txt(ctx.id);
    const btn=document.getElementById('auroRecBtnGuardar');
    state.guardando=true;
    if(btn){
      btn.disabled=true;
      btn.innerHTML='<i class="bi bi-hourglass-split me-1"></i> Guardando...';
    }

    try{
      const data=datosGuardar();
      let fotoF13=recFotoFormulario();
      const r=await apiPost('guardarRecomendacion',data);

      if(!r || r.success === false){
        throw new Error(txt(r?.message || 'No se pudo guardar Recomendaciones.'));
      }

      if(!sigueF12()){
        window.dispatchEvent(new CustomEvent('aurosanax:recomendaciones-guardadas',{
          detail:{id_atencion:ctx.id,id_recomendacion:txt(r.id || r.id_recomendacion || data.id_recomendacion)}
        }));
        const tF12='Las recomendaciones de la consulta anterior se guardaron correctamente.';
        if(typeof window.iasynNotificar==='function') window.iasynNotificar(tF12,'ok',6000); else setMsg(tF12,'ok');
        return;
      }

      state.idRecomendacion=txt(r.id || r.id_recomendacion || data.id_recomendacion);
      state.modoNuevo=false;

      /* ==========================================================
         AUROSANAX RECOMENDACIONES V1.3.2 — TARJETA INMEDIATA
         ----------------------------------------------------------
         UX QUIRÚRGICA / ANTIRREGRESIVA:
         - El servidor ya confirmó el guardado antes de llegar aquí.
         - Refleja inmediatamente ESA MISMA recomendación confirmada
           en "Recomendaciones guardadas" sin esperar una segunda
           lectura de Sheets.
         - cargar(true) se conserva intacto como verificación y fuente
           autoritativa posterior.
         - No inventa IDs: solo actúa si el backend devolvió/conservó
           un id_recomendacion real.
         ========================================================== */
      if(state.idRecomendacion){
        const ahora=new Date().toISOString();
        const registroInmediato=Object.assign({},state.registro||{},data,{
          id_recomendacion:state.idRecomendacion,
          id_atencion:ctx.id,
          numero_consulta:txt(state.registro?.numero_consulta || ctx.numeroConsulta),
          actualizado_en:txt(r.actualizado_en || r.fecha_actualizacion || ahora),
          creado_en:txt(state.registro?.creado_en || r.creado_en || ahora)
        });
        if(recFotoFormulario()===fotoF13){ aplicarRegistro(registroInmediato); fotoF13=recFotoFormulario(); }
        else{ state.registro=registroInmediato; renderRecomendacionGuardada(); }
      }

      setMsg(r.actualizado ? 'Recomendaciones actualizadas correctamente.' : 'Recomendaciones guardadas correctamente.','ok');

      window.dispatchEvent(new CustomEvent('aurosanax:recomendaciones-guardadas',{
        detail:{id_atencion:ctx.id,id_recomendacion:state.idRecomendacion}
      }));

      /* Confirmación autoritativa: conserva el comportamiento previo. */
      await cargar(true,fotoF13);
    }catch(e){
      console.error(MODULO+':',e);
      setMsg((sigueF12()?'':'Recomendaciones de la consulta anterior. ')+'No se pudo guardar: '+txt(e.message || e),'error');
    }finally{
      state.guardando=false;
      if(btn){
        const ctxActual=contextoAtencion();
        btn.disabled=!(ctxActual.editable && ctxActual.id) || ['FIRMADA','FIRMADO'].includes(txt(estadoFirma().estado).toUpperCase());
        btn.innerHTML='<i class="bi bi-save2 me-1"></i> Guardar recomendaciones';
      }
    }
  }


  /* ============================================================
     AUROSANAX RECOMENDACIONES 1.1.0
     IMPRESIÓN A4 BASADA EN EL DOCUMENTO MAESTRO DE CERTIFICADOS
     ----------------------------------------------------------------
     ALCANCE QUIRÚRGICO / ANTIRREGRESIÓN
     - Sustituye ÚNICAMENTE la representación de vista/impresión.
     - Conserva guardado, detalle_json, carga, diagnósticos, atención,
       eventos, endpoints, Google Sheets, Plan y demás módulos.
     - Mantiene una sola geometría documental A4.
     - Escritorio, tablet, iPhone y Android solo escalan el visor.
     - La impresión real no hereda el zoom visual del dispositivo.
     ============================================================ */

  /* FASE 1: fuente institucional equivalente a Certificados.
     No altera datos clínicos, guardado ni firmas existentes. */
  // Logo institucional: URL de Configuracion Centro o enlace de Google Drive.
  function recLogoUrlImpresion(valor){
    const raw=String(valor||'').trim();
    if(!raw) return '';
    if(/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,/i.test(raw)) return raw;
    if(!/^https:\/\//i.test(raw)) return '';
    if(/(?:drive|docs)\.google\.com/i.test(raw)){
      const id=(raw.match(/\/d\/([a-zA-Z0-9_-]+)/)||raw.match(/[?&]id=([a-zA-Z0-9_-]+)/)||[])[1];
      if(id) return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w400';
    }
    return raw;
  }

  function recConfigInstitucional(){
    const candidatos=[
      state.configuracionImpresion,
      window.auroConfiguracionCentro,
      window.configuracionCentro,
      window.configCentro,
      window.CONFIG_CENTRO,
      window.configuracionInstitucional
    ];
    let c=candidatos.find(x=>x&&typeof x==='object'&&!Array.isArray(x))||{};
    if(c.datos&&typeof c.datos==='object') c=c.datos;
    return {
      nombre:primerTexto(c.nombre_clinica,c.nombre_centro,c.nombre_comercial,c.razon_social,'AUROSANAX'),
      subtitulo:primerTexto(c.subtitulo_clinica,c.descripcion_clinica,c.eslogan_clinica),
      razon_social:txt(c.razon_social),
      ruc:txt(c.ruc),
      direccion:primerTexto(c.direccion_clinica,c.direccion),
      ciudad:primerTexto(c.ciudad_clinica,c.ciudad),
      provincia:primerTexto(c.provincia_clinica,c.provincia),
      pais:primerTexto(c.pais_clinica,c.pais),
      telefono:primerTexto(c.telefono_clinica,c.whatsapp_clinica,c.telefono,c.whatsapp),
      email:primerTexto(c.email_clinica,c.correo_clinica,c.email,c.correo),
      web:primerTexto(c.sitio_web_clinica,c.web_clinica,c.web),
      logo:recLogoUrlImpresion(primerTexto(c.logo_url,c.logo_drive_url,c.logo)),
      colorPrincipal:primerTexto(c.color_principal,'#8b1e5a')
    };
  }

  async function recCargarDatosImpresion(){
    // Mismo origen que Certificados: obtenerConfiguracion + listarMedicosActivos.
    // Una falla no debe bloquear la consulta clínica ni la firma.
    const [config,medicos]=await Promise.allSettled([
      apiGet('obtenerConfiguracion'),
      apiGet('listarMedicosActivos')
    ]);
    if(config.status==='fulfilled' && config.value && typeof config.value==='object'){
      const c=config.value;
      const datos=(c.datos&&typeof c.datos==='object')?c.datos:c;
      const globales=[window.auroConfiguracionCentro,window.configuracionCentro,window.configCentro,window.CONFIG_CENTRO,window.configuracionInstitucional]
        .find(x=>x&&typeof x==='object'&&!Array.isArray(x))||{};
      state.configuracionImpresion=Object.assign({},globales,datos);
    }
    if(medicos.status==='fulfilled'){
      const r=medicos.value;
      const lista=Array.isArray(r)?r:(Array.isArray(r?.data)?r.data:(Array.isArray(r?.medicos)?r.medicos:(Array.isArray(r?.registros)?r.registros:[])));
      if(lista.length) state.medicosImpresion=lista;
    }
  }

  function recNombreCompleto(obj){
    obj=obj||{};
    return primerTexto(
      obj.nombre_completo,
      obj.nombre,
      [obj.nombres,obj.apellidos].filter(Boolean).join(' ')
    ).replace(/\s+/g,' ').trim();
  }

  function recPacienteImpresion(ctx){
    const a=ctx?.atencion||{};
    const id=txt(ctx?.idPaciente||a.id_paciente);
    let p=null;

    try{
      if(typeof window.getPacienteActivo==='function'){
        const x=window.getPacienteActivo();
        const xid=txt(x?.id_paciente||x?.id);
        if(x && (!id || !xid || xid===id)) p=x;
      }
    }catch(e){}

    if(!p){
      const listas=[window.patients,window.pacientes,window.listaPacientes].filter(Array.isArray);
      for(const lista of listas){
        p=lista.find(x=>txt(x?.id_paciente||x?.id)===id)||null;
        if(p) break;
      }
    }

    p=p||{};
    return {
      nombre:recNombreCompleto(p)||nombrePacienteDesdeContexto(a)||'Paciente',
      documento:primerTexto(p.numero_documento,p.cedula,p.documento,p.identificacion,a.numero_documento,a.cedula,a.identificacion),
      telefono:primerTexto(p.telefono,p.whatsapp,a.telefono,a.whatsapp)
    };
  }

  function recMedicoImpresion(ctx){
    const a=ctx?.atencion||{};
    const id=txt(ctx?.idMedico||a.id_medico);
    const listas=[
      state.medicosImpresion,
      window.medicos,
      window.medicosActivos,
      window.listaMedicos,
      window.configuracionMedicos,
      window.medicosConfiguracion
    ].filter(Array.isArray);
    let m=null;
    for(const lista of listas){
      m=lista.find(x=>txt(x?.id_medico||x?.id||x?.codigo)===id)||null;
      if(m) break;
    }
    m=m||{};
    return {
      nombre:recNombreCompleto(m)||nombreMedicoDesdeContexto(a)||'Profesional tratante',
      especialidad:primerTexto(m.especialidad_principal,m.especialidad,m.especialidad_medica,a.especialidad,a.medico_especialidad),
      registro_msp:primerTexto(m.registro_msp,m.msp,m.registro_profesional),
      registro_senescyt:primerTexto(m.registro_senescyt,m.senescyt),
      email:primerTexto(m.email,m.correo)
    };
  }

  /* 1.14.4: fechas de emisión y de atención (hora de Ecuador). */
  function recDia1144(v){
    const s=txt(v);
    if(!s) return '';
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if(/^\d{4}-\d{2}-\d{2}T00:00(?::00(?:\.0+)?)?Z$/.test(s)) return s.slice(0,10);   /* 1.14.10: «AAAA-MM-DDT00:00:00Z» = fecha sin hora guardada por Google a medianoche de Greenwich → se toma el día tal cual (antes restaba 5 h y salía un día antes). */
    if(/^\d{4}-\d{2}-\d{2}T/.test(s)&&/(Z|[+-]\d{2}:?\d{2})$/.test(s)){
      const d=new Date(s);
      if(!Number.isNaN(d.getTime())){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}catch(_e){}}
    }
    const m=s.match(/^(\d{4}-\d{2}-\d{2})/); if(m) return m[1];
    const m2=s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if(m2) return `${m2[3]}-${m2[2]}-${m2[1]}`;
    return '';
  }
  function recHoy1144(){
    try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
    catch(_e){return new Date().toISOString().slice(0,10);}
  }

  function recFechaDocumento(v){
    const raw=txt(v);
    const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m?`${m[3]}/${m[2]}/${m[1]}`:(raw||'—');
  }

  function recListaHTML(items){
    const arr=(items||[]).filter(Boolean);
    return arr.length
      ? `<ul class="ar-doc-list">${arr.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`
      : '';
  }

  function recRecomendacionesHTML(texto){
    const raw=txt(texto);
    if(!raw) return '';
    // Preservar párrafos; solo convertir en viñetas las líneas que ya las contienen.
    return raw.split(/\n\s*\n/).map(parrafo=>{
      const lineas=parrafo.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(!lineas.length) return '';
      const lista=lineas.every(x=>/^(?:[-*•]|\d+[.)])\s+/.test(x));
      return lista
        ? `<ul class="ar-doc-list ar-rec-list">${lineas.map(x=>`<li>${esc(x.replace(/^(?:[-*•]|\d+[.)])\s+/,''))}</li>`).join('')}</ul>`
        : `<p class="ar-rec-text">${lineas.map(esc).join('<br>')}</p>`;
    }).join('');
  }

  // SVG autónomos: la impresión y el motor de firma no dependen de Bootstrap Icons.
  function recIconoContacto(tipo){
    const rutas={
      ubicacion:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
      telefono:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.8L7.1 10a16 16 0 0 0 6.9 6.9l1.5-1.9a2 2 0 0 1 1.8-.6l3 .5a2 2 0 0 1 1.7 2Z"/>',
      correo:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 6 10 7 10-7"/>',
      web:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>'
    };
    return `<svg class="ar-contact-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${rutas[tipo]||''}</svg>`;
  }
  function recLineaContacto(tipo,valor){
    return valor ? `<div class="ar-contact-row">${recIconoContacto(tipo)}<span>${esc(valor)}</span></div>` : '';
  }

  /* V1.3.5 — Medición real en un documento A4 aislado.
     Una sola hoja: se devuelve HTML sin modificar. Cuando el contenido
     natural supera 273 mm, se habilita paginación fluida para hojas 2+.
     Sin persistencia, red ni modificaciones del motor de firma. */
  function recPaginacionInteligente(html){
    let marco=null;
    try{
      marco=document.createElement('iframe');
      marco.setAttribute('aria-hidden','true');
      marco.setAttribute('tabindex','-1');
      marco.style.cssText='position:fixed;left:-10000px;top:0;width:180mm;height:273mm;visibility:hidden;pointer-events:none;border:0';
      document.body.appendChild(marco);
      const d=marco.contentDocument;
      if(!d) return html;
      // Medir sin min-height ni desplazamiento automático del pie.
      const css=recEstilosImpresion();
      d.open();
      d.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'+css+
        '.ar-paper{display:block!important;min-height:0!important}.ar-firma-area{margin-top:0!important}'+
        '</style></head><body>'+html+'</body></html>');
      d.close();
      const papel=d.querySelector('.ar-paper');
      if(!papel) return html;
      const regla=d.createElement('div');
      regla.style.cssText='position:absolute;width:1mm;height:1mm;visibility:hidden';
      d.body.appendChild(regla);
      const pxmm=regla.getBoundingClientRect().height||3.779527559;
      const altura=papel.getBoundingClientRect().height;
      // Margen pequeño de seguridad ante diferencias de redondeo de impresión.
      const variasPaginas=altura>(273-2)*pxmm;
      return variasPaginas
        ? html.replace('<article class="ar-paper"','<article class="ar-paper ar-multipagina"')
        : html;
    }catch(error){
      console.warn(MODULO+': medición A4 no disponible; se conserva impresión original.',error);
      return html;
    }finally{if(marco) marco.remove();}
  }

  /* V1.4.0 — FIRMA ANCLADA (mismo patrón aprobado de IASYN 2 V1.5.2).
     - Arma páginas A4 reales (cuerpo 263 mm) midiendo en un iframe aislado.
     - Llena cada hoja; el pie de firma va SOLO en la última, anclado abajo.
     - Si el final no cabe con la firma, pasa el último bloque a la hoja nueva.
     - Vista previa, impresión y motor de firma usan EXACTAMENTE este HTML.
     - Ante cualquier fallo de medición, vuelve al comportamiento anterior
       (recPaginacionInteligente), sin perder texto ni tocar la firma. */
  function recPaginarFirmaAnclada(html,limitesHoja,info,escala){
    if(typeof document==='undefined'||!document.body||window.AUROSANAX_REC_PAGINACION_FLUIDA===true){
      return recPaginacionInteligente(html);
    }
    let marco=null;
    try{
      marco=document.createElement('iframe');
      marco.setAttribute('aria-hidden','true');marco.setAttribute('tabindex','-1');
      marco.style.cssText='position:fixed;left:-10000px;top:0;width:180mm;height:273mm;visibility:hidden;pointer-events:none;border:0';
      document.body.appendChild(marco);
      const d=marco.contentDocument;
      if(!d) return recPaginacionInteligente(html);
      d.open();
      d.write('<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><style>'+recEstilosImpresion()+
        '.ar-page{width:100%!important;height:263mm!important;min-height:263mm!important;max-height:263mm!important;display:flex!important;flex-direction:column!important;overflow:visible!important;break-after:page;page-break-after:always}'+
        '.ar-page-main{width:100%;flex:0 0 auto;display:flow-root}.ar-page .ar-firma-area{padding-top:18mm!important;margin-top:auto!important}'+
        '</style></head><body></body></html>');
      d.close();
      const plantilla=d.createElement('template');plantilla.innerHTML=html;
      const origen=plantilla.content.querySelector('.ar-paper');
      const footerOriginal=origen&&origen.querySelector(':scope > .ar-firma-area');
      if(!origen||!footerOriginal) return recPaginacionInteligente(html);
      const raiz=d.createElement('div');raiz.className='ar-paginas';d.body.appendChild(raiz);
      /* REPARTO EQUILIBRADO V1: escala opcional de letra (solo la pide recRepartoEquilibradoV1). */
      if(typeof escala==='number'&&escala>1.001&&escala<=1.25) raiz.style.setProperty('--ar-e',escala.toFixed(3));
      let paginaActual=null,cuerpoActual=null,seccionActual=null;
      const paginas=[];
      const crearPagina=()=>{
        paginaActual=d.createElement('article');paginaActual.className='ar-paper ar-page';
        paginaActual.style.cssText=origen.style.cssText;
        cuerpoActual=d.createElement('div');cuerpoActual.className='ar-page-main';
        paginaActual.appendChild(cuerpoActual);raiz.appendChild(paginaActual);
        paginas.push(paginaActual);seccionActual=null;return paginaActual;
      };
      crearPagina();
      const mm=d.createElement('div');mm.style.cssText='height:1mm;width:1mm;position:absolute;visibility:hidden';d.body.appendChild(mm);
      const pxmm=mm.getBoundingClientRect().height||3.779527559;mm.remove();
      const tempFooter=footerOriginal.cloneNode(true);tempFooter.style.marginTop='0';tempFooter.style.paddingTop='18mm';tempFooter.style.paddingBottom='8mm';
      paginaActual.appendChild(tempFooter);
      const altoFooter=tempFooter.getBoundingClientRect().height;
      tempFooter.remove();
      const maximo=(263*pxmm)-(4*pxmm); // 259 mm de texto clínico por hoja.
      /* REPARTO EQUILIBRADO V1: límite opcional por hoja (solo lo usa
         recRepartoEquilibradoV1). Sin límites = exactamente igual que antes. */
      const limiteHoja=()=>{const v=limitesHoja&&limitesHoja[paginas.length-1];return (typeof v==='number'&&v>0&&v<maximo)?v:maximo;};
      const cabe=()=>cuerpoActual.getBoundingClientRect().height<=limiteHoja()+0.5;
      const intentar=(n,padre)=>{padre.appendChild(n);if(cabe()) return true;n.remove();return false;};
      const moverPagina=()=>crearPagina();
      function textoElemento(el){
        return Array.from(el.childNodes).map(n=>n.nodeName==='BR'?'\n':(n.textContent||'')).join('');
      }
      function dividirTexto(elemento,padreNuevo){
        const restante=textoElemento(elemento);
        if(!restante) return '';
        const partes=restante.split(/(\s+)/).filter(x=>x!=='');
        let lo=1,hi=partes.length,mejor=0;
        const candidato=elemento.cloneNode(false);
        padreNuevo.appendChild(candidato);
        while(lo<=hi){
          const mid=(lo+hi)>>1;
          candidato.textContent=partes.slice(0,mid).join('');
          if(cabe()){mejor=mid;lo=mid+1;}else hi=mid-1;
        }
        candidato.remove();
        if(!mejor) return restante;
        // Sin líneas sueltas: al cortar un párrafo, quedan al menos ~2 renglones
        // en cada hoja; si no se puede, el párrafo pasa completo a la siguiente.
        const MIN_CARACTERES=170;
        while(mejor>0&&partes.slice(mejor).join('').trim().length>0&&partes.slice(mejor).join('').trim().length<MIN_CARACTERES) mejor--;
        if(!mejor||partes.slice(0,mejor).join('').trim().length<MIN_CARACTERES) return restante;
        /* REPARTO EQUILIBRADO V1: en el reparto equilibrado se corta de
           preferencia tras un punto final y, si no, al final de un renglón
           (nunca a media palabra). El reparto normal corta igual que antes. */
        if(limitesHoja||escala){
          const largoMejor=partes.slice(0,mejor).join('').length;
          const valido=k=>partes.slice(0,k).join('').trim().length>=MIN_CARACTERES&&partes.slice(k).join('').trim().length>=MIN_CARACTERES;
          let oracion=0,renglon=0;
          for(let k=mejor;k>1;k--){
            if(partes.slice(0,k).join('').length<largoMejor*0.6) break;
            if(!/^\s+$/.test(partes[k-1])) continue;
            const previo=partes[k-2]||'';
            if(!oracion&&/[.:;]$/.test(previo)&&valido(k)) oracion=k;
            if(!renglon&&/\n/.test(partes[k-1])&&valido(k)) renglon=k;
            if(oracion) break;
          }
          if(oracion) mejor=oracion; else if(renglon) mejor=renglon;
          else{
            /* Corte a mitad de oración: que la hoja siguiente no empiece con
               un pedacito suelto (p. ej. «y ecográficas.»): pasar al menos
               ~1 renglón de esa oración. */
            const resto=partes.slice(mejor).join('');
            const fin=resto.search(/[.:;](\s|$)/);
            if(fin>=0&&fin<80){
              let k=mejor;
              while(k>1&&partes.slice(k).join('').search(/[.:;](\s|$)/)<80) k--;
              if(k<mejor&&valido(k)&&partes.slice(0,k).join('').length>=largoMejor*0.6) mejor=k;
            }
          }
        }
        const pedazo=elemento.cloneNode(false);pedazo.textContent=partes.slice(0,mejor).join('');pedazo.classList.add('ar-parrafo-fragmento');
        padreNuevo.appendChild(pedazo);
        return partes.slice(mejor).join('');
      }
      function agregarNormal(node){
        if(intentar(node.cloneNode(true),cuerpoActual)) return;
        if(cuerpoActual.children.length) moverPagina();
        if(intentar(node.cloneNode(true),cuerpoActual)) return;
        if(node.tagName==='P'){
          let restante=textoElemento(node),n=0;
          while(restante){
            if(++n>300) throw new Error('Párrafo excesivo para impresión');
            const frag=node.cloneNode(false);frag.textContent=restante;
            if(intentar(frag,cuerpoActual)) break;
            const nuevo=dividirTexto(frag,cuerpoActual);
            if(nuevo===restante){moverPagina();continue;}
            restante=nuevo;if(restante) moverPagina();
          }
        }else{
          cuerpoActual.appendChild(node.cloneNode(true));moverPagina();
        }
      }
      function nuevaSeccion(template,continuacion){
        const s=template.cloneNode(false);
        if(!continuacion){const h=template.querySelector(':scope > h3');if(h) s.appendChild(h.cloneNode(true));}
        cuerpoActual.appendChild(s);seccionActual=s;return s;
      }
      function agregarParrafoSeccion(node,seccionPlantilla){
        if(intentar(node.cloneNode(true),seccionActual)) return;
        const espacioRestante=limiteHoja()-cuerpoActual.getBoundingClientRect().height;
        if(espacioRestante<65){
          if(seccionActual.children.length<=1&&seccionActual.querySelector('h3')){
            seccionActual.remove();moverPagina();nuevaSeccion(seccionPlantilla,false);
          }else{moverPagina();nuevaSeccion(seccionPlantilla,true);}
          if(intentar(node.cloneNode(true),seccionActual)) return;
        }
        let restante=textoElemento(node),n=0;
        while(restante){
          if(++n>300) throw new Error('Contenido excesivo para impresión');
          const p=node.cloneNode(false);p.textContent=restante;
          if(intentar(p,seccionActual)) break;
          const nuevo=dividirTexto(p,seccionActual);
          if(nuevo===restante){moverPagina();nuevaSeccion(seccionPlantilla,true);continue;}
          restante=nuevo;
          if(restante){moverPagina();nuevaSeccion(seccionPlantilla,true);}
        }
      }
      function agregarLista(lista,template){
        let grupo=null;
        const abrir=()=>{grupo=lista.cloneNode(false);seccionActual.appendChild(grupo);};
        abrir();
        Array.from(lista.children).forEach(item=>{
          if(intentar(item.cloneNode(true),grupo)) return;
          if(!grupo.children.length) grupo.remove();
          const encabezadoHuerfano=seccionActual.children.length===1&&seccionActual.firstElementChild.tagName==='H3';
          if(encabezadoHuerfano) seccionActual.remove();
          moverPagina();nuevaSeccion(template,!encabezadoHuerfano);abrir();
          if(intentar(item.cloneNode(true),grupo)) return;
          let resto=textoElemento(item),n=0;
          while(resto){
            if(++n>300) throw new Error('Lista excesiva para impresión');
            const p=item.cloneNode(false);p.textContent=resto;
            if(intentar(p,grupo)) break;
            const nuevo=dividirTexto(p,grupo);
            if(nuevo===resto){moverPagina();nuevaSeccion(template,true);abrir();continue;}
            resto=nuevo;
            if(resto){moverPagina();nuevaSeccion(template,true);abrir();}
          }
        });
      }
      Array.from(origen.children).forEach(node=>{
        if(node===footerOriginal) return;
        if(!node.classList.contains('ar-section')){agregarNormal(node);return;}
        nuevaSeccion(node,false);
        Array.from(node.children).filter(x=>x.tagName!=='H3').forEach(sub=>{
          if(sub.tagName==='UL'||sub.tagName==='OL') agregarLista(sub,node);
          else agregarParrafoSeccion(sub,node);
        });
      });
      // Reserva del pie SOLO en la última hoja; si no cabe, el último bloque
      // pasa a una hoja nueva junto con la firma (nunca firma sola ni cortada).
      const maximaFinal=(263*pxmm)-(11*pxmm);
      if(cuerpoActual.getBoundingClientRect().height+altoFooter>maximaFinal){
        const anterior=cuerpoActual;
        moverPagina();
        const destino=cuerpoActual;
        const ultimo=anterior.lastElementChild;
        if(!ultimo) throw new Error('No hay contenido clínico para acompañar la firma');
        if(ultimo.classList.contains('ar-section')&&ultimo.children.length>1){
          const pieza=ultimo.lastElementChild;
          const copia=ultimo.cloneNode(false);
          if(ultimo.children.length===2&&ultimo.firstElementChild.tagName==='H3'){
            copia.appendChild(ultimo.firstElementChild);
          }
          copia.appendChild(pieza);
          destino.appendChild(copia);
          if(!ultimo.children.length) ultimo.remove();
          else if(ultimo.children.length===1&&ultimo.firstElementChild.tagName==='H3'){
            copia.prepend(ultimo.firstElementChild);ultimo.remove();
          }
        }else{
          destino.appendChild(ultimo);
        }
        if(!destino.textContent.trim()||destino.getBoundingClientRect().height+altoFooter>maximaFinal+0.5){
          throw new Error('El último bloque no cabe junto a la firma; se usa el flujo anterior');
        }
      }
      /* V1.4.0 — Reparto inteligente: la última hoja nunca queda con una o dos
         líneas sueltas. Si tiene menos de ~7 renglones, se traen párrafos
         completos de la hoja anterior (sin dejarla vacía ni con título
         huérfano), siempre que quepan junto a la firma. */
      const minimoUltima=32*pxmm;
      let vueltas=0;
      while(paginas.length>1&&cuerpoActual.getBoundingClientRect().height<minimoUltima&&vueltas++<12){
        const ant=paginas[paginas.length-2].querySelector('.ar-page-main');
        const ult=ant.lastElementChild;
        if(!ult) break;
        const esSeccion=ult.classList.contains('ar-section');
        const pieza=esSeccion?ult.lastElementChild:ult;
        if(!pieza||pieza.tagName==='H3') break;
        let destino=null,creado=false;
        if(esSeccion){
          const primero=cuerpoActual.firstElementChild;
          if(primero&&primero.className===ult.className&&!primero.querySelector(':scope > h3')) destino=primero;
          else{destino=ult.cloneNode(false);cuerpoActual.prepend(destino);creado=true;}
          destino.prepend(pieza);
        }else{
          cuerpoActual.prepend(pieza);
        }
        let titulo=null;
        if(esSeccion&&ult.children.length===1&&ult.firstElementChild.tagName==='H3'){
          titulo=ult.firstElementChild;destino.prepend(titulo);
        }
        const anteriorVacia=!ant.textContent.trim()||(esSeccion&&!ult.children.length&&ant.children.length===1);
        if(anteriorVacia||cuerpoActual.getBoundingClientRect().height+altoFooter>maximaFinal+0.5){
          // Revertir este paso: no cabe o vaciaría la hoja anterior.
          if(titulo) ult.appendChild(titulo);
          if(esSeccion){ult.appendChild(pieza);if(creado) destino.remove();}
          else ant.appendChild(pieza);
          break;
        }
        if(esSeccion&&!ult.children.length) ult.remove();
      }
      const pieFinal=footerOriginal.cloneNode(true);pieFinal.style.paddingBottom='8mm';paginaActual.appendChild(pieFinal);
      // Validaciones: una sola firma, en la última hoja, sin hojas vacías.
      if(raiz.querySelectorAll('.ar-firma-area').length!==1||!paginas[paginas.length-1].querySelector('.ar-firma-area')){
        throw new Error('Firma no única o fuera de la última hoja');
      }
      if(paginas.some(p=>!p.querySelector('.ar-page-main').textContent.trim())){
        throw new Error('Se generó una hoja sin contenido clínico');
      }
      /* REPARTO EQUILIBRADO V1: «Página X de N» abajo al centro, solo con 2+ hojas.
         Posición absoluta: no cambia el reparto ni la posición de la firma. */
      if(paginas.length>1){
        paginas.forEach((pag,i)=>{
          const num=d.createElement('div');num.className='ar-num-pagina';
          num.textContent='Página '+(i+1)+' de '+paginas.length;pag.appendChild(num);
        });
      }
      if(info){
        info.ok=true;info.pxmm=pxmm;info.altoFooter=altoFooter;info.maximo=maximo;
        info.alturas=paginas.map(p=>p.querySelector('.ar-page-main').getBoundingClientRect().height);
      }
      return raiz.outerHTML;
    }catch(e){
      console.warn(MODULO+': firma anclada no disponible; se conserva la paginación anterior.',e);
      return recPaginacionInteligente(html);
    }finally{if(marco) marco.remove();}
  }

  /* ============================================================
     AUROSANAX | RECOMENDACIONES REPARTO EQUILIBRADO V1 (22/11/2026)
     Cuando el documento ocupa 2 o más hojas, evita hojas con mucho blanco
     (antes un bloque grande pasaba entero a la hoja de la firma).
     - Cada bloque queda en su lugar y en su orden; la firma sigue SOLO en
       la última hoja, anclada abajo; no se crean hojas extra.
     - Si sobra espacio, agranda un poco la letra y los espacios (máx. 1,22 =
       ~11 pt) sin agregar hojas; luego llena primero las hojas (como Órdenes)
       y a la última pasa solo el resto, con la firma (mín. ~7 renglones).
     - «Página X de N» abajo al centro y, en la vista previa, hojas separadas.
     - Corta de preferencia tras un punto final o al final de un renglón.
     - Si nada mejora, devuelve EXACTAMENTE el reparto anterior.
     - Documentos de una sola hoja: sin cambios.
     - Apagado de emergencia: window.AUROSANAX_REC_REPARTO_EQUILIBRADO = false
  ============================================================ */
  function recRepartoEquilibradoV1(html){
    const info0={};
    const base=recPaginarFirmaAnclada(html,null,info0);
    if(window.AUROSANAX_REC_REPARTO_EQUILIBRADO===false) return base;
    try{
      if(!info0.ok||!Array.isArray(info0.alturas)||info0.alturas.length<2) return base;
      const N=info0.alturas.length,px=info0.pxmm||3.779527559,maximo=info0.maximo;
      const prueba=(limites,escala)=>{
        const inf={};const r=recPaginarFirmaAnclada(html,limites,inf,escala);
        return (inf.ok&&Array.isArray(inf.alturas)&&inf.alturas.length===N)?{html:r,inf:inf}:null;
      };
      /* Llenado de las hojas que NO son la última (fracción de la hoja). */
      const llenadoMin=inf=>Math.min.apply(null,inf.alturas.slice(0,-1))/maximo;
      const sumaPrevias=inf=>inf.alturas.slice(0,-1).reduce((a,b)=>a+b,0);
      const minimoUltima=32*px; // la firma siempre acompañada (~7 renglones)
      /* 1) Letra: la mayor escala (hasta 1,22 ≈ 11 pt) que NO agrega hojas. */
      let escala=1,punto={html:base,inf:info0};
      for(const e of [1.22,1.18,1.14,1.10,1.06,1.03]){
        const r=prueba(null,e);
        if(r){escala=e;punto=r;break;}
      }
      /* 2) Llenar primero: la penúltima hoja se llena lo más posible (corte
            tras un punto final); a la última pasa solo el resto con la firma. */
      let mejor=null;
      const considerar=r=>{
        if(!r||r.inf.alturas[N-1]<minimoUltima) return;
        if(!mejor||sumaPrevias(r.inf)>sumaPrevias(mejor.inf)+0.5) mejor=r;
      };
      considerar(punto);
      for(let T=maximo;T>=maximo*0.4;T-=5*px){
        if(mejor&&T<mejor.inf.alturas[N-2]) break; // ya no puede quedar más llena
        const limites=[];for(let i=0;i<N-1;i++) limites.push(i===N-2?T:maximo);
        considerar(prueba(limites,escala>1?escala:undefined));
      }
      if(!mejor) mejor=punto;
      /* 3) Solo se usa si no deja las primeras hojas más vacías que antes. */
      if(mejor===punto&&escala===1) return base;
      if(llenadoMin(mejor.inf)>=llenadoMin(info0)-0.01) return mejor.html;
      return base;
    }catch(e){
      console.warn(MODULO+': reparto equilibrado no disponible; se conserva el reparto anterior.',e);
      return base;
    }
  }
  /* FIN RECOMENDACIONES REPARTO EQUILIBRADO V1 */

  function recDocumentoHTML(){
    const ctx=state.contexto||contextoAtencion();
    const a=ctx.atencion||{};
    const d=detalleActual();
    const cfg=recConfigInstitucional();
    const paciente=recPacienteImpresion(ctx);
    const medico=recMedicoImpresion(ctx);

    const alertas=ALERTAS
      .filter(([k])=>(d.signos_alerta?.seleccionados||[]).includes(k))
      .map(([,l])=>l);

    const infeccion=INFECCION
      .filter(([k])=>(d.signos_infeccion?.seleccionados||[]).includes(k))
      .map(([,l])=>l);

    const dx=state.diagnosticos.map(x=>({
      codigo:cie10Visual(x.codigo_cie10||x.codigo||x.cie10),
      nombre:txt(x.descripcion||x.nombre||x.diagnostico)
    })).filter(x=>x.codigo||x.nombre);

    const fechaAntes1144=recFechaDocumento(
      a.fecha_atencion||a.fecha_consulta||a.creado_en||new Date().toISOString().slice(0,10)
    );
    /* 1.14.4: arriba va la fecha de EMISIÓN. Documento nuevo (sin guardar) = hoy;
       guardado con las reglas nuevas = su día de emisión; guardado antes = igual que siempre. */
    const det1144=parseDetalle(state.registro?.detalle_json);
    const nuevo1144=!txt(state.idRecomendacion||state.registro?.id_recomendacion);
    const reglas1144=nuevo1144||det1144.reglas_fechas==='1.14.4';
    const fecha=reglas1144
      ? recFechaDocumento(nuevo1144?recHoy1144():(recDia1144(det1144.fecha_emision)||recHoy1144()))
      : fechaAntes1144;
    const diaAt1144=recDia1144(a.fecha_atencion||a.fecha_consulta);
    const realizada1144=(reglas1144&&diaAt1144)?` realizada el <b>${esc(recFechaDocumento(diaAt1144))}</b>`:'';

    const ubicacion=[cfg.direccion,[cfg.ciudad,cfg.provincia,cfg.pais].filter(Boolean).join(', ')]
      .filter(Boolean).join(' · ');
    const registros=[
      medico.registro_msp ? 'MSP: '+medico.registro_msp : '',
      medico.registro_senescyt ? 'SENESCYT: '+medico.registro_senescyt : ''
    ].filter(Boolean);

    const logo=cfg.logo
      ? `<div class="ar-logo-wrap"><img class="ar-logo" src="${esc(cfg.logo)}" alt="Logotipo institucional" onerror="this.closest('.ar-doc-head').classList.add('ar-doc-head-no-logo');this.parentElement.remove()"></div>`
      : '';

    const seguimiento=[
      d.seguimiento?.proxima_cita ? `<div class="ar-line"><b>PRÓXIMO CONTROL:</b> ${esc(recFechaDocumento(d.seguimiento.proxima_cita))}</div>` : '',
      d.seguimiento?.motivo ? `<div class="ar-line"><b>MOTIVO DEL CONTROL:</b> ${esc(d.seguimiento.motivo)}</div>` : ''
    ].filter(Boolean).join('');

    const bloques=[
      (alertas.length||txt(d.signos_alerta?.otros)) ? `
        <section class="ar-section">
          <h3>SIGNOS DE ALERTA</h3>
          ${recListaHTML(alertas)}
          ${d.signos_alerta?.otros?`<p>${esc(d.signos_alerta.otros)}</p>`:''}
        </section>` : '',
      (infeccion.length||txt(d.signos_infeccion?.otros)) ? `
        <section class="ar-section">
          <h3>SIGNOS DE INFECCIÓN</h3>
          ${recListaHTML(infeccion)}
          ${d.signos_infeccion?.otros?`<p>${esc(d.signos_infeccion.otros)}</p>`:''}
        </section>` : '',
      txt(d.dieta_cuidados) ? `
        <section class="ar-section ar-section-dieta">
          <h3>DIETA Y CUIDADOS</h3>
          ${recRecomendacionesHTML(d.dieta_cuidados)}
        </section>` : '',
      txt(d.recomendaciones_generales) ? `
        <section class="ar-section ar-section-recomendaciones">
          <h3>RECOMENDACIONES GENERALES</h3>
          ${recRecomendacionesHTML(d.recomendaciones_generales)}
        </section>` : ''
    ].filter(Boolean).join('');

    return recRepartoEquilibradoV1(`<article class="ar-paper" style="--ar-color:${esc(cfg.colorPrincipal)}">
      <header class="ar-doc-head${logo ? '' : ' ar-doc-head-no-logo'}">
        ${logo}
        <div>
          <div class="ar-brand">${esc(cfg.nombre)}</div>
          ${(medico.especialidad||cfg.subtitulo)?`<div class="ar-brand-sub">${esc(medico.especialidad||cfg.subtitulo)}</div>`:''}
        </div>
        <div class="ar-doc-date">${cfg.ciudad ? `${esc(cfg.ciudad)}, ` : ''}${esc(fecha)}</div>
      </header>

      <h1>RECOMENDACIONES MÉDICAS</h1>

      <p class="ar-intro">Se emiten las siguientes recomendaciones para <b>${esc(paciente.nombre)}</b>${paciente.documento?`, con documento de identidad <b>${esc(paciente.documento)}</b>`:''}, correspondientes a la ${ctx.numeroConsulta?`consulta #${esc(ctx.numeroConsulta)}`:'atención clínica seleccionada'}${realizada1144}, atendida por <b>${esc(medico.nombre)}</b>.</p>

      <div class="ar-lines">
        ${medico.especialidad?`<div class="ar-line"><b>ESPECIALIDAD:</b> ${esc(medico.especialidad)}</div>`:''}
        ${seguimiento}
      </div>

      ${dx.length?`
        <section class="ar-dx">
          <h3>DIAGNÓSTICO(S) CIE-10:</h3>
          ${dx.map(x=>`<div class="ar-dx-row">${x.codigo?`<b>${esc(x.codigo)}</b>${x.nombre?' · ':''}`:''}${esc(x.nombre)}</div>`).join('')}
        </section>`:''}

      ${bloques||'<p>No se registraron recomendaciones clínicas para imprimir.</p>'}

      <footer class="ar-firma-area">
        <div class="ar-centro-contacto">
          ${recLineaContacto('ubicacion',ubicacion)}
          ${recLineaContacto('correo',cfg.email)}
          ${recLineaContacto('telefono',cfg.telefono)}
          ${recLineaContacto('web',cfg.web)}
          ${cfg.razon_social?`<div class="ar-contact-legal">${esc(cfg.razon_social)}${cfg.ruc?' · RUC '+esc(cfg.ruc):''}</div>`:''}
        </div>
        <div class="ar-sign">
          <div class="ar-sign-line"></div>
          <b>${esc(medico.nombre)}</b>
          ${medico.especialidad?`<br><span>${esc(medico.especialidad)}</span>`:''}
          ${registros.map(x=>`<br><span>${esc(x)}</span>`).join('')}
          ${medico.email?`<br><span>${esc(medico.email)}</span>`:''}
          <br><span>Firma y sello</span>
        </div>
      </footer>
    </article>`);
  }

  /*
    AUROSANAX RECOMENDACIONES V1.1.5 — PAGINACIÓN A4 ANTIRREGRESIVA
    ----------------------------------------------------------------
    - Corrige el espacio vacío artificial antes de Recomendaciones Generales.
    - El bloque largo de recomendaciones puede continuar entre páginas.
    - La firma permanece unida y pasa al flujo natural al final del documento.
    - No modifica guardado, detalle_json, endpoints, Plan, Diagnósticos ni Sheets.
  */
  function recEstilosImpresion(){
    return `
@page{size:A4 portrait;margin:12mm 15mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif}
body{overflow-x:hidden}
.ar-paper{width:100%;max-width:100%;min-width:0;min-height:273mm;display:flex;flex-direction:column;margin:0;padding:0;background:#fff;position:relative}
.ar-paper,.ar-paper *{min-width:0}
.ar-paper p,.ar-paper span,.ar-paper b,.ar-paper div{overflow-wrap:anywhere;word-break:normal}
.ar-doc-head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;border-bottom:2.5px solid var(--ar-color,#8b1e5a);padding-bottom:9px}
.ar-doc-head-no-logo{grid-template-columns:minmax(0,1fr) auto}
.ar-logo-wrap{width:55px;height:55px;display:grid;place-items:center;border-radius:10px;overflow:hidden}
.ar-logo{max-width:100%;max-height:100%;object-fit:contain}
.ar-brand{font-size:18.5px;font-weight:950;color:var(--ar-color,#8b1e5a);letter-spacing:.035em}
.ar-brand-sub{font-size:10.5px;color:#667085;margin-top:2px}
.ar-doc-date{text-align:right;font-size:11px;font-weight:700;white-space:nowrap}
.ar-paper h1{text-align:center;font-size:18px;margin:21px 0 23px;letter-spacing:.05em}
.ar-paper p{font-size:12.1px;line-height:1.58;text-align:justify;margin:0 0 10px;white-space:pre-wrap}
.ar-intro{margin-bottom:14px!important}
.ar-lines{display:grid;gap:5px;margin:12px 0}
.ar-line{font-size:12px;line-height:1.42}
.ar-line b{display:inline-block;min-width:120px}
.ar-section,.ar-dx{margin:14px 0;break-inside:avoid;page-break-inside:avoid}
.ar-section-recomendaciones{break-inside:auto;page-break-inside:auto}
.ar-section-recomendaciones h3{break-after:avoid;page-break-after:avoid}
.ar-section-recomendaciones .ar-rec-list{break-inside:auto;page-break-inside:auto}
.ar-section-recomendaciones .ar-rec-list li{break-inside:avoid;page-break-inside:avoid}
.ar-section h3,.ar-dx h3{font-size:12px;margin:0 0 6px;font-weight:900}
.ar-dx-row{font-size:12px;line-height:1.45;margin:2px 0}
.ar-doc-list{margin:4px 0 7px 18px;padding:0}
.ar-doc-list li{font-size:12px;line-height:1.48;margin:2px 0}
.ar-rec-list{margin-top:6px}
.ar-rec-list li{line-height:1.58;margin:4px 0;padding-left:2px}
.ar-rec-text{line-height:1.62!important;text-align:justify;orphans:3;widows:3}
/* Solo multipágina: liberar la fragmentación, nunca el diseño A4 de una hoja. */
.ar-paper.ar-multipagina{display:block;min-height:0}
.ar-paper.ar-multipagina .ar-section-dieta,
.ar-paper.ar-multipagina .ar-section-recomendaciones{break-inside:auto;page-break-inside:auto}
.ar-paper.ar-multipagina .ar-section-dieta h3,
.ar-paper.ar-multipagina .ar-section-recomendaciones h3{break-after:avoid-page;page-break-after:avoid}
.ar-paper.ar-multipagina .ar-firma-area{margin-top:10mm;padding-top:9mm;break-inside:avoid;page-break-inside:avoid}
.ar-firma-area{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22mm;align-items:start;margin-top:auto;padding-top:24mm;break-inside:avoid;page-break-inside:avoid}
.ar-centro-contacto{padding-top:8px;font-size:10.2px;color:#475569;line-height:1.45;overflow-wrap:anywhere}
.ar-contact-row{display:flex;align-items:flex-start;gap:7px;margin-bottom:4px}
.ar-contact-row span{flex:1;min-width:0}
.ar-contact-icon{display:block;width:12px;height:12px;flex:0 0 12px;color:var(--ar-color,#8b1e5a);margin-top:1px}
.ar-contact-legal{margin-top:4px}
.ar-sign{text-align:center;font-size:11.2px;overflow-wrap:anywhere}
.ar-sign-line{border-top:1px solid #111;margin-bottom:6px}
.ar-sign b{font-size:12.4px}
/* V1.4.0 firma anclada (patrón IASYN 2): hojas A4 reales; firma al pie de la última. */
.ar-parrafo-fragmento{margin-bottom:0!important}
.ar-paginas{width:100%}
.ar-paginas .ar-page{height:263mm!important;min-height:263mm!important;max-height:263mm!important;display:flex!important;flex-direction:column!important;overflow:visible!important;break-after:page;page-break-after:always}
.ar-paginas .ar-page:last-child{break-after:auto;page-break-after:auto}
.ar-paginas .ar-page-main{display:flow-root;width:100%;flex:0 0 auto}
.ar-paginas .ar-page .ar-firma-area{padding-top:18mm!important;padding-bottom:8mm!important;margin-top:auto!important}
@media print{
  html,body{width:auto!important;max-width:none!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;overflow:visible!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
  .ar-paper{width:100%!important;max-width:100%!important;min-width:0!important;min-height:273mm!important;margin:0!important;padding:0!important;overflow:visible!important;position:relative!important;transform:none!important;break-inside:auto!important;page-break-inside:auto!important}
  .ar-paper.ar-multipagina{display:block!important;min-height:0!important}
  .ar-paper.ar-multipagina .ar-firma-area{margin-top:10mm!important;padding-top:9mm!important}
  .ar-doc-head{grid-template-columns:auto minmax(0,1fr) auto!important}
  .ar-doc-head-no-logo{grid-template-columns:minmax(0,1fr) auto!important}
  .ar-firma-area{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important}
}
/* REPARTO EQUILIBRADO V1: letra y espacios algo mayores SOLO cuando el reparto
   lo decide (.ar-paginas con --ar-e). Sin --ar-e no aplica nada. */
.ar-paginas .ar-page .ar-num-pagina{position:absolute;left:0;right:0;bottom:0;text-align:center;font-size:9px;line-height:1;color:#64748b;letter-spacing:.02em}
.ar-paginas[style*="--ar-e"] .ar-page-main p{font-size:calc(12.1px*var(--ar-e))}
.ar-paginas[style*="--ar-e"] .ar-page-main .ar-line,.ar-paginas[style*="--ar-e"] .ar-page-main .ar-dx-row,.ar-paginas[style*="--ar-e"] .ar-page-main .ar-doc-list li,.ar-paginas[style*="--ar-e"] .ar-page-main h3{font-size:calc(12px*var(--ar-e))}
.ar-paginas[style*="--ar-e"] .ar-page-main .ar-section,.ar-paginas[style*="--ar-e"] .ar-page-main .ar-dx{margin-top:calc(14px*var(--ar-e));margin-bottom:calc(14px*var(--ar-e))}`;
  }

  function vistaPrevia(){
    const ctx=state.contexto||contextoAtencion();
    if(!ctx.id){
      setMsg('Seleccione una atención antes de imprimir recomendaciones.','error');
      return;
    }

    const d=detalleActual();
    if(!tieneContenido(d)){
      setMsg('No existen recomendaciones registradas para mostrar en el documento.','error');
      return;
    }

    const htmlDoc=recDocumentoHTML();
    const w=window.open('','_blank');

    if(!w){
      setMsg('El navegador bloqueó la vista de impresión. Permita ventanas emergentes para este sitio.','error');
      return;
    }

    w.document.open();
    w.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recomendaciones médicas AUROSANAX</title>
<style>
${recEstilosImpresion()}
html,body{background:#dfe3e8}
.auro-rec-print-toolbar{position:sticky;top:0;z-index:9999;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 18px;background:#fff;border-bottom:1px solid #d1d5db;box-shadow:0 3px 14px rgba(15,23,42,.14)}
.auro-rec-print-toolbar strong{color:#7a174f;font-size:15px}
.auro-rec-print-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.auro-rec-print-btn{border:0;border-radius:10px;padding:9px 14px;font-weight:850;cursor:pointer;background:#8b1e5a;color:#fff}
.auro-rec-print-btn.secondary{background:#fff;color:#374151;border:1px solid #d1d5db}
.auro-rec-print-stage{padding:20px;display:flex;justify-content:center;align-items:flex-start;min-height:calc(100vh - 58px);overflow-x:hidden}
.auro-rec-print-sheet{width:210mm;min-width:210mm;min-height:297mm;background:#fff;padding:12mm 15mm;box-shadow:0 18px 45px rgba(15,23,42,.18);transform-origin:top center}
@media(max-width:1000px){
  .auro-rec-print-stage{padding:12px 0 20px}
  .auro-rec-print-sheet{transform:scale(.78);margin-bottom:-64mm}
}
@media(max-width:700px){
  .auro-rec-print-toolbar{padding:8px 10px}
  .auro-rec-print-toolbar strong{display:none}
  .auro-rec-print-actions{display:grid;grid-template-columns:minmax(0,1fr) auto;width:100%;gap:8px}
  .auro-rec-print-btn{width:100%;min-height:40px;padding:8px 10px}
  .auro-rec-print-btn.secondary{width:auto;min-width:74px}
  .auro-rec-print-stage{padding:10px 0 18px;overflow-x:hidden}
  .auro-rec-print-sheet{width:210mm!important;min-width:210mm!important;max-width:none!important;min-height:297mm!important;flex:0 0 210mm!important;margin:0!important;padding:12mm 15mm!important;transform-origin:top center!important}
}
/* REPARTO EQUILIBRADO V1: en pantalla, con 2+ hojas, cada hoja se ve como un papel aparte. */
@media screen{
  #auroRecPreviewSheet:has(.ar-paginas .ar-page + .ar-page){background:transparent;box-shadow:none;padding:0}
  #auroRecPreviewSheet .ar-paginas:has(.ar-page + .ar-page) .ar-page{box-sizing:content-box!important;width:180mm!important;padding:12mm 15mm;background:#fff;box-shadow:0 18px 45px rgba(15,23,42,.18);margin:0 0 14mm}
}
@media print{
  html,body{background:#fff!important;margin:0!important;padding:0!important;overflow:visible!important}
  .auro-rec-print-toolbar{display:none!important}
  .auro-rec-print-stage{display:block!important;min-height:0!important;padding:0!important;overflow:visible!important}
  .auro-rec-print-sheet{width:auto!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;box-shadow:none!important;transform:none!important}
}
</style>
</head>
<body>
  <div class="auro-rec-print-toolbar">
    <strong>Vista previa A4 · Recomendaciones médicas</strong>
    <div class="auro-rec-print-actions">
      <button type="button" class="auro-rec-print-btn" onclick="window.print()">Imprimir / Guardar PDF</button>
      <button type="button" class="auro-rec-print-btn secondary" onclick="window.close()">Cerrar</button>
    </div>
  </div>
  <main class="auro-rec-print-stage">
    <div class="auro-rec-print-sheet" id="auroRecPreviewSheet">${htmlDoc}</div>
  </main>
<script>
/* V iOS 15/11/2026 — mismo ajuste que Certificado (que se ve bien en el iPhone):
   la hoja se achica al ancho real de la pantalla; varias páginas se ven completas.
   No afecta la impresión (@media print usa transform:none). */
(function(){
  function ajustar(){
    var hoja=document.getElementById('auroRecPreviewSheet');
    if(!hoja) return;
    var anchoVentana=window.innerWidth||document.documentElement.clientWidth||794;
    var anchoHoja=hoja.offsetWidth||794;
    var altoHoja=hoja.offsetHeight||1123;
    var margen=anchoVentana<=760?16:28;
    var disponible=Math.max(220,anchoVentana-margen);
    var escala=anchoVentana>980?1:Math.min(1,disponible/anchoHoja);
    hoja.style.transform=escala<1?'scale('+escala+')':'none';
    hoja.style.marginBottom=escala<1?(-altoHoja*(1-escala))+'px':'0';
  }
  window.addEventListener('resize',ajustar);
  ajustar();
})();
<\/script>
</body>
</html>`);
    w.document.close();
    w.focus();
  }


  function enlazar(){
    const guardarBtn=document.getElementById('auroRecBtnGuardar');
    const nuevaBtn=document.getElementById('auroRecBtnNueva');
    const recargarBtn=document.getElementById('auroRecBtnRecargar');
    const vistaBtn=document.getElementById('auroRecBtnVista');
    const agregarPlanBtn=document.getElementById('auroRecBtnAgregarPlan');
    const firmaBtn=document.getElementById('auroRecBtnFirma');
    const cancelarFirmaBtn=document.getElementById('auroRecBtnCancelarFirma');

    if(nuevaBtn && nuevaBtn.dataset.auroRec!=='1'){nuevaBtn.dataset.auroRec='1';nuevaBtn.addEventListener('click',nuevaRecomendacion);}
    if(guardarBtn && guardarBtn.dataset.auroRec!=='1'){
      guardarBtn.dataset.auroRec='1';
      guardarBtn.addEventListener('click',guardar);
    }
    if(recargarBtn && recargarBtn.dataset.auroRec!=='1'){
      recargarBtn.dataset.auroRec='1';
      recargarBtn.addEventListener('click',recActualizarSeguro); // V1.3.9: antes cargar(true) sin protección
    }
    if(vistaBtn && vistaBtn.dataset.auroRec!=='1'){
      vistaBtn.dataset.auroRec='1';
      vistaBtn.addEventListener('click',vistaPrevia);
    }
    if(firmaBtn && firmaBtn.dataset.auroRec!=='1'){
      firmaBtn.dataset.auroRec='1';
      firmaBtn.addEventListener('click',firmarRecomendacion);
    }
    if(cancelarFirmaBtn && cancelarFirmaBtn.dataset.auroRec!=='1'){
      cancelarFirmaBtn.dataset.auroRec='1';
      cancelarFirmaBtn.addEventListener('click',cancelarFirmaRecomendacion);
    }
    document.querySelectorAll('[data-auro-rec-expand]').forEach(btn=>{
      if(btn.dataset.auroRecExpandBound==='1') return;
      btn.dataset.auroRecExpandBound='1';
      btn.addEventListener('click',()=>ampliarEditorRecomendaciones(btn.dataset.auroRecExpand));
    });

    if(agregarPlanBtn && agregarPlanBtn.dataset.auroRec!=='1'){
      agregarPlanBtn.dataset.auroRec='1';
      agregarPlanBtn.addEventListener('click',agregarIndicacionesPlanManualmente);
    }
  }

  async function inicializar(){
    instalarEstilos();
    const mount=asegurarMount();
    if(!mount) return false;
    enlazar();
    state.inicializado=true;
    await cargar(false);
    return true;
  }

  /*
    AUROSANAX RECOMENDACIONES V1.1.1 — FIX QUIRÚRGICO ANTIRREGRESIVO
    Limpia SOLO cuando Atenciones declara canónicamente la atención limpiada.
    No usa eventos genéricos de paciente/historia y no interfiere con "Ver".
    No persiste, no elimina datos y no selecciona otra atención.
  */
  function onAtencionLimpiada(){
    recLimpiarToast();
    state.tokenCarga++;
    state.idAtencion='';
    state.idRecomendacion='';
    state.registro=null;
    state.registros=[];
    state.modoNuevo=false;
    state.diagnosticos=[];
    state.contexto={
      id:'',
      atencion:{},
      idPaciente:'',
      numeroConsulta:'',
      estadoAtencion:'',
      finalizada:false,
      bloqueada:false,
      editable:false,
      historica:false
    };
    limpiar();
    renderDiagnosticos();
    renderContexto();
    setMsg('Seleccione una atención antes de trabajar Recomendaciones.','info');
  }

  function onAtencionCambio(){
    const id=idAtencionActiva();
    if(id !== state.idAtencion){
      recLimpiarToast();
      state.tokenCarga++;
      state.idAtencion=id;
      setTimeout(()=>cargar(true),50);
    }else{
      state.contexto=contextoAtencion();
      renderContexto();
    }
  }

  window.addEventListener('aurosanax:atencion-cambiada',onAtencionCambio);
  window.addEventListener('aurosanax:atencion-seleccionada',onAtencionCambio);
  window.addEventListener('aurosanax:atencion-actualizada',onAtencionCambio);
  window.addEventListener('aurosanax:atencion-limpiada',onAtencionLimpiada);

  /*
    V1.1.2:
    Si Plan termina de cargar después que Recomendaciones, se intenta la
    misma precarga segura. Solo actúa si coinciden las id_atencion y el
    campo continúa vacío; nunca sobrescribe.
  */
  window.addEventListener('aurosanax:plan-cargado',async (evento)=>{
    const idEvento=txt(evento?.detail?.id_atencion);
    const ctx=state.contexto || contextoAtencion();

    if(!idEvento || !ctx?.id || idEvento !== txt(ctx.id)) return;
    if(getValue('auroRecGenerales')) return;

    if(await precargarIndicacionesDesdePlanSiVacio(idEvento)){
      setMsg(
        'Se precargaron las indicaciones para paciente del Plan en Recomendaciones generales. Puede revisarlas y editarlas antes de guardar.',
        'info'
      );
    }
  });

  window.addEventListener('aurosanax:diagnosticos-actualizados',()=>{
    if(state.idAtencion) cargarDiagnosticos(state.idAtencion);
  });

  document.addEventListener('DOMContentLoaded',()=>{
    if(document.getElementById('auroRecomendacionesMount')) inicializar();
  });

  window.auroRecomendaciones={
    version:VERSION,
    inicializar:inicializar,
    cargar:function(){return cargar(true);},
    guardar:guardar,
    nueva:nuevaRecomendacion,
    vistaPrevia:vistaPrevia,
    estado:state
  };
})();
