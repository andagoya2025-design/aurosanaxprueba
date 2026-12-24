/***********************************************************************
 IASYN ERP
 Archivo: ordenes_medicas.js
 Módulo: Órdenes médicas formales por atención
 Versión: 1.3.0 - editor premium + justificativo global + documento A4 certificado
 Fecha: 2026-09-11
 -----------------------------------------------------------------------
 ALCANCE QUIRÚRGICO / ANTIRREGRESIÓN
 - NO reemplaza Plan: Plan prepara las indicaciones clínicas.
 - Lee las órdenes visibles del Plan únicamente si pertenecen a la atención exacta.
 - Una emisión formal = una fila en ordenes_medicas.
 - Una fila puede contener múltiples ítems dentro de detalle_json.items.
 - Conserva snapshot documental de paciente, historia, médico, centro e ítems.
 - PDF no se almacena: se reconstruye bajo demanda.
 - V1.4.0: firma directa por backend, aislada del motor exclusivo de Recetas.
 - Bloquea emisión si falla verificación del historial remoto.
 - No modifica Diagnóstico, Atenciones, Recetas, Certificados ni Documentos.
 - Polling solo para estado de firma; no usa MutationObserver.
 - Falla cerrado si el contexto clínico es ambiguo o no coincide con Plan.
 - Atención finalizada/cerrada puede abrir/imprimir/corregir documento formal;
   anulada/cancelada/archivada queda bloqueada.
 - Fecha clínica: YYYY-MM-DD en America/Guayaquil.
 - creado_en / actualizado_en son responsabilidad del backend.
************************************************************************/
(function(){
'use strict';

if(window.IASYN_ORDENES_MEDICAS?.version) return;

const VERSION='1.4.10-AUROSANAX-1.14.2-VELOCIDAD-PREGUNTAS';
const JSON_VERSION='IASYN_ORDEN_MEDICA_JSON_V1';

const state={
  idAtencion:'',
  contexto:null,
  ordenesEmitidas:[],
  editandoId:'',
  guardando:false,
  token:0,
  configuracion:{},
  logoInstitucionalDataUrl:'',
  medicos:[],
  paciente:null,
  historia:null,
  montado:false,
  cargaFallida:true,
  firmasPorDocumento:{},
  firmaProcesos:new Map(),
  firmaConsultaToken:0,
  ultimoAviso:null,
  // Selector documental independiente; no altera el módulo Diagnóstico.
  diagnosticosTarjeta:[],
  diagnosticosMarcados:new Set(),
  diagnosticosTarjetaId:'',
  diagnosticosTarjetaCargados:false,
  diagnosticosTarjetaCargando:false,
  diagnosticosTarjetaOculta:false,
  diagnosticosTarjetaToken:0
};

const txt=v=>String(v??'').trim();
const esc=v=>String(v??'')
  .replace(/&/g,'&amp;')
  .replace(/</g,'&lt;')
  .replace(/>/g,'&gt;')
  .replace(/"/g,'&quot;')
  .replace(/'/g,'&#039;');

const norm=v=>txt(v)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'')
  .toLowerCase()
  .replace(/\s+/g,' ')
  .trim();

function apiUrl(){
  try{
    if(typeof API_URL!=='undefined'&&API_URL) return txt(API_URL);
  }catch(e){}
  return txt(window.API_URL||document.getElementById('appsScriptUrl')?.value);
}

function tokenSesionIASYN(){
  try{
    const seguridad=window.IASYN_SEGURIDAD||window.AUROSANAX_SEGURIDAD;
    if(seguridad&&typeof seguridad.obtenerToken==='function'){
      const t=txt(seguridad.obtenerToken());
      if(t) return t;
    }
  }catch(e){}
  try{
    return txt(sessionStorage.getItem('iasyn_seguridad_token')||'');
  }catch(e){
    return '';
  }
}

async function get(accion,p={}){
  const b=apiUrl();
  if(!b) throw Error('API_URL no está definida.');
  const q=new URLSearchParams({accion,_:Date.now()});
  Object.entries(p).forEach(([k,v])=>{ if(txt(v)) q.append(k,txt(v)); });
  const token=tokenSesionIASYN();
  if(token&&!q.has('token')) q.append('token',token);
  const r=await fetch(b+'?'+q.toString(),{cache:'no-store'});
  if(!r.ok) throw Error('HTTP '+r.status);
  return r.json();
}

async function post(accion,data){
  const b=apiUrl();
  if(!b) throw Error('API_URL no está definida.');
  const payload=Object.assign({},data||{});
  const token=tokenSesionIASYN();
  if(token&&!txt(payload.token)&&!txt(payload.session_token)) payload.token=token;
  const r=await fetch(b,{
    method:'POST',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify({accion,data:payload})
  });
  if(!r.ok) throw Error('HTTP '+r.status);
  return r.json();
}

/* AUROSANAX 1.14.2 · Pregunta elegante (iasynSiNo de la capa). Si no puede mostrarse,
   iasynSiNo usa la ventanita del navegador; si la capa no existe, también. */
async function preguntarSN(texto){
  try{ if(typeof window.iasynSiNo==='function') return !!(await window.iasynSiNo(texto)); }catch(_e){}
  return !!window.confirm(texto);
}

function arr(x){
  return Array.isArray(x)?x:
    Array.isArray(x?.registros)?x.registros:
    Array.isArray(x?.data)?x.data:[];
}

function parse(v){
  if(v&&typeof v==='object') return v;
  try{return JSON.parse(txt(v)||'{}');}catch(e){return {};}
}

function respuestaOk(r){
  if(r===true) return true;
  if(!r||typeof r!=='object') return false;
  if(r.ok===true||r.success===true||r.exito===true) return true;
  if(txt(r.status).toLowerCase()==='ok') return true;
  return false;
}

/* AISLAMIENTO QUIRÚRGICO V1.4.9: la atención MAESTRA tiene prioridad.
 * Abrir Historia NO activa Consulta. Un null oficial no autoriza reutilizar
 * planState, Examen Físico, Diagnóstico ni globals residuales.
 * El selector de paciente es una segunda barrera de identidad (solo lectura).
 */
function activa(){
  let a=null;
  if(typeof window.getAtencionActiva==='function'){
    try{a=window.getAtencionActiva();}catch(e){return null;}
  }else{
    // Compatibilidad para integraciones antiguas sin fuente maestra.
    try{a=window.obtenerContextoAtencionActual?.();}catch(e){}
    if(!a?.id_atencion) a=window.atencionesState?.atencionActual||window.currentAttention||window.atencionActual||null;
  }
  if(!a?.id_atencion||!txt(a.id_paciente)) return null;
  const selector=document.getElementById('hcPacienteSelect');
  const pacienteVisible=txt(selector?selector.value:window.activePatientId);
  if(!pacienteVisible||pacienteVisible!==txt(a.id_paciente)) return null;
  const historiaVisible=txt(window.auroHistoriaSeleccionadaId||'');
  if(historiaVisible&&txt(a.id_historia)&&historiaVisible!==txt(a.id_historia)) return null;
  return a;
}

function idActiva(){
  // Nunca recuperar un id_atencion desde Plan o cache clínico secundario.
  return txt(activa()?.id_atencion);
}

function contexto(){
  const a=activa()||{};
  const id=txt(a.id_atencion||idActiva());
  const estado=norm(a.estado_atencion||a.estado||a.estado_consulta);
  const bloqueada=/(anulad|cancelad|archivad)/.test(estado);

  return {
    id,
    atencion:a,
    estado,
    bloqueada,
    editable:!!id&&!bloqueada,
    numeroConsulta:txt(a.numero_consulta||a.numero_atencion||a.numero),
    idPaciente:txt(a.id_paciente),
    idHistoria:txt(a.id_historia),
    idMedico:txt(a.id_medico),
    fechaAtencion:txt(a.fecha_atencion||a.fecha_consulta),
    horaAtencion:txt(a.hora_atencion||a.hora_consulta)
  };
}

function fechaEcuadorISO(){
  const p=new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Guayaquil',
    year:'numeric',month:'2-digit',day:'2-digit'
  }).formatToParts(new Date()).reduce((a,x)=>{a[x.type]=x.value;return a;},{});
  return `${p.year}-${p.month}-${p.day}`;
}

/* 1.14.4: día de la atención (YYYY-MM-DD, hora de Ecuador). */
function diaOrden1144(v){
  const s=txt(v);
  if(!s) return '';
  if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if(/^\d{4}-\d{2}-\d{2}T00:00(?::00(?:\.0+)?)?Z$/.test(s)) return s.slice(0,10);   /* 1.14.10: «AAAA-MM-DDT00:00:00Z» = fecha sin hora guardada por Google a medianoche de Greenwich → se toma el día tal cual (antes restaba 5 h y salía un día antes). */
  if(/^\d{4}-\d{2}-\d{2}T/.test(s)&&/(Z|[+-]\d{2}:?\d{2})$/.test(s)){
    const d=new Date(s);
    if(!isNaN(d)){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}catch(_){}}
  }
  const m=s.match(/^(\d{4}-\d{2}-\d{2})/); if(m) return m[1];
  const m2=s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if(m2) return `${m2[3]}-${m2[2]}-${m2[1]}`;
  return '';
}

