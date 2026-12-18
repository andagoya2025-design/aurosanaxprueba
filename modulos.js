/* ============================================================
   AUROSANAX · modulos.js · 1.4.0 (18/12/2026)
   1.4.0: (a) quita del ERP la tarjeta «Abrir Módulos» (se entra por Configuración › Seguridad › Módulos);
          (b) cada módulo también respeta el permiso del USUARIO (Seguridad › Usuarios › Permisos de acceso:
              «Módulo: Obstetricia/Pediatría/Mastología/Estética»). Sin sesión o sin dato = se ve (como antes).
              FRENO: localStorage auro_modulos_permisos = no → vuelve a mandar solo el interruptor de la clínica;
          (c) tarjeta «Recetas y documentos» con diseño premium (solo estilo, mismos datos y mismas claves).
   1.3.0: los interruptores se movieron a Configuración › Seguridad › Módulos (modulos_panel.js).
          Aquí queda una tarjeta corta con el enlace. FRENO: localStorage auro_modulos_en_config = no
          → vuelve la tarjeta con los interruptores como antes.
   1.2.0: interruptor de Mastología.
   1.1.0: tarjeta «Recetas y documentos» (edad, representante y peso en recetas de menores).
   Encender / suspender módulos de la historia clínica desde Configuración.
   - Vale para toda la clínica. Por defecto TODOS encendidos.
   - Apagado: el módulo desaparece del menú «Atención activa» y de las
     pestañas de la historia. NO se borra ningún dato.
   - Solo el administrador ve y usa los interruptores.
   - Se guarda en la pestaña «configuracion» (clave modulo_<nombre>_activo = SI/NO).
   Para quitarlo: borrar su <script>. Todo vuelve a verse como antes.
============================================================ */
(function(){
'use strict';
if(window.AuroModulos)return;
const MODULOS=[
  {id:'obstetricia',panel:'hc_obstetricia',nombre:'Obstetricia',icono:'bi-person-hearts',desc:'Control prenatal por atención.'},
  {id:'pediatria',panel:'hc_pediatria',nombre:'Pediatría',icono:'bi-balloon-heart',desc:'Niños y adolescentes: crecimiento, desarrollo, vacunas.'},
  {id:'mastologia',panel:'hc_mastologia',nombre:'Mastología',icono:'bi-gender-female',desc:'Mapa de mamas, BI-RADS, biopsia y tamizaje.'},
  {id:'estetica',panel:'hc_estetica',nombre:'Estética',icono:'bi-stars',desc:'Evaluación estética funcional por atención.'}
];
const txt=v=>String(v??'').trim();
let config=null;
const clave=id=>`modulo_${id}_activo`;
function activoClinica(id){const c=config||window.auroConfiguracionCentro||{};const v=txt(c[clave(id)]).toUpperCase();return v!=='NO'}
/* Permiso del usuario conectado. Sin sesión, sin rol o con error: se permite (la seguridad no bloquea el trabajo). */
function permitido(id){
  try{
    if(localStorage.getItem('auro_modulos_permisos')==='no')return true;
    const sg=window.AUROSANAX_SEGURIDAD;
    if(!sg||typeof sg.obtenerUsuario!=='function'||typeof sg.tienePermiso!=='function')return true;
    const u=sg.obtenerUsuario();
    if(!u||!txt(u.rol))return true;
    return sg.tienePermiso('modulo_'+id,u)!==false
  }catch(_){return true}
}
function activo(id){return activoClinica(id)&&permitido(id)}
function api(){try{return txt((typeof API_URL!=='undefined'&&API_URL)||window.API_URL||'')}catch(_){return txt(window.API_URL||'')}}
function rol(){
  for(const k of ['aurosanax_seguridad_sesion','aurosanax_seguridad_usuario']){
    try{const o=JSON.parse(sessionStorage.getItem(k)||'null');const r=txt(o?.rol||o?.usuario?.rol).toUpperCase();if(r)return r}catch(_){}
  }
  return ''
}
function aplicar(){
  MODULOS.forEach(m=>{
    const on=activo(m.id);
    document.querySelectorAll(`.menu-attention button[onclick*="'${m.panel}'"],.clinical-tabs button[onclick*="'${m.panel}'"]`).forEach(b=>{
      b.style.display=on?'':'none';b.setAttribute('aria-hidden',on?'false':'true')
    });
    const panel=document.getElementById(m.panel);
    if(panel&&!on&&panel.classList.contains('active')){
      try{const b=[...document.querySelectorAll('.clinical-tabs button')].find(x=>(x.getAttribute('onclick')||'').includes("'hc_datos'"));if(typeof window.showClinicalTab==='function')window.showClinicalTab('hc_datos',b)}catch(_){}
    }
  });
  pintarTarjeta()
}
async function cargar(){
  try{
    if(window.auroConfiguracionCentro&&typeof window.auroConfiguracionCentro==='object'){config=Object.assign({},window.auroConfiguracionCentro)}
    else if(api()){const r=await fetch(`${api()}?accion=obtenerConfiguracion&t=${Date.now()}`);const j=await r.json();if(j&&typeof j==='object'&&!Array.isArray(j))config=j}
  }catch(e){console.warn('AUROSANAX MÓDULOS:',e)}
  aplicar()
}
async function cambiar(id,encender){
  const m=MODULOS.find(x=>x.id===id);if(!m)return;
  const texto=encender?`¿Encender ${m.nombre}? Volverá a aparecer en la historia clínica con todos sus datos.`:`¿Suspender ${m.nombre}? Desaparecerá del menú y de la historia clínica. Sus datos NO se borran y puede encenderlo cuando quiera.`;
  const ok=await (typeof window.auroConfirmarPremiumV1==='function'?window.auroConfirmarPremiumV1(texto,{textoSi:encender?'Encender':'Suspender',textoNo:'Cancelar'}):Promise.resolve(confirm(texto)));
  if(!ok){pintarTarjeta();return}
  try{
    const r=await fetch(api(),{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({accion:'guardarConfiguracion',data:{clave:clave(id),valor:encender?'SI':'NO',descripcion:`Módulo ${m.nombre} visible en la historia clínica (SI/NO)`,modulo:'modulos',tipo_dato:'texto',estado:'Activo'}})});
    let j=null;try{j=await r.json()}catch(_){}
    if(!j||j.success===false)throw new Error((j&&j.message)||'El servidor no confirmó el cambio.');
    config=Object.assign({},config||{},{[clave(id)]:encender?'SI':'NO'});
    if(window.auroConfiguracionCentro&&typeof window.auroConfiguracionCentro==='object')window.auroConfiguracionCentro[clave(id)]=encender?'SI':'NO';
    aplicar();
    try{window.dispatchEvent(new CustomEvent('aurosanax:modulos-cambiados',{detail:{id,activo:encender}}))}catch(_){}
    if(typeof window.auroAvisoPremiumV1==='function')window.auroAvisoPremiumV1(`${m.nombre} ${encender?'encendido':'suspendido'} correctamente.`);
  }catch(e){
    pintarTarjeta();
    if(typeof window.auroAvisoPremiumV1==='function')window.auroAvisoPremiumV1('No se guardó el cambio: '+e.message,{titulo:'Módulos',icono:'❌',color:'#b91c1c'});
  }
}
function pintarTarjeta(){
  const pantalla=document.getElementById('configuracion');if(!pantalla)return;
  let box=document.getElementById('auroModulosCard');
  if(rol()!=='ADMINISTRADOR'){if(box)box.remove();return}
  if(!box){
    if(!document.getElementById('auroModulosCSS')){const st=document.createElement('style');st.id='auroModulosCSS';st.textContent='#auroModulosCard{margin-top:16px}#auroModulosCard .aum-lista{display:grid;gap:10px}#auroModulosCard .aum-item{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #e5e7eb;border-radius:16px;padding:12px 14px;background:#fff}#auroModulosCard .aum-item b{display:block}#auroModulosCard .aum-item small{color:#64748b}#auroModulosCard .aum-item.off{background:#f8fafc;opacity:.85}#auroModulosCard .aum-switch{position:relative;width:52px;height:30px;flex:0 0 auto}#auroModulosCard .aum-switch input{opacity:0;width:0;height:0}#auroModulosCard .aum-slider{position:absolute;inset:0;border-radius:999px;background:#cbd5e1;transition:.2s;cursor:pointer}#auroModulosCard .aum-slider:before{content:"";position:absolute;width:24px;height:24px;left:3px;top:3px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2);transition:.2s}#auroModulosCard input:checked+.aum-slider{background:#15803d}#auroModulosCard input:checked+.aum-slider:before{transform:translateX(22px)}';document.head.appendChild(st)}
    box=document.createElement('div');box.id='auroModulosCard';box.className='cardx p-4';
    (pantalla.querySelector('.cardx')||pantalla).insertAdjacentElement('afterend',box);
  }
  let enConfig=true;try{enConfig=localStorage.getItem('auro_modulos_en_config')!=='no'}catch(_){}
  if(enConfig){
    /* 1.4.0: ya no se muestra la tarjeta ni el botón. Se conserva el contenedor oculto como ancla de las tarjetas siguientes. */
    box.innerHTML='';box.style.display='none';box.setAttribute('aria-hidden','true');
    pintarTarjetaRecetas();return
  }
  box.innerHTML=`<h5 class="fw-bold mb-1"><i class="bi bi-toggles me-2"></i>Módulos de la historia clínica</h5><p class="text-muted mb-3">Encienda o suspenda módulos para toda la clínica. Suspender solo los oculta: <b>no se borra ningún dato</b>.</p><div class="aum-lista">${MODULOS.map(m=>{const on=activo(m.id);return `<div class="aum-item ${on?'':'off'}"><div><b><i class="bi ${m.icono} me-1"></i>${m.nombre}</b><small>${on?'Encendido':'Suspendido'} · ${m.desc}</small></div><label class="aum-switch" title="${on?'Suspender':'Encender'} ${m.nombre}"><input type="checkbox" data-modulo="${m.id}" ${on?'checked':''}><span class="aum-slider"></span></label></div>`}).join('')}</div>`;
  box.querySelectorAll('input[data-modulo]').forEach(i=>i.addEventListener('change',()=>cambiar(i.dataset.modulo,i.checked)));
  pintarTarjetaRecetas()
}
/* ---------- Recetas y documentos (solo administrador) ---------- */
const OPC_RECETA=[
  {clave:'documentos_edad_formato',titulo:'Edad en recetas y documentos',def:'ANIOS',desc:'En menores de 5 años siempre sale en años y meses (menores de 1 año: meses y días).',ops:[['ANIOS','Solo años (ej. 45 años)'],['ANIOS_MESES','Años y meses (ej. 45 años 3 meses)'],['COMPLETA','Años, meses y días (ej. 45 años 3 meses 12 días)']]},
  {clave:'receta_menores_representante',titulo:'Representante en la receta de un menor',def:'MENORES_12',desc:'De 12 a 17 años cuenta si en Pediatría se anotó quién lo acompaña hoy.',ops:[['MENORES_12','Menores de 12 siempre · de 12 a 17 solo si vino acompañado'],['TODOS_MENORES','En todos los menores de 18'],['NUNCA','Nunca']]},
  {clave:'receta_menores_peso',titulo:'Peso en la receta de un menor',def:'MENORES_12',desc:'Se toma del Examen físico de la misma atención.',ops:[['MENORES_12','Menores de 12 años'],['TODOS_MENORES','En todos los menores de 18'],['NUNCA','Nunca']]}
];
function valorReceta(o){const c=config||window.auroConfiguracionCentro||{};const v=txt(c[o.clave]).toUpperCase();return o.ops.some(x=>x[0]===v)?v:o.def}
async function guardarReceta(clave,valor,sel){
  const o=OPC_RECETA.find(x=>x.clave===clave);if(!o)return;
  sel.disabled=true;
  try{
    const r=await fetch(api(),{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({accion:'guardarConfiguracion',data:{clave,valor,descripcion:o.titulo,modulo:'recetas',tipo_dato:'texto',estado:'Activo'}})});
    let j=null;try{j=await r.json()}catch(_){}
    if(!j||j.success===false)throw new Error((j&&j.message)||'El servidor no confirmó el cambio.');
    config=Object.assign({},config||{},{[clave]:valor});
    if(window.auroConfiguracionCentro&&typeof window.auroConfiguracionCentro==='object')window.auroConfiguracionCentro[clave]=valor;
    if(typeof window.auroAvisoPremiumV1==='function')window.auroAvisoPremiumV1('Guardado: '+o.titulo+'.');
  }catch(e){
    sel.value=valorReceta(o);
    if(typeof window.auroAvisoPremiumV1==='function')window.auroAvisoPremiumV1('No se guardó el cambio: '+e.message,{titulo:'Recetas',icono:'❌',color:'#b91c1c'});
  }finally{sel.disabled=false}
}
function pintarTarjetaRecetas(){
  const pantalla=document.getElementById('configuracion');if(!pantalla)return;
  let box=document.getElementById('auroRecetasConfigCard');
  if(rol()!=='ADMINISTRADOR'){if(box)box.remove();return}
  const ancla=document.getElementById('auroModulosCard');if(!ancla)return;
  if(!box){
    if(!document.getElementById('auroRecetasConfigCSS')){const st=document.createElement('style');st.id='auroRecetasConfigCSS';st.textContent=[
'#auroRecetasConfigCard{margin-top:16px}',
'#auroRecetasConfigCard .arc-cab{display:flex;align-items:center;gap:14px;margin-bottom:18px}',
'#auroRecetasConfigCard .arc-ico{flex:0 0 auto;width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:21px;color:#fff;background:linear-gradient(135deg,var(--primary,#8b1e5a),var(--primary-2,#c23b83));box-shadow:0 7px 18px rgba(139,30,90,.2)}',
'#auroRecetasConfigCard .arc-cab h5{margin:0;font-size:20px;font-weight:800;color:#1f2937}',
'#auroRecetasConfigCard .arc-cab p{margin:3px 0 0;font-size:14px;line-height:1.45;color:#475569}',
'#auroRecetasConfigCard .arc-lista{display:grid;gap:12px}',
'#auroRecetasConfigCard .arc-item{display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);gap:22px;align-items:start;border:1px solid #e5e7eb;border-radius:18px;padding:16px 18px;background:#fff;box-shadow:0 2px 10px rgba(15,23,42,.04)}',
'#auroRecetasConfigCard .arc-item>div:first-child b{display:block;margin:0 0 4px;font-size:15px;font-weight:800;color:#1f2937}',
'#auroRecetasConfigCard .arc-item>div:first-child small{display:block;font-size:13.5px;line-height:1.5;color:#475569}',
'#auroRecetasConfigCard .arc-item select,#auroRecetasConfigCard .arc-item textarea{display:block;width:100%;min-height:46px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;font-size:14px;color:#1f2937}',
'#auroRecetasConfigCard .arc-item textarea{min-height:120px;line-height:1.5;resize:vertical}',
'#auroRecetasConfigCard .arc-item select:focus,#auroRecetasConfigCard .arc-item textarea:focus{outline:3px solid rgba(194,59,131,.18);border-color:#c23b83}',
'#auroRecetasConfigCard .arc-item .btn-soft{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:10px;padding:10px 22px;border:0;border-radius:14px;font-size:14px;font-weight:800;color:#fff;background:linear-gradient(135deg,var(--primary,#8b1e5a),var(--primary-2,#c23b83));box-shadow:0 7px 18px rgba(139,30,90,.18)}',
'#auroRecetasConfigCard .arc-item .btn-soft:disabled{opacity:.6;cursor:wait}',
'@media(max-width:760px){#auroRecetasConfigCard .arc-item{grid-template-columns:minmax(0,1fr);gap:12px;padding:14px}#auroRecetasConfigCard .arc-cab h5{font-size:18px}}'
].join('');document.head.appendChild(st)}
    box=document.createElement('div');box.id='auroRecetasConfigCard';box.className='cardx p-4';
    ancla.insertAdjacentElement('afterend',box);
  }
  box.innerHTML=`<div class="arc-cab"><span class="arc-ico"><i class="bi bi-prescription2"></i></span><div><h5>Recetas y documentos</h5><p>Cómo sale la edad y qué datos se agregan en la receta de un menor. A los adultos solo les afecta el formato de la edad.</p></div></div><div class="arc-lista">${OPC_RECETA.map(o=>{const v=valorReceta(o);return `<div class="arc-item"><div><b>${o.titulo}</b><small>${o.desc}</small></div><div><select data-clave="${o.clave}" aria-label="${o.titulo}">${o.ops.map(([k,t])=>`<option value="${k}" ${k===v?'selected':''}>${t}</option>`).join('')}</select></div></div>`}).join('')}</div>`;
  box.querySelectorAll('select[data-clave]').forEach(sel=>sel.addEventListener('change',()=>guardarReceta(sel.dataset.clave,sel.value,sel)))
}
window.AuroModulos={version:'1.4.0',activo,activoClinica,permitido,aplicar,cargar,lista:()=>MODULOS.map(m=>({id:m.id,nombre:m.nombre,activo:activo(m.id),clinica:activoClinica(m.id)}))};
function iniciar(){
  aplicar();
  /* VELOCIDAD: usa la configuración que la página ya carga; solo la pide si a los 10 s no llegó. */
  let n=0;const t=setInterval(()=>{n++;if(window.auroConfiguracionCentro&&!config){config=Object.assign({},window.auroConfiguracionCentro);aplicar();clearInterval(t);return}if(n>=20){clearInterval(t);if(!config)cargar()}},500);
  const o=window.showScreen;if(typeof o==='function'&&!o.__auroModulos){const w=function(id){const r=o.apply(this,arguments);if(id==='configuracion'||id==='historia')setTimeout(aplicar,50);return r};w.__auroModulos=true;window.showScreen=w}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
})();
