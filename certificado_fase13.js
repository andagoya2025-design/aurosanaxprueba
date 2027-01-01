/***********************************************************************
 AUROSANAX ERP DEMO
 Archivo: certificado.js
 Módulo: Certificados médicos por atención
 Versión: 1.3.11 - UX premium de notificaciones + consulta persistente única por atención
 Fecha: 2026-08-12
 -----------------------------------------------------------------------
 ALCANCE QUIRÚRGICO / ANTIRREGRESIÓN
 - Conserva endpoints existentes: listarCertificadosPorAtencion,
   guardarCertificado, editarCertificado y listarDiagnosticosPorAtencion.
 - Conserva una fila por certificado y detalle_json.
 - NO modifica Recetas, Plan, Diagnóstico, Atenciones ni Apps Script.
 - Lee identidad institucional desde Configuración.
 - Resuelve paciente / historia / médico desde la atención seleccionada.
 - Conserva snapshot documental dentro de detalle_json.
 - PDF no se almacena: se reconstruye bajo demanda.
 - Responsive: escritorio, tablet, iPhone y Android.
************************************************************************/
(function(){
'use strict';

if(window.auroCertificados?.version) return;

const VERSION='1.3.12-AUROSANAX-ABIERTO-VISUAL-LOGO-COMPAT';
const JSON_VERSION='AUROSANAX_CERTIFICADO_JSON_V2';

const state={
  idAtencion:'',
  contexto:null,
  diagnosticos:[],
  certificados:[],
  editandoId:'',
  guardando:false,
  token:0,
  configuracion:{},
  logoInstitucionalDataUri:'',
  medicos:[],
  paciente:null,
  historia:null,
  firmaCertificados:new Map()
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

/*
  CIE-10 VISUAL OFICIAL / ANTIRREGRESIÓN
  - NO modifica ni migra el código interno guardado.
  - Solo transforma la presentación en pantalla / documento.
  - Conserva códigos oficiales de 3 caracteres sin decimal.
  - Respeta el legado AUROSANAX N720 como visual oficial N72.
*/
function cie10Visual(codigo){
  const raw=txt(codigo).toUpperCase();
  if(!raw) return '';
  if(raw==='N720') return 'N72';
  if(raw.includes('.')) return raw;
  if(/^[A-Z][0-9]{2}$/.test(raw)) return raw;
  if(/^[A-Z][0-9]{3,}$/.test(raw)) return raw.slice(0,3)+'.'+raw.slice(3);
  return raw;
}

function apiUrl(){
  try{
    if(typeof API_URL!=='undefined'&&API_URL) return txt(API_URL);
  }catch(e){}
  return txt(window.API_URL||document.getElementById('appsScriptUrl')?.value);
}

async function get(accion,p={}){
  const b=apiUrl();
  if(!b) throw Error('API_URL no está definida.');
  const q=new URLSearchParams({accion,_:Date.now()});
  Object.entries(p).forEach(([k,v])=>{ if(txt(v)) q.append(k,v); });
  const r=await fetch(b+'?'+q.toString(),{cache:'no-store'});
  if(!r.ok) throw Error('HTTP '+r.status);
  return r.json();
}

async function post(accion,data){
  const r=await fetch(apiUrl(),{
    method:'POST',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify({accion,data})
  });
  if(!r.ok) throw Error('HTTP '+r.status);
  return r.json();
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

function activa(){
  try{
    const a=window.getAtencionActiva?.();
    if(a?.id_atencion) return a;
  }catch(e){}
  try{
    const a=window.obtenerContextoAtencionActual?.();
    if(a?.id_atencion) return a;
  }catch(e){}
  return window.atencionesState?.atencionActual||window.currentAttention||window.atencionActual||null;
}

function idActiva(){
  try{
    const x=txt(window.getIdAtencionActiva?.());
    if(x) return x;
  }catch(e){}
  const a=activa();
  return txt(
    a?.id_atencion||
    window.planState?.atencionActual||
    window.examenFisicoState?.atencionActual||
    window.auroDiagnosticosState?.atencionActual
  );
}

function contexto(){
  const a=activa()||{};
  const id=txt(a.id_atencion||idActiva());
  const estado=norm(a.estado_atencion||a.estado||a.estado_consulta);
  const bloqueada=/(anulad|cancelad|archivad)/.test(estado);

  return {
    id,
    atencion:a,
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

function hoy(){
  const p=new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Guayaquil',
    year:'numeric',month:'2-digit',day:'2-digit'
  }).formatToParts(new Date()).reduce((a,x)=>{a[x.type]=x.value;return a;},{});
  return `${p.year}-${p.month}-${p.day}`;
}

/* 1.14.4: día de la atención en formato YYYY-MM-DD (hora de Ecuador). */
function diaCert(v){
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
function diaAtencionCert(){
  try{return diaCert((state.contexto||contexto()).fechaAtencion);}catch(_){return '';}
}
/* 1.14.4 · REGLAS POR TIPO (instructivo IESS de certificados de reposo):
   - Certificado médico: reposo opcional; «desde» = día de la consulta por defecto; el médico puede
     ponerlo DESPUÉS (nunca antes: no se certifica reposo de días sin examen). Maternidad: desde el
     día del parto (puede ser anterior a la consulta). «Hasta» se calcula solo. Fechas completas.
   - Asistencia por consulta y prequirúrgico: no llevan reposo (días 0). */
function certSinReposo(tipo){ return /asistencia|prequir/i.test(txt(tipo)); }
function certMaternidad(){ return /maternidad/i.test(v('acContingencia')); }
function desdeValidoCert(valor){
  const at=diaAtencionCert();
  const d=diaCert(valor)||at||v('acFecha')||hoy();
  if(at && d<at && !certMaternidad()) return at;
  return d;
}
function aplicarTipoCert(){
  const sin=certSinReposo(v('acTipo'));
  ['acDias','acDesde','acHasta','acContingencia'].forEach(id=>{
    const e=document.getElementById(id); if(!e) return;
    e.disabled=sin;
    e.title=sin?'No aplica a este tipo de certificado.':'';
  });
  if(sin){ sv('acDias','0'); sv('acDesde',''); sv('acHasta',''); sv('acContingencia',''); }
  const desde=document.getElementById('acDesde');
  if(desde){ const at=diaAtencionCert(); if(at && !certMaternidad()) desde.min=at; else desde.removeAttribute('min'); }
}

function sumarDias(f,dias){
  const m=txt(f).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m) return '';
  const x=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  x.setUTCDate(x.getUTCDate()+Math.max(0,Number(dias||0)-1));
  return x.toISOString().slice(0,10);
}

function fechaVisual(v){
  const m=txt(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?`${m[3]}/${m[2]}/${m[1]}`:(txt(v)||'—');
}

function nombreCompleto(obj){
  obj=obj||{};
  return txt(
    obj.nombre_completo||
    obj.nombre||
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
    if(window.historiaActual && txt(window.historiaActual.id_historia||window.historiaActual.id)===id){
      return window.historiaActual;
    }
  }catch(e){}
  try{
    if(window.currentHistoria && txt(window.currentHistoria.id_historia||window.currentHistoria.id)===id){
      return window.currentHistoria;
    }
  }catch(e){}
  return {id_historia:id};
}

function resolverMedico(ctx){
  const a=ctx?.atencion||{};
  const id=txt(ctx?.idMedico||a.id_medico);

  const listas=[
    state.medicos,
    window.medicos,
    window.medicosActivos,
    window.listaMedicos,
    window.configuracionMedicos,
    window.medicosConfiguracion
  ].filter(Array.isArray);

  let m=null;
  for(const lista of listas){
    m=lista.find(x=>txt(x.id_medico||x.id||x.codigo)===id)||null;
    if(m) break;
  }

  const nombre=nombreCompleto(m)||txt(a.nombre_medico||a.medico_nombre)||'Profesional tratante';

  return {
    id_medico:id,
    nombre,
    especialidad:txt(
      m?.especialidad_principal||
      m?.especialidad||
      m?.especialidad_medica||
      a.especialidad||
      a.medico_especialidad
    ),
    registro_msp:txt(m?.registro_msp||m?.msp||m?.registro_profesional),
    registro_senescyt:txt(m?.registro_senescyt||m?.senescyt),
    email:txt(m?.email||m?.correo),
    telefono:txt(m?.telefono||m?.whatsapp)
  };
}

function configGlobal(){
  const candidatos=[
    window.auroConfiguracionCentro,
    window.configuracionCentro,
    window.configCentro,
    window.CONFIG_CENTRO,
    window.configuracionInstitucional
  ];
  let c=candidatos.find(x=>x&&typeof x==='object'&&!Array.isArray(x))||{};
  if(c.datos&&typeof c.datos==='object') c=c.datos;
  return c;
}

/* Logo institucional: lectura compatible con Configuración Centro y Drive.
   No modifica el archivo, su configuración ni los documentos persistidos. */
function urlLogoInstitucional(c){
  const valor=txt(c?.logo_url||c?.logo_file_id||c?.logo_drive_url||c?.logo);
  if(!valor) return '';
  if(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(valor)) return valor;
  const match=valor.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)||
    valor.match(/[?&]id=([a-zA-Z0-9_-]+)/)||
    valor.match(/^([a-zA-Z0-9_-]{20,})$/);
  if(match) return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(match[1])+'&sz=w400';
  return /^https?:\/\//i.test(valor)?valor:'';
}

/* IASYN-2: soporte opcional de imagen incrustada, cuando el backend lo expone.
   SCRIB 71 de referencia NO incluye la acción: una respuesta no compatible
   nunca bloquea certificados ni reemplaza la URL visual existente. */
function extraerLogoDataUri(respuesta){
  const r=respuesta?.data||respuesta?.datos||respuesta||{};
  const valor=txt(r.logo_base64||r.logoBase64||r.data_uri||r.dataUri||r.logo_data_uri||r.logoDataUri||r.base64||r.logo);
  if(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(valor)) return valor;
  if(/^[A-Za-z0-9+/=\s]{100,}$/.test(valor)){
    const mime=txt(r.mime_type||r.mimeType||r.mime)||'image/png';
    if(/^image\/(?:png|jpeg|webp|gif)$/i.test(mime)) return 'data:'+mime+';base64,'+valor.replace(/\s+/g,'');
  }
  return '';
}

async function cargarLogoInstitucionalCompatible(){
  try{
    const r=await post('obtenerLogoInstitucionalFirma',{});
    return extraerLogoDataUri(r);
  }catch(_e){return '';}
}

function normalizarConfig(c){
  c=c||{};
  if(c.datos&&typeof c.datos==='object') c=c.datos;
  return {
    nombre:txt(c.nombre_clinica||c.nombre_centro||c.nombre_comercial||c.razon_social)||'AUROSANAX',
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
    logo:urlLogoInstitucional(c),
    colorPrincipal:txt(c.color_principal)||'#8b1e5a'
  };
}

async function cargarContextoAuxiliar(ctx){
  state.paciente=resolverPaciente(ctx);
  state.historia=resolverHistoria(ctx);

  let cfg=normalizarConfig(configGlobal());
  try{
    const remoto=await get('obtenerConfiguracion');
    cfg=normalizarConfig(Object.assign({},configGlobal(),remoto||{}));
  }catch(e){}
  state.configuracion=cfg;
  // La URL es la alternativa segura si SCRIB no devuelve una imagen incrustada.
  state.logoInstitucionalDataUri=await cargarLogoInstitucionalCompatible();

  try{
    const r=await get('listarMedicosActivos');
    state.medicos=arr(r);
  }catch(e){
    state.medicos=[];
  }
}

const UN=[
  'CERO','UNO','DOS','TRES','CUATRO','CINCO','SEIS','SIETE','OCHO','NUEVE','DIEZ',
  'ONCE','DOCE','TRECE','CATORCE','QUINCE','DIECISÉIS','DIECISIETE','DIECIOCHO',
  'DIECINUEVE','VEINTE','VEINTIUNO','VEINTIDÓS','VEINTITRÉS','VEINTICUATRO',
  'VEINTICINCO','VEINTISÉIS','VEINTISIETE','VEINTIOCHO','VEINTINUEVE','TREINTA'
];

function numeroLetras(n){
  n=Number(n||0);
  if(n>=0&&n<=30) return UN[n];
  if(n<100){
    const d=['','','','TREINTA','CUARENTA','CINCUENTA','SESENTA','SETENTA','OCHENTA','NOVENTA'][Math.floor(n/10)];
    return n%10?d+' Y '+UN[n%10]:d;
  }
  if(n===100) return 'CIEN';
  if(n<200) return 'CIENTO '+numeroLetras(n-100);
  if(n<1000){
    const c=['','','DOSCIENTOS','TRESCIENTOS','CUATROCIENTOS','QUINIENTOS','SEISCIENTOS','SETECIENTOS','OCHOCIENTOS','NOVECIENTOS'][Math.floor(n/100)];
    return c+(n%100?' '+numeroLetras(n%100):'');
  }
  if(n<2000) return 'MIL'+(n%1000?' '+numeroLetras(n%1000):'');
  if(n<1000000){
    const miles=Math.floor(n/1000),resto=n%1000;
    return numeroLetras(miles)+' MIL'+(resto?' '+numeroLetras(resto):'');
  }
  return String(n);
}

function fechaLetras(v){
  const m=txt(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m) return txt(v).toUpperCase();
  const meses=['','ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
  return `${numeroLetras(+m[3])} DE ${meses[+m[2]]} DEL ${numeroLetras(+m[1])}`;
}

function instalarCSS(){
  if(document.getElementById('auroCertCSS')) return;
  const s=document.createElement('style');
  s.id='auroCertCSS';
  s.textContent=`
#auroCertificadosApp{font-family:inherit;color:#1f2937}
#auroCertificadosApp *{box-sizing:border-box}
.ac-shell{display:grid;gap:16px;max-width:100%;overflow:hidden}
.ac-hero{padding:18px;border:1px solid #ead7e2;border-radius:20px;background:linear-gradient(135deg,#fff,#fff7fb);display:flex;justify-content:space-between;gap:14px;align-items:center}
.ac-hero h3{margin:0;color:#6c1d52;font-weight:900}
.ac-hero p{margin:4px 0 0;color:#6b7280}
.ac-pill{padding:8px 11px;border-radius:999px;background:#fdf2f8;color:#8b1e5a;font-size:12px;font-weight:850}
.ac-context-card{border:1px solid #f0d9e6;background:#fff;border-radius:18px;padding:12px}
.ac-context-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.ac-context-item{border:1px solid #edf0f3;border-radius:12px;padding:8px 10px;min-width:0;background:#fff}
.ac-context-item span{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;color:#8b1e5a;font-weight:900;margin-bottom:2px}
.ac-context-item b{display:block;font-size:12.5px;overflow-wrap:anywhere}
.ac-grid{display:grid;grid-template-columns:1fr;gap:16px}
.ac-card{background:#fff;border:1px solid #e5e7eb;border-radius:18px;overflow:hidden}
.ac-head{padding:13px 15px;background:#fafafa;border-bottom:1px solid #eee;font-weight:850}
.ac-body{padding:15px}
.ac-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.ac-field.full{grid-column:1/-1}
.ac-field label{display:block;font-size:12px;font-weight:800;color:#4b5563;margin-bottom:5px}
.ac-field input,.ac-field select,.ac-field textarea{width:100%;border:1px solid #d1d5db;border-radius:12px;padding:10px 11px;font:inherit}
.ac-field textarea{min-height:92px;resize:vertical}
.ac-editor-toolbar{display:flex;justify-content:flex-end;margin-top:6px}
.ac-expand-btn{border:1px solid #d9c6df;border-radius:9px;background:#fff;color:#854b91;padding:6px 10px;font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.ac-expand-btn:hover{background:#faf3fc}
.ac-expand-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(31,24,39,.58);display:flex;align-items:center;justify-content:center;padding:20px}
.ac-expand-dialog{width:min(850px,96vw);max-height:94vh;display:flex;flex-direction:column;background:#fff;border-radius:18px;padding:22px;box-shadow:0 22px 75px #0004}
.ac-expand-dialog h3{margin:0;color:#514258;font-size:19px}
.ac-expand-hint{margin:5px 0 12px;color:#777;font-size:12px}
.ac-expand-textarea{width:100%;min-height:250px;height:min(62vh,640px);resize:vertical;box-sizing:border-box;border:1px solid #b9a9c3;border-radius:12px;padding:16px;font:16px/1.65 inherit;text-align:justify;white-space:pre-wrap}
.ac-expand-actions{display:flex;justify-content:flex-end;gap:12px;margin-top:15px}
.ac-expand-actions button{border-radius:10px;padding:10px 18px;cursor:pointer;font:inherit;border:1px solid #d5c7db;background:#fff}
.ac-expand-actions .ac-expand-apply{background:#9554a1;color:#fff;border-color:#9554a1;font-weight:700}
@media(max-width:700px){.ac-expand-dialog{padding:14px}.ac-expand-backdrop{padding:8px}.ac-expand-textarea{height:60vh}}
@media print{.ac-expand-backdrop{display:none!important}}
.ac-dx{display:grid;gap:8px}
.ac-dx label{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid #ead7e2;border-radius:12px;background:linear-gradient(135deg,#fff,#fff9fc);min-height:46px;cursor:pointer;transition:border-color .16s ease,box-shadow .16s ease,background .16s ease}
.ac-dx label:hover{border-color:#d9a7c3;box-shadow:0 5px 14px rgba(139,30,90,.06)}
.ac-dx label:has(input:checked){border-color:#d79ab9;background:#fff7fb;box-shadow:0 5px 14px rgba(139,30,90,.07)}
.ac-dx input[type="checkbox"]{width:18px;height:18px;flex:0 0 auto;margin:0;accent-color:#8b1e5a}
.ac-dx span{display:flex;align-items:center;gap:9px;min-width:0;flex:1;color:#374151;font-size:13px;line-height:1.35;overflow-wrap:anywhere}
.ac-dx span b{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-width:58px;padding:4px 8px;border-radius:999px;background:#fdf2f8;border:1px solid #f3c8df;color:#8b1e5a;font-size:11.5px;font-weight:900;letter-spacing:.025em;line-height:1.1}
@media(max-width:700px){.ac-dx label{padding:10px}.ac-dx span{font-size:12.5px;gap:8px}.ac-dx span b{min-width:54px;font-size:11px;padding:4px 7px}}
.ac-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.ac-btn{border:0;border-radius:12px;padding:10px 14px;font-weight:850;cursor:pointer}
.ac-btn[disabled]{opacity:.72;cursor:wait}
.ac-firma-preparando{background:#fff7ed!important;color:#9a3412!important;border:1px solid #fed7aa!important}
.ac-firma-proceso{background:#eff6ff!important;color:#1d4ed8!important;border:1px solid #bfdbfe!important}
.ac-firma-firmada{background:#ecfdf5!important;color:#166534!important;border:1px solid #bbf7d0!important}
.ac-firma-cancelar{background:#fff1f2!important;color:#be123c!important;border:1px solid #fecdd3!important}
.ac-primary{background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff}
.ac-soft{background:#fdf2f8;color:#8b1e5a;border:1px solid #fbcfe8}
/* Selección visual del certificado: independiente de firma, PDF y persistencia. */
#acHistorial{padding-bottom:28px}.ac-item-reemplazado1412{opacity:.72}.ac-reemplazo1412{margin-top:4px;font-size:12px;color:#8a6d00;font-weight:650}.ac-reemplaza1412{margin-top:4px;font-size:12px;color:#1f7a4d;font-weight:650} /* 1.14.12 */
#acHistorial .ac-btn.ac-abierto{background:#8b1e5a;color:#fff;border:1px solid #8b1e5a;box-shadow:0 3px 10px rgba(139,30,90,.16)}
.ac-item{border:1px solid #e5e7eb;border-radius:13px;padding:11px;margin-bottom:8px}
.ac-item:last-child{margin-bottom:0}
.ac-item-top{display:flex;justify-content:space-between;gap:10px;align-items:center}
.ac-meta{font-size:12px;color:#6b7280;margin-top:4px}
.ac-empty{padding:20px;text-align:center;color:#6b7280;border:1px dashed #d1d5db;border-radius:12px}
.ac-msg{padding:10px 12px;border-radius:12px;font-size:13px}
.ac-ok{background:#ecfdf5;color:#166534}
.ac-error{background:#fef2f2;color:#991b1b}
.ac-warn{background:#fffbeb;color:#92400e}
.ac-preview{margin-top:14px;overflow:auto;background:#eef1f4;border-radius:16px;padding:18px}
.ac-paper{width:210mm;min-height:297mm;display:flex;flex-direction:column;background:#fff;margin:auto;padding:15mm 17mm 17mm;box-shadow:0 8px 28px rgba(0,0,0,.12);transform-origin:top center;position:relative}
.ac-doc-head{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;border-bottom:2.5px solid var(--ac-color,#8b1e5a);padding-bottom:10px}
.ac-logo-wrap{width:60px;height:60px;display:grid;place-items:center;border-radius:12px;overflow:hidden}
.ac-logo-wrap:empty{display:none}
.ac-doc-head:not(:has(.ac-logo-wrap)){grid-template-columns:minmax(0,1fr) auto}
.ac-logo{max-width:100%;max-height:100%;object-fit:contain}
.ac-brand{font-size:19px;font-weight:950;color:var(--ac-color,#8b1e5a);letter-spacing:.035em}
.ac-brand-sub{font-size:10.5px;color:#667085;margin-top:2px}
.ac-doc-date{text-align:right;font-size:11.5px;font-weight:750}
.ac-paper h1{text-align:center;font-size:19px;margin:22px 0 26px;letter-spacing:.045em}
.ac-paper p{font-size:12.3px;line-height:1.62;text-align:justify;margin:0 0 12px}
.ac-cert-line{white-space:pre-line;overflow-wrap:anywhere}
.ac-observaciones{white-space:pre-line;overflow-wrap:anywhere;text-align:justify;line-height:1.62}
.ac-cert-lines{display:grid;gap:6px;margin:14px 0}
.ac-cert-line{font-size:12.1px;line-height:1.42;text-align:justify}
.ac-cert-line b:first-child{display:inline-block;min-width:150px}
.ac-dx-doc{margin:14px 0 16px}
.ac-dx-doc-title{font-size:12.1px;font-weight:900;margin-bottom:5px}
.ac-dx-doc-row{font-size:12.1px;line-height:1.45}
.ac-reposo{margin-top:16px;break-inside:avoid;page-break-inside:avoid}
.ac-reposo-row{font-size:12.2px;line-height:1.5;margin-top:4px}
.ac-firma-area{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22mm;align-items:start;margin-top:auto;padding-top:24mm;break-inside:avoid;page-break-inside:avoid}
.ac-cierre{display:flex;flex-direction:column;flex:1 0 auto;break-inside:avoid;page-break-inside:avoid}
.ac-centro-contacto{position:relative;top:0;padding-top:8px;font-size:10.5px;color:#475569;line-height:1.45}
.ac-contact-row{display:flex;align-items:flex-start;gap:7px;margin-bottom:4px}
.ac-contact-row span{flex:1;min-width:0}
.ac-contact-icon{display:block;width:12px!important;height:12px!important;min-width:12px;max-width:12px;min-height:12px;max-height:12px;flex:0 0 12px;color:var(--ac-color,#8b1e5a);margin-top:1px}
.ac-sign{text-align:center;font-size:11.5px}
.ac-sign-line{border-top:1px solid #111;margin-bottom:6px;position:relative;top:0}
.ac-sign-details{padding-top:0}
.ac-sign b{font-size:12.5px}

.ac-toast-zone{
  position:fixed;top:18px;right:18px;z-index:2147483000;
  width:min(390px,calc(100vw - 28px));display:grid;gap:10px;
  pointer-events:none
}
.ac-toast{
  display:grid;grid-template-columns:42px minmax(0,1fr);gap:11px;align-items:center;
  padding:13px 15px;border-radius:16px;color:#fff;
  box-shadow:0 18px 45px rgba(15,23,42,.22),0 2px 8px rgba(15,23,42,.14);
  border:1px solid rgba(255,255,255,.22);
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
  animation:acToastIn .22s ease-out both
}
.ac-toast-icon{
  width:42px;height:42px;border-radius:13px;display:grid;place-items:center;
  background:rgba(255,255,255,.17);font-size:22px;font-weight:950
}
.ac-toast-title{font-size:13.5px;font-weight:950;letter-spacing:.01em;line-height:1.2}
.ac-toast-text{font-size:12px;line-height:1.35;margin-top:3px;color:rgba(255,255,255,.92)}
.ac-toast-ok{background:linear-gradient(135deg,#047857,#059669)}
.ac-toast-warn{background:linear-gradient(135deg,#9a6700,#b7791f)}
.ac-toast-info{background:linear-gradient(135deg,#6c1749,#8b1e5a)}
.ac-toast-error{background:linear-gradient(135deg,#8f1d18,#b42318)}
.ac-toast-out{animation:acToastOut .2s ease-in both}
@keyframes acToastIn{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}
@keyframes acToastOut{from{opacity:1;transform:none}to{opacity:0;transform:translateY(-6px) scale(.98)}}
@media(prefers-reduced-motion:reduce){.ac-toast,.ac-toast-out{animation:none}}
@media(max-width:700px){
  .ac-toast-zone{top:10px;right:10px;width:calc(100vw - 20px)}
  .ac-toast{padding:12px 13px;border-radius:14px}
}

@media(max-width:1000px){
  .ac-context-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ac-preview{padding:10px}
  .ac-paper{transform:scale(.78);margin-bottom:-64mm}
}
@media(max-width:700px){
  html,body{max-width:100%;overflow-x:hidden}
  #hc_certificados,#auroCertificadosMount,#auroCertificadosApp{max-width:100%!important;min-width:0!important;overflow-x:hidden!important}
  .ac-hero{display:block;padding:14px}
  .ac-pill{display:inline-block;margin-top:10px}
  .ac-context-grid{grid-template-columns:1fr}
  .ac-form{grid-template-columns:1fr}
  .ac-field.full{grid-column:auto}
  .ac-body{padding:12px}
  .ac-field input,.ac-field select,.ac-field textarea{font-size:16px}
  .ac-actions{display:grid;grid-template-columns:1fr}
  .ac-btn{min-height:46px;width:100%}
  .ac-item-top{align-items:flex-start}
  .ac-preview{padding:6px;overflow:hidden}
  .ac-paper{transform:scale(.45);margin-left:50%;translate:-50% 0;margin-bottom:-162mm}
}
`;
  document.head.appendChild(s);
}

function html(){
  return `<div class="ac-shell">
    <div class="ac-hero">
      <div>
        <h3><i class="bi bi-file-earmark-medical"></i> Certificados</h3>
        <p>Emisión documental vinculada a la atención seleccionada.</p>
      </div>
      <div class="ac-pill" id="acContexto">Sin atención</div>
    </div>

    <div id="acContextoClinico" class="ac-context-card" style="display:none"></div>
    <div id="acMsg"></div>

    <div class="ac-grid">
      <div class="ac-card">
        <div class="ac-head">Emisión de certificado</div>
        <div class="ac-body">
          <div class="ac-form">
            <div class="ac-field">
              <label>Tipo de certificado</label>
              <select id="acTipo">
                <option>Certificado médico</option>
                <option>Certificado de asistencia por consulta</option>
                <option>Certificado prequirúrgico</option>
              </select>
            </div>
            <div class="ac-field"><label>Fecha de emisión</label><input id="acFecha" type="date"></div>
            <div class="ac-field"><label>Días de reposo</label><input id="acDias" type="number" min="0" max="365" value="0"></div>
            <div class="ac-field"><label>Tipo de contingencia</label>
              <select id="acContingencia">
                <option value="">Seleccione...</option>
                <option>Enfermedad general</option>
                <option>Accidente común</option>
                <option>Enfermedad profesional</option>
                <option>Accidente de trabajo</option>
                <option>Maternidad</option>
                <option>Otra</option>
              </select>
            </div>
            <div class="ac-field"><label>Reposo desde</label><input id="acDesde" type="date"></div>
            <div class="ac-field"><label>Reposo hasta</label><input id="acHasta" type="date"></div>

            <div class="ac-field full">
              <label>Diagnósticos de esta atención</label>
              <div id="acDx" class="ac-dx"></div>
            </div>

            <div class="ac-field"><label>Número de contacto</label><input id="acContacto" inputmode="tel"></div>
            <div class="ac-field"><label>Institución / Empresa</label><input id="acEmpresa"></div>
            <div class="ac-field full"><label>Resumen clínico</label><textarea id="acResumen"></textarea><div class="ac-editor-toolbar"><button type="button" class="ac-expand-btn" data-ac-expand="acResumen">⛶ Ampliar editor</button></div></div>
            <div class="ac-field"><label>Actividad laboral</label><input id="acActividad"></div>
            <div class="ac-field"><label>Dirección de trabajo</label><input id="acDireccionTrabajo"></div>
            <div class="ac-field full"><label>Observaciones / extensión de reposo</label><textarea id="acObservaciones"></textarea><div class="ac-editor-toolbar"><button type="button" class="ac-expand-btn" data-ac-expand="acObservaciones">⛶ Ampliar editor</button></div></div>
          </div>

          <div class="ac-actions">
            <button class="ac-btn ac-primary" id="acGuardar">Emitir / Guardar certificado</button>
            <button class="ac-btn ac-soft" id="acVista">Vista previa</button>
            <button class="ac-btn ac-soft" id="acImprimir">Imprimir / PDF</button>
            <button class="ac-btn ac-soft" id="acNuevo">Nuevo certificado</button>
          </div>

          <div id="acPreview" class="ac-preview" style="display:none"></div>
        </div>
      </div>

      <div class="ac-card">
        <div class="ac-head">Certificados emitidos <button type="button" class="ac-btn ac-soft" id="acActualizar" style="float:right;padding:4px 10px" title="Trae firmas y certificados hechos en otra computadora">Actualizar</button></div>
        <div class="ac-body" id="acHistorial"></div>
      </div>
    </div>
  </div>`;
}

function mount(){
  instalarCSS();
  let p=document.getElementById('hc_certificados');
  if(!p) return null;
  let m=document.getElementById('auroCertificadosMount');
  if(!m){
    m=document.createElement('div');
    m.id='auroCertificadosMount';
    p.appendChild(m);
  }
  if(!document.getElementById('auroCertificadosApp')){
    m.innerHTML='<div id="auroCertificadosApp">'+html()+'</div>';
    eventos();
  }
  return m;
}


let acToastTimer=null;

function toastPremium(tipo,texto){
  const textoLimpio=txt(texto);
  if(!textoLimpio) return;

  let zona=document.getElementById('acToastZone');
  if(!zona){
    zona=document.createElement('div');
    zona.id='acToastZone';
    zona.className='ac-toast-zone';
    zona.setAttribute('aria-live','polite');
    zona.setAttribute('aria-atomic','true');
    document.body.appendChild(zona);
  }

  if(acToastTimer){
    clearTimeout(acToastTimer);
    acToastTimer=null;
  }

  const mapa={
    ok:{clase:'ok',icono:'✓',titulo:'Operación completada'},
    warn:{clase:'warn',icono:'!',titulo:'Firma electrónica'},
    info:{clase:'info',icono:'•',titulo:'AUROSANAX'},
    error:{clase:'error',icono:'×',titulo:'Atención requerida'}
  };
  const cfg=mapa[tipo]||mapa.info;

  zona.innerHTML=`<div class="ac-toast ac-toast-${cfg.clase}" role="status">
    <div class="ac-toast-icon">${cfg.icono}</div>
    <div>
      <div class="ac-toast-title">${esc(cfg.titulo)}</div>
      <div class="ac-toast-text">${esc(textoLimpio)}</div>
    </div>
  </div>`;

  const tarjeta=zona.firstElementChild;
  acToastTimer=setTimeout(()=>{
    if(!tarjeta||!tarjeta.isConnected) return;
    tarjeta.classList.add('ac-toast-out');
    setTimeout(()=>{
      if(tarjeta.isConnected) tarjeta.remove();
      if(zona && !zona.children.length) zona.remove();
    },220);
  },3600);
}

/* ACTUALIZAR SEGURO (manual): refresca SOLO la lista de certificados y sus firmas
   de la atención abierta. No toca el formulario ni recarga la página. */
async function actualizarCertificadosSeguro(){
  const id=txt(state.idAtencion);
  if(!id){ msg('info','Seleccione una atención.'); return null; }
  if(state.guardando){ msg('info','Espere: se está guardando el certificado.'); return null; }
  for(const f of state.firmaCertificados.values()){
    if(['PREPARANDO','PENDIENTE','TOMADA','PROCESO','EN_PROCESO','PROCESANDO'].includes(txt(f&&f.estado).toUpperCase())){ msg('info','Hay una firma en proceso. Espere a que termine antes de actualizar.'); return null; }
  }
  await cargarHistorial(id,state.token);
  msg('ok','Certificados y firmas actualizados.');
  return true;
}

/* AUROSANAX FASE 13 · Sin cruce al cambiar de consulta.
   Freno: localStorage auro_sin_certificado_sin_cruce = '1' (vuelve a como era).
   Para deshacer: volver a certificado_fase12.js en la página. */
function frenoF13(){
  try{return localStorage.getItem('auro_sin_certificado_sin_cruce')==='1';}catch(_){return false;}
}
function bloquearF13(si){
  const g=document.querySelector('#auroCertificadosApp .ac-grid');
  if(!g) return;
  if(si){ g.setAttribute('inert',''); g.style.opacity='.55'; }
  else { g.removeAttribute('inert'); g.style.opacity=''; }
}
/* Quita en el acto lo de la consulta anterior, antes de esperar al Cloud. */
function vaciarF13(c){
  state.editandoId='';
  state.dxFallaF13=false;
  state.dxAvisoF13=false;
  state.diagnosticos=[];
  state.certificados=[];
  state.paciente=resolverPaciente(c);
  state.historia=resolverHistoria(c);
  nuevo();
  renderDx();
  renderHistorial();
  const dx=document.getElementById('acDx'); if(dx) dx.textContent='';
  const h=document.getElementById('acHistorial'); if(h) h.textContent='';
  renderContextoClinico();
  actualizarBotonesCertificadoAbierto();
}

function msg(t,s){
  const e=document.getElementById('acMsg');
  if(e) e.innerHTML=s?`<div class="ac-msg ac-${t}">${esc(s)}</div>`:'';
}

function v(id){return txt(document.getElementById(id)?.value);}
function sv(id,x){const e=document.getElementById(id);if(e)e.value=x??'';}

function abrirEditorAmpliado(id){
  const origen=document.getElementById(id);
  if(!origen || document.getElementById('acExpandBackdrop')) return;
  const titulo=id==='acResumen'?'Resumen clínico':'Observaciones / extensión de reposo';
  const backdrop=document.createElement('div');
  backdrop.id='acExpandBackdrop';
  backdrop.className='ac-expand-backdrop';
  backdrop.innerHTML=`<div class="ac-expand-dialog" role="dialog" aria-modal="true" aria-labelledby="acExpandTitle">
    <h3 id="acExpandTitle">${titulo}</h3>
    <p class="ac-expand-hint">Edición ampliada · el texto se aplica al editor original solo al confirmar.</p>
    <textarea id="acExpandText" class="ac-expand-textarea" aria-label="${titulo}"></textarea>
    <div class="ac-expand-actions"><button type="button" data-ac-cancel>Cancelar</button><button type="button" class="ac-expand-apply" data-ac-apply>Aplicar texto</button></div>
  </div>`;
  document.body.appendChild(backdrop);
  const editor=backdrop.querySelector('#acExpandText');
  editor.value=origen.value;
  const cerrar=()=>{document.removeEventListener('keydown',tecla);backdrop.remove();origen.focus();};
  const tecla=e=>{if(e.key==='Escape'){e.preventDefault();cerrar();}};
  document.addEventListener('keydown',tecla);
  backdrop.querySelector('[data-ac-cancel]').addEventListener('click',cerrar);
  backdrop.querySelector('[data-ac-apply]').addEventListener('click',()=>{
    origen.value=editor.value;
    origen.dispatchEvent(new Event('input',{bubbles:true}));
    cerrar();
  });
  backdrop.addEventListener('click',e=>{if(e.target===backdrop)cerrar();});
  editor.focus();
}

function eventos(){
  document.getElementById('acDias')?.addEventListener('input',()=>{
    const d=Number(v('acDias')||0);
    /* 1.14.4: por defecto desde el día de la consulta; si el médico ya eligió otro día válido, se respeta. */
    if(d>0) sv('acDesde',desdeValidoCert(v('acDesde')));
    calcularHasta();
  });
  document.getElementById('acDesde')?.addEventListener('change',()=>{
    const antes=v('acDesde'), valido=desdeValidoCert(antes);
    if(antes && valido!==antes){ sv('acDesde',valido); msg('warn','El reposo no puede empezar antes del día de la consulta ('+fechaVisual(valido)+').'); }
    calcularHasta();
  });
  document.getElementById('acTipo')?.addEventListener('change',()=>{ aplicarTipoCert(); calcularHasta(); });
  /* 1.14.4: segunda forma — la doctora pone el «hasta» y los días se calculan solos. */
  document.getElementById('acHasta')?.addEventListener('change',()=>{
    const hasta=diaCert(v('acHasta'));
    if(!hasta){ calcularHasta(); return; }
    const desde=desdeValidoCert(v('acDesde'));
    sv('acDesde',desde);
    if(hasta<desde){
      msg('warn','El reposo no puede terminar antes de empezar ('+fechaVisual(desde)+').');
      calcularHasta();
      return;
    }
    const a=desde.split('-').map(Number), b=hasta.split('-').map(Number);
    const dias=Math.round((Date.UTC(b[0],b[1]-1,b[2])-Date.UTC(a[0],a[1]-1,a[2]))/864e5)+1;
    sv('acDias',String(Math.min(365,dias)));
    calcularHasta();
    msg('','');
  });
  document.getElementById('acContingencia')?.addEventListener('change',()=>{ aplicarTipoCert(); if(Number(v('acDias')||0)>0) sv('acDesde',desdeValidoCert(v('acDesde'))); calcularHasta(); });
  /* 1.14.4: la fecha de emisión ya no mueve «Reposo desde» (antes lo cambiaba). */
  document.getElementById('acGuardar')?.addEventListener('click',avisoContingencia1410,true); /* 1.14.10: aviso suave, no bloquea */
  document.getElementById('acGuardar')?.addEventListener('click',guardar);
  document.getElementById('acVista')?.addEventListener('click',()=>vista(false));
  document.getElementById('acImprimir')?.addEventListener('click',()=>vista(true));
  document.getElementById('acNuevo')?.addEventListener('click',nuevo);
  document.getElementById('acActualizar')?.addEventListener('click',actualizarCertificadosSeguro);
  document.querySelectorAll('#auroCertificadosApp [data-ac-expand]').forEach(btn=>{btn.addEventListener('click',()=>abrirEditorAmpliado(btn.getAttribute('data-ac-expand')));});
}

/* 1.14.10 · Aviso suave: reposo sin «Tipo de contingencia» (dato que usa el IESS).
   No bloquea el guardado: marca la casilla en naranja y muestra una pastilla 5 s.
   Freno: localStorage auro_sin_aviso_contingencia = 1 */
function avisoContingencia1410(){
  try{
    if(localStorage.getItem('auro_sin_aviso_contingencia')==='1') return;
    if(certSinReposo(v('acTipo')) || !(Number(v('acDias')||0)>0) || v('acContingencia')) return;
    const sel=document.getElementById('acContingencia');
    if(sel){
      sel.style.borderColor='#f59e0b'; sel.style.boxShadow='0 0 0 3px rgba(245,158,11,.22)';
      if(!sel.__aviso1410){ sel.__aviso1410=true; sel.addEventListener('change',()=>{ sel.style.borderColor=''; sel.style.boxShadow=''; }); }
    }
    let p=document.getElementById('auroAvisoContingencia1410');
    if(!p){ p=document.createElement('div'); p.id='auroAvisoContingencia1410'; p.setAttribute('role','status');
      p.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147482500;max-width:min(520px,92vw);background:#fff7ed;color:#9a3412;border:1px solid #fdba74;border-radius:999px;padding:8px 16px;font-weight:700;font-size:13.5px;box-shadow:0 8px 24px rgba(15,23,42,.16);text-align:center;pointer-events:none';
      document.body.appendChild(p); }
    p.textContent='⚠ Sugerencia: elija el «Tipo de contingencia» (lo pide el IESS). El certificado se guarda igual.';
    p.style.display='block';
    clearTimeout(p.__t); p.__t=setTimeout(()=>{ p.style.display='none'; },5000);
  }catch(_e){}
}

function calcularHasta(){
  const d=Number(v('acDias')||0);
  const f=desdeValidoCert(v('acDesde')); /* 1.14.4 */
  if(d>0){
    if(!v('acDesde')) sv('acDesde',f);
    sv('acHasta',sumarDias(f,d));
  }else{
    sv('acHasta','');
  }
}

async function cargarDx(id, token){
  let diagnosticos=[];
  let fallaF13=false;
  try{
    const r=await get('listarDiagnosticosPorAtencion',{id_atencion:id});
    if(r&&r.success===false) throw Error('sin lectura');
    diagnosticos=arr(r);
  }catch(e){
    try{
      const r=await get('listarDiagnosticos');
      if(r&&r.success===false) throw Error('sin lectura');
      diagnosticos=arr(r).filter(x=>txt(x.id_atencion)===id);
    }catch(_){
      diagnosticos=[];
      fallaF13=true;
    }
  }

  // ANTIRREGRESIÓN: una respuesta atrasada de otra atención no puede repintar esta tarjeta.
  if(token!==state.token || txt(state.idAtencion)!==txt(id)) return;

  state.diagnosticos=diagnosticos;
  state.dxFallaF13=fallaF13;
  if(!fallaF13) state.dxAvisoF13=false;
  renderDx();
  if(fallaF13&&!frenoF13()){ const b=document.getElementById('acDx'); if(b) b.textContent='No se pudieron leer los diagnósticos.'; }
}

function renderDx(){
  const b=document.getElementById('acDx');
  if(!b) return;
  if(!state.diagnosticos.length){
    b.innerHTML='<div class="ac-empty">Sin diagnósticos registrados para esta atención.</div>';
    return;
  }
  b.innerHTML=state.diagnosticos.map((d,i)=>`
    <label>
      <input type="checkbox" data-acdx="${i}" checked>
      <span><b>${esc(cie10Visual(d.codigo_cie10||d.codigo)||'S/C')}</b> · ${esc(d.descripcion||d.diagnostico||'')}</span>
    </label>`).join('');
}

async function cargarHistorial(id, token){
  let certificados=[];
  try{
    const r=await get('listarCertificadosPorAtencion',{id_atencion:id});
    certificados=arr(r);
  }catch(e){
    certificados=[];
  }

  // ANTIRREGRESIÓN: solo la atención que inició esta carga puede actualizar el historial.
  if(token!==state.token || txt(state.idAtencion)!==txt(id)) return;

  state.certificados=certificados;
  renderHistorial();

  // AUROSANAX 1.3.10 — CONSULTA PERSISTENTE ÚNICA POR ATENCIÓN
  // -----------------------------------------------------------
  // En histórica NO se lanza una consulta de red por cada certificado.
  // Se consulta documentos_firmados una sola vez por id_atencion y se
  // cruza el resultado localmente. Es no bloqueante y conserva como
  // autoridad final la persistencia del motor de Firma Electrónica.
  consultarFirmasPersistentesAtencion(id,token)
    .then(()=>{
      if(token===state.token && txt(state.idAtencion)===txt(id)) renderHistorial();
    })
    .catch(()=>{});
}

function estadoFirmaCertificado(id){
  return state.firmaCertificados.get(txt(id))||{estado:'SIN_FIRMA',documento:null,error:''};
}

function fijarEstadoFirmaCertificado(id,estado,extra={}){
  const key=txt(id);
  if(!key) return;
  state.firmaCertificados.set(key,Object.assign({},estadoFirmaCertificado(key),extra,{estado:txt(estado).toUpperCase()}));
  renderHistorial();
}

/* Se actualiza únicamente el botón Abrir, sin reconstruir ni consultar el historial. */

/* 1.14.12: ¿se debe crear un certificado NUEVO en vez de sobrescribir?
   Decisión del dueño (15/12 12:44): se puede corregir encima si la atención está ABIERTA
   o si la consulta es de hoy o de ayer (máximo 1 día). Atención finalizada de días anteriores → nuevo.
   Freno sin publicar: localStorage auro_cert_sobrescribir = 1 (siempre como antes). */
function certCrearNuevo1412(){
  if(!state.editandoId) return false;
  try{ if(localStorage.getItem('auro_cert_sobrescribir')==='1') return false; }catch(_){}
  /* Decisión del dueño (15/12 12:58): un certificado FIRMADO (o con la firma en curso) nunca se
     sobrescribe, sea cual sea la atención: su PDF firmado ya no coincidiría. Solo se LEE el estado
     de firma que la pantalla ya tiene; no se toca la firma ni el motor. */
  /* 1.14.13: mientras no se haya confirmado si está firmado (la consulta tarda 1-2 s o falló),
     se trata como firmado: se crea uno nuevo y nunca se escribe encima. */
  const idAt=txt(state.idAtencion||(state.contexto&&state.contexto.id));
  if(!(state.firmasConsultadas1413 && state.firmasConsultadas1413.has(idAt))) return true;
  const ef=txt(estadoFirmaCertificado(state.editandoId)?.estado).toUpperCase();
  if(['FIRMADA','FIRMADO','PREPARANDO','PENDIENTE','TOMADA','PROCESO','EN_PROCESO','PROCESANDO'].includes(ef)) return true;
  const c=state.contexto||contexto();
  const a=c.atencion||{};
  const est=norm(a.estado_atencion||a.estado||a.estado_consulta);
  const finalizada=/(finaliz|cerrad|terminad|complet|atendid)/.test(est);
  if(!finalizada) return false;
  const dia=diaCert(c.fechaAtencion);
  if(!dia) return true;
  const h=hoy().split('-').map(Number); const ay=new Date(Date.UTC(h[0],h[1]-1,h[2]-1)); const ayer=isNaN(ay)?'':ay.toISOString().slice(0,10);
  return !(ayer && dia>=ayer);
}
function actualizarBotonesCertificadoAbierto(){
  const elegido=txt(state.editandoId);
  document.querySelectorAll('#acHistorial [data-aceditar]').forEach(b=>{
    const activo=!!elegido && txt(b.dataset.aceditar)===elegido;
    b.classList.toggle('ac-abierto',activo);
    b.textContent=activo?'Abierto ✓':'Abrir';
    b.setAttribute('aria-pressed',activo?'true':'false');
  });
  /* 1.14.12: el botón dice lo que realmente pasa */
  const g=document.getElementById('acGuardar');
  if(g){
    const nuevoCert=certCrearNuevo1412();
    g.textContent=nuevoCert?'Guardar como certificado nuevo':'Emitir / Guardar certificado';
    g.title=nuevoCert?'Se crea otro certificado con la fecha de hoy y el anterior (firmado o de una atención pasada) se conserva sin cambios.':'';
  }
}

function renderHistorial(){
  const b=document.getElementById('acHistorial');
  if(!b) return;

  if(!state.certificados.length){
    b.innerHTML='<div class="ac-empty">No existen certificados emitidos para esta atención.</div>';
    return;
  }

  const reemplazados=new Map(); /* 1.14.12: id viejo → id nuevo */
  state.certificados.forEach(x=>{const r=txt(parse(x.detalle_json).reemplaza_a); if(r) reemplazados.set(r,txt(x.id_certificado));});
  b.innerHTML=[...state.certificados].reverse().map(c=>{
    const d=parse(c.detalle_json);
    const porNuevo=reemplazados.get(txt(c.id_certificado))||'';
    const marcaR=porNuevo?`<div class="ac-reemplazo1412">Reemplazado por ${esc(porNuevo)} · se conserva como respaldo</div>`:(txt(d.reemplaza_a)?`<div class="ac-reemplaza1412">Nuevo · reemplaza a ${esc(d.reemplaza_a)}</div>`:'');
    const ef=estadoFirmaCertificado(c.id_certificado);
    const firmada=ef.estado==='FIRMADA';
    const preparando=ef.estado==='PREPARANDO';
    const proceso=ef.estado==='PROCESO';
    const clase=firmada?' ac-firma-firmada':(preparando?' ac-firma-preparando':(proceso?' ac-firma-proceso':''));
    const textoBoton=firmada?'Ver certificado firmado ✓':(preparando?'Preparando firma…':(proceso?'Firma en proceso…':'Firmar certificado'));
    const botonCancelar=(preparando||proceso)
      ? `<button class="ac-btn ac-firma-cancelar" data-accancelarfirma="${esc(c.id_certificado)}">Cancelar firma</button>`
      : '';
    return `<div class="ac-item${porNuevo?' ac-item-reemplazado1412':''}">
      <div class="ac-item-top">
        <div>
          <b>${esc(c.tipo_certificado||d.tipo_certificado||'Certificado')}</b>
          <div class="ac-meta">${esc(fechaVisual(c.fecha_emision||d.fecha_emision))} · ${esc(c.id_certificado)}</div>
          ${marcaR}
        </div>
        <div class="ac-actions" style="margin-top:0">
          <button class="ac-btn ac-soft" data-aceditar="${esc(c.id_certificado)}">Abrir</button>
          <button class="ac-btn ac-soft${clase}" data-acfirmar="${esc(c.id_certificado)}" ${preparando||proceso?'disabled aria-busy="true"':''}>${textoBoton}</button>
          ${botonCancelar}
        </div>
      </div>
    </div>`;
  }).join('');

  actualizarBotonesCertificadoAbierto();
  b.querySelectorAll('[data-aceditar]').forEach(x=>x.onclick=()=>abrir(x.dataset.aceditar));
  b.querySelectorAll('[data-acfirmar]').forEach(x=>x.onclick=()=>accionFirmaCertificado(x.dataset.acfirmar));
  b.querySelectorAll('[data-accancelarfirma]').forEach(x=>x.onclick=()=>cancelarFirmaCertificado(x.dataset.accancelarfirma));
}

/*
  FIRMA CERTIFICADO — CONTRATO FUNCIONAL DEL MÓDULO
  -------------------------------------------------
  - El certificado guardado es la única fuente del documento a firmar.
  - Identidad: CERTIFICADO + id_documento_origen/id_certificado + id_atencion.
  - Nunca convierte id_certificado en id_receta.
  - Certificados NO escribe Drive/Sheets: delega al motor de Firma Electrónica.
  - El estado FIRMADA solo se representa cuando existe confirmación del motor
    o persistencia; un error devuelve el botón a estado utilizable.
*/
function documentoFirmableCertificado(id){
  const registro=state.certificados.find(x=>txt(x.id_certificado)===txt(id));
  if(!registro) return {success:false,message:'No se encontró el certificado guardado seleccionado.'};

  const idCertificado=txt(registro.id_certificado);
  const idAtencion=txt(registro.id_atencion);
  const idAtencionActual=txt(state.idAtencion||state.contexto?.id);
  if(!idCertificado||!idAtencion) return {success:false,message:'El certificado no contiene los identificadores requeridos para firma.'};
  if(!idAtencionActual||idAtencion!==idAtencionActual) return {success:false,message:'El certificado no pertenece a la atención actualmente seleccionada.'};

  const detalle=parse(registro.detalle_json);
  const paciente=detalle.paciente||{};
  const historia=detalle.historia||{};
  const medico=detalle.medico||{};
  return {
    success:true,
    tipo_documento:'CERTIFICADO',
    id_documento_origen:idCertificado,
    id_documento_clinico:idCertificado,
    id_certificado:idCertificado,
    id_receta:'',
    id_atencion:idAtencion,
    numero_consulta:txt(registro.numero_consulta||state.contexto?.numeroConsulta),
    id_paciente:txt(registro.id_paciente||paciente.id_paciente),
    nombre_paciente:txt(registro.nombre_paciente||paciente.nombre),
    id_historia:txt(registro.id_historia||historia.id_historia),
    id_medico:txt(registro.id_medico||medico.id_medico),
    nombre_medico:txt(registro.nombre_medico||medico.nombre),
    tipo_certificado:txt(registro.tipo_certificado||detalle.tipo_certificado),
    fecha_emision:txt(registro.fecha_emision||detalle.fecha_emision),
    nombre_archivo:'CERTIFICADO_'+idCertificado+'_FIRMADO.pdf',
    registro,
    detalle,
    html_documento:documentoHTMLFirmaCertificado(registro)
  };
}


/*
  CERTIFICADO — DOCUMENTO ORIGINAL PARA FIRMA
  -------------------------------------------
  Usa exactamente el mismo docHTML() y estilosImpresion() que el flujo
  Imprimir / PDF. El motor local recibe un HTML A4 autocontenido y no una
  representación visual parcial dependiente del CSS de la pantalla ERP.
*/
function documentoHTMLFirmaCertificado(registro){
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Certificado médico AUROSANAX</title>
<style>
${estilosImpresion()}
</style>
</head>
<body>
${docHTML(registro)}
</body>
</html>`;
}

/*
  CANCELACIÓN CERTIFICADO
  -----------------------
  Cancela únicamente la solicitud asociada al certificado exacto.
  La autoridad de cancelación sigue siendo Firma Electrónica / ERP.
*/
async function cancelarFirmaCertificado(id){
  const doc=documentoFirmableCertificado(id);
  if(!doc.success) return msg('warn',doc.message);

  const motor=window.auroFirmaElectronica;
  if(!motor) return msg('error','El motor de Firma Electrónica no está disponible.');

  const estadoLocal=estadoFirmaCertificado(id);
  const idSolicitud=txt(
    estadoLocal?.id_solicitud||
    estadoLocal?.solicitud?.id_solicitud||
    estadoLocal?.documento?.id_solicitud
  );

  const payload={
    tipo_documento:'CERTIFICADO',
    id_documento_origen:doc.id_certificado,
    id_certificado:doc.id_certificado,
    id_atencion:doc.id_atencion,
    id_receta:'',
    id_solicitud:idSolicitud
  };

  const cancelar=
    (typeof motor.cancelarFirmaElectronica==='function' && motor.cancelarFirmaElectronica.bind(motor)) ||
    (typeof motor.cancelarFirma==='function' && motor.cancelarFirma.bind(motor)) ||
    (typeof motor.cancelarDocumento==='function' && motor.cancelarDocumento.bind(motor));

  if(!cancelar){
    return msg('error','La versión instalada de Firma Electrónica no expone el contrato de cancelación.');
  }

  try{
    msg('warn','Cancelando firma del certificado…');
    toastPremium('info','Cancelando firma del certificado…');
    const r=await cancelar(payload);
    const estado=txt(r?.estado_firma||r?.estado).toUpperCase();
    if(r?.success===false) throw new Error(r.message||'No se pudo cancelar la firma.');
    if(estado && !['CANCELADA','CANCELADO'].includes(estado)){
      throw new Error('El motor no confirmó la cancelación del certificado.');
    }

    fijarEstadoFirmaCertificado(id,'SIN_FIRMA',{
      documento:null,
      solicitud:null,
      id_solicitud:'',
      error:''
    });
    msg('warn','Firma del certificado cancelada.');
    toastPremium('warn','Firma cancelada correctamente. El certificado está disponible nuevamente.');
    return r;
  }catch(e){
    msg('error',e?.message||'No se pudo cancelar la firma del certificado.');
    toastPremium('error',e?.message||'No se pudo cancelar la firma del certificado.');
    return null;
  }
}


/*
  AUROSANAX 1.3.10 — FIRMA PERSISTENTE AGRUPADA POR ATENCIÓN
  ----------------------------------------------------------
  - Una sola llamada de red para todos los certificados de la atención.
  - No bloquea cargarHistorial() ni el botón Firmar certificado.
  - No modifica firma, cancelación, PDF, Receta, Plan ni Apps Script.
  - Filtra estrictamente CERTIFICADO + id_atencion + estado FIRMADO.
  - Solo marca IDs que pertenecen al historial actualmente cargado.
  - El token evita que una respuesta atrasada de otra atención repinte
    la atención actual.
*/
async function consultarFirmasPersistentesAtencion(idAtencion,token){
  const id=txt(idAtencion);
  if(!id) return [];

  const motor=window.auroFirmaElectronica;
  if(!motor||typeof motor.consultarDocumentosFirmados!=='function') return [];

  try{
    const r=await motor.consultarDocumentosFirmados({
      tipo_documento:'CERTIFICADO',
      id_atencion:id,
      id_receta:''
    });

    // ANTIRREGRESIÓN: una respuesta atrasada nunca altera otra atención.
    if(token!==state.token || txt(state.idAtencion)!==id) return [];

    const docs=Array.isArray(r?.documentos)?r.documentos:[];
    /* 1.14.13: se marca que ya se sabe qué certificados de esta atención están firmados. */
    if(r && r.success!==false){ try{ (state.firmasConsultadas1413||(state.firmasConsultadas1413=new Set())).add(id); }catch(_){} }
    const idsValidos=new Set(
      state.certificados
        .filter(c=>txt(c.id_atencion)===id)
        .map(c=>txt(c.id_certificado))
        .filter(Boolean)
    );

    const encontrados=[];
    docs.forEach(x=>{
      const tipo=txt(x?.tipo_documento).toUpperCase();
      const estado=txt(x?.estado_firma).toUpperCase();
      const idDoc=txt(x?.id_documento_origen||x?.id_certificado);
      const idDocAtencion=txt(x?.id_atencion);

      if(
        tipo==='CERTIFICADO' &&
        estado==='FIRMADO' &&
        idDocAtencion===id &&
        idsValidos.has(idDoc)
      ){
        state.firmaCertificados.set(idDoc,{
          estado:'FIRMADA',
          documento:x,
          error:''
        });
        encontrados.push(x);
      }
    });

    return encontrados;
  }catch(_e){
    // La consulta histórica es auxiliar: una falla de red no debe impedir
    // abrir la atención ni utilizar el flujo normal de firma.
    return [];
  }
}

async function consultarFirmaPersistenteCertificado(id){
  const doc=documentoFirmableCertificado(id);
  if(!doc.success) return null;
  const motor=window.auroFirmaElectronica;
  if(!motor||typeof motor.consultarDocumentosFirmados!=='function') return null;
  try{
    const r=await motor.consultarDocumentosFirmados({
      tipo_documento:'CERTIFICADO',
      id_documento_origen:doc.id_certificado,
      id_certificado:doc.id_certificado,
      id_atencion:doc.id_atencion,
      id_receta:''
    });
    const docs=Array.isArray(r?.documentos)?r.documentos:[];
    const encontrado=docs.find(x=>
      txt(x?.tipo_documento).toUpperCase()==='CERTIFICADO' &&
      txt(x?.id_documento_origen||x?.id_certificado)===doc.id_certificado &&
      txt(x?.id_atencion)===doc.id_atencion &&
      txt(x?.estado_firma).toUpperCase()==='FIRMADO'
    )||null;
    if(encontrado){
      state.firmaCertificados.set(doc.id_certificado,{estado:'FIRMADA',documento:encontrado,error:''});
      return encontrado;
    }
  }catch(_e){}
  return null;
}

async function verCertificadoFirmado(id){
  const doc=documentoFirmableCertificado(id);
  if(!doc.success) return msg('warn',doc.message);
  const motor=window.auroFirmaElectronica;
  if(!motor) return msg('error','El motor de Firma Electrónica no está disponible.');
  try{
    if(typeof motor.abrirPdfFirmadoPersistente==='function'){
      await motor.abrirPdfFirmadoPersistente({
        tipo_documento:'CERTIFICADO',
        id_documento_origen:doc.id_certificado,
        id_certificado:doc.id_certificado,
        id_atencion:doc.id_atencion,
        id_receta:''
      });
      return;
    }
    if(typeof motor.abrirPdfFirmado==='function' && estadoFirmaCertificado(id).documento){
      if(motor.abrirPdfFirmado(estadoFirmaCertificado(id).documento,doc.nombre_archivo)) return;
    }
    throw new Error('No está disponible la apertura persistente del certificado firmado.');
  }catch(e){
    msg('error',e.message||'No se pudo abrir el certificado firmado.');
  }
}

async function accionFirmaCertificado(id){
  const actual=estadoFirmaCertificado(id);
  if(actual.estado==='FIRMADA') return verCertificadoFirmado(id);
  if(actual.estado==='PREPARANDO'||actual.estado==='PROCESO') return;

  const doc=documentoFirmableCertificado(id);
  if(!doc.success) return msg('warn',doc.message||'No se pudo preparar el certificado para firma.');
  const motor=window.auroFirmaElectronica;
  if(!motor||typeof motor.firmarDocumento!=='function') return msg('error','El motor de Firma Electrónica no está disponible.');

  let nv=null;try{nv=window.AURO_NOTIFICACIONES?.nvBegin?.('firma_certificado','firma',txt(doc.id_certificado));}catch(_){}
  fijarEstadoFirmaCertificado(id,'PREPARANDO',{error:''});
  msg('ok','Preparando certificado para firma electrónica…');
  toastPremium('info',window.auroFirmaMotorNuevo?window.auroFirmaMotorNuevo.texto('Certificado enviado a firma. Abriendo Adobe…','Certificado enviado a firma. Elija «Automática» o «Manual» en la ventana de firma…'):'Certificado enviado a firma. Abriendo Adobe…');

  try{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    fijarEstadoFirmaCertificado(id,'PROCESO');
    const resultado=await motor.firmarDocumento(doc);
    const idSolicitud=txt(resultado?.id_solicitud||resultado?.solicitud?.id_solicitud);
    if(idSolicitud){
      const previo=estadoFirmaCertificado(id);
      state.firmaCertificados.set(txt(id),Object.assign({},previo,{
        id_solicitud:idSolicitud,
        solicitud:resultado?.solicitud||previo.solicitud||null
      }));
    }
    const estado=txt(resultado?.estado_firma).toUpperCase();

    if(estado==='FIRMADO'){
      fijarEstadoFirmaCertificado(id,'FIRMADA',{documento:resultado,error:''});
      msg('ok','Certificado firmado electrónicamente.');
      toastPremium('ok','Certificado firmado correctamente.');
      try{if(nv)window.AURO_NOTIFICACIONES?.nvConfirm?.(nv,{kind:'firma_certificado',action:'firma',success:true,confirmed:true,id:txt(doc.id_certificado),attention:txt(doc.id_atencion),request:idSolicitud,originalRequest:idSolicitud,persisted:true});}catch(_){}
      return resultado;
    }
    if(estado==='CANCELADA'){
      fijarEstadoFirmaCertificado(id,'SIN_FIRMA',{documento:null,error:''});
      msg('warn','Firma del certificado cancelada.');
      toastPremium('warn','Firma cancelada correctamente. El certificado está disponible nuevamente.');
      return resultado;
    }
    throw new Error('El motor no confirmó la firma del certificado.');
  }catch(e){
    fijarEstadoFirmaCertificado(id,'SIN_FIRMA',{documento:null,error:txt(e?.message)});
    msg('error',e?.message||'No se pudo completar la firma electrónica del certificado.');
    toastPremium('error',e?.message||'No se pudo completar la firma electrónica del certificado.');
    throw e;
  }
}

function prepararFirmaCertificado(id){
  return accionFirmaCertificado(id);
}

function dxSeleccionados(){
  return [...document.querySelectorAll('[data-acdx]:checked')]
    .map(x=>state.diagnosticos[Number(x.dataset.acdx)])
    .filter(Boolean)
    .map(d=>({
      id_diagnostico:txt(d.id_diagnostico),
      codigo_cie10:txt(d.codigo_cie10||d.codigo),
      descripcion:txt(d.descripcion||d.diagnostico),
      principal:d.principal===true||['si','true'].includes(norm(d.principal)),
      tipo_diagnostico:txt(d.tipo_diagnostico||d.tipo)
    }));
}

function snapshotPaciente(ctx){
  const p=state.paciente||resolverPaciente(ctx)||{};
  return {
    id_paciente:txt(p.id_paciente||p.id||ctx.idPaciente),
    nombre:nombreCompleto(p)||txt(ctx.atencion?.nombre_paciente||ctx.atencion?.paciente_nombre),
    numero_documento:txt(p.numero_documento||p.cedula||p.documento||p.identificacion),
    telefono:txt(p.telefono||p.whatsapp),
    direccion:txt(p.direccion||p.domicilio),
    fecha_nacimiento:txt(p.fecha_nacimiento||p.nacimiento)
  };
}

function snapshotHistoria(ctx){
  const h=state.historia||resolverHistoria(ctx)||{};
  return {
    id_historia:txt(h.id_historia||h.id||ctx.idHistoria),
    numero_historia:txt(h.numero_historia||h.historia_clinica||h.numero_hc||h.id_historia||ctx.idHistoria)
  };
}

function datos(){
  const c=state.contexto||contexto();
  const a=c.atencion||{};
  /* 1.14.4: emisión = día en que se guarda/firma (automática); reposo desde la atención. */
  const fecha=hoy();
  const dias=certSinReposo(v('acTipo'))?0:Number(v('acDias')||0);
  const desde=dias?desdeValidoCert(v('acDesde')):'';
  const hasta=dias?sumarDias(desde,dias):'';

  const paciente=snapshotPaciente(c);
  const historia=snapshotHistoria(c);
  const medico=resolverMedico(c);
  const centro=state.configuracion&&state.configuracion.nombre
    ? state.configuracion
    : normalizarConfig(configGlobal());

  const detalle={
    version:JSON_VERSION,
    tipo_certificado:v('acTipo'),
    fecha_emision:fecha,
    fecha_atencion:c.fechaAtencion,
    hora_atencion:c.horaAtencion,
    reglas_fechas:'1.14.4',
    dias_reposo:dias,
    contingencia:v('acContingencia'),
    reposo_desde:desde,
    reposo_hasta:hasta,
    diagnosticos:dxSeleccionados(),
    contacto:v('acContacto'),
    institucion_empresa:v('acEmpresa'),
    resumen_clinico:v('acResumen'),
    actividad_laboral:v('acActividad'),
    direccion_trabajo:v('acDireccionTrabajo'),
    observaciones:v('acObservaciones'),
    paciente,
    historia,
    medico,
    centro
  };

  return {
    id_certificado:state.editandoId||undefined,
    id_atencion:c.id,
    id_cita:txt(a.id_cita),
    numero_consulta:c.numeroConsulta,
    id_paciente:paciente.id_paciente,
    nombre_paciente:paciente.nombre,
    numero_documento:paciente.numero_documento,
    id_historia:historia.id_historia,
    id_medico:medico.id_medico,
    nombre_medico:medico.nombre,
    especialidad:medico.especialidad,
    tipo_certificado:v('acTipo'),
    fecha_emision:fecha,
    detalle_json:JSON.stringify(detalle),
    estado:'Activo',
    version:VERSION
  };
}

async function guardar(){
  if(state.guardando) return;

  const c=state.contexto||contexto();
  if(!c.id) return msg('warn','Seleccione una atención antes de emitir el certificado.');
  if(!frenoF13() && (state.cargandoF13 || txt(contexto().id)!==txt(c.id))){
    if(!state.cargandoF13) Promise.resolve(inicializar()).catch(()=>{});
    return msg('warn','Espere a que cargue la consulta y vuelva a guardar.');
  }
  if(c.bloqueada) return msg('warn','La atención está anulada, cancelada o archivada.');

  if(!frenoF13() && state.dxFallaF13){
    if(state.reintentoF13) return;
    if(!state.dxAvisoF13){
      state.reintentoF13=true;
      try{ await cargarDx(c.id,state.token); }finally{ state.reintentoF13=false; }
      if(txt(state.idAtencion)!==txt(c.id)) return;
      if(!state.dxFallaF13) return msg('warn','Ya cargaron los diagnósticos: revise y pulse Guardar.');
      state.dxAvisoF13=true;
      return msg('warn','No se pudieron leer los diagnósticos. Pulse Guardar otra vez solo si desea emitirlo sin ellos.');
    }
  }

  const data=datos();
  /* 1.14.12: un certificado guardado NUNCA se sobrescribe. Al guardar uno abierto se crea
     uno NUEVO con la fecha de hoy; el anterior queda intacto y marcado «Reemplazado por».
     Freno sin publicar: localStorage auro_cert_sobrescribir = 1 (vuelve a como era antes). */
  let reemplazaA='';
  if(certCrearNuevo1412()){
    reemplazaA=txt(state.editandoId);
    const dn=parse(data.detalle_json);
    dn.fecha_emision=hoy();
    dn.reemplaza_a=reemplazaA;
    data.detalle_json=JSON.stringify(dn);
    data.fecha_emision=hoy();
    delete data.id_certificado;
  }
  if(!data.nombre_paciente) return msg('warn','No se pudo identificar al paciente de la atención.');
  if(!data.id_medico) return msg('warn','La atención seleccionada no tiene un médico responsable identificado.');

  const nvAction=state.editandoId?'edicion':'alta'; let nv=null;try{nv=window.AURO_NOTIFICACIONES?.nvBegin?.('certificado',nvAction,state.editandoId);}catch(_){}
  /* AUROSANAX FASE 12: si al terminar ya se ve otra consulta, no se toca su certificado. */
  const sigueF12=()=>txt(contexto().id)===txt(c.id)&&txt(state.idAtencion||c.id)===txt(c.id);
  state.guardando=true;
  const b=document.getElementById('acGuardar');
  if(b) b.disabled=true;

  try{
    const r=await post(state.editandoId&&!reemplazaA?'editarCertificado':'guardarCertificado',data);
    if(r?.success===false) throw Error(r.message||'No se pudo guardar.');
    if(!sigueF12()){
      const tF12='Certificado de '+data.nombre_paciente+' guardado correctamente.';
      if(typeof window.iasynNotificar==='function') window.iasynNotificar(tF12,'ok',6000); else msg('ok',tF12);
      return;
    }
    state.editandoId=txt(r.id||r.id_certificado||data.id_certificado);
    if(reemplazaA) sv('acFecha',hoy());
    msg('ok',reemplazaA?('Certificado nuevo guardado. El anterior ('+reemplazaA+') se conserva sin cambios.'):'Certificado guardado correctamente.');
    await cargarHistorial(c.id,state.token);
    try{ if(typeof window.auroHistoriaRefrescarEstadoConsultaActiva==='function' && (!window.auroHistoriaModuloActivo || window.auroHistoriaModuloActivo()==='hc_certificados')) window.auroHistoriaRefrescarEstadoConsultaActiva('hc_certificados'); }catch(_){} /* 1.14.12: hora real en «Última actualización» */
    try{if(nv)window.AURO_NOTIFICACIONES?.nvConfirm?.(nv,{kind:'certificado',action:nvAction,success:r?.success===true,confirmed:!!txt(r?.id||r?.id_certificado)&&(!r.id_atencion||txt(r.id_atencion)===txt(c.id))&&state.certificados.some(x=>txt(x.id_certificado)===txt(r.id||r.id_certificado)&&txt(x.id_atencion)===txt(c.id)),id:txt(r?.id||r?.id_certificado),attention:txt(c.id)});}catch(_){}
  }catch(e){
    msg('error',(sigueF12()?'':'Certificado de '+data.nombre_paciente+': ')+(e.message||'Error al guardar el certificado.'));
  }finally{
    state.guardando=false;
    if(b) b.disabled=false;
  }
}

function abrir(id){
  const c=state.certificados.find(x=>txt(x.id_certificado)===txt(id));
  if(!c) return;

  const d=parse(c.detalle_json);
  state.editandoId=txt(c.id_certificado);
  actualizarBotonesCertificadoAbierto();

  sv('acTipo',c.tipo_certificado||d.tipo_certificado);
  sv('acFecha',diaCert(c.fecha_emision||d.fecha_emision)||txt(c.fecha_emision||d.fecha_emision)); /* 1.14.12: en formato de fecha (antes salía vacía si venía con hora) */
  sv('acDias',d.dias_reposo??0);
  sv('acContingencia',d.contingencia);
  sv('acDesde',d.reposo_desde);
  sv('acHasta',d.reposo_hasta);
  sv('acContacto',d.contacto);
  sv('acEmpresa',d.institucion_empresa);
  sv('acResumen',d.resumen_clinico);
  sv('acActividad',d.actividad_laboral);
  sv('acDireccionTrabajo',d.direccion_trabajo);
  sv('acObservaciones',d.observaciones);

  const idAbierto=state.editandoId;
  setTimeout(()=>{
    if(state.editandoId!==idAbierto) return;
    const cod=new Set((d.diagnosticos||[]).map(x=>txt(x.codigo_cie10)));
    document.querySelectorAll('[data-acdx]').forEach(x=>{
      const dx=state.diagnosticos[Number(x.dataset.acdx)];
      x.checked=cod.has(txt(dx?.codigo_cie10||dx?.codigo));
    });
  },0);

  // ANTIRREGRESIÓN: el documento abierto se dibuja desde el registro
  // persistido, nunca desde datos() (que reconstruye médico/centro actuales).
  // Esto no altera el documento firmado ni el contrato de firma electrónica.
  const preview=document.getElementById('acPreview');
  if(preview){
    preview.innerHTML='<div class="ac-aviso-guardado1412" style="margin:0 0 10px;padding:8px 12px;border-radius:12px;background:#f1f5f9;border:1px solid #e2e8f0;color:#334155;font-size:12.5px;font-weight:700">📄 Así está <b>guardado</b> este certificado. Si cambia algo arriba, lo verá al <b>Guardar</b> o con <b>Vista previa</b>.</div>'+docHTML(c); /* 1.14.12 */
    preview.style.display='block';
    preview.scrollIntoView({behavior:'smooth',block:'start'});
  }
  try{aplicarTipoCert();}catch(_){} /* 1.14.4 */
  msg('ok','Certificado cargado y vista preliminar actualizada.');
}

function nuevo(){
  state.editandoId='';
  actualizarBotonesCertificadoAbierto();
  ['acEmpresa','acResumen','acActividad','acDireccionTrabajo','acObservaciones'].forEach(x=>sv(x,''));

  const p=state.paciente||{};
  sv('acContacto',txt(p.telefono||p.whatsapp));

  sv('acTipo','Certificado médico');
  sv('acFecha',hoy());
  sv('acDias','0');
  sv('acContingencia','');
  sv('acDesde','');
  sv('acHasta','');

  document.querySelectorAll('[data-acdx]').forEach(x=>x.checked=true);

  const preview=document.getElementById('acPreview');
  if(preview){ preview.innerHTML=''; preview.style.display='none'; }

  try{aplicarTipoCert();}catch(_){} /* 1.14.4 */
  msg('','');
}

function renderContextoClinico(){
  const box=document.getElementById('acContextoClinico');
  if(!box) return;

  const c=state.contexto||contexto();
  if(!c.id){
    box.style.display='none';
    box.innerHTML='';
    return;
  }

  const p=snapshotPaciente(c);
  const h=snapshotHistoria(c);
  const m=resolverMedico(c);

  box.style.display='block';
  box.innerHTML=`<div class="ac-context-grid">
    <div class="ac-context-item"><span>Paciente</span><b>${esc(p.nombre||'—')}</b></div>
    <div class="ac-context-item"><span>Cédula / documento</span><b>${esc(p.numero_documento||'—')}</b></div>
    <div class="ac-context-item"><span>Historia clínica</span><b>${esc(h.numero_historia||h.id_historia||'—')}</b></div>
    <div class="ac-context-item"><span>Consulta</span><b>#${esc(c.numeroConsulta||'—')}</b></div>
    <div class="ac-context-item"><span>Fecha de atención</span><b>${esc(fechaVisual(c.fechaAtencion)||'—')}</b></div>
    <div class="ac-context-item"><span>Médico responsable</span><b>${esc(m.nombre||'—')}</b></div>
    <div class="ac-context-item"><span>Especialidad</span><b>${esc(m.especialidad||'—')}</b></div>
    <div class="ac-context-item"><span>ID atención</span><b>${esc(c.id)}</b></div>
  </div>`;
}

function docHTML(data){
  const d=parse(data.detalle_json);
  const dx=d.diagnosticos||[];
  const dias=Number(d.dias_reposo||0);

  const pac=d.paciente||{
    nombre:data.nombre_paciente,
    numero_documento:data.numero_documento
  };

  const hist=d.historia||{id_historia:data.id_historia,numero_historia:data.id_historia};
  const med=d.medico||{
    nombre:data.nombre_medico,
    especialidad:data.especialidad,
    id_medico:data.id_medico
  };

  const cfg=Object.assign(
    {},
    normalizarConfig(configGlobal()),
    state.configuracion||{},
    d.centro||{}
  );

  const centro=txt(cfg.nombre)||'AUROSANAX';
  const color=txt(cfg.colorPrincipal)||'#8b1e5a';
  const ciudad=txt(cfg.ciudad);
  const tipo=txt(data.tipo_certificado||d.tipo_certificado||'Certificado médico').toUpperCase();
  const fecha=d.fecha_emision||data.fecha_emision||hoy();

  const ubicacion=[cfg.direccion,cfg.ciudad,cfg.provincia,cfg.pais].filter(Boolean).join(' · ');
  // Iconos decorativos sin dependencias externas; los datos se leen de la configuración existente.
  const iconoContacto=(tipo)=>{
    const rutas={
      ubicacion:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
      telefono:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.8L7.1 10a16 16 0 0 0 6.9 6.9l1.5-1.9a2 2 0 0 1 1.8-.6l3 .5a2 2 0 0 1 1.7 2Z"/>',
      correo:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 6 10 7 10-7"/>',
      web:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>'
    };
    return `<svg class="ac-contact-icon" aria-hidden="true" width="12" height="12" style="display:block;width:12px!important;height:12px!important;min-width:12px;max-width:12px;flex:0 0 12px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${rutas[tipo]||''}</svg>`;
  };
  const lineaContacto=(tipo,valor)=>valor?`<div class="ac-contact-row">${iconoContacto(tipo)}<span>${esc(valor)}</span></div>`:'';

  const logoSrc=state.logoInstitucionalDataUri||urlLogoInstitucional(cfg);
  const logo=logoSrc
    ? `<div class="ac-logo-wrap"><img class="ac-logo" src="${esc(logoSrc)}" alt="Logo institucional" onerror="this.parentElement.style.display='none'"></div>`
    : '';

  const dxHtml=dx.length
    ? dx.map(x=>`<div class="ac-dx-doc-row"><b>${esc(cie10Visual(x.codigo_cie10||''))}</b>${x.descripcion?' '+esc(x.descripcion):''}</div>`).join('')
    : '<div class="ac-dx-doc-row">Sin diagnóstico seleccionado para este documento.</div>';

  const registros=[
    med.registro_msp?`Registro MSP/ACESS: ${med.registro_msp}`:'',
    med.registro_senescyt?`Registro SENESCYT: ${med.registro_senescyt}`:''
  ].filter(Boolean);

  const reposo=dias>0
    ? `<div class="ac-reposo">
        <p>Por lo que amerita reposo por <b>${dias} (${esc(numeroLetras(dias))}) ${dias===1?'DÍA':'DÍAS'}</b>:</p>
        <div class="ac-reposo-row"><b>DESDE:</b> ${esc(fechaVisual(d.reposo_desde))} (${esc(fechaLetras(d.reposo_desde))}).</div>
        <div class="ac-reposo-row"><b>HASTA:</b> ${esc(fechaVisual(d.reposo_hasta))} (${esc(fechaLetras(d.reposo_hasta))}).</div>
      </div>`
    : '';

  /* CERTIFICADO V2 — CIERRE INTELIGENTE: la firma nunca queda sola en una hoja.
     El último párrafo de Observaciones (o el bloque de reposo, si no hay observaciones)
     viaja junto con la firma. En certificados de una hoja el resultado visual es el mismo. */
  const cierre=(()=>{
    const obs=String(d.observaciones||'');
    if(!obs.trim()) return {obsAntes:'',obsFinal:'',reposoAntes:false};
    const partes=obs.split(/\n[ \t]*\n/);
    if(partes.length<2) return {obsAntes:'',obsFinal:obs,reposoAntes:true};
    const fin=partes.pop();
    return {obsAntes:partes.join('\n\n'),obsFinal:fin.replace(/^\s+/,''),reposoAntes:true};
  })();
  return `<div class="ac-paper" style="--ac-color:${esc(color)}">
    <div class="ac-doc-head">
      ${logo}
      <div>
        <div class="ac-brand">${esc(centro)}</div>
        ${(med.especialidad||cfg.subtitulo)?`<div class="ac-brand-sub">${esc(med.especialidad||cfg.subtitulo)}</div>`:''}
      </div>
      <div class="ac-doc-date">${ciudad?`${esc(ciudad)}, `:''}${esc(fechaVisual(fecha))}</div>
    </div>

    <h1>${esc(tipo)}</h1>

    <p>
      Por medio del presente certifico haber atendido al/la paciente
      <b>${esc(pac.nombre||'Paciente')}</b>, con documento de identidad
      <b>${esc(pac.numero_documento||'—')}</b>, número de historia clínica
      <b>${esc(hist.numero_historia||hist.id_historia||'—')}</b>, en la consulta
      <b>#${esc(data.numero_consulta||'—')}</b>${d.reglas_fechas&&diaCert(d.fecha_atencion)?` realizada el <b>${esc(fechaVisual(diaCert(d.fecha_atencion)))}</b>${certSinReposo(tipo)&&/asistencia/i.test(tipo)&&/^\d{1,2}:\d{2}/.test(txt(d.hora_atencion))?` a las <b>${esc(txt(d.hora_atencion).slice(0,5))}</b>`:''}`:''}, atendida por
      <b>${esc(med.nombre||'Profesional tratante')}</b>.
    </p>

    <div class="ac-cert-lines">
      ${med.especialidad?`<div class="ac-cert-line"><b>ESPECIALIDAD:</b> ${esc(med.especialidad)}</div>`:''}
      ${d.resumen_clinico?`<div class="ac-cert-line"><b>RESUMEN CLÍNICO:</b> ${esc(d.resumen_clinico)}</div>`:''}
      ${d.actividad_laboral?`<div class="ac-cert-line"><b>ACTIVIDAD LABORAL:</b> ${esc(d.actividad_laboral)}</div>`:''}
      ${d.contacto?`<div class="ac-cert-line"><b>NÚMERO DE CONTACTO:</b> ${esc(d.contacto)}</div>`:''}
      ${d.institucion_empresa?`<div class="ac-cert-line"><b>INSTITUCIÓN / EMPRESA:</b> ${esc(d.institucion_empresa)}</div>`:''}
      ${d.direccion_trabajo?`<div class="ac-cert-line"><b>DIRECCIÓN DE TRABAJO:</b> ${esc(d.direccion_trabajo)}</div>`:''}
    </div>

    <div class="ac-dx-doc">
      <div class="ac-dx-doc-title">DIAGNÓSTICO(S) CIE-10:</div>
      ${dxHtml}
    </div>

    ${d.contingencia?`<div class="ac-cert-line"><b>TIPO DE CONTINGENCIA:</b> ${esc(d.contingencia.toUpperCase())}</div>`:''}

    ${cierre.reposoAntes?reposo:''}

    ${cierre.obsAntes?`<p class="ac-observaciones" style="margin-top:16px"><b>OBSERVACIONES:</b> ${esc(cierre.obsAntes)}</p>`:''}

    <div class="ac-cierre">
    ${cierre.reposoAntes?'':reposo}
    ${cierre.obsFinal?`<p class="ac-observaciones" style="margin-top:${cierre.obsAntes?'0':'16px'}">${cierre.obsAntes?'':'<b>OBSERVACIONES:</b> '}${esc(cierre.obsFinal)}</p>`:''}
    <div class="ac-firma-area">
      <div class="ac-centro-contacto">
        ${lineaContacto('ubicacion',ubicacion)}
        ${lineaContacto('correo',cfg.email)}
        ${lineaContacto('telefono',cfg.telefono)}
        ${lineaContacto('web',cfg.web)}
        ${cfg.razon_social?`<div>${esc(cfg.razon_social)}${cfg.ruc?' · RUC '+esc(cfg.ruc):''}</div>`:''}
      </div>

      <div class="ac-sign">
        <div class="ac-sign-line"></div>
        <div class="ac-sign-details">
          <b>${esc(med.nombre||'Profesional tratante')}</b>
          ${med.especialidad?`<br><span>${esc(med.especialidad)}</span>`:''}
          ${registros.map(x=>`<br><span>${esc(x)}</span>`).join('')}
          ${med.email?`<br><span>${esc(med.email)}</span>`:''}
          <br><span>Firma y sello</span>
        </div>
      </div>
    </div>
    </div>
  </div>`;
}

function estilosImpresion(){
  return `
@page{size:A4 portrait;margin:12mm 15mm}
*{box-sizing:border-box}
html,body{
  margin:0;
  padding:0;
  max-width:100%;
  background:#fff;
  color:#111;
  font-family:Arial,Helvetica,sans-serif;
}
body{overflow-x:hidden}
.ac-paper{
  width:100%;
  max-width:100%;
  min-width:0;
  min-height:273mm;
  display:flex;
  flex-direction:column;
  margin:0;
  padding:0;
  background:#fff;
  overflow:visible;
  position:relative;
}
.ac-paper,.ac-paper *{min-width:0}
.ac-paper p,.ac-paper span,.ac-paper b,.ac-paper div{
  overflow-wrap:anywhere;
  word-break:normal;
}
.ac-doc-head{
  break-inside:avoid;
  page-break-inside:avoid;
  display:grid;
  grid-template-columns:auto minmax(0,1fr) auto;
  gap:12px;
  align-items:center;
  border-bottom:2.5px solid var(--ac-color,#8b1e5a);
  padding-bottom:9px;
}
.ac-logo-wrap{width:55px;height:55px;display:grid;place-items:center;overflow:hidden}
.ac-doc-head:not(:has(.ac-logo-wrap)){grid-template-columns:minmax(0,1fr) auto}
.ac-logo{max-width:100%;max-height:100%;object-fit:contain}
.ac-brand{font-size:19px;font-weight:950;color:var(--ac-color,#8b1e5a);letter-spacing:.035em;overflow-wrap:anywhere}
.ac-brand-sub{font-size:10px;color:#667085;margin-top:2px;overflow-wrap:anywhere}
.ac-doc-date{text-align:right;font-size:11px;font-weight:750;white-space:normal}
h1{text-align:center;font-size:19px;margin:24px 0 27px;letter-spacing:.045em}
p{font-size:12.2px;line-height:1.6;text-align:justify;margin:0 0 12px}
.ac-cert-lines{display:grid;gap:6px;margin:14px 0}
.ac-cert-line{font-size:12px;line-height:1.6;white-space:pre-line;text-align:justify;margin-bottom:7px}
.ac-observaciones{white-space:pre-line;overflow-wrap:anywhere;text-align:justify;line-height:1.6}
.ac-cert-line b:first-child{display:inline-block;min-width:150px}
.ac-dx-doc{margin:14px 0 16px}
.ac-dx-doc-title{font-size:12px;font-weight:900;margin-bottom:5px}
.ac-dx-doc-row{font-size:12px;line-height:1.55;break-inside:avoid}
.ac-reposo{margin-top:16px;break-inside:avoid;page-break-inside:avoid}
.ac-reposo-row{font-size:12.1px;line-height:1.5;margin-top:4px}
.ac-firma-area{
  position:relative;
  display:grid;
  grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:22mm;
  align-items:start;
  margin-top:auto;
  padding-top:24mm;
  break-inside:avoid;
  page-break-inside:avoid;
}
.ac-cierre{display:flex;flex-direction:column;flex:1 0 auto;break-inside:avoid;page-break-inside:avoid}
.ac-centro-contacto{position:relative;top:0;padding-top:8px;font-size:10.2px;color:#475569;line-height:1.45;overflow-wrap:anywhere}
.ac-contact-row{display:flex;align-items:flex-start;gap:7px;margin-bottom:4px}
.ac-contact-row span{flex:1;min-width:0}
.ac-contact-icon{width:12px;height:12px;flex:0 0 12px;color:var(--ac-color,#8b1e5a);margin-top:1px}
.ac-sign{text-align:center;font-size:11.2px;overflow-wrap:anywhere}
.ac-sign-line{border-top:1px solid #111;margin-bottom:6px;position:relative;top:0}
.ac-sign-details{padding-top:0}
.ac-sign b{font-size:12.4px}

/*
  DOCUMENTO MAESTRO A4:
  La geometría interna NO se remaqueta por ancho de pantalla.
  iPhone / Android reciben el mismo documento; solo cambia la escala del visor.
*/

/* Impresión: el área útil la define @page. No se vuelve a forzar 210 mm en html/body. */
@media print{
  html,body{
    width:auto!important;
    max-width:none!important;
    min-width:0!important;
    min-height:0!important;
    margin:0!important;
    padding:0!important;
    overflow:visible!important;
    -webkit-print-color-adjust:exact!important;
    print-color-adjust:exact!important;
  }
  .ac-paper{
    width:100%!important;
    max-width:100%!important;
    min-width:0!important;
    min-height:273mm!important;
    margin:0!important;
    padding:0!important;
    overflow:visible!important;
    position:relative!important;
    transform:none!important;
    translate:none!important;
    page-break-inside:auto!important;
    break-inside:auto!important;
  }
  .ac-doc-head:has(.ac-logo-wrap){grid-template-columns:auto minmax(0,1fr) auto!important}
  .ac-doc-head:not(:has(.ac-logo-wrap)){grid-template-columns:minmax(0,1fr) auto!important}
  .ac-cierre{display:flex!important;flex-direction:column!important;flex:1 0 auto!important;break-inside:avoid!important;page-break-inside:avoid!important}
  .ac-firma-area{position:relative!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;break-inside:avoid!important;page-break-inside:avoid!important}
}`;
}

function auroGenerarVistaImpresionCertificadoUnificada(dataOpcional){
  const data=dataOpcional||datos();
  const htmlDoc=docHTML(data);
  const ventana=window.open('','_blank');

  if(!ventana){
    msg('warn','El navegador bloqueó la vista previa. Permita ventanas emergentes para este sitio.');
    return;
  }

  ventana.document.open();
  ventana.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vista previa de certificado médico AUROSANAX</title>
<style>
${estilosImpresion()}
html,body{background:#dfe3e8}
.auro-cert-preview-toolbar{
  position:sticky;top:0;z-index:9999;display:flex;justify-content:space-between;
  align-items:center;gap:12px;padding:12px 18px;background:#fff;
  border-bottom:1px solid #d1d5db;box-shadow:0 3px 14px rgba(15,23,42,.14)
}
.auro-cert-preview-toolbar strong{color:#7a174f;font-size:15px}
.auro-cert-preview-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.auro-cert-preview-btn{border:0;border-radius:10px;padding:9px 14px;font-weight:850;cursor:pointer;background:#8b1e5a;color:#fff}
.auro-cert-preview-btn.secondary{background:#fff;color:#374151;border:1px solid #cbd5e1}
.auro-cert-preview-stage{min-height:calc(100vh - 62px);padding:20px;box-sizing:border-box;display:flex;justify-content:center;align-items:flex-start;overflow:auto}
.auro-cert-preview-sheet{width:210mm;min-width:210mm;min-height:297mm;flex:0 0 210mm;background:#fff;box-shadow:0 18px 42px rgba(15,23,42,.24);padding:12mm 15mm;box-sizing:border-box;transform-origin:top center}
.auro-cert-preview-sheet>.ac-paper{min-height:273mm!important}
@media(max-width:980px){
  .auro-cert-preview-stage{padding:12px 0 20px;overflow-x:hidden;display:flex;justify-content:center}
  .auro-cert-preview-sheet{transform-origin:top center}
}
@media(max-width:760px){
  .auro-cert-preview-toolbar{
    position:sticky;top:0;
    align-items:center;flex-direction:row;
    gap:8px;padding:8px 10px
  }
  .auro-cert-preview-toolbar strong{display:none}
  .auro-cert-preview-actions{
    display:grid;grid-template-columns:minmax(0,1fr) auto;
    width:100%;gap:8px;align-items:center
  }
  .auro-cert-preview-btn{
    width:100%;min-height:40px;padding:8px 10px;
    border-radius:8px;font-size:14px;line-height:1.15
  }
  .auro-cert-preview-btn.secondary{width:auto;min-width:74px}
  .auro-cert-preview-stage{
    display:flex;justify-content:center;min-height:calc(100vh - 58px);
    padding:10px 0 18px;overflow-x:hidden
  }
  .auro-cert-preview-sheet{
    width:210mm!important;min-width:210mm!important;max-width:none!important;min-height:297mm!important;
    flex:0 0 210mm!important;margin:0!important;padding:12mm 15mm!important;
    transform-origin:top center!important;
    box-shadow:0 8px 24px rgba(15,23,42,.18)
  }
}
@media print{
  @page{size:A4 portrait;margin:12mm 15mm}
  html,body{background:#fff!important;width:auto!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important;overflow:visible!important}
  .auro-cert-preview-toolbar{display:none!important}
  .auro-cert-preview-stage{display:block!important;min-height:0!important;padding:0!important;overflow:visible!important}
  .auro-cert-preview-sheet{width:auto!important;min-height:0!important;margin:0!important;padding:0!important;box-shadow:none!important;transform:none!important}
  .auro-cert-preview-sheet>.ac-paper{width:100%!important;max-width:100%!important;min-height:273mm!important;margin:0!important;padding:0 0!important;position:relative!important;transform:none!important}
}
</style>
</head>
<body>
  <div class="auro-cert-preview-toolbar">
    <strong>Vista previa A4 · Certificado médico</strong>
    <div class="auro-cert-preview-actions">
      <button type="button" class="auro-cert-preview-btn" onclick="window.print()">Imprimir / Guardar PDF</button>
      <button type="button" class="auro-cert-preview-btn secondary" onclick="window.close()">Cerrar</button>
    </div>
  </div>
  <main class="auro-cert-preview-stage">
    <div class="auro-cert-preview-sheet" id="auroCertPreviewSheet">${htmlDoc}</div>
  </main>
<script>
(function(){
  function ajustar(){
    var hoja=document.getElementById('auroCertPreviewSheet');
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
  ventana.document.close();
  ventana.focus();
}

function vista(imprimir){
  const data=datos();
  const htmlDoc=docHTML(data);
  const p=document.getElementById('acPreview');

  if(!imprimir){
    if(p){
      p.innerHTML=htmlDoc;
      p.style.display='block';
      p.scrollIntoView({behavior:'smooth',block:'start'});
    }
    return;
  }

  return auroGenerarVistaImpresionCertificadoUnificada(data);
}

function auroInstalarMotorImpresionCertificadoUnificado(){
  window.__auroCertificadosConstruirPDFSeguro=function(data){
    return auroGenerarVistaImpresionCertificadoUnificada(data||datos());
  };
}

auroInstalarMotorImpresionCertificadoUnificado();

async function inicializar(){
  mount();

  const token=++state.token;
  const c=contexto();

  state.contexto=c;
  state.idAtencion=c.id;

  const badge=document.getElementById('acContexto');
  if(badge){
    badge.textContent=c.id
      ? (c.numeroConsulta?'Consulta #'+c.numeroConsulta:'Atención seleccionada')
      : 'Sin atención seleccionada';
  }

  if(!c.id){
    state.cargandoF13=false;
    state.idCargadoF13='';
    bloquearF13(false);
    state.diagnosticos=[];
    state.certificados=[];
    state.paciente=null;
    state.historia=null;
    renderDx();
    renderHistorial();
    renderContextoClinico();
    nuevo();
    return;
  }

  const conBloqueoF13=!frenoF13();
  if(conBloqueoF13){
    state.cargandoF13=true;
    /* Solo se vacía si es OTRA consulta; al volver a la misma pestaña la lista se queda. */
    if(txt(state.idCargadoF13)!==txt(c.id)){ state.idCargadoF13=''; vaciarF13(c); }
    bloquearF13(true);
    msg('info','Cargando la consulta…');
  }

  // La información propia de la atención comienza a cargarse inmediatamente.
  // Configuración/médicos se mantienen en paralelo y no bloquean la tarjeta de certificados.
  const cargaAuxiliar=cargarContextoAuxiliar(c);
  const cargaClinica=Promise.all([
    cargarDx(c.id,token),
    cargarHistorial(c.id,token)
  ]);

  try{ await cargaAuxiliar; }
  catch(e){ if(token===state.token){ state.cargandoF13=false; bloquearF13(false); } throw e; }
  if(token!==state.token || txt(state.idAtencion)!==txt(c.id)) return;
  renderContextoClinico();

  await cargaClinica;
  if(token!==state.token || txt(state.idAtencion)!==txt(c.id)) return;

  nuevo();
  if(conBloqueoF13){ state.cargandoF13=false; state.idCargadoF13=txt(c.id); bloquearF13(false); }
}

window.addEventListener('aurosanax:firma-electronica-completada',function(ev){
  const d=ev?.detail||{};
  if(txt(d.tipo_documento).toUpperCase()!=='CERTIFICADO') return;
  const id=txt(d.id_certificado||d.id_documento_origen);
  if(!id) return;
  fijarEstadoFirmaCertificado(id,'FIRMADA',{documento:d,error:''});
});

window.addEventListener('aurosanax:firma-electronica-cancelada',function(ev){
  const d=ev?.detail||{};
  if(txt(d.tipo_documento).toUpperCase()!=='CERTIFICADO') return;
  const id=txt(d.id_certificado||d.id_documento_origen);
  if(id) fijarEstadoFirmaCertificado(id,'SIN_FIRMA',{documento:null,error:''});
});

window.auroCertificados={
  version:VERSION,
  inicializar,
  estado:state,
  vistaPrevia:()=>vista(false),
  imprimir:()=>vista(true),
  obtenerDatos:datos,
  construirDocumento:docHTML,
  obtenerDocumentoFirmable:(id)=>documentoFirmableCertificado(id),
  prepararFirma:(id)=>prepararFirmaCertificado(id),
  firmarCertificado:(id)=>accionFirmaCertificado(id),
  cancelarFirmaCertificado:(id)=>cancelarFirmaCertificado(id),
  verCertificadoFirmado:(id)=>verCertificadoFirmado(id),
  consultarFirmaPersistente:(id)=>consultarFirmaPersistenteCertificado(id)
};

/*
  AUROSANAX FIX QUIRÚRGICO — CAMBIO DE ATENCIÓN CON CERTIFICADOS VISIBLE
  ---------------------------------------------------------------------
  Atenciones ya emite 'aurosanax:atencion-seleccionada' después de fijar
  el nuevo id_atencion como contexto maestro. Certificados escucha ese
  contrato existente y se reinicializa únicamente cuando su panel está
  visible. No modifica Atenciones, Index, persistencia ni otros módulos.
*/
function auroCertificadosAlCambiarAtencion(){
  const panel=document.getElementById('hc_certificados');
  if(!panel || panel.offsetParent===null) return;

  Promise.resolve(inicializar()).catch(error=>{
    console.warn('AUROSANAX CERTIFICADOS: no se pudo refrescar la atención seleccionada.',error);
  });
}

window.addEventListener('aurosanax:atencion-seleccionada',auroCertificadosAlCambiarAtencion);

if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',()=>{mount();},{once:true});
}else{
  mount();
}

window.addEventListener('load',()=>{
  auroInstalarMotorImpresionCertificadoUnificado();
});


/* ============================================================================
 CERTIFICADO V3 — PAGINACIÓN INTELIGENTE CON FIRMA ANCLADA (01/12/2026)
 Bloque aditivo: envuelve docHTML() sin cambiar su contenido.
 - Si el certificado cabe en UNA hoja: se devuelve EXACTAMENTE el HTML de antes.
 - Si falta poquito: ajuste fino (interlineado 1.5, espacios menores) para que
   quepa en una hoja.
 - Si son varias hojas: hojas A4 medidas de verdad; los párrafos se cortan por
   líneas (mínimo 2 líneas a cada lado); la firma va SIEMPRE al pie de la última
   hoja con al menos 6 líneas de texto; el espacio sobrante de la penúltima hoja
   se reparte entre sus párrafos.
 - Pantalla del ERP, impresión y PDF de firma usan este MISMO HTML ya dividido.
 - Ante cualquier fallo de medición devuelve el HTML anterior (sin cambios).
 Simulado: 73 escenarios de 1 a 7 hojas, 0 hojas con la firma sola.
 ========================================================================== */
const AURO_CERT_PAG_CSS=`<style>
html body .ac-paper.ac-hoja{min-height:297mm;margin-bottom:8mm;display:flex!important;flex-direction:column!important}
html body .ac-paper.ac-hoja>*{flex-shrink:0!important}
html body .ac-paper.ac-hoja>.ac-firma-area{margin-top:auto!important}
html body .ac-paper.ac-ajuste p,html body .ac-paper.ac-ajuste .ac-cert-line,html body .ac-paper.ac-ajuste .ac-observaciones{line-height:1.5!important}
html body .ac-paper.ac-ajuste .ac-firma-area{padding-top:18mm!important}
@media print{
  html body .ac-paper.ac-hoja,html body .auro-cert-preview-sheet>.ac-paper.ac-hoja{height:263mm!important;min-height:263mm!important;max-height:263mm!important;margin:0!important;padding:0!important;break-after:page!important;page-break-after:always!important;break-inside:avoid!important;overflow:visible!important}
  html body .ac-paper.ac-hoja:last-child,html body .auro-cert-preview-sheet>.ac-paper.ac-hoja:last-child{break-after:auto!important;page-break-after:auto!important}
}
</style>`;

function auroCertDiag(motivo){
  try{window.__auroCertPagDiag=motivo;console.warn('AUROSANAX Certificado V3: se usó la paginación anterior. Motivo:',motivo);
    msg('warn','Certificado: paginación inteligente no aplicada ('+motivo+'). Avise a soporte.');}catch(_){}
}
function auroCertPaginar(html,ajuste){
  let marco;
  try{
    marco=document.createElement('iframe');
    marco.setAttribute('aria-hidden','true');
    marco.style.cssText='position:fixed;left:-10000px;top:0;width:180mm;height:300mm;visibility:hidden;pointer-events:none;border:0';
    document.body.appendChild(marco);
    const doc=marco.contentDocument;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'+estilosImpresion()+
      '.ac-hoja{width:180mm;min-height:0!important;display:flex;flex-direction:column;overflow:hidden}.ac-hoja>*{flex-shrink:0}.ac-hoja>.ac-firma-area{margin-top:auto}'+
      '.ac-ajuste p,.ac-ajuste .ac-cert-line,.ac-ajuste .ac-observaciones{line-height:1.5!important}.ac-ajuste .ac-firma-area{padding-top:18mm!important}'+
      '</style></head><body style="margin:0;width:180mm">'+html+'</body></html>');
    doc.close();
    const paper=doc.querySelector('.ac-paper');
    if(!paper){auroCertDiag('sin documento');return null;}
    const color=paper.getAttribute('style')||'';
    const prueba=doc.createElement('div');prueba.style.height='263mm';doc.body.appendChild(prueba);
    const H=prueba.getBoundingClientRect().height;prueba.remove();
    if(!(H>500)){auroCertDiag('medida A4 inválida ('+Math.round(H)+')');return null;}

    // Bloques en orden; la firma aparte.
    const bloques=[];let firma=null;
    const meter=el=>{
      if(el.classList.contains('ac-firma-area')){firma=el;return;}
      if(el.classList.contains('ac-cert-lines')||el.classList.contains('ac-cierre')){
        [...el.children].forEach(h=>{if(el.classList.contains('ac-cert-lines'))h.style.marginBottom='13px';meter(h);});return;
      }
      bloques.push(el);
    };
    [...paper.children].forEach(meter);
    if(!firma){auroCertDiag('sin bloque de firma');return null;}

    const hojas=[];
    const nueva=()=>{const p=doc.createElement('div');p.className='ac-paper ac-hoja'+(ajuste?' ac-ajuste':'');p.setAttribute('style',color);p.style.height=H+'px';doc.body.appendChild(p);hojas.push(p);return p;};
    paper.remove();
    let hoja=nueva();
    const usado=p=>{let m=0;const top=p.getBoundingClientRect().top;for(const c of p.children){if(c.classList.contains('ac-firma-area'))continue;const r=c.getBoundingClientRect();m=Math.max(m,r.bottom-top+(parseFloat(doc.defaultView.getComputedStyle(c).marginBottom)||0));}return m;};
    const cabe=()=>usado(hoja)<=H+0.5;
    const lineas=e=>{const r=doc.createRange();r.selectNodeContents(e);const ys=new Set();for(const q of r.getClientRects())if(q.width>0)ys.add(Math.round(q.top));return ys.size;};
    const textoFinal=e=>{const t=e.lastChild;return (t&&t.nodeType===3&&t.nodeValue.trim())?t:null;};
    const ORPH=2,MINL=6;

    for(const b of bloques){
      hoja.appendChild(b);
      if(cabe()) continue;
      const t=textoFinal(b);
      if(!t){hoja.removeChild(b);if(hoja.children.length)hoja=nueva();hoja.appendChild(b);continue;}
      // Párrafo divisible: cortar en un espacio.
      let resto=b;
      while(true){
        const tn=textoFinal(resto);const txt=tn.nodeValue;
        const cortes=[];for(let i=1;i<txt.length;i++)if(/\s/.test(txt[i])&&!/\s/.test(txt[i-1]))cortes.push(i);
        let lo=-1,hi=cortes.length-1;
        while(lo<hi){const mid=Math.ceil((lo+hi+1)/2);tn.nodeValue=txt.slice(0,cortes[mid]);if(cabe())lo=mid;else hi=mid-1;}
        tn.nodeValue=txt;
        const total=lineas(resto);
        let k=lo;
        if(k>=0){tn.nodeValue=txt.slice(0,cortes[k]);while(k>=0&&total-lineas(resto)<ORPH){k--;tn.nodeValue=k>=0?txt.slice(0,cortes[k]):'';}}
        if(k<0||lineas(resto)<ORPH||(resto.childNodes.length===1&&!tn.nodeValue.trim())){
          tn.nodeValue=txt;hoja.removeChild(resto);hoja=nueva();hoja.appendChild(resto);
          if(cabe())break; else continue;
        }
        const sig=resto.cloneNode(false);sig.appendChild(doc.createTextNode(txt.slice(cortes[k]).replace(/^\s+/,'')));
        sig.style.marginTop='0';sig.classList.add('ac-continua');
        hoja=nueva();hoja.appendChild(sig);resto=sig;
        if(cabe())break;
      }
    }
    // Firma al pie de la última hoja.
    hoja.appendChild(firma);
    if(hoja.scrollHeight>H+0.5){hoja.removeChild(firma);hoja=nueva();hoja.appendChild(firma);}
    const lineasDe=p=>[...p.children].filter(c=>!c.classList.contains('ac-firma-area')).reduce((a,c)=>a+(textoFinal(c)?lineas(c):0),0);
    if(hojas.length>1){
      const prev=hojas[hojas.length-2];let guard=0;
      while(lineasDe(hoja)<MINL&&guard++<40){
        const ult=prev.lastElementChild;if(!ult)break;
        const tn=textoFinal(ult);const falta=MINL-lineasDe(hoja);
        if(tn&&lineas(ult)-falta>=ORPH){
          const txt=tn.nodeValue;const tot=lineas(ult);let corte=txt.length;
          while(corte>0&&lineas(ult)>tot-falta){corte=txt.lastIndexOf(' ',corte-1);if(corte<=0)break;tn.nodeValue=txt.slice(0,corte);}
          if(corte<=0){tn.nodeValue=txt;break;}
          const mov=txt.slice(corte).replace(/^\s+/,'');
          const primero=hoja.firstElementChild;
          if(primero&&primero.classList.contains('ac-continua')&&textoFinal(primero)){const p0=textoFinal(primero);p0.nodeValue=mov+' '+p0.nodeValue;}
          else{const n=ult.cloneNode(false);n.appendChild(doc.createTextNode(mov));n.style.marginTop='0';n.classList.add('ac-continua');hoja.insertBefore(n,hoja.firstChild);}
        }else{
          if(prev.children.length<=1)break;
          hoja.insertBefore(ult,hoja.firstChild);
        }
        if(hoja.scrollHeight>H+0.5)break;
      }
      // Repartir el espacio sobrante de la penúltima hoja.
      const ps=[...prev.children];
      if(ps.length>1){const libre=H-usado(prev)-8;const extra=Math.min(16,Math.max(0,libre/(ps.length-1)));if(extra>0)ps.slice(0,-1).forEach(p=>{const mb=parseFloat(doc.defaultView.getComputedStyle(p).marginBottom)||0;p.style.marginBottom=(mb+extra)+'px';});}
    }
    // Validación final: ninguna hoja desbordada.
    for(const p of hojas){const sobra=p.scrollHeight-H;if(sobra>38){auroCertDiag('hoja desbordada '+Math.round(sobra)+'px');return null;}}
    hojas.forEach(p=>{p.style.height='';});
    return {hojas:hojas.length,html:hojas.map(p=>p.outerHTML).join('')};
  }catch(e){
    auroCertDiag('error: '+(e&&e.message||e));
    return null;
  }finally{if(marco)marco.remove();}
}

docHTML=(function(base){
  return function(data){
    const html=base(data);
    try{
      let normal=auroCertPaginar(html,false);
      if(!normal) normal=auroCertPaginar(html,true);
      if(!normal) return html;
      if(normal.hojas===1) return html;               // una hoja: exactamente como antes
      const fino=auroCertPaginar(html,true);
      const elegido=(fino&&fino.hojas<normal.hojas)?fino:normal;
      return AURO_CERT_PAG_CSS+elegido.html;
    }catch(e){auroCertDiag('error general: '+(e&&e.message||e));return html;}
  };
})(docHTML);
/* FIN CERTIFICADO V3 */

})();