function fechaVisual(v){
  const m=txt(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?`${m[3]}/${m[2]}/${m[1]}`:(txt(v)||'—');
}

function nombreCompleto(obj){
  obj=obj||{};
  return txt(
    obj.nombre_completo||obj.nombre||
    [obj.nombres,obj.apellidos].filter(Boolean).join(' ')
  ).replace(/\s+/g,' ').trim();
}

function resolverPaciente(ctx){
  const a=ctx?.atencion||{};
  const id=txt(ctx?.idPaciente||a.id_paciente);
  try{
    if(typeof window.getPacienteActivo==='function'){
      const p=window.getPacienteActivo();
      if(p){
        const pid=txt(p.id_paciente||p.id);
        if(!id||!pid||pid===id) return p;
      }
    }
  }catch(e){}
  const listas=[window.patients,window.pacientes,window.listaPacientes].filter(Array.isArray);
  for(const lista of listas){
    const p=lista.find(x=>txt(x.id_paciente||x.id)===id);
    if(p) return p;
  }
  return {
    id_paciente:id,
    nombre:a.nombre_paciente||a.paciente_nombre||'',
    numero_documento:a.numero_documento||a.cedula||a.identificacion||'',
    telefono:a.telefono||a.whatsapp||'',
    direccion:a.direccion||''
  };
}

function resolverHistoria(ctx){
  const id=txt(ctx?.idHistoria);
  const listas=[window.historiasClinicas,window.historias,window.listaHistorias].filter(Array.isArray);
  for(const lista of listas){
    const h=lista.find(x=>txt(x.id_historia||x.id)===id);
    if(h) return h;
  }
  try{
    if(window.historiaActual&&txt(window.historiaActual.id_historia||window.historiaActual.id)===id) return window.historiaActual;
  }catch(e){}
  try{
    if(window.currentHistoria&&txt(window.currentHistoria.id_historia||window.currentHistoria.id)===id) return window.currentHistoria;
  }catch(e){}
  return {id_historia:id};
}

function resolverMedico(ctx){
  const a=ctx?.atencion||{};
  const id=txt(ctx?.idMedico||a.id_medico);
  const listas=[state.medicos,window.medicos,window.medicosActivos,window.listaMedicos,window.configuracionMedicos,window.medicosConfiguracion].filter(Array.isArray);
  let m=null;
  for(const lista of listas){
    m=lista.find(x=>txt(x.id_medico||x.id||x.codigo)===id)||null;
    if(m) break;
  }
  return {
    id_medico:id,
    nombre:nombreCompleto(m)||txt(a.nombre_medico||a.medico_nombre)||'Profesional tratante',
    especialidad:txt(m?.especialidad_principal||m?.especialidad||m?.especialidad_medica||a.especialidad||a.medico_especialidad),
    registro_msp:txt(m?.registro_msp||m?.msp||m?.registro_profesional),
    registro_senescyt:txt(m?.registro_senescyt||m?.senescyt),
    email:txt(m?.email||m?.correo),
    telefono:txt(m?.telefono||m?.whatsapp)
  };
}

function configGlobal(){
  const candidatos=[window.auroConfiguracionCentro,window.configuracionCentro,window.configCentro,window.CONFIG_CENTRO,window.configuracionInstitucional];
  let c=candidatos.find(x=>x&&typeof x==='object'&&!Array.isArray(x))||{};
  if(c.datos&&typeof c.datos==='object') c=c.datos;
  return c;
}

// Mismo criterio de CERTIFICADOS AUROSANAX: logo_file_id o enlace de Drive.
function auroOrdenUrlLogoInstitucional(c){
  c=c||{};
  const valor=txt(c.logo_url||c.logo_file_id||c.logo_drive_url||c.logo);
  if(!valor) return '';
  const match=valor.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)||
    valor.match(/[?&]id=([a-zA-Z0-9_-]+)/)||
    valor.match(/^([a-zA-Z0-9_-]{20,})$/);
  if(match) return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(match[1])+'&sz=w400';
  return /^(https?:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(valor)?valor:'';
}

function normalizarConfig(c){
  c=c||{};
  if(c.datos&&typeof c.datos==='object') c=c.datos;
  return {
    nombre:txt(c.nombre_clinica||c.nombre_centro||c.nombre_comercial||c.razon_social)||'IASYN',
    subtitulo:txt(c.subtitulo_clinica||c.descripcion_clinica||c.eslogan_clinica),
    razon_social:txt(c.razon_social),
    ruc:txt(c.ruc),
    direccion:txt(c.direccion_clinica||c.direccion),
    ciudad:txt(c.ciudad_clinica||c.ciudad),
    provincia:txt(c.provincia_clinica||c.provincia),
    pais:txt(c.pais_clinica||c.pais),
    telefono:txt(c.telefono_clinica||c.whatsapp_clinica||c.telefono||c.whatsapp),
    email:txt(c.email_clinica||c.correo_clinica||c.email||c.correo),
    web:txt(c.sitio_web_clinica||c.web_clinica||c.web),
    logo:auroOrdenUrlLogoInstitucional(c),
    logo_file_id:txt(c.logo_file_id),
    mostrarLogo:!(c.mostrarLogo===false||txt(c.mostrar_logo_receta??c.mostrar_logo).toUpperCase()==='NO'),
    colorPrincipal:txt(c.color_principal)||'#8b1e5a'
  };
}

async function cargarAuxiliares(ctx,tokenCarga){
  // Construir todo localmente. Una petición de otra atención nunca puede
  // sobrescribir los auxiliares de la atención vigente.
  const paciente=resolverPaciente(ctx);
  const historia=resolverHistoria(ctx);
  /* 1.14.2 · VELOCIDAD: configuración, logotipo y médicos se piden A LA VEZ
     (antes, uno tras otro). Cada lectura conserva su propio respaldo de antes. */
  const [lecCfg,lecLogo,lecMed]=await Promise.all([
    get('obtenerConfiguracion').then(r=>({ok:true,r}),()=>({ok:false})),
    post('obtenerLogoInstitucionalFirma',{}).then(r=>({ok:true,r}),()=>({ok:false})),
    get('listarMedicosActivos').then(r=>({ok:true,r}),()=>({ok:false}))
  ]);
  let cfg=normalizarConfig(configGlobal());
  if(lecCfg.ok){
    try{
      const remoto=lecCfg.r;
      const datos=remoto?.configuracion||remoto?.datos||remoto?.data||remoto||{};
      cfg=normalizarConfig(Object.assign({},configGlobal(),datos));
    }catch(e){}
  }
  // Solo lectura: obtener el logotipo institucional en formato embebible.
  let logoInstitucionalDataUrl='';
  if(lecLogo.ok){
    try{
      const respuesta=lecLogo.r;
      const imagen=txt(respuesta?.data_url||respuesta?.data?.data_url);
      if(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(imagen)){
        logoInstitucionalDataUrl=imagen;
      }
    }catch(e){}
  }
  let medicos=[];
  if(lecMed.ok){
    try{ medicos=arr(lecMed.r); }catch(e){ medicos=[]; }
  }
  if(tokenCarga!==state.token||txt(contexto().id)!==ctx.id) return false;
  Object.assign(state,{paciente,historia,configuracion:cfg,logoInstitucionalDataUrl,medicos});
  return true;
}

function itemOrdenNormalizado(o){
  o=o||{};
  return {
    orden:txt(o.orden||o.nombre||o.examen||o.procedimiento),
    cat:txt(o.cat||o.categoria||o.tipo)||'OTROS',
    obs:txt(o.obs||o.observacion||o.observaciones),
    codigo_cie10:txt(o.codigo_cie10||o.cie10||o.codigo),
    diagnostico:txt(o.diagnostico||o.descripcion_diagnostico),
    id_diagnostico:txt(o.id_diagnostico),
    id_protocolo:txt(o.id_protocolo),
    origen:txt(o.origen)
  };
}

/* V1.4.2 — DIAGNÓSTICOS EN ÓRDENES MÉDICAS.
 * Fuente: listarDiagnosticosPorAtencion, igual que Certificados.
 * La lista se incorpora exclusivamente al snapshot de una NUEVA emisión.
 * No altera documentos anteriores, versiones ni ningún contrato de firma.
 */
function normalizarDiagnosticoOrden(d){
  d=d||{};
  return {
    id_diagnostico:txt(d.id_diagnostico||d.id),
    codigo_cie10:txt(d.codigo_cie10||d.cie10||d.codigo),
    descripcion:txt(d.descripcion||d.diagnostico||d.descripcion_diagnostico||d.nombre),
    principal:d.principal===true || /^(si|sí|true|1)$/i.test(txt(d.principal)),
    tipo_diagnostico:txt(d.tipo_diagnostico||d.tipo)
  };
}

function diagnosticosUnicosOrden(lista){
  const vistos=new Set();
  return (Array.isArray(lista)?lista:[]).map(normalizarDiagnosticoOrden).filter(d=>{
    if(!d.codigo_cie10 && !d.descripcion) return false;
    const clave=d.id_diagnostico||[norm(d.codigo_cie10),norm(d.descripcion)].join('|');
    if(vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

function codigoCie10VisualOrden(codigo){
  const raw=txt(codigo).toUpperCase();
  if(raw==='N720') return 'N72';
  if(raw.includes('.') || /^[A-Z][0-9]{2}$/.test(raw)) return raw;
  return /^[A-Z][0-9]{3,}$/.test(raw)?raw.slice(0,3)+'.'+raw.slice(3):raw;
}

async function cargarDiagnosticosParaEmision(idAtencion){
  const id=txt(idAtencion);
  if(!id) throw Error('No se identificó la atención de los diagnósticos.');
  let registros=[];
  let filtradoServidor=false;
  try{
    const r=await get('listarDiagnosticosPorAtencion',{id_atencion:id});
    if(!Array.isArray(r) && !Array.isArray(r?.registros) && !Array.isArray(r?.data)) throw Error('Respuesta diagnóstica no reconocida.');
    registros=arr(r);
    filtradoServidor=true;
  }catch(errorPrincipal){
    try{
      const r=await get('listarDiagnosticos');
      if(!Array.isArray(r) && !Array.isArray(r?.registros) && !Array.isArray(r?.data)) throw Error('Respuesta diagnóstica no reconocida.');
      registros=arr(r);
    }catch(errorAlterno){
      throw Error('No se pudo verificar Diagnóstico. La orden médica no fue emitida.');
    }
  }
  /* La consulta por atención puede devolver registros sin repetir id_atencion,
   * como sucede en Certificados. Si incluyen un ID diferente, se bloquea.
   * La consulta general sí debe filtrarse obligatoriamente por ID. */
  if(filtradoServidor){
    if(registros.some(d=>txt(d.id_atencion) && txt(d.id_atencion)!==id)){
      throw Error('Diagnóstico devolvió registros de otra atención. Se canceló la emisión.');
    }
  }else{
    registros=registros.filter(d=>txt(d.id_atencion)===id);
  }
  // Un [] correcto y una respuesta incompleta parecen idénticos.
  // Verificar vacío por vía alternativa antes de permitir emisión.
  if(filtradoServidor && !registros.length){
    let alternativa;
    try{
      const r=await get('listarDiagnosticos');
      if(!Array.isArray(r)&&!Array.isArray(r?.registros)&&!Array.isArray(r?.data)) throw Error('Formato alternativo incorrecto');
      alternativa=arr(r).filter(d=>txt(d.id_atencion)===id);
    }catch(e){throw Error('No se pudo confirmar si esta atención tiene diagnósticos. Reintente.');}
    registros=alternativa;
  }
  return diagnosticosUnicosOrden(registros);
}

/* Selector de la NUEVA orden. La consulta es diferida: no agrega latencia a la
 * carga de historial, a la edición, al guardado ni a la firma electrónica. */
function claveDiagnosticoTarjeta(d){
  const x=normalizarDiagnosticoOrden(d);
  return x.id_diagnostico||[norm(x.codigo_cie10),norm(x.descripcion)].join('|');
}

function reiniciarDiagnosticosTarjeta(id){
  state.diagnosticosTarjetaToken++;
  state.diagnosticosTarjetaId=txt(id);
  state.diagnosticosTarjeta=[];
  state.diagnosticosMarcados=new Set();
  state.diagnosticosTarjetaCargados=false;
  state.diagnosticosTarjetaCargando=false;
  state.diagnosticosTarjetaOculta=false;
}

async function cargarTarjetaDiagnosticos(){
  const id=txt(contexto().id);
  if(!id) return;
  if(state.diagnosticosTarjetaId!==id) reiniciarDiagnosticosTarjeta(id);
  if(state.diagnosticosTarjetaCargados||state.diagnosticosTarjetaCargando) return;
  const token=++state.diagnosticosTarjetaToken;
  state.diagnosticosTarjetaCargando=true;
  render();
  try{
    const lista=await cargarDiagnosticosParaEmision(id);
    if(token!==state.diagnosticosTarjetaToken||txt(contexto().id)!==id||txt(state.idAtencion)!==id) return;
    state.diagnosticosTarjeta=lista;
    state.diagnosticosMarcados=new Set(lista.map(claveDiagnosticoTarjeta));
    state.diagnosticosTarjetaCargados=true;
  }catch(e){
    if(token===state.diagnosticosTarjetaToken&&txt(contexto().id)===id){
      aviso('No se pudieron cargar los diagnósticos: '+txt(e.message||e),'err');
    }
  }finally{
    if(token===state.diagnosticosTarjetaToken){
      state.diagnosticosTarjetaCargando=false;
      render();
    }
  }
}

function diagnosticosElegidosTarjeta(){
  return state.diagnosticosTarjeta.filter(d=>state.diagnosticosMarcados.has(claveDiagnosticoTarjeta(d)));
}

function tarjetaDiagnosticosHTML(){
  const id=txt(contexto().id);
  if(!id) return '';
  const listo=state.diagnosticosTarjetaCargados&&state.diagnosticosTarjetaId===id;
  const seleccionados=diagnosticosElegidosTarjeta().length;
  return `<section class="aom-dx-card" aria-label="Diagnósticos de esta atención">
    <div class="aom-dx-card-head"><div><strong>Diagnósticos de esta atención</strong><small>Elija los diagnósticos que aparecerán en la próxima orden médica. No cambia la historia clínica.</small></div>
      ${listo?`<span class="aom-dx-count">${seleccionados} de ${state.diagnosticosTarjeta.length}</span>`:''}
    </div>
    ${!listo
      ? state.diagnosticosTarjetaCargando
        ? '<div class="aom-empty">Cargando diagnósticos de la atención…</div>'
        : '<button type="button" class="aom-btn" data-aom-cargar-dx="1">Reintentar carga de diagnósticos</button>'
      : `<button type="button" class="aom-btn" data-aom-alternar-dx="1" aria-expanded="${!state.diagnosticosTarjetaOculta}">${state.diagnosticosTarjetaOculta?'Mostrar diagnósticos':'Ocultar diagnósticos'}</button>
         ${state.diagnosticosTarjetaOculta?'':state.diagnosticosTarjeta.length
           ? `<div class="aom-dx-options" style="margin-top:9px">${state.diagnosticosTarjeta.map((d,i)=>`<label class="aom-dx-option"><input type="checkbox" data-aom-dx="${i}" ${state.diagnosticosMarcados.has(claveDiagnosticoTarjeta(d))?'checked':''}><span><b>${esc(codigoCie10VisualOrden(d.codigo_cie10)||'S/C')}</b> ${esc(d.descripcion)}${d.principal?' · Principal':''}${d.tipo_diagnostico?' · '+esc(d.tipo_diagnostico):''}</span></label>`).join('')}</div>`
           : '<div class="aom-empty">No hay diagnósticos registrados en esta atención.</div>'}`}
    </section>`;
}

function claveItem(o){
  const x=itemOrdenNormalizado(o);
  return [norm(x.orden),norm(x.cat),norm(x.obs),norm(x.codigo_cie10)].join('|');
}

function itemsUnicos(lista){
  const vistos=new Set();
  const out=[];
  (Array.isArray(lista)?lista:[]).forEach(o=>{
    const x=itemOrdenNormalizado(o);
    if(!x.orden) return;
    const k=claveItem(x);
    if(vistos.has(k)) return;
    vistos.add(k);
    out.push(x);
  });
  return out;
}

function contextoPlanSeguro(ctx){
  const id=txt(ctx?.id);
  const idPlan=txt(window.planState?.atencionActual);
  const idRender=txt(window.__auroPlanAtencionRenderizada);

  if(!id) return {ok:false,motivo:'No existe una atención clínica seleccionada.'};
  if(idPlan&&idPlan!==id) return {ok:false,motivo:'El Plan visible pertenece a otra atención.'};
  if(idRender&&idRender!==id) return {ok:false,motivo:'La consulta dibujada en Plan no coincide con la atención seleccionada.'};

  return {ok:true,id};
}

function itemsPlanActual(){
  const ctx=contexto();
  const ver=contextoPlanSeguro(ctx);
  if(!ver.ok) return {ok:false,motivo:ver.motivo,items:[]};
  const lista=Array.isArray(window.ordenesMedicasPlanSeleccionadas)?window.ordenesMedicasPlanSeleccionadas:[];
  return {ok:true,items:itemsUnicos(lista)};
}

function datosDocumentoDesdePlan(diagnosticosAtencion=[]){
  const ctx=contexto();
  const ver=contextoPlanSeguro(ctx);
  if(!ver.ok) throw Error(ver.motivo);
  if(ctx.bloqueada) throw Error('La atención está anulada, cancelada o archivada.');

  const plan=itemsPlanActual();
  if(!plan.ok) throw Error(plan.motivo);
  if(!plan.items.length) throw Error('No hay órdenes médicas agregadas en el Plan para esta atención.');

  const paciente=resolverPaciente(ctx);
  const historia=resolverHistoria(ctx);
  const medico=resolverMedico(ctx);
  const centro=state.configuracion?.nombre?state.configuracion:normalizarConfig(configGlobal());

  const nombrePaciente=nombreCompleto(paciente)||txt(ctx.atencion?.nombre_paciente||ctx.atencion?.paciente_nombre);
  const numeroDocumento=txt(paciente?.numero_documento||paciente?.cedula||paciente?.identificacion||ctx.atencion?.numero_documento);

  return {
    id_atencion:ctx.id,
    numero_consulta:ctx.numeroConsulta,
    id_paciente:txt(ctx.idPaciente||paciente?.id_paciente||paciente?.id),
    nombre_paciente:nombrePaciente,
    numero_documento:numeroDocumento,
    id_historia:txt(ctx.idHistoria||historia?.id_historia||historia?.id),
    id_medico:txt(ctx.idMedico||medico.id_medico),
    nombre_medico:medico.nombre,
    especialidad:medico.especialidad,
    fecha_emision:fechaEcuadorISO(),
    detalle_json:{
      version:JSON_VERSION,
      fecha_emision:fechaEcuadorISO(),
      fecha_atencion:diaOrden1144(ctx.fechaAtencion), /* 1.14.4 */
      reglas_fechas:'1.14.4',
      id_atencion:ctx.id,
      numero_consulta:ctx.numeroConsulta,
      items:plan.items,
      diagnosticos:diagnosticosUnicosOrden(diagnosticosAtencion),
      observaciones_generales:'',
      paciente:{
        id_paciente:txt(ctx.idPaciente||paciente?.id_paciente||paciente?.id),
        nombre:nombrePaciente,
        numero_documento:numeroDocumento,
        telefono:txt(paciente?.telefono||paciente?.whatsapp),
        direccion:txt(paciente?.direccion)
      },
      historia:{
        id_historia:txt(ctx.idHistoria||historia?.id_historia||historia?.id)
      },
      medico:{
        id_medico:txt(ctx.idMedico||medico.id_medico),
        nombre:medico.nombre,
        especialidad:medico.especialidad,
        registro_msp:medico.registro_msp,
        registro_senescyt:medico.registro_senescyt,
        email:medico.email,
        telefono:medico.telefono
      },
      centro:centro,
      origen:'PLAN_CLINICO'
    },
    estado:'Emitida',
    version:1
  };
}

function datosDocumentoEmitido(reg){
  const d=parse(reg?.detalle_json);
  const items=itemsUnicos(d.items||reg?.items||[]);
  return {
    id_orden:txt(reg?.id_orden),
    id_atencion:txt(reg?.id_atencion||d.id_atencion),
    numero_consulta:txt(reg?.numero_consulta||d.numero_consulta),
    id_paciente:txt(reg?.id_paciente||d.paciente?.id_paciente),
    nombre_paciente:txt(reg?.nombre_paciente||d.paciente?.nombre),
    numero_documento:txt((/^0\d+$/.test(txt(d.paciente?.numero_documento)) && txt(reg?.numero_documento)===txt(d.paciente?.numero_documento).replace(/^0+/,''))?d.paciente.numero_documento:(reg?.numero_documento||d.paciente?.numero_documento)),
    id_historia:txt(reg?.id_historia||d.historia?.id_historia),
    id_medico:txt(reg?.id_medico||d.medico?.id_medico),
    nombre_medico:txt(reg?.nombre_medico||d.medico?.nombre),
    especialidad:txt(reg?.especialidad||d.medico?.especialidad),
    fecha_emision:txt(reg?.fecha_emision||d.fecha_emision),
    estado:txt(reg?.estado)||'Emitida',
    version:Number(reg?.version||d.version_documento||1)||1,
    detalle_json:Object.assign({},d,{items,diagnosticos:diagnosticosUnicosOrden(d.diagnosticos||[])})
  };
}

function estadoOrdenEsAnulada(r){
  return /anulad/.test(norm(r?.estado));
}

function estadoOrdenEsReemplazada(r){
  return /reemplaz/.test(norm(r?.estado));
}

function ordenesActivasFormales(){
  return state.ordenesEmitidas
    .filter(r=>!estadoOrdenEsAnulada(r)&&!estadoOrdenEsReemplazada(r))
    .sort((a,b)=>{
      const va=Number(a?.version||0), vb=Number(b?.version||0);
      if(vb!==va) return vb-va;
      return txt(b?.actualizado_en||b?.creado_en||b?.fecha_emision)
        .localeCompare(txt(a?.actualizado_en||a?.creado_en||a?.fecha_emision));
    });
}

function ordenActivaFormal(){
  return ordenesActivasFormales()[0]||null;
}

async function solicitarJustificacionGlobal(opciones={}){
  if(typeof window.auroSolicitarMotivoCorreccionClinica==='function'){
    const r=await window.auroSolicitarMotivoCorreccionClinica({excepcional:!!opciones.excepcional});
    if(!r) return null;
    const motivo=txt(r.motivo_correccion||r.motivo_correccion_detalle||r.motivo_correccion_tipo);
    if(motivo.length<3 && !txt(r.motivo_correccion_tipo)) return null;
    return {
      motivo_correccion:motivo||txt(r.motivo_correccion_tipo),
      motivo_correccion_tipo:txt(r.motivo_correccion_tipo),
      motivo_correccion_detalle:txt(r.motivo_correccion_detalle),
      correccion_excepcional:txt(r.correccion_excepcional)||'NO'
    };
  }
  const entrada=window.prompt('CORRECCIÓN CLÍNICA - JUSTIFICATIVO OBLIGATORIO\n\nEscriba un motivo breve:');
  if(entrada===null) return null;
  const motivo=txt(entrada);
  if(motivo.length<3){ window.alert('La justificación es obligatoria.'); return null; }
  return {motivo_correccion:motivo,motivo_correccion_tipo:'Corrección clínica',motivo_correccion_detalle:motivo,correccion_excepcional:'NO'};
}

function solicitarJustificacion(titulo){
  const motivo=window.prompt(String(titulo||'Justificación obligatoria')+'\n\nEscriba el motivo clínico o administrativo de esta acción:');
  if(motivo===null) return null;
  const limpio=txt(motivo);
  if(limpio.length<3){ window.alert('La justificación es obligatoria y debe tener al menos 3 caracteres.'); return null; }
  return limpio;
}

function catalogoOrdenesFormal(){
  // El formulario principal define ORDENES_MEDICAS_BASE como const en index.
  // Una declaración global `const` no es propiedad de window.
  const principal=(typeof ORDENES_MEDICAS_BASE!=='undefined' && Array.isArray(ORDENES_MEDICAS_BASE))
    ? ORDENES_MEDICAS_BASE : null;
  const respaldo=Array.isArray(window.ORDENES_MEDICAS_IASYN_BASE)
    ? window.ORDENES_MEDICAS_IASYN_BASE : [];
  return (principal||respaldo).map(itemOrdenNormalizado).filter(x=>x.orden);
}
function categoriasOrdenesFormal(extra=''){
  const set=new Set(catalogoOrdenesFormal().map(x=>txt(x.cat)).filter(Boolean));
  if(txt(extra)) set.add(txt(extra));
  set.add('OTROS');
  return Array.from(set).sort((a,b)=>a.localeCompare(b,'es'));
}
function justificacionTexto(j){
  return txt(j?.motivo_correccion||j?.motivo_correccion_detalle||j?.motivo_correccion_tipo);
}

function clonarDocumentoEmitido(reg){
  const base=datosDocumentoEmitido(reg);
  const d=parse(base.detalle_json);
  return Object.assign({},base,{
    detalle_json:Object.assign({},d,{
      items:itemsUnicos(d.items||[])
    })
  });
}

function datosCorreccionDesdeDocumento(reg,items,justificacion,diagnosticosCorreccion){
  const base=clonarDocumentoEmitido(reg);
  const versionNueva=(Number(base.version)||1)+1;
  const ahora=new Date().toLocaleString('es-EC',{timeZone:'America/Guayaquil',hour12:false});
  const motivo=justificacionTexto(justificacion);
  const detalle=Object.assign({},base.detalle_json,{
    version:JSON_VERSION,version_documento:versionNueva,correccion_de:txt(reg.id_orden),items:itemsUnicos(items),
    /* 1.14.4: la nueva versión sale con fecha de HOY; la atención queda fija. */
    fecha_emision:fechaEcuadorISO(),reglas_fechas:'1.14.4',
    fecha_atencion:txt(base.detalle_json&&base.detalle_json.fecha_atencion)||diaOrden1144(contexto().fechaAtencion),
    diagnosticos:diagnosticosUnicosOrden(diagnosticosCorreccion===undefined?base.detalle_json.diagnosticos:diagnosticosCorreccion),
    auditoria_correccion:{
      motivo,
      tipo_justificativo:txt(justificacion?.motivo_correccion_tipo),
      detalle_justificativo:txt(justificacion?.motivo_correccion_detalle),
      correccion_excepcional:txt(justificacion?.correccion_excepcional)||'NO',
      id_orden_origen:txt(reg.id_orden),version_origen:Number(reg.version||1)||1,fecha_visual_ecuador:ahora
    }
  });
  return Object.assign({},base,{
    id_orden:txt(reg.id_orden),version:versionNueva,estado:'Emitida',detalle_json:detalle,
    fecha_emision:fechaEcuadorISO(), /* 1.14.4 */
    motivo_correccion:motivo,
    motivo_correccion_tipo:txt(justificacion?.motivo_correccion_tipo),
    motivo_correccion_detalle:txt(justificacion?.motivo_correccion_detalle),
    correccion_excepcional:txt(justificacion?.correccion_excepcional)||'NO'
  });
}

function instalarCSS(){
  if(document.getElementById('iasynOrdenMedicaCSS')) return;
  const s=document.createElement('style');
  s.id='iasynOrdenMedicaCSS';
  s.textContent=`
#iasynOrdenMedicaFormalApp{margin-top:14px;font-family:inherit;color:#1f2937}
#iasynOrdenMedicaFormalApp *{box-sizing:border-box}
.aom-shell{border:1px solid #ead7e2;border-radius:16px;background:#fff;padding:14px}
.aom-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.aom-title{font-weight:850;color:#111827;display:flex;align-items:center;gap:8px}
.aom-meta{font-size:12px;color:#6b7280;margin-top:3px}
.aom-primary{border:0;border-radius:12px;background:linear-gradient(135deg,#8b1e5a,#c23b83);color:white;padding:10px 14px;font-weight:800;display:inline-flex;align-items:center;gap:7px}
.aom-primary:disabled{opacity:.55;cursor:not-allowed}
.aom-notice{margin-top:10px;padding:9px 11px;border-radius:11px;font-size:12.5px;background:#f8fafc;border:1px solid #e5e7eb;color:#475569}
.aom-notice.ok{background:#f0fdf4;border-color:#bbf7d0;color:#166534}
.aom-notice.warn{background:#fffbeb;border-color:#fde68a;color:#92400e}
.aom-notice.err{background:#fef2f2;border-color:#fecaca;color:#991b1b}
 .aom-dx-card{margin:0 0 12px;padding:12px;border:1px solid #ead7e2;border-radius:14px;background:#fffafd}
 .aom-dx-card-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:9px}
 .aom-dx-card-head strong{display:block;font-size:13px;color:#6c1d52}
 .aom-dx-card-head small{display:block;font-size:11px;color:#64748b;margin-top:3px}
 .aom-dx-count{white-space:nowrap;font-size:11px;font-weight:750;color:#8b1e5a}
 .aom-dx-options{display:grid;gap:6px}
 .aom-dx-option{display:flex;align-items:flex-start;gap:9px;padding:8px 10px;background:#fff;border:1px solid #f0d9e6;border-radius:10px;font-size:12px;overflow-wrap:anywhere}
 .aom-dx-option input{accent-color:#8b1e5a;flex:0 0 auto;margin-top:2px}
 .aom-dx-option span{min-width:0}.aom-dx-option b{color:#8b1e5a}
.aom-history{margin-top:12px;border-top:1px solid #f1f5f9;padding-top:12px}
.aom-history-title{font-size:12px;font-weight:850;text-transform:uppercase;letter-spacing:.04em;color:#64748b;margin-bottom:8px}
.aom-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid #f1f5f9}
.aom-row:last-child{border-bottom:0}
.aom-row-main{min-width:0}
.aom-row-main strong{display:block;font-size:13px;overflow-wrap:anywhere}
.aom-row-main small{display:block;color:#6b7280;margin-top:2px}
.aom-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;align-items:flex-start;min-width:0}
.aom-firma-grupo{display:flex;flex-direction:column;align-items:stretch;gap:5px;min-width:142px}
.aom-firma-grupo .aom-btn{white-space:nowrap}
.aom-btn.cancelar-firma{border-color:#f5c2d8;color:#8b1e5a;background:#fff5fa}
.aom-btn.cancelar-firma:disabled{opacity:.55;cursor:wait}
@media(max-width:760px){.aom-firma-grupo{min-width:0}}
.aom-btn{border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:10px;padding:6px 9px;font-size:12px;font-weight:750}
.aom-btn:hover{background:#f9fafb}
.aom-btn.ver-firmado{border-color:#15803d;background:#15803d;color:#fff}.aom-btn.ver-firmado:hover{background:#166534;color:#fff}
 .aom-btn.danger{border-color:#fecaca;color:#991b1b;background:#fff7f7}
.aom-empty{font-size:12.5px;color:#6b7280;padding:4px 0}
.aom-modal{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.55)}
.aom-modal-panel{width:min(920px,96vw);max-height:90vh;overflow:auto;background:#fff;border-radius:18px;border:1px solid #e5e7eb;box-shadow:0 28px 80px rgba(15,23,42,.28);padding:18px}
.aom-modal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}
.aom-modal-title{font-size:16px;font-weight:900;color:#111827}
.aom-modal-close{border:1px solid #d1d5db;background:#fff;border-radius:9px;width:34px;height:34px;font-size:20px;line-height:1}
.aom-editor-list{display:grid;gap:10px}
.aom-editor-item{display:grid;grid-template-columns:minmax(0,2fr) minmax(155px,.9fr) minmax(0,1.4fr);gap:9px;padding:12px;border:1px solid #ead7e2;border-radius:15px;background:linear-gradient(135deg,#fff,#fffafd)}
.aom-editor-item input,.aom-editor-item select,.aom-editor-item textarea{width:100%;border:1px solid #d1d5db;border-radius:10px;padding:9px;font:inherit;background:#fff}
.aom-editor-item textarea{min-height:42px;resize:vertical}
.aom-editor-remove{grid-column:1/-1;justify-self:end}
.aom-editor-toolbar{display:flex;justify-content:space-between;gap:10px;align-items:center;margin:12px 0 4px;padding:11px 12px;border:1px solid #f0d9e6;border-radius:13px;background:#fff8fc}.aom-editor-toolbar span{font-size:12px;color:#6b7280}.aom-editor-field label{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#7a174f;font-weight:900;margin-bottom:4px}.aom-editor-custom{grid-column:2/3}.aom-editor-hint{grid-column:1/-1;font-size:11px;color:#64748b;margin-top:-2px}.aom-editor-add{border:1px solid #f3c8df;background:#fdf2f8;color:#8b1e5a}.aom-editor-search{position:relative;min-width:0}.aom-editor-sugerencias{position:absolute;z-index:15;top:100%;left:0;right:0;max-height:220px;overflow:auto;background:#fff;border:1px solid #d1d5db;border-radius:10px;box-shadow:0 12px 25px rgba(15,23,42,.16)}.aom-editor-sugerencias[hidden]{display:none!important}.aom-editor-sugerencia{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #f1f5f9;background:#fff;padding:9px 11px;font:inherit;color:#111827;cursor:pointer}.aom-editor-sugerencia:hover,.aom-editor-sugerencia:focus{background:#fdf2f8}.aom-editor-sugerencia small{display:block;font-size:11px;color:#64748b;margin-top:2px}.aom-editor-sugerencias-vacio{padding:9px 11px;font-size:12px;color:#64748b}
.aom-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap}
.aom-paper{width:210mm;min-height:297mm;background:#fff;color:#111827;padding:15mm 17mm 15mm;margin:0 auto;font-family:Arial,sans-serif;position:relative;display:block}
.aom-doc-head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;border-bottom:2.5px solid var(--aom-color,#8b1e5a);padding-bottom:10px;margin-bottom:18px}.aom-doc-head.no-logo{grid-template-columns:minmax(0,1fr) auto}.aom-logo-wrap{width:60px;height:60px;display:grid;place-items:center;overflow:hidden}.aom-logo{max-width:100%;max-height:100%;object-fit:contain}.aom-doc-date{text-align:right;font-size:11.5px;font-weight:750}
.aom-doc-brand{font-size:20px;font-weight:950;color:var(--aom-color,#8b1e5a);letter-spacing:.035em}
.aom-doc-sub{font-size:10.5px;color:#4b5563;line-height:1.45;margin-top:4px}
.aom-doc-title{text-align:center;font-size:20px;font-weight:900;letter-spacing:.06em;margin:13px 0 18px}
.aom-doc-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px 20px;font-size:12px;margin-bottom:18px}
.aom-doc-label{color:#6b7280;font-weight:700}
.aom-doc-diagnosticos{margin:0 0 14px;font-size:11.5px;line-height:1.5;break-inside:avoid;page-break-inside:avoid}.aom-doc-diagnosticos strong{display:block;color:#374151;margin-bottom:5px}.aom-doc-diagnosticos .aom-dx-line{margin:2px 0;overflow-wrap:anywhere}
.aom-doc-table{width:100%;border-collapse:collapse;font-size:11.5px;margin-top:9px}
.aom-doc-table th,.aom-doc-table td{border:1px solid #d1d5db;padding:7px 8px;vertical-align:top}
.aom-doc-table th{background:#f8fafc;text-align:left}
 .aom-doc-table thead{display:table-header-group}.aom-doc-table tr{break-inside:avoid;page-break-inside:avoid}
.aom-paper-breve{display:flex;flex-direction:column;min-height:267mm}.aom-paper-breve .aom-doc-bottom{margin-top:auto!important;padding-top:12mm}.aom-paper.aom-multipagina{display:block;min-height:0}.aom-paper.aom-multipagina .aom-doc-bottom{margin-top:10mm!important;padding-top:9mm!important}.aom-doc-bottom{position:static;margin-top:12mm;padding-top:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22mm;align-items:end;break-inside:avoid;page-break-inside:avoid}.aom-contact-line{display:flex;align-items:flex-start;gap:6px;margin:2px 0;break-inside:avoid}.aom-contact-icon{width:12px;height:12px;flex:0 0 12px;color:var(--aom-color,#8b1e5a);margin-top:1px}.aom-doc-center-contact{font-size:10.2px;color:#475569;line-height:1.45;overflow-wrap:anywhere}.aom-doc-sign{text-align:center;font-size:11.2px;page-break-inside:avoid}.aom-doc-line{border-top:1px solid #111827;margin:0 0 6px}.aom-doc-sign strong{font-size:12.4px}.aom-doc-status{margin-top:5px;font-size:9.2px;color:#64748b}
@media(max-width:760px){
  .aom-shell{padding:12px}
  .aom-head{align-items:stretch}
  .aom-primary{width:100%;justify-content:center}
  .aom-row{grid-template-columns:1fr}
  .aom-actions{justify-content:flex-start}
  .aom-editor-item{grid-template-columns:1fr}
  .aom-editor-custom{grid-column:auto}
}
@media print{.aom-print-toolbar{display:none!important}.aom-paper{box-shadow:none!important;margin:0!important}}
`;
  document.head.appendChild(s);
}

function mountTarget(){
  const body=document.getElementById('hcOrdenesTableBody');
  if(!body) return null;
  return body.closest('.ordenes-medicas-box')||body.parentElement?.parentElement||null;
}

function montar(){
  instalarCSS();
  const target=mountTarget();
  if(!target) return false;
  let app=document.getElementById('iasynOrdenMedicaFormalApp');
  if(!app){
    app=document.createElement('div');
    app.id='iasynOrdenMedicaFormalApp';
    target.appendChild(app);
  }
  state.montado=true;
  render();
  return true;
}

function estadoPrimario(){
  const ctx=contexto();
  const plan=itemsPlanActual();
  const activas=ordenesActivasFormales();
  const activaFormal=activas[0]||null;

  if(!ctx.id) return {disabled:true,texto:'Emitir Orden Médica',icono:'bi-file-earmark-medical',nota:'Seleccione una atención clínica.'};
  if(ctx.bloqueada) return {disabled:true,texto:'Orden médica bloqueada',icono:'bi-lock',nota:'La atención está anulada, cancelada o archivada.'};
  if(state.cargaFallida) return {disabled:true,texto:'Verificando órdenes médicas',icono:'bi-lock',nota:'No se pudo confirmar el historial de órdenes. La emisión permanece bloqueada para evitar duplicados.'};
  if(!plan.ok) return {disabled:true,texto:'Emitir Orden Médica',icono:'bi-exclamation-triangle',nota:plan.motivo};

  if(activas.length>1){
    return {
      disabled:true,
      texto:'Revisar órdenes activas',
      icono:'bi-exclamation-triangle',
      nota:`Se detectaron ${activas.length} órdenes formales activas para esta misma atención. No se permitirá otra emisión hasta resolver la duplicidad.`
    };
  }

  if(activaFormal){
    return {
      disabled:false,
      texto:'Ver orden emitida',
      icono:'bi-eye',
      nota:`Ya existe una orden formal activa (${txt(activaFormal.id_orden)} · v${Number(activaFormal.version||1)}). El botón no emitirá otra v1 accidentalmente.`
    };
  }

  if(!plan.items.length) return {disabled:true,texto:'Emitir Orden Médica',icono:'bi-file-earmark-medical',nota:'Agregue al menos una orden en el Plan.'};
  return {disabled:false,texto:'Emitir Orden Médica',icono:'bi-file-earmark-medical-fill',nota:`Se emitirán ${plan.items.length} ${plan.items.length===1?'orden':'órdenes'} de esta atención.`};
}

function render(){
  const app=document.getElementById('iasynOrdenMedicaFormalApp');
  if(!app) return;
  if(txt(contexto().id)!==txt(state.idAtencion)){
    app.innerHTML='<div class="aom-shell"><div class="aom-empty">Actualizando la atención seleccionada…</div></div>';
    return;
  }
  const e=estadoPrimario();
  const emitidas=state.ordenesEmitidas.slice().sort((a,b)=>{
    const fecha=txt(b.actualizado_en||b.creado_en||b.fecha_emision).localeCompare(txt(a.actualizado_en||a.creado_en||a.fecha_emision));
    if(fecha!==0) return fecha;
    return (Number(b.version)||0)-(Number(a.version)||0);
  });
  app.innerHTML=`
    <div class="aom-shell">
      ${tarjetaDiagnosticosHTML()}
      <div class="aom-head">
        <div>
          <div class="aom-title"><i class="bi bi-file-earmark-medical"></i> Documento formal de orden médica</div>
          <div class="aom-meta">Una emisión puede contener varias órdenes. Vinculada a la atención exacta.</div>
        </div>
        <button type="button" id="iasynOrdenMedicaBtnPrincipal" class="aom-primary" ${e.disabled?'disabled':''}>
          <i class="bi ${esc(e.icono)}"></i> ${esc(e.texto)}
        </button>
        ${!ordenActivaFormal() && !e.disabled?'<button type="button" class="aom-btn" id="iasynOrdenMedicaVistaBorrador">Vista previa sin guardar</button>':''}
        <button type="button" class="aom-btn" id="iasynOrdenMedicaBtnActualizar" title="Trae firmas y órdenes hechas en otra computadora"><i class="bi bi-arrow-repeat"></i> Actualizar</button>
      </div>
      <div id="iasynOrdenMedicaAviso" class="aom-notice ${e.disabled?'warn':''}">${esc(e.nota)}</div>
      <div class="aom-history">
        <div class="aom-history-title">Órdenes emitidas en esta atención</div>
        ${emitidas.length?emitidas.map(r=>filaHistorial(r)).join(''):'<div class="aom-empty">Todavía no hay órdenes formales emitidas para esta atención.</div>'}
      </div>
    </div>`;

  document.getElementById('iasynOrdenMedicaBtnPrincipal')?.addEventListener('click',accionPrincipal);
  document.getElementById('iasynOrdenMedicaVistaBorrador')?.addEventListener('click',vistaPreviaBorrador);
  document.getElementById('iasynOrdenMedicaBtnActualizar')?.addEventListener('click',actualizarOrdenesSeguro);
  app.querySelector('[data-aom-cargar-dx]')?.addEventListener('click',cargarTarjetaDiagnosticos);
  app.querySelector('[data-aom-alternar-dx]')?.addEventListener('click',()=>{
    state.diagnosticosTarjetaOculta=!state.diagnosticosTarjetaOculta;
    render();
  });
  app.querySelectorAll('[data-aom-dx]').forEach(c=>c.addEventListener('change',()=>{
    const dx=state.diagnosticosTarjeta[Number(c.dataset.aomDx)];
    if(!dx)return;
    const clave=claveDiagnosticoTarjeta(dx);
    if(c.checked)state.diagnosticosMarcados.add(clave);
    else state.diagnosticosMarcados.delete(clave);
    const indicador=app.querySelector('.aom-dx-count');
    if(indicador) indicador.textContent=`${diagnosticosElegidosTarjeta().length} de ${state.diagnosticosTarjeta.length}`;
  }));
  if(state.ultimoAviso){
    const a=document.getElementById('iasynOrdenMedicaAviso');
    if(a){a.className='aom-notice '+state.ultimoAviso.tipo;a.textContent=state.ultimoAviso.mensaje;}
  }
  app.querySelectorAll('[data-aom-preview]').forEach(b=>b.addEventListener('click',()=>vistaPreviaPorId(b.dataset.aomPreview)));
  app.querySelectorAll('[data-aom-editar]').forEach(b=>b.addEventListener('click',()=>editarFormal(b.dataset.aomEditar)));
  app.querySelectorAll('[data-aom-imprimir]').forEach(b=>b.addEventListener('click',()=>imprimirPorId(b.dataset.aomImprimir)));
  app.querySelectorAll('[data-aom-anular]').forEach(b=>b.addEventListener('click',()=>anular(b.dataset.aomAnular)));
  app.querySelectorAll('[data-aom-firmar]').forEach(b=>b.addEventListener('click',()=>solicitarFirmaOrden(b.dataset.aomFirmar)));
  app.querySelectorAll('[data-aom-cancelar-firma]').forEach(b=>b.addEventListener('click',()=>cancelarFirmaOrden(b.dataset.aomCancelarFirma)));
  app.querySelectorAll('[data-aom-ver-firmado]').forEach(b=>b.addEventListener('click',()=>verOrdenFirmada(b.dataset.aomVerFirmado)));
}

function filaHistorial(r){
  const id=txt(r.id_orden);
  const d=parse(r.detalle_json);
  const n=itemsUnicos(d.items||r.items||[]).length;
  const anulada=estadoOrdenEsAnulada(r);
  const reemplazada=estadoOrdenEsReemplazada(r);
  const noEditable=anulada||reemplazada;
  const firmado=!!state.firmasPorDocumento[id];
  const proceso=state.firmaProcesos.get(id);
  const firmando=!!proceso;

  return `<div class="aom-row">
    <div class="aom-row-main">
      <strong>${esc(id||'Orden médica')}</strong>
      <small>${esc(fechaVisual(r.fecha_emision))} · ${n} ${n===1?'ítem':'ítems'} · ${esc(r.estado||'Emitida')}${r.version?` · v${esc(r.version)}`:''}</small>
    </div>
    <div class="aom-actions">
      <button type="button" class="aom-btn" data-aom-preview="${esc(id)}"><i class="bi bi-eye"></i> Vista previa</button>
      ${noEditable?'':`<button type="button" class="aom-btn" data-aom-editar="${esc(id)}"><i class="bi bi-pencil-square"></i> Editar</button>`}
      <button type="button" class="aom-btn" data-aom-imprimir="${esc(id)}"><i class="bi bi-printer"></i> Imprimir</button>
      ${firmado?`<button type="button" class="aom-btn ver-firmado" data-aom-ver-firmado="${esc(id)}"><i class="bi bi-shield-check"></i> Ver firmado</button>`:''}
      ${!noEditable&&!firmado?`<div class="aom-firma-grupo"><button type="button" class="aom-btn" data-aom-firmar="${esc(id)}" ${firmando?'disabled':''}><i class="bi bi-pen"></i> ${firmando?'Firma en proceso…':'Firmar'}</button>${firmando?`<button type="button" class="aom-btn cancelar-firma" data-aom-cancelar-firma="${esc(id)}" ${proceso.cancelando||!proceso.id_solicitud?'disabled':''} title="${!proceso.id_solicitud?'Esperando identificador de solicitud del servidor':'Cancelar solicitud pendiente'}"><i class="bi bi-x-circle"></i> ${proceso.cancelando?'Cancelando…':!proceso.id_solicitud?'Preparando firma…':'Cancelar firma'}</button>`:''}</div>`:''}
      ${noEditable?'':`<button type="button" class="aom-btn danger" data-aom-anular="${esc(id)}"><i class="bi bi-slash-circle"></i> Anular</button>`}
    </div>
  </div>`;
}

function aviso(msg,tipo=''){
  state.ultimoAviso={mensaje:txt(msg),tipo:txt(tipo)};
  const el=document.getElementById('iasynOrdenMedicaAviso');
  if(!el) return;
  el.className='aom-notice'+(tipo?' '+tipo:'');
  el.textContent=msg;
}

/* ACTUALIZAR SEGURO (manual, nunca automático): recarga órdenes y firmas de la
   atención abierta sin recargar la página ni cerrar la historia clínica.
   No interrumpe guardado ni firma en proceso; si el editor está abierto, pregunta. */
async function actualizarOrdenesSeguro(){
  if(state.guardando){ aviso('Espere: se está guardando la orden.','warn'); return null; }
  if(state.firmaProcesos && state.firmaProcesos.size){ aviso('Hay una firma en proceso. Espere a que termine antes de actualizar.','warn'); return null; }
  if(document.getElementById('iasynOrdenMedicaEditorModal')){
    if(!await preguntarSN('Tiene el editor de la orden abierto.\n\n¿Actualizar de todas formas? Se perderán los cambios sin guardar del editor.')) return null;
    /* 1.14.2: mientras se respondía pudo empezar un guardado o una firma: se respeta. */
    if(state.guardando||(state.firmaProcesos&&state.firmaProcesos.size)){ aviso('Espere: hay un guardado o una firma en proceso.','warn'); return null; }
    cerrarEditorFormal();
  }
  return cargar();
}

function setGuardando(v){
  state.guardando=!!v;
  const b=document.getElementById('iasynOrdenMedicaBtnPrincipal');
  if(b){
    b.disabled=!!v;
    if(v) b.innerHTML='<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Guardando...';
  }
}

async function accionPrincipal(){
  if(state.guardando) return;
  const activas=ordenesActivasFormales();
  if(activas.length>1){
    aviso(`Se detectaron ${activas.length} órdenes formales activas para esta atención. No se emitirá otra hasta resolver la duplicidad.`,'err');
    return;
  }
  const activaFormal=activas[0]||null;
  if(activaFormal) return vistaPreviaPorId(activaFormal.id_orden);
  return emitir();
}

async function vistaPreviaBorrador(){
  if(state.cargaFallida) return aviso('No se ha confirmado el historial de esta atención.','err');
  const id=txt(contexto().id);
  if(!id||txt(state.idAtencion)!==id) return aviso('Cambió la atención. Actualice la orden.','err');
  if(!state.diagnosticosTarjetaCargados || state.diagnosticosTarjetaId!==id){
    await cargarTarjetaDiagnosticos();
    if(!state.diagnosticosTarjetaCargados || txt(contexto().id)!==id) return;
  }
  try{
    const datos=datosDocumentoDesdePlan(diagnosticosElegidosTarjeta());
    datos.id_orden='BORRADOR — NO EMITIDA';
    datos.detalle_json.diagnosticos_disponibles=diagnosticosUnicosOrden(state.diagnosticosTarjeta);
    imprimirDocumento(datos,false);
  }catch(e){aviso('Vista previa: '+txt(e.message||e),'err');}
}

/* AUROSANAX FASE 13: mientras una emisión está en curso (pregunta incluida) no se abre otra. */
let emisionEnCursoF13=false;
async function emitir(){
  if(emisionEnCursoF13) return;
  emisionEnCursoF13=true;
  try{ return await emitirBaseF13(); }
  finally{ emisionEnCursoF13=false; }
}

async function emitirBaseF13(){
  if(state.cargaFallida){
    aviso('No se confirmó el historial remoto de órdenes. Emisión bloqueada para evitar duplicados.','err');
    return;
  }
  const activas=ordenesActivasFormales();
  if(activas.length>1){
    aviso(`Se detectaron ${activas.length} órdenes formales activas para esta atención. Emisión bloqueada para evitar otra duplicidad.`,'err');
    return;
  }

  const existente=activas[0]||null;
  if(existente){
    aviso('Ya existe una orden formal activa para esta atención. Ábrala o edítela; no se emitió otra v1.','warn');
    vistaPreviaPorId(existente.id_orden);
    return;
  }

  let data;
  const idEmision=txt(contexto().id);
  if(!state.diagnosticosTarjetaCargados||state.diagnosticosTarjetaId!==idEmision){
    await cargarTarjetaDiagnosticos();
    if(txt(contexto().id)!==idEmision||txt(state.idAtencion)!==idEmision)return;
    if(!state.diagnosticosTarjetaCargados)return;
    aviso('Revise las casillas de diagnósticos y vuelva a pulsar Emitir Orden Médica.','warn');
    return;
  }
  try{
    if(txt(contexto().id)!==idEmision || txt(state.idAtencion)!==idEmision){
      throw Error('Cambió la atención antes de emitir la orden.');
    }
    data=datosDocumentoDesdePlan(diagnosticosElegidosTarjeta());
    // Snapshot de opciones disponibles: permite corregir la selección en una nueva
    // versión sin reconsultar Diagnóstico ni reinterpretar órdenes anteriores.
    data.detalle_json.diagnosticos_disponibles=diagnosticosUnicosOrden(state.diagnosticosTarjeta);
  }catch(e){aviso(e.message||'No se pudo preparar la orden.','err');return;}

  if(!await preguntarSN(`Se emitirá una orden médica formal con ${data.detalle_json.items.length} ítem(s). ¿Continuar?`)) return;
  if(txt(contexto().id)!==idEmision || txt(state.idAtencion)!==idEmision){
    aviso('Cambió la atención antes de emitir. No se guardó la orden.','err');
    return;
  }

  let nv=null;try{nv=window.AURO_NOTIFICACIONES?.nvBegin?.('orden','alta','');}catch(_){}
  setGuardando(true);
  aviso('Emitiendo orden médica...');
  try{
    const r=await post('guardarOrdenMedica',data);
    if(!respuestaOk(r)) throw Error(txt(r?.error||r?.mensaje||r?.message)||'No se pudo guardar la orden.');
    state.editandoId='';
    await cargar();
    aviso('Orden médica emitida correctamente.','ok');
    try{if(nv)window.AURO_NOTIFICACIONES?.nvConfirm?.(nv,{kind:'orden',action:'alta',success:r?.success===true,confirmed:!state.cargaFallida&&(!r.id_atencion||txt(r.id_atencion)===idEmision)&&state.ordenesEmitidas.some(x=>txt(x.id_orden)===txt(r.id_orden||r.id)&&txt(x.id_atencion)===idEmision&&Number(x.version)===1),id:txt(r?.id_orden||r?.id),attention:idEmision});}catch(_){}
  }catch(e){
    aviso('No se pudo emitir la orden: '+(e.message||e),'err');
  }finally{
    setGuardando(false);
    render();
  }
}

function cerrarEditorFormal(){
  document.getElementById('iasynOrdenMedicaEditorModal')?.remove();
  state.editandoId='';
}

function recogerItemsEditorFormal(modal){
  return Array.from(modal.querySelectorAll('[data-aom-editor-item]')).map(fila=>{
    const tipo=txt(fila.querySelector('[data-campo="cat"]')?.value)||'OTROS';
    const libre=txt(fila.querySelector('[data-campo="cat-libre"]')?.value);
    return {
      orden:txt(fila.querySelector('[data-campo="orden"]')?.value),
      cat:norm(tipo)==='otros'?(libre||'OTROS'):tipo,
      obs:txt(fila.querySelector('[data-campo="obs"]')?.value),
      codigo_cie10:txt(fila.dataset.cie10),
      diagnostico:txt(fila.dataset.diagnostico),
      id_diagnostico:txt(fila.dataset.idDiagnostico),
      id_protocolo:txt(fila.dataset.idProtocolo),
      origen:txt(fila.dataset.origen)
    };
  }).filter(x=>x.orden);
}

function opcionesCategoriaEditor(actual=''){
  const cats=categoriasOrdenesFormal(actual);
  const catalogCats=new Set(catalogoOrdenesFormal().map(x=>norm(x.cat)));
  const valorSelect=actual&&catalogCats.has(norm(actual))?actual:'OTROS';
  return {valorSelect,html:cats.map(c=>`<option value="${esc(c)}" ${norm(c)===norm(valorSelect)?'selected':''}>${esc(c)}</option>`).join('')};
}

function renderItemEditorFormal(item,index){
  const x=itemOrdenNormalizado(item);
  const cats=opcionesCategoriaEditor(x.cat);
  const catLibre=norm(cats.valorSelect)==='otros'&&norm(x.cat)!=='otros'?x.cat:'';
  return `<div class="aom-editor-item" data-aom-editor-item="1" data-cie10="${esc(x.codigo_cie10||'')}" data-diagnostico="${esc(x.diagnostico||'')}" data-id-diagnostico="${esc(x.id_diagnostico||'')}" data-id-protocolo="${esc(x.id_protocolo||'')}" data-origen="${esc(x.origen||'')}">
    <div class="aom-editor-field"><label>Examen / procedimiento</label><div class="aom-editor-search"><input data-campo="orden" value="${esc(x.orden||'')}" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false"><div class="aom-editor-sugerencias" data-aom-sugerencias="1" role="listbox" hidden></div></div></div>
    <div class="aom-editor-field"><label>Tipo de orden</label><select data-campo="cat">${cats.html}</select></div>
    <div class="aom-editor-field"><label>Observación</label><textarea data-campo="obs">${esc(x.obs||'')}</textarea></div>
    <div class="aom-editor-field aom-editor-custom" ${norm(cats.valorSelect)==='otros'?'':'style="display:none"'}><label>Otro tipo de orden</label><input data-campo="cat-libre" value="${esc(catLibre)}" placeholder="Escriba otro tipo de orden" autocomplete="off"></div>
    <div class="aom-editor-hint">Usa el mismo catálogo maestro del Plan. Esta corrección modifica solo el documento formal emitido.</div>
    <button type="button" class="aom-btn danger aom-editor-remove" data-aom-quitar-item="1"><i class="bi bi-trash"></i> Quitar ítem</button>
  </div>`;
}

function sincronizarFilaEditorCatalogo(fila){
  const orden=fila?.querySelector('[data-campo="orden"]');
  const tipo=fila?.querySelector('[data-campo="cat"]');
  const libre=fila?.querySelector('[data-campo="cat-libre"]');
  const custom=fila?.querySelector('.aom-editor-custom');
  if(!orden||!tipo) return;
  const exacta=catalogoOrdenesFormal().find(x=>norm(x.orden)===norm(orden.value));
  if(exacta){ const op=Array.from(tipo.options).find(o=>norm(o.value)===norm(exacta.cat)); if(op) tipo.value=op.value; }
  const otros=norm(tipo.value)==='otros';
  if(custom) custom.style.display=otros?'':'none';
  if(!otros&&libre) libre.value='';
}

/* Selector de edición: sugerencias visibles del catálogo maestro, sin modificar emisión ni firma. */
function conectarFilaEditorFormal(fila){
  if(!fila) return;
  const entrada=fila.querySelector('[data-campo="orden"]');
  const categoria=fila.querySelector('[data-campo="cat"]');
  const lista=fila.querySelector('[data-aom-sugerencias]');
  function cerrarSugerencias(){
    if(lista){lista.hidden=true;lista.replaceChildren();}
    if(entrada) entrada.setAttribute('aria-expanded','false');
  }
  function mostrarSugerencias(){
    if(!entrada||!lista) return;
    const q=norm(entrada.value);
    const catalogo=catalogoOrdenesFormal();
    const coincidencias=catalogo.filter(x=>!q||norm(x.orden).includes(q)).slice(0,35);
    lista.replaceChildren();
    if(!catalogo.length){
      const msg=document.createElement('div');msg.className='aom-editor-sugerencias-vacio';
      msg.textContent='El catálogo maestro no está disponible en esta pantalla.';
      lista.appendChild(msg);
    }else if(!coincidencias.length){
      const msg=document.createElement('div');msg.className='aom-editor-sugerencias-vacio';
      msg.textContent='Sin coincidencias. Puede escribir el examen manualmente.';
      lista.appendChild(msg);
    }else{
      coincidencias.forEach(x=>{
        const btn=document.createElement('button');btn.type='button';btn.className='aom-editor-sugerencia';
        btn.setAttribute('role','option');
        const nombre=document.createElement('span');nombre.textContent=x.orden;btn.appendChild(nombre);
        const tipo=document.createElement('small');tipo.textContent=x.cat;btn.appendChild(tipo);
        btn.addEventListener('mousedown',e=>e.preventDefault());
        btn.addEventListener('click',()=>{
          entrada.value=x.orden;
          if(categoria){
            const op=Array.from(categoria.options).find(o=>norm(o.value)===norm(x.cat));
            if(op) categoria.value=op.value;
          }
          sincronizarFilaEditorCatalogo(fila);
          cerrarSugerencias();entrada.focus();
        });
        lista.appendChild(btn);
      });
    }
    lista.hidden=false;entrada.setAttribute('aria-expanded','true');
  }
  entrada?.addEventListener('focus',mostrarSugerencias);
  entrada?.addEventListener('input',()=>{sincronizarFilaEditorCatalogo(fila);mostrarSugerencias();});
  entrada?.addEventListener('change',()=>sincronizarFilaEditorCatalogo(fila));
  entrada?.addEventListener('keydown',e=>{
    if(e.key==='Escape'){cerrarSugerencias();return;}
    if(e.key==='ArrowDown'&&!lista?.hidden){e.preventDefault();lista.querySelector('button')?.focus();}
  });
  lista?.addEventListener('keydown',e=>{if(e.key==='Escape'){cerrarSugerencias();entrada?.focus();}});
  fila.addEventListener('focusout',e=>{
    if(!fila.contains(e.relatedTarget)) cerrarSugerencias();
  });
  categoria?.addEventListener('change',()=>{sincronizarFilaEditorCatalogo(fila);cerrarSugerencias();});
  fila.querySelector('[data-aom-quitar-item]')?.addEventListener('click',()=>{
    const modal=fila.closest('#iasynOrdenMedicaEditorModal');
    if((modal?.querySelectorAll('[data-aom-editor-item]').length||0)<=1){ alert('La orden formal debe conservar al menos un ítem.'); return; }
    fila.remove();
  });
  sincronizarFilaEditorCatalogo(fila);
}

function agregarFilaEditorFormal(modal){
  const lista=modal?.querySelector('#aomEditorLista'); if(!lista) return;
  const tmp=document.createElement('div'); tmp.innerHTML=renderItemEditorFormal({orden:'',cat:'OTROS',obs:''},lista.querySelectorAll('[data-aom-editor-item]').length);
  const fila=tmp.firstElementChild; if(!fila) return; lista.appendChild(fila); conectarFilaEditorFormal(fila); fila.querySelector('[data-campo="orden"]')?.focus();
}

async function editarFormal(id){
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===txt(id)); if(!reg) return;
  const ctx=contexto();
  if(txt(reg.id_atencion)!==txt(ctx.id)){ aviso('La orden solicitada no pertenece a la atención seleccionada.','err'); return; }
  if(ctx.bloqueada){ aviso('La atención está anulada, cancelada o archivada. No se permite editar la orden.','err'); return; }
  if(estadoOrdenEsAnulada(reg)||estadoOrdenEsReemplazada(reg)){ aviso('Esta versión es histórica y no puede editarse.','warn'); return; }
  cerrarEditorFormal(); state.editandoId=txt(reg.id_orden);
  const data=datosDocumentoEmitido(reg); const items=itemsUnicos(data.detalle_json.items||[]); const catalogo=catalogoOrdenesFormal();
  // Combinar snapshot del documento con Diagnóstico actual de la MISMA atención.
  // Mantener solamente los originales marcados; nunca alterar el diagnóstico clínico.
  let dxActuales=[];
  try{ dxActuales=await cargarDiagnosticosParaEmision(ctx.id); }
  catch(e){ return aviso('No se pudo verificar Diagnóstico para editar: '+txt(e.message||e),'err'); }
  if(txt(contexto().id)!==ctx.id||txt(state.idAtencion)!==ctx.id) return;
  const dxDisponibles=diagnosticosUnicosOrden([
    ...(data.detalle_json.diagnosticos_disponibles||[]),
    ...(data.detalle_json.diagnosticos||[]),...dxActuales
  ]);
  const dxElegidos=new Set(diagnosticosUnicosOrden(data.detalle_json.diagnosticos||[]).map(claveDiagnosticoTarjeta));
  const modal=document.createElement('div'); modal.id='iasynOrdenMedicaEditorModal'; modal.className='aom-modal';
  modal.innerHTML=`<div class="aom-modal-panel" role="dialog" aria-modal="true" aria-labelledby="aomEditorTitulo">
    <div class="aom-modal-head"><div><div id="aomEditorTitulo" class="aom-modal-title">Editar orden médica emitida</div><div class="aom-meta">${esc(data.id_orden)} · v${esc(data.version)}. La corrección crea una nueva versión y conserva la anterior.</div></div><button type="button" class="aom-modal-close" data-aom-cerrar-editor="1">×</button></div>
    <datalist id="aomCatalogoOrdenes">${catalogo.map(x=>`<option value="${esc(x.orden)}">${esc(x.cat)}</option>`).join('')}</datalist>
    <div class="aom-editor-toolbar"><span><strong>Editor formal premium.</strong> Mismo catálogo maestro del Plan, sin modificar el Plan.</span><button type="button" class="aom-btn aom-editor-add" data-aom-agregar-item="1"><i class="bi bi-plus-circle"></i> Agregar ítem</button></div>
    <div class="aom-editor-list" id="aomEditorLista">${items.map(renderItemEditorFormal).join('')}</div>
    <section class="aom-dx-card" style="margin-top:12px"><div class="aom-dx-card-head"><div><strong>Diagnósticos de esta orden</strong><small>La corrección crea una nueva versión. Los diagnósticos originales de la atención permanecen intactos.</small></div></div>
      ${dxDisponibles.length?`<div class="aom-dx-options">${dxDisponibles.map((dx,i)=>`<label class="aom-dx-option"><input type="checkbox" data-aom-editar-dx="${i}" ${dxElegidos.has(claveDiagnosticoTarjeta(dx))?'checked':''}><span><b>${esc(codigoCie10VisualOrden(dx.codigo_cie10)||'S/C')}</b> ${esc(dx.descripcion)}</span></label>`).join('')}</div>`:'<div class="aom-empty">Esta orden no contiene diagnósticos registrados.</div>'}
    </section>
    <div class="aom-modal-actions"><button type="button" class="aom-btn" data-aom-cancelar-editor="1">Cancelar</button><button type="button" class="aom-primary" data-aom-guardar-editor="1"><i class="bi bi-shield-check"></i> Guardar corrección</button></div>
  </div>`;
  document.body.appendChild(modal);
  modal.querySelectorAll('[data-aom-editor-item]').forEach(conectarFilaEditorFormal);
  modal.querySelector('[data-aom-agregar-item]')?.addEventListener('click',()=>agregarFilaEditorFormal(modal));
  modal.querySelector('[data-aom-cerrar-editor]')?.addEventListener('click',cerrarEditorFormal);
  modal.querySelector('[data-aom-cancelar-editor]')?.addEventListener('click',cerrarEditorFormal);
  modal.addEventListener('click',e=>{if(e.target===modal) cerrarEditorFormal();});
  let correccionEnCursoF13=false;
  modal.querySelector('[data-aom-guardar-editor]')?.addEventListener('click',async()=>{
    if(correccionEnCursoF13) return;
    correccionEnCursoF13=true;
    try{
    const filas=Array.from(modal.querySelectorAll('[data-aom-editor-item]'));
    const invalida=filas.find(f=>norm(f.querySelector('[data-campo="cat"]')?.value)==='otros'&&!txt(f.querySelector('[data-campo="cat-libre"]')?.value));
    if(invalida){ alert('Cuando seleccione OTROS debe escribir el tipo de orden médica.'); invalida.querySelector('[data-campo="cat-libre"]')?.focus(); return; }
    const itemsNuevos=recogerItemsEditorFormal(modal); if(!itemsNuevos.length){alert('La orden formal debe contener al menos un ítem.');return;}
    const ctxAhora=contexto(); if(txt(ctxAhora.id)!==txt(reg.id_atencion)){alert('La atención seleccionada cambió. No se guardó la corrección.');return;}
    const justificacion=await solicitarJustificacionGlobal({excepcional:false}); if(!justificacion) return;
    if(!await preguntarSN('Se creará una nueva versión de esta orden y la versión anterior quedará como reemplazada. ¿Continuar?')) return;
    /* 1.14.2: control extra tras la pregunta (no se cruza otra atención). */
    if(txt(contexto().id)!==txt(reg.id_atencion)){alert('La atención seleccionada cambió. No se guardó la corrección.');return;}
    const dxNuevos=dxDisponibles.filter((dx,i)=>modal.querySelector(`[data-aom-editar-dx="${i}"]`)?.checked);
    let nv=null;try{nv=window.AURO_NOTIFICACIONES?.nvBegin?.('orden','edicion',txt(reg.id_orden));}catch(_){} const dataCorreccion=datosCorreccionDesdeDocumento(reg,itemsNuevos,justificacion,dxNuevos); const guardarBtn=modal.querySelector('[data-aom-guardar-editor]'); if(guardarBtn) guardarBtn.disabled=true;
    try{ const r=await post('editarOrdenMedica',dataCorreccion); if(!respuestaOk(r)) throw Error(txt(r?.error||r?.mensaje||r?.message)||'No se pudo editar la orden.'); cerrarEditorFormal(); await cargar(); aviso('Corrección guardada. Se creó una nueva versión y se conservó la anterior.','ok');try{if(nv)window.AURO_NOTIFICACIONES?.nvConfirm?.(nv,{kind:'orden',action:'edicion',success:r?.success===true,confirmed:!state.cargaFallida&&(!r.id_atencion||txt(r.id_atencion)===txt(reg.id_atencion))&&state.ordenesEmitidas.some(x=>txt(x.id_orden)===txt(r.id_orden||r.id)&&txt(x.id_atencion)===txt(reg.id_atencion)&&Number(x.version)===Number(dataCorreccion.version))&&state.ordenesEmitidas.some(x=>txt(x.id_orden)===txt(reg.id_orden)&&/reemplazad/i.test(txt(x.estado))),id:txt(r?.id_orden||r?.id),attention:txt(reg.id_atencion),previous:txt(reg.id_orden),versionVerified:true});}catch(_){} }
    catch(e){ if(guardarBtn) guardarBtn.disabled=false; aviso('No se pudo guardar la corrección: '+(e.message||e),'err'); }
    }finally{ correccionEnCursoF13=false; }
  });
}

function vistaPreviaPorId(id){
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===txt(id));
  if(!reg) return;

  const ctx=contexto();
  if(txt(reg.id_atencion)!==txt(ctx.id)){
    aviso('La orden solicitada no pertenece a la atención seleccionada.','err');
    return;
  }

  imprimirDocumento(datosDocumentoEmitido(reg),false);
}

/*
  Compatibilidad antirregresiva:
  - Se conservan los nombres históricos.
  - abrir() ahora SOLO muestra vista previa y nunca modifica Plan.
  - guardarCorreccion() ya no usa el Plan; abre el editor formal controlado.
*/
function abrir(id){
  return vistaPreviaPorId(id);
}

function guardarCorreccion(){
  if(!state.editandoId){
    aviso('Seleccione una orden emitida y use Editar para iniciar una corrección.','warn');
    return;
  }
  return editarFormal(state.editandoId);
}

async function anular(id){
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===txt(id));
  if(!reg) return;

  const ctx=contexto();
  if(txt(reg.id_atencion)!==txt(ctx.id)){
    aviso('La orden no pertenece a la atención seleccionada.','err');
    return;
  }
  if(ctx.bloqueada){
    aviso('La atención está anulada, cancelada o archivada. No se permite modificar la orden.','err');
    return;
  }
  if(estadoOrdenEsAnulada(reg)||estadoOrdenEsReemplazada(reg)) return;

  const justificacion=await solicitarJustificacionGlobal({excepcional:false});
  if(!justificacion) return;
  const motivo=justificacionTexto(justificacion);

  if(!await preguntarSN(`La orden ${id} no se borrará físicamente. Quedará ANULADA y conservará su trazabilidad. ¿Continuar?`)) return;
  /* 1.14.2: control extra tras la pregunta (no se cruza otra atención). */
  if(txt(contexto().id)!==txt(reg.id_atencion)){ aviso('Cambió la atención seleccionada. No se anuló la orden.','err'); return; }

  const detalle=parse(reg.detalle_json);
  const detalleActualizado=Object.assign({},detalle,{
    auditoria_anulacion:{
      motivo,
      tipo_justificativo:txt(justificacion.motivo_correccion_tipo),
      detalle_justificativo:txt(justificacion.motivo_correccion_detalle),
      id_orden:txt(reg.id_orden),
      version:Number(reg.version||1)||1,
      fecha_visual_ecuador:new Date().toLocaleString('es-EC',{timeZone:'America/Guayaquil',hour12:false})
    }
  });

  try{
    const r=await post('anularOrdenMedica',{
      id_orden:id,
      id_atencion:ctx.id,
      motivo_anulacion:motivo,
      motivo_correccion_tipo:txt(justificacion.motivo_correccion_tipo),
      motivo_correccion_detalle:txt(justificacion.motivo_correccion_detalle),
      correccion_excepcional:txt(justificacion.correccion_excepcional)||'NO',
      detalle_json:detalleActualizado
    });
    if(!respuestaOk(r)) throw Error(txt(r?.error||r?.mensaje||r?.message)||'No se pudo anular.');
    if(state.editandoId===id) state.editandoId='';
    await cargar();
    aviso('Orden anulada. El registro histórico y la justificación se conservaron.','ok');
  }catch(e){
    aviso('No se pudo anular la orden: '+(e.message||e),'err');
  }
}

function imprimirPorId(id){
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===txt(id));
  if(!reg) return;
  if(txt(reg.id_atencion)!==txt(contexto().id)) return aviso('La orden no pertenece a la atención seleccionada.','err');
  imprimirDocumento(datosDocumentoEmitido(reg),true);
}

function docHTML(data,opciones={}){
  const d=data.detalle_json||{};
  const centro=Object.assign({},normalizarConfig(configGlobal()),state.configuracion||{},d.centro||{});
  const medico=d.medico||{}; const items=itemsUnicos(d.items||[]);
  const diagnosticos=diagnosticosUnicosOrden(d.diagnosticos||[]);
  // En órdenes nuevas el filtro de impresión también aplica al CIE vinculado a
  // cada examen; en documentos históricos se conserva la presentación anterior.
  const codigosElegidos=new Set(diagnosticos.map(dx=>norm(codigoCie10VisualOrden(dx.codigo_cie10))));
  const permitirCieItem=o=>!Array.isArray(d.diagnosticos_disponibles)||codigosElegidos.has(norm(codigoCie10VisualOrden(o.codigo_cie10)));
  const ciudad=txt(state.configuracion?.ciudad)||txt(normalizarConfig(configGlobal()).ciudad)||txt(d.centro?.ciudad||d.centro?.ciudad_clinica); const color=txt(centro.colorPrincipal)||'#8b1e5a';
  // La preferencia del logo es actual, igual que en CERTIFICADOS.
  const actual=Object.assign({},configGlobal(),state.configuracion||{});
  const permitido=actual.mostrarLogo!==false && txt(actual.mostrar_logo_receta??actual.mostrar_logo).toUpperCase()!=='NO';
  // El conversor HTML→PDF de firma no siempre puede descargar imágenes externas.
  // Para firma se exige una imagen base64 incrustada, sin depender de Drive.
  const logo=permitido?txt(state.logoInstitucionalDataUrl||auroOrdenUrlLogoInstitucional(actual)||auroOrdenUrlLogoInstitucional(centro)):'';

  // El pie usa Configuración del Centro actual; el snapshot sirve solo como respaldo.
  // Los PDF ya firmados se conservan en Drive y no se reconstruyen con esta vista.
  const cfgPie=Object.assign({},d.centro||{},normalizarConfig(configGlobal()),state.configuracion||{});
  const ubicacion=[cfgPie.direccion,cfgPie.ciudad,cfgPie.provincia,cfgPie.pais].map(txt).filter(Boolean).join(' · ');
  const iconoPie=(tipo)=>{
    const rutas={ubicacion:'M12 21s-7-4.35-7-11a7 7 0 1 1 14 0c0 6.65-7 11-7 11zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',correo:'M3 5h18v14H3V5zm1 1 8 7 8-7M4 18l6-6m10 6-6-6',telefono:'M6.6 2.8 10 6.2 8.3 8.5c1.2 2.3 3.1 4.2 5.4 5.4l2.3-1.7 3.4 3.4-1.8 3.2c-.4.7-1.2 1-2 1-7.7-.8-13.8-6.9-14.6-14.6-.1-.8.3-1.6 1-2l3.6-1.4z'};
    return `<svg class="aom-contact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${rutas[tipo]}"/></svg>`;
  };
  const lineaPie=(tipo,valor)=>txt(valor)?`<div class="aom-contact-line">${iconoPie(tipo)}<span>${esc(valor)}</span></div>`:'';
  const contactoPie=lineaPie('ubicacion',ubicacion)+lineaPie('correo',cfgPie.email)+lineaPie('telefono',cfgPie.telefono);
  const registros=[medico.registro_msp?`Registro MSP/ACESS: ${medico.registro_msp}`:'',medico.registro_senescyt?`Registro SENESCYT: ${medico.registro_senescyt}`:''].filter(Boolean);
  const logoHtml=logo?`<div class="aom-logo-wrap"><img class="aom-logo" src="${esc(logo)}" alt="Logo institucional" onerror="this.parentElement.remove();this.closest('.aom-doc-head')?.classList.add('no-logo')"></div>`:'';
  // La paginación usa geometría real medida, no número fijo de exámenes.
  const doc=`<article class="aom-paper" style="--aom-color:${esc(color)}">
    <header class="aom-doc-head${logo?'':' no-logo'}">${logoHtml}<div><div class="aom-doc-brand">${esc(centro.nombre||'IASYN')}</div>${(medico.especialidad||centro.subtitulo)?`<div class="aom-doc-sub">${esc(medico.especialidad||centro.subtitulo)}</div>`:''}</div><div class="aom-doc-date">${ciudad ? esc(ciudad) + ', ' : ''}${esc(fechaVisual(data.fecha_emision||d.fecha_emision))}</div></header>
    <div class="aom-doc-title">ORDEN MÉDICA</div>
    <section class="aom-doc-grid"><div><span class="aom-doc-label">Paciente:</span> ${esc(data.nombre_paciente||d.paciente?.nombre||'—')}</div><div><span class="aom-doc-label">Identificación:</span> ${esc(data.numero_documento||d.paciente?.numero_documento||'—')}</div><div><span class="aom-doc-label">Historia clínica:</span> ${esc(data.id_historia||d.historia?.numero_historia||d.historia?.id_historia||'—')}</div><div><span class="aom-doc-label">Consulta:</span> #${esc(data.numero_consulta||d.numero_consulta||'—')}${d.reglas_fechas&&diaOrden1144(d.fecha_atencion)?` · realizada el ${esc(fechaVisual(diaOrden1144(d.fecha_atencion)))}`:''}</div><div><span class="aom-doc-label">ID orden:</span> ${esc(data.id_orden||'—')}</div><div><span class="aom-doc-label">Versión:</span> ${esc(data.version||1)}</div></section>
    ${diagnosticos.length?`<section class="aom-doc-diagnosticos"><strong>DIAGNÓSTICOS DE LA ATENCIÓN</strong>${diagnosticos.map(dx=>`<div class="aom-dx-line">${dx.codigo_cie10?`<b>${esc(codigoCie10VisualOrden(dx.codigo_cie10))}</b>${dx.descripcion?' — ':''}`:''}${esc(dx.descripcion)}</div>`).join('')}</section>`:''}
    <table class="aom-doc-table"><thead><tr><th style="width:40px">#</th><th>Examen / procedimiento</th><th style="width:34mm">Categoría</th><th>Observación</th></tr></thead><tbody>${items.map((o,i)=>`<tr><td>${i+1}</td><td><strong>${esc(o.orden)}</strong>${o.codigo_cie10&&permitirCieItem(o)?`<br><small>CIE-10: ${esc(codigoCie10VisualOrden(o.codigo_cie10))}${o.diagnostico?` · ${esc(o.diagnostico)}`:''}</small>`:''}</td><td>${esc(o.cat||'OTROS')}</td><td>${esc(o.obs||'')}</td></tr>`).join('')}</tbody></table>
    ${txt(d.observaciones_generales)?`<div style="margin-top:15px;font-size:11.5px"><strong>Observaciones:</strong><br>${esc(d.observaciones_generales)}</div>`:''}
    <section class="aom-doc-bottom"><div class="aom-doc-center-contact">${contactoPie}${centro.razon_social?`<div>${esc(centro.razon_social)}${centro.ruc?' · RUC '+esc(centro.ruc):''}</div>`:''}</div><div class="aom-doc-sign"><div class="aom-doc-line"></div><strong>${esc(data.nombre_medico||medico.nombre||'Profesional tratante')}</strong>${(data.especialidad||medico.especialidad)?`<br><span>${esc(data.especialidad||medico.especialidad)}</span>`:''}${registros.map(x=>`<br><span>${esc(x)}</span>`).join('')}<br><span>Firma y sello</span></div></section>
  </article>`;
  return paginarOrdenFirmaAnclada(doc);
}

/* Simulación anti-regresión: medición aislada, sin guardar ni consultar backend.
 * El navegador conserva el control final de fragmentación de tablas y firma. */
function paginacionInteligenteOrden(html){
  let marco;
  try{
    marco=document.createElement('iframe');
    marco.setAttribute('aria-hidden','true');
    marco.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:267mm;visibility:hidden;pointer-events:none;border:0';
    document.body.appendChild(marco);
    const d=marco.contentDocument;
    if(!d) return html.replace('class="aom-paper"','class="aom-paper aom-multipagina"');
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><style>'+estilosImpresion()+
      '.aom-paper{min-height:0!important;display:block!important}.aom-doc-bottom{margin-top:10mm!important;padding-top:9mm!important}'+
      '</style></head><body>'+html+'</body></html>');
    d.close();
    const papel=d.querySelector('.aom-paper');
    const alto=papel?.getBoundingClientRect().height||0;
    const regla=d.createElement('div');
    regla.style.cssText='height:1mm;visibility:hidden;position:absolute';
    d.body.appendChild(regla);
    const pxmm=regla.getBoundingClientRect().height||3.779527559;
    const cabe=alto>0&&alto<=(267-2)*pxmm;
    return html.replace('class="aom-paper"',cabe?'class="aom-paper aom-paper-breve"':'class="aom-paper aom-multipagina"');
  }catch(e){
    console.warn('AUROSANAX Órdenes: medición A4 no disponible; paginación fluida segura.',e);
    return html.replace('class="aom-paper"','class="aom-paper aom-multipagina"');
  }finally{if(marco) marco.remove();}
}

/* V1.4.0 — FIRMA ANCLADA + REPARTO INTELIGENTE (patrón aprobado de IASYN 2).
 * - Órdenes de UNA hoja: exactamente igual que antes (paginacionInteligenteOrden).
 * - Órdenes de VARIAS hojas: hojas A4 reales; la tabla repite su encabezado;
 *   la firma va SOLO al pie de la última hoja; la última hoja nunca queda con
 *   una sola fila o línea suelta (se traen filas completas de la anterior).
 * - Vista previa, impresión y motor de firma usan EXACTAMENTE este HTML.
 * - Ante cualquier fallo de medición vuelve al comportamiento anterior. */
function paginarOrdenFirmaAnclada(html){
  const anterior=paginacionInteligenteOrden(html);
  if(anterior.indexOf('aom-multipagina')<0) return anterior;
  let marco;
  try{
    const esIOS=/iPad|iPhone|iPod/.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    const altoHoja=esIOS?246:263;
    marco=document.createElement('iframe');
    marco.setAttribute('aria-hidden','true');
    marco.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:267mm;visibility:hidden;pointer-events:none;border:0';
    document.body.appendChild(marco);
    const d=marco.contentDocument;
    if(!d) return anterior;
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><style>'+estilosImpresion()+
      '.aom-paper{width:210mm!important;padding:0 17mm!important;margin:0!important;min-height:0!important;height:auto!important;display:block!important;box-shadow:none!important}.aom-page-main{display:flow-root}'+
      '</style></head><body></body></html>');
    d.close();
    const plantilla=d.createElement('template');plantilla.innerHTML=html;
    const origen=plantilla.content.querySelector('.aom-paper');
    const pieOriginal=origen&&origen.querySelector(':scope > .aom-doc-bottom');
    if(!origen||!pieOriginal) return anterior;
    const raiz=d.createElement('div');raiz.className='aom-pages';d.body.appendChild(raiz);
    const paginas=[];let cuerpo=null;
    const nuevaPagina=()=>{
      const p=d.createElement('article');p.className='aom-paper aom-page';p.style.cssText=origen.style.cssText;
      cuerpo=d.createElement('div');cuerpo.className='aom-page-main';p.appendChild(cuerpo);
      raiz.appendChild(p);paginas.push(p);return p;
    };
    nuevaPagina();
    const regla=d.createElement('div');regla.style.cssText='height:1mm;width:1mm;position:absolute;visibility:hidden';d.body.appendChild(regla);
    const pxmm=regla.getBoundingClientRect().height||3.779527559;regla.remove();
    const pieTemp=pieOriginal.cloneNode(true);pieTemp.style.marginTop='0';pieTemp.style.paddingTop='12mm';
    paginas[0].appendChild(pieTemp);const altoPie=pieTemp.getBoundingClientRect().height;pieTemp.remove();
    const maximo=(altoHoja-4)*pxmm;
    const maximaFinal=(altoHoja-8)*pxmm;
    const alto=()=>cuerpo.getBoundingClientRect().height;
    const cabe=()=>alto()<=maximo+0.5;
    function tablaVacia(t){
      const tb=d.createElement('table');tb.className=t.className;tb.setAttribute('style',t.getAttribute('style')||'');
      if(t.tHead) tb.appendChild(t.tHead.cloneNode(true));
      tb.appendChild(d.createElement('tbody'));return tb;
    }
    function agregarTabla(t){
      let actual=tablaVacia(t);cuerpo.appendChild(actual);
      Array.from(t.tBodies[0]?t.tBodies[0].rows:[]).forEach(fila=>{
        actual.tBodies[0].appendChild(fila.cloneNode(true));
        if(cabe()) return;
        actual.tBodies[0].lastElementChild.remove();
        if(!actual.tBodies[0].rows.length) actual.remove();
        nuevaPagina();actual=tablaVacia(t);cuerpo.appendChild(actual);
        actual.tBodies[0].appendChild(fila.cloneNode(true)); // una fila nunca se pierde
      });
      if(!actual.tBodies[0].rows.length) actual.remove();
    }
    function agregarNormal(n){
      cuerpo.appendChild(n.cloneNode(true));
      if(cabe()) return;
      if(cuerpo.children.length>1){cuerpo.lastElementChild.remove();nuevaPagina();cuerpo.appendChild(n.cloneNode(true));}
    }
    Array.from(origen.children).forEach(n=>{
      if(n===pieOriginal) return;
      if(n.tagName==='TABLE') agregarTabla(n); else agregarNormal(n);
    });
    // Mueve la última pieza (fila de tabla o bloque) de la hoja anterior al
    // inicio de la última hoja. Devuelve false si no se puede sin dañar.
    function traerPieza(){
      if(paginas.length<2) return false;
      const ant=paginas[paginas.length-2].querySelector('.aom-page-main');
      const ult=ant.lastElementChild;if(!ult) return false;
      if(ult.tagName==='TABLE'){
        const filas=ult.tBodies[0].rows;if(!filas.length) return false;
        const fila=filas[filas.length-1];
        if(filas.length===1&&ant.children.length===1) return false; // no vaciar la hoja anterior
        let destino=cuerpo.firstElementChild;
        if(!destino||destino.tagName!=='TABLE'){destino=tablaVacia(ult);cuerpo.prepend(destino);}
        destino.tBodies[0].prepend(fila);
        if(!ult.tBodies[0].rows.length) ult.remove();
        return true;
      }
      if(ant.children.length===1) return false;
      cuerpo.prepend(ult);return true;
    }
    function devolverPieza(){
      const ant=paginas[paginas.length-2].querySelector('.aom-page-main');
      const primero=cuerpo.firstElementChild;
      if(primero&&primero.tagName==='TABLE'){
        const fila=primero.tBodies[0].rows[0];
        let t=ant.lastElementChild;
        if(!t||t.tagName!=='TABLE'){t=tablaVacia(primero);ant.appendChild(t);}
        t.tBodies[0].appendChild(fila);
        if(!primero.tBodies[0].rows.length) primero.remove();
      }else if(primero){ant.appendChild(primero);}
    }
    // Si la firma no cabe al final, nueva hoja con al menos una pieza.
    if(alto()+altoPie>maximaFinal){
      nuevaPagina();
      if(!traerPieza()) throw new Error('Sin contenido para acompañar la firma');
    }
    // Reparto: la última hoja con al menos ~7 renglones de contenido.
    const minimo=32*pxmm;let vueltas=0;
    while(paginas.length>1&&alto()<minimo&&vueltas++<20){
      if(!traerPieza()) break;
      if(alto()+altoPie>maximaFinal+0.5){devolverPieza();break;}
    }
    if(alto()+altoPie>maximaFinal+0.5) throw new Error('La última hoja no cabe con la firma');
    const pie=pieOriginal.cloneNode(true);paginas[paginas.length-1].appendChild(pie);
    if(raiz.querySelectorAll('.aom-doc-bottom').length!==1) throw new Error('Firma no única');
    if(paginas.some(p=>!p.querySelector('.aom-page-main').textContent.trim())) throw new Error('Hoja vacía');
    const filasOrigen=origen.querySelectorAll('tbody tr').length;
    if(raiz.querySelectorAll('tbody tr').length!==filasOrigen) throw new Error('Filas de examen no coinciden');
    return raiz.outerHTML;
  }catch(e){
    console.warn('AUROSANAX Órdenes: firma anclada no disponible; se usa la paginación anterior.',e);
    return anterior;
  }finally{if(marco) marco.remove();}
}

function estilosImpresion(){
  return `
  @page{size:A4 portrait;margin:15mm 0 15mm 0}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#eef2f7;font-family:Arial,sans-serif;color:#111827}
  .aom-print-toolbar{position:sticky;top:0;z-index:10;display:flex;justify-content:center;gap:8px;padding:10px;background:#fff;border-bottom:1px solid #e5e7eb}
  .aom-print-toolbar button{border:0;border-radius:10px;padding:9px 13px;font-weight:700;cursor:pointer}
  .aom-print-toolbar .primary{background:#8b1e5a;color:#fff}.aom-print-toolbar .secondary{background:#f3f4f6;color:#111827}
  .aom-view{padding:18px;overflow:auto}.aom-stage{transform-origin:top left;margin:0 auto}
  ${document.getElementById('iasynOrdenMedicaCSS')?.textContent||''}
  @media print{html,body{background:#fff}.aom-print-toolbar{display:none!important}.aom-view{padding:0;overflow:visible}.aom-stage{transform:none!important;width:auto!important;height:auto!important}.aom-paper{margin:0!important;width:210mm!important;min-height:0!important;position:relative!important;padding:0 17mm!important}.aom-paper-breve{display:flex!important;flex-direction:column!important;min-height:267mm!important}.aom-paper-breve .aom-doc-bottom{margin-top:auto!important}.aom-paper.aom-multipagina{display:block!important;min-height:0!important}.aom-paper.aom-multipagina .aom-doc-bottom{margin-top:10mm!important;padding-top:9mm!important}.aom-doc-bottom{position:static!important;break-inside:avoid!important;page-break-inside:avoid!important}.aom-doc-table thead{display:table-header-group!important}.aom-doc-table tr{break-inside:avoid!important;page-break-inside:avoid!important}html.auro-ios .aom-paper{width:194mm!important;padding:0 9mm!important}html.auro-ios .aom-paper-breve{min-height:246mm!important}}
  .aom-pages .aom-page{display:flex!important;flex-direction:column!important;height:297mm;min-height:297mm;margin:0 auto 14px}.aom-pages .aom-page-main{display:flow-root;flex:0 0 auto}.aom-pages .aom-page .aom-doc-bottom{margin-top:auto!important;padding-top:12mm!important}
  @media print{.aom-pages .aom-page{height:263mm!important;min-height:263mm!important;max-height:263mm!important;margin:0!important;overflow:visible!important;break-after:page;page-break-after:always}.aom-pages .aom-page:last-child{break-after:auto;page-break-after:auto}html.auro-ios .aom-pages .aom-page{height:246mm!important;min-height:246mm!important;max-height:246mm!important}}
  `;
}

/* V iOS 15/11/2026: el ajuste de tamaño mide el ancho REAL de la hoja (offsetWidth, sin el zoom aplicado)
 * y solo se recalcula si cambia el ANCHO. En iPhone, al desplazar, Safari cambia el alto de la pantalla
 * y antes se recalculaba con la medida ya achicada: la hoja crecía y se achicaba (temblaba). */
function imprimirDocumento(data,autoPrint=false){
  if(!data) return;
  const w=window.open('','_blank');
  if(!w){alert('El navegador bloqueó la ventana de impresión.');return;}
  const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orden Médica</title><script>(function(){var ios=/iPad|iPhone|iPod/.test(navigator.userAgent||"")||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);if(ios)document.documentElement.classList.add("auro-ios");})();<\/script><style>${estilosImpresion()}</style></head><body>
    <div class="aom-print-toolbar"><button class="primary" onclick="window.print()">Imprimir / Guardar PDF</button><button class="secondary" onclick="window.close()">Cerrar</button></div>
    <div class="aom-view" id="aomView"><div class="aom-stage" id="aomStage">${docHTML(data)}</div></div>
    <script>(function(){var ancho=-1;function fit(force){var v=document.getElementById('aomView'),s=document.getElementById('aomStage'),p=s&&s.querySelector('.aom-paper');if(!v||!s||!p)return;var cs=getComputedStyle(v);var avail=Math.max(280,v.clientWidth-(parseFloat(cs.paddingLeft)||0)-(parseFloat(cs.paddingRight)||0)-2);if(!force&&avail===ancho)return;ancho=avail;var mm=p.offsetWidth||794;var scale=Math.min(1,avail/mm);s.style.width=mm+'px';s.style.transform='scale('+scale+')';var c=s.firstElementChild||p;s.style.height=(c.offsetHeight*scale)+'px';}window.addEventListener('load',function(){fit(true);});window.addEventListener('resize',function(){fit(false);});setTimeout(function(){fit(true);},50);})();<\/script>
  </body></html>`;
  w.document.open();w.document.write(html);w.document.close();
  if(autoPrint){
    w.addEventListener('load',()=>setTimeout(()=>w.print(),180),{once:true});
  }
}

async function cargar(){
  const ctx=contexto();
  const token=++state.token;
  const cambio=state.idAtencion!==ctx.id;
  if(cambio){
    // Limpieza inmediata: ni siquiera una respuesta vieja puede redibujar la orden.
    state.ordenesEmitidas=[];
    state.firmasPorDocumento={};
    state.firmaConsultaToken++;
    state.cargaFallida=true;
    state.ultimoAviso=null;
    cerrarEditorFormal();
    reiniciarDiagnosticosTarjeta(ctx.id);
  }else if(state.diagnosticosTarjetaId!==ctx.id){
    reiniciarDiagnosticosTarjeta(ctx.id);
  }
  state.contexto=ctx;
  state.idAtencion=ctx.id;
  state.editandoId='';
  if(!state.montado) montar();
  if(cambio) render();
  if(!ctx.id){
    state.ordenesEmitidas=[];
    state.firmasPorDocumento={};
    state.cargaFallida=true;
    render();
    return [];
  }

  // Carga paralela de la tarjeta: no bloquea historial, firma ni guardado.
  // La propia función evita duplicados en la misma atención.
  void cargarTarjetaDiagnosticos();
  try{
    /* 1.14.2 · VELOCIDAD: la lista sale A LA VEZ que los auxiliares. Se decide en el
       mismo orden de antes: primero si la carga sigue vigente, luego la lista. */
    const pLista=get('listarOrdenesMedicasPorAtencion',{id_atencion:ctx.id}).then(r=>({ok:true,r}),e=>({ok:false,e}));
    const okAux=await cargarAuxiliares(ctx,token);
    const lista=await pLista;
    if(!okAux) return [];
    if(!lista.ok) throw lista.e;
    const r=lista.r;
    if(token!==state.token||txt(contexto().id)!==ctx.id) return [];
    if(!Array.isArray(r)&&!Array.isArray(r?.registros)&&!Array.isArray(r?.data)) throw Error('Respuesta del historial inválida o incompleta.');
    state.ordenesEmitidas=arr(r).filter(x=>txt(x.id_atencion)===ctx.id);
    state.cargaFallida=false;
    await sincronizarFirmasOrdenes(ctx.id,token);
    const activas=ordenesActivasFormales();
    if(activas.length>1){
      render();
      aviso(`ALERTA: existen ${activas.length} órdenes formales activas en esta atención. Se bloqueó una nueva emisión para proteger la trazabilidad.`,'err');
      return state.ordenesEmitidas;
    }
  }catch(e){
    if(token!==state.token||txt(contexto().id)!==ctx.id) return [];
    state.ordenesEmitidas=[];
    state.cargaFallida=true;
    render();
    aviso('El módulo está listo, pero el backend de órdenes médicas aún no respondió: '+(e.message||e),'warn');
    return [];
  }
  if(token===state.token&&txt(contexto().id)===ctx.id) render();
  return state.ordenesEmitidas;
}

function refrescarEstadoLocal(){
  if(!state.montado) montar();
  render();
}

function instalarEventos(){
  if(window.__iasynOrdenesMedicasEventos) return;
  window.__iasynOrdenesMedicasEventos=true;

  window.addEventListener('aurosanax:plan-cargado',()=>{
    cerrarEditorFormal();
    cargar();
  });
  window.addEventListener('aurosanax:atencion-seleccionada',cargar);
  window.addEventListener('aurosanax:atencion-cambiada',cargar);
  window.addEventListener('aurosanax:consulta-seleccionada',cargar);
  // Atenciones emite esta invalidación cuando Historia deja la consulta SIN seleccionar.
  // cargar() invalida tokens, cierra el editor y borra SOLO la tarjeta visual;
  // no altera documentos persistidos ni solicitudes de firma existentes.
  window.addEventListener('aurosanax:atencion-limpiada',cargar);
  window.addEventListener('aurosanax:historia-nueva',cargar);

  document.addEventListener('click',e=>{
    // Evitar que el redibujado de Plan destruya el checkbox durante el clic.
    if(e.target?.closest?.('#hc_plan') && !e.target?.closest?.('#iasynOrdenMedicaFormalApp')){
      queueMicrotask(refrescarEstadoLocal);
    }
  });
}

async function inicializar(){
  montar();
  instalarEventos();
  await cargar();
  return true;
}

/* Firma de órdenes: ruta independiente de la validación exclusiva de RECETA.
 * Candidato sujeto a verificación del contrato Apps Script ORDEN_MEDICA.
 * Nunca se informa éxito sin confirmación remota FIRMADO.
 */
async function postFirmaOrden(accion,data){
  const r=await post(accion,data);
  if(!r||r.success===false||r.ok===false) throw Error(txt(r?.message||r?.error)||'El servidor rechazó '+accion+'.');
  return r;
}
function firmaOrdenExacta(doc,id,version){
  const origen=txt(doc?.id_documento_origen||doc?.id_orden||doc?.id_orden_medica);
  const tipo=txt(doc?.tipo_documento).toUpperCase();
  const estado=txt(doc?.estado_firma||doc?.estado).toUpperCase();
  let detalle={};
  try{detalle=JSON.parse(txt(doc?.detalle_json)||'{}');}catch(_e){}
  const v=Number(doc?.version_documento||detalle.version_documento||doc?.version||0);
  return tipo==='ORDEN_MEDICA' && origen===txt(id) && estado==='FIRMADO' && v===Number(version);
}
async function consultarFirmaOrden(reg){
  const id=txt(reg.id_orden);
  const version=datosDocumentoEmitido(reg).version;
  const r=await postFirmaOrden('consultarDocumentosFirmados',{
    tipo_documento:'ORDEN_MEDICA',id_documento_origen:id,id_orden:id,
    id_atencion:txt(reg.id_atencion),version_documento:version
  });
  const docs=Array.isArray(r.documentos)?r.documentos:[];
  return docs.find(x=>firmaOrdenExacta(x,id,version))||null;
}
async function sincronizarFirmasOrdenes(idAtencion,tokenCarga){
  const t=++state.firmaConsultaToken;
  const nuevas={};
  // Consultas simultáneas: evita demoras acumulativas sin cambiar el contrato de firma.
  await Promise.all(state.ordenesEmitidas.map(async reg=>{
    if(tokenCarga!==state.token||t!==state.firmaConsultaToken) return;
    try{
      const firmada=await consultarFirmaOrden(reg);
      if(firmada) nuevas[txt(reg.id_orden)]=firmada;
    }catch(e){
      // No inventar estado FIRMADO ante fallo de red/servidor.
      console.warn('IASYN Órdenes: no se pudo consultar la firma.',e);
    }
  }));
  if(tokenCarga===state.token&&t===state.firmaConsultaToken&&txt(idAtencion)===txt(state.idAtencion)){
    state.firmasPorDocumento=nuevas;
  }
}
async function esperarArchivoFirmadoOrden(reg){
  // Solo lectura. Un retraso de indexación nunca dispara una segunda firma.
  for(let intento=0;intento<6;intento++){
    try{
      const doc=await consultarFirmaOrden(reg);
      if(doc) return doc;
    }catch(e){console.warn('IASYN Órdenes: esperando índice de firma.',e);}
    if(intento<5) await new Promise(resolve=>setTimeout(resolve,1200));
  }
  return null;
}

async function intentarEmbebidoLogoOrden(){
  // Intento opcional, solo desde el navegador. No requiere acciones nuevas del backend.
  // Si el proveedor bloquea CORS, conserva la URL y nunca impide firmar.
  const cfg=Object.assign({},configGlobal(),state.configuracion||{});
  const src=auroOrdenUrlLogoInstitucional(cfg);
  if(!src || /^data:image\//i.test(txt(state.logoInstitucionalDataUrl))) return;
  // V-VEL: si este mismo logo ya falló en esta sesión, no se reintenta en cada firma (hasta 3,5 s).
  if(txt(state.logoInstitucionalIntentoFallido)===src) return;
  state.logoInstitucionalIntentoFallido=src;
  try{
    const respuesta=await fetch(src,{mode:'cors',credentials:'omit',signal:AbortSignal.timeout(3500)});
    if(!respuesta.ok) return;
    const blob=await respuesta.blob();
    if(!/^image\/(png|jpeg|webp|gif)$/i.test(blob.type) || blob.size>1500000) return;
    const dataUrl=await new Promise((resolve,reject)=>{
      const lector=new FileReader();
      lector.onload=()=>resolve(lector.result);
      lector.onerror=()=>reject(Error('No se pudo leer el logo'));
      lector.readAsDataURL(blob);
    });
    if(/^data:image\/(png|jpeg|webp|gif);base64,/i.test(txt(dataUrl))) state.logoInstitucionalDataUrl=dataUrl;
  }catch(e){ /* La URL institucional sigue disponible; no bloquear la firma. */ }
}

/* FASE 1 — Enrutamiento local exclusivo de órdenes médicas.
 * Lee el identificador real del motor local; nunca inventa un equipo.
 * Ante motor no disponible, bloquea el envío para evitar firma en otra PC.
 */
async function obtenerEquipoLocalOrden_(){
  const servicio=window.auroFirmaElectronica;
  if(!servicio || typeof servicio.obtenerEquipoLocal!=='function'){
    throw Error('No está disponible la identificación del motor de firma local.');
  }
  const equipo=txt(await servicio.obtenerEquipoLocal());
  if(!equipo) throw Error('No se identificó esta computadora. Verifique el motor de firma local.');
  return equipo;
}

/* Cancelación formal: usa el mismo contrato de Apps Script que otros documentos.
 * Nunca anula la orden clínica; cancela exclusivamente la solicitud de firma.
 */
async function cancelarFirmaOrden(id){
  id=txt(id);
  const proceso=state.firmaProcesos.get(id);
  if(!proceso) return aviso('No hay una solicitud de firma activa para cancelar.','warn');
  if(proceso.cancelando) return;
  if(!proceso.id_solicitud) return aviso('Espere a que el servidor confirme el identificador de solicitud.','warn');
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===id);
  if(!reg || txt(reg.id_atencion)!==txt(proceso.id_atencion) || txt(contexto().id)!==txt(proceso.id_atencion)){
    return aviso('La atención de la solicitud no coincide. No se canceló.','err');
  }
  if(state.firmasPorDocumento[id]) return aviso('La orden ya figura firmada. No se cancelará.','warn');
  if(!window.confirm('¿Cancelar la solicitud de firma pendiente? La orden médica no se anulará.')) return;
  proceso.cancelando=true;
  render();
  aviso('Solicitando cancelación de la firma…','warn');
  try{
    const r=await postFirmaOrden('firmarDocumento',{
      operacion_frontend:'CANCELAR',
      tipo_documento:'ORDEN_MEDICA',
      id_documento_origen:id,
      id_orden:id,
      id_orden_medica:id,
      id_receta:'',
      id_atencion:proceso.id_atencion,
      id_solicitud:proceso.id_solicitud,
      version_documento:proceso.version_documento
    });
    const estado=txt(r.estado_firma||r.estado).toUpperCase();
    if(!['CANCELADA','CANCELADO'].includes(estado)){
      throw Error('El servidor no confirmó CANCELADA. Estado recibido: '+(estado||'sin estado')+'.');
    }
    proceso.cancelado=true;
    if(state.firmaProcesos.get(id)===proceso) state.firmaProcesos.delete(id);
    aviso('Solicitud de firma cancelada correctamente. La orden médica permanece intacta.','ok');
  }catch(e){
    aviso('No se confirmó la cancelación: '+txt(e?.message||e)+'. La solicitud permanece bloqueada para evitar duplicados.','err');
  }finally{
    proceso.cancelando=false;
    render();
  }
}

async function solicitarFirmaOrden(id){
  id=txt(id);
  if(state.firmaProcesos.has(id)) return aviso('Ya existe una solicitud de firma en curso.','warn');
  let nv=null;try{nv=window.AURO_NOTIFICACIONES?.nvBegin?.('firma_orden','firma',id);}catch(_){}
  let proceso=null;
  let resultadoFinal=false;
  try{
    await intentarEmbebidoLogoOrden();
    const solicitud=prepararSolicitudFirmaOrden(id);
    if(state.firmasPorDocumento[id]) return verOrdenFirmada(id);
    const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===id);
    const existente=await consultarFirmaOrden(reg);
    if(existente){
      state.firmasPorDocumento[id]=existente;
      render();
      return aviso('Esta versión ya está firmada. Use Ver firmado.','ok');
    }
    if(!window.confirm('¿Firmar electrónicamente esta versión de la orden médica?')) return;
    proceso={id_atencion:solicitud.id_atencion,version_documento:solicitud.version_documento,id_solicitud:'',cancelado:false,cancelando:false};
    state.firmaProcesos.set(id,proceso);
    render();
    aviso('Enviando orden médica para firma electrónica…');
    const equipoLocal=await obtenerEquipoLocalOrden_();
    const solicitudEnrutada=Object.assign({},solicitud,{
      id_equipo_destino:equipoLocal,
      id_equipo_origen:equipoLocal
    });
    const r=await postFirmaOrden('firmarDocumento',solicitudEnrutada);
    if(txt(r.estado_firma).toUpperCase()==='FIRMADO'){
      const firmada=await esperarArchivoFirmadoOrden(reg);
      if(!firmada) throw Error('El servidor indicó FIRMADO, pero el archivo sigue pendiente de confirmación. No vuelva a firmar; recargue el historial.');
      state.firmasPorDocumento[id]=firmada;
      resultadoFinal=true;
      aviso('Orden médica firmada y archivada.','ok');
      return;
    }
    proceso.id_solicitud=txt(r.id_solicitud);
    if(!proceso.id_solicitud) throw Error('El servidor no devolvió id_solicitud. Verifique el estado remoto antes de reintentar.');
    render();
    aviso(window.auroFirmaMotorNuevo?window.auroFirmaMotorNuevo.texto('Solicitud creada. Puede firmar el PDF en Adobe o cancelar la solicitud desde aquí.','Solicitud enviada. Elija «Automática» o «Manual» en la ventana de firma, o cancele desde aquí.'):'Solicitud creada. Puede firmar el PDF en Adobe o cancelar la solicitud desde aquí.');
    const inicio=Date.now();
    while(Date.now()-inicio<35*60*1000){
      if(proceso.cancelado){resultadoFinal=true;return;}
      if(proceso.cancelando){
        await new Promise(resolve=>setTimeout(resolve,350));
        continue;
      }
      await new Promise(resolve=>setTimeout(resolve,1000)); // V-VEL: 1 s, igual que Receta y Certificado (antes 2 s)
      if(proceso.cancelado){resultadoFinal=true;return;}
      if(proceso.cancelando) continue;
      const estado=await postFirmaOrden('obtenerEstadoFirmaElectronica',{id_solicitud:proceso.id_solicitud});
      const valor=txt(estado.estado_firma||estado.estado).toUpperCase();
      if(valor==='FIRMADO'){
        const firmada=await esperarArchivoFirmadoOrden(reg);
        if(!firmada) throw Error('La firma fue reportada, pero el archivo sigue pendiente de confirmación. No vuelva a firmar; recargue el historial.');
        state.firmasPorDocumento[id]=firmada;
        resultadoFinal=true;
        aviso('Orden médica firmada electrónicamente y archivada.','ok');
      try{if(nv)window.AURO_NOTIFICACIONES?.nvConfirm?.(nv,{kind:'firma_orden',action:'firma',success:true,confirmed:!proceso.cancelado&&state.firmaProcesos.get(id)===proceso&&firmaOrdenExacta(firmada,id,proceso.version_documento),id,attention:txt(firmada.id_atencion||reg?.id_atencion),request:txt(firmada.id_solicitud),originalRequest:txt(proceso.id_solicitud),persisted:true});}catch(_){}
        return;
      }
      if(valor==='CANCELADA'||valor==='CANCELADO'){
        proceso.cancelado=true;
        resultadoFinal=true;
        aviso('La solicitud de firma fue cancelada. La orden médica permanece intacta.','ok');
        return;
      }
      if(['ERROR','EXPIRADA'].includes(valor)){
        resultadoFinal=true;
        throw Error(txt(estado.error)||'La firma terminó en estado '+valor+'.');
      }
      if(valor==='TOMADA') aviso(window.auroFirmaMotorNuevo?window.auroFirmaMotorNuevo.texto('Adobe está abierto. Firme y guarde el PDF, o utilice Cancelar firma.','Firmando en esta computadora: elija «Automática» o «Manual» en la ventana de firma, o utilice Cancelar firma.'):'Adobe está abierto. Firme y guarde el PDF, o utilice Cancelar firma.');
    }
    throw Error('Se agotó la espera local. La solicitud podría seguir pendiente; cancele o verifique su estado antes de intentar otra firma.');
  }catch(e){
    aviso('No se completó la firma: '+txt(e?.message||e)+(proceso&&!resultadoFinal?' La solicitud seguirá bloqueada hasta confirmar su estado.':''),'err');
  }finally{
    if(proceso && resultadoFinal && state.firmaProcesos.get(id)===proceso) state.firmaProcesos.delete(id);
    if(proceso && !proceso.id_solicitud && !resultadoFinal){
      // Fallo anterior a obtener id_solicitud: no podemos afirmar que el servidor no la creó.
      // Mantener bloqueada la orden hasta reconciliación administrativa.
      console.warn('IASYN Órdenes: resultado remoto de firma indeterminado; no se permite reenvío automático.',id);
    }
    render();
  }
}

async function verOrdenFirmada(id){
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===txt(id));
  if(!reg||txt(reg.id_atencion)!==txt(contexto().id)) return aviso('Orden no válida para la atención actual.','err');
  const ventana=window.open('','_blank');
  try{
    const r=await postFirmaOrden('obtenerDocumentoFirmado',{
      tipo_documento:'ORDEN_MEDICA',id_documento_origen:txt(id),id_orden:txt(id),
      id_atencion:txt(reg.id_atencion),version_documento:datosDocumentoEmitido(reg).version
    });
    if(!txt(r.pdf_firmado_base64)) throw Error('No se recibió el PDF firmado.');
    const bin=atob(r.pdf_firmado_base64);
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    if(ventana) ventana.location.href=url; else window.open(url,'_blank');
    setTimeout(()=>URL.revokeObjectURL(url),120000);
  }catch(e){
    if(ventana) ventana.close();
    aviso('No se pudo abrir el PDF firmado: '+txt(e?.message||e),'err');
  }
}

function prepararSolicitudFirmaOrden(id){
  if(state.cargaFallida) throw Error('No se ha verificado el historial remoto de órdenes.');
  const ctx=contexto();
  if(!ctx.id || ctx.bloqueada) throw Error('No hay una atención válida para firmar.');
  const reg=state.ordenesEmitidas.find(x=>txt(x.id_orden)===txt(id));
  if(!reg) throw Error('La orden no existe en el historial cargado.');
  if(txt(reg.id_atencion)!==ctx.id) throw Error('La orden pertenece a otra atención.');
  if(estadoOrdenEsAnulada(reg)||estadoOrdenEsReemplazada(reg)) throw Error('No se puede firmar una versión anulada o reemplazada.');
  const d=datosDocumentoEmitido(reg);
  if(!d.id_orden||!d.id_paciente||!d.id_historia||!d.id_medico||!Number.isSafeInteger(d.version)||d.version<1){
    throw Error('La orden no tiene identidad clínica y versión completas.');
  }
  if(ctx.idPaciente&&ctx.idPaciente!==d.id_paciente) throw Error('La identidad del paciente no coincide con la atención.');
  if(ctx.idHistoria&&ctx.idHistoria!==d.id_historia) throw Error('La historia clínica no coincide con la atención.');
  if(ctx.idMedico&&ctx.idMedico!==d.id_medico) throw Error('El médico no coincide con la atención.');
  if(!itemsUnicos(d.detalle_json.items||[]).length) throw Error('La orden no contiene indicaciones.');
  const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Orden médica</title><style>'+estilosImpresion()+'</style></head><body>'+docHTML(d,{paraFirma:true})+'</body></html>';
  return Object.freeze({
    tipo_documento:'ORDEN_MEDICA',
    id_documento_origen:d.id_orden,
    id_orden:d.id_orden,
    id_orden_medica:d.id_orden,
    id_receta:'',
    id_atencion:d.id_atencion,
    id_paciente:d.id_paciente,
    nombre_paciente:d.nombre_paciente,
    id_historia:d.id_historia,
    id_medico:d.id_medico,
    nombre_medico:d.nombre_medico,
    numero_consulta:d.numero_consulta,
    nombre_archivo:`ORDEN_MEDICA_${d.numero_consulta||'CONSULTA'}_${d.id_orden}_V${d.version}.pdf`,
    version_documento:d.version,
    firmas_requeridas:1,
    html_documento:html
  });
}

window.IASYN_ORDENES_MEDICAS={
  version:VERSION,
  jsonVersion:JSON_VERSION,
  firmaElectronicaHabilitada:true,
  firmar:solicitarFirmaOrden,
  cancelarFirma:cancelarFirmaOrden,
  verFirmado:verOrdenFirmada,
  prepararSolicitudFirma:prepararSolicitudFirmaOrden,
  estado:state,
  inicializar,
  cargar,
  refrescar:refrescarEstadoLocal,
  obtenerContexto:contexto,
  obtenerItemsPlan:()=>itemsPlanActual(),
  obtenerDatosEmision:()=>datosDocumentoDesdePlan(),
  construirDocumento:docHTML,
  imprimir:data=>imprimirDocumento(data||datosDocumentoDesdePlan(),false)
};

if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',()=>inicializar().catch(()=>{}),{once:true});
}else{
  inicializar().catch(()=>{});
}

})();
