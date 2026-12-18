/* ============================================================
   AUROSANAX · modulos_panel.js · 1.1.0 (18/12/2026)
   Panel «Módulos» dentro de Configuración › Seguridad (solo Administrador).
   - Mueve aquí los interruptores de módulos (Obstetricia, Pediatría,
     Mastología, Estética). Valen para toda la clínica.
   - Usa las MISMAS claves y la MISMA acción de guardado que modulos.js
     (modulo_<nombre>_activo = SI/NO en la pestaña «configuracion»).
     No cambia ningún dato ni ninguna acción del Cloud.
   - Apagado: el módulo desaparece del menú y de la historia clínica.
     NO se borra ningún dato.
   FRENO: en la consola del navegador, localStorage.setItem('auro_modulos_en_config','no')
          y recargar → este panel no aparece y el ERP principal vuelve a
          mostrar los interruptores como antes.
   Para quitarlo: borrar su <script> de configuracion.html.
============================================================ */
(function(){
'use strict';
if(window.AuroModulosPanel)return;
try{if(localStorage.getItem('auro_modulos_en_config')==='no')return}catch(_){}
const MODULOS=[
  {id:'obstetricia',nombre:'Obstetricia',icono:'bi-person-hearts',desc:'Control prenatal por atención.'},
  {id:'pediatria',nombre:'Pediatría',icono:'bi-balloon-heart',desc:'Niños y adolescentes: crecimiento, desarrollo, vacunas.'},
  {id:'mastologia',nombre:'Mastología',icono:'bi-gender-female',desc:'Mapa de mamas, BI-RADS, biopsia y tamizaje.'},
  {id:'estetica',nombre:'Estética',icono:'bi-stars',desc:'Evaluación estética funcional por atención.'}
];
const txt=v=>String(v??'').trim();
const clave=id=>`modulo_${id}_activo`;
let config=null;
function api(){try{return txt((window.AUROSANAX_CONFIG&&window.AUROSANAX_CONFIG.API_URL)||window.API_URL||'')}catch(_){return ''}}
function rol(){
  for(const k of ['aurosanax_seguridad_sesion','aurosanax_seguridad_usuario']){
    try{const o=JSON.parse(sessionStorage.getItem(k)||'null');const r=txt(o?.rol||o?.usuario?.rol).toUpperCase();if(r)return r}catch(_){}
  }
  return ''
}
function activo(id){const v=txt((config||{})[clave(id)]).toUpperCase();return v!=='NO'}
function aviso(m,o){try{if(typeof window.auroAvisoPremiumV1==='function')window.auroAvisoPremiumV1(m,o)}catch(_){}}
function css(){
  if(document.getElementById('auroModulosPanelCSS'))return;
  const st=document.createElement('style');st.id='auroModulosPanelCSS';
  st.textContent='#securityModulos .amp-lista{display:grid;gap:10px;margin-top:12px}'
   +'#securityModulos .amp-item{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #e5e7eb;border-radius:16px;padding:12px 14px;background:#fff;min-height:64px}'
   +'#securityModulos .amp-item b{display:block}#securityModulos .amp-item small{color:#64748b}'
   +'#securityModulos .amp-item.off{background:#f8fafc;opacity:.9}'
   +'#securityModulos .amp-switch{position:relative;width:56px;height:32px;flex:0 0 auto}'
   +'#securityModulos .amp-switch input{opacity:0;width:100%;height:100%;position:absolute;inset:0;margin:0;cursor:pointer;z-index:2}'
   +'#securityModulos .amp-slider{position:absolute;inset:0;border-radius:999px;background:#cbd5e1;transition:.2s}'
   +'#securityModulos .amp-slider:before{content:"";position:absolute;width:26px;height:26px;left:3px;top:3px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2);transition:.2s}'
   +'#securityModulos input:checked+.amp-slider{background:#15803d}#securityModulos input:checked+.amp-slider:before{transform:translateX(24px)}'
   +'#securityModulos .amp-estado{font-size:13px;color:#64748b;margin-top:2px}';
  document.head.appendChild(st);
}
function pintar(){
  const panel=document.getElementById('securityModulos');if(!panel)return;
  panel.innerHTML=`<div class="section-head"><div><h4 style="font-size:22px!important">Módulos de la historia clínica</h4><p>Encienda o suspenda módulos para toda la clínica. Suspender solo los oculta: <b>no se borra ningún dato</b>.</p><p>Quién usa cada módulo se marca en <b>Usuarios › Editar › Permisos de acceso</b> (cada rol y cada usuario).</p></div></div>`
   +`<div class="amp-lista">${MODULOS.map(m=>{const on=activo(m.id);return `<div class="amp-item${on?'':' off'}"><div><b><i class="bi ${m.icono} me-2"></i>${m.nombre}</b><small>${m.desc}</small><div class="amp-estado">${on?'Encendido':'Suspendido'}</div></div><label class="amp-switch" title="${on?'Suspender':'Encender'} ${m.nombre}"><input type="checkbox" data-modulo="${m.id}" aria-label="${m.nombre}" ${on?'checked':''}><span class="amp-slider"></span></label></div>`}).join('')}</div>`;
  panel.querySelectorAll('input[data-modulo]').forEach(i=>i.addEventListener('change',()=>cambiar(i.dataset.modulo,i.checked)));
}
async function cargar(){
  try{
    const u=api();if(!u)return;
    const r=await fetch(`${u}?accion=obtenerConfiguracion&t=${Date.now()}`);
    const j=await r.json();
    if(j&&typeof j==='object'&&!Array.isArray(j))config=j;
  }catch(e){console.warn('AUROSANAX MÓDULOS (panel):',e)}
  pintar();
}
async function cambiar(id,encender){
  const m=MODULOS.find(x=>x.id===id);if(!m)return;
  const texto=encender?`¿Encender ${m.nombre}? Volverá a aparecer en la historia clínica con todos sus datos.`:`¿Suspender ${m.nombre}? Desaparecerá del menú y de la historia clínica. Sus datos NO se borran y puede encenderlo cuando quiera.`;
  const ok=await (typeof window.auroConfirmarPremiumV1==='function'?window.auroConfirmarPremiumV1(texto,{textoSi:encender?'Encender':'Suspender',textoNo:'Cancelar'}):Promise.resolve(confirm(texto)));
  if(!ok){pintar();return}
  try{
    const r=await fetch(api(),{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({accion:'guardarConfiguracion',data:{clave:clave(id),valor:encender?'SI':'NO',descripcion:`Módulo ${m.nombre} visible en la historia clínica (SI/NO)`,modulo:'modulos',tipo_dato:'texto',estado:'Activo'}})});
    let j=null;try{j=await r.json()}catch(_){}
    if(!j||j.success===false)throw new Error((j&&j.message)||'La base de datos no confirmó el cambio.');
    config=Object.assign({},config||{},{[clave(id)]:encender?'SI':'NO'});
    pintar();
    aviso(`${m.nombre} ${encender?'encendido':'suspendido'} correctamente.`);
  }catch(e){
    pintar();
    aviso('No se guardó el cambio: '+e.message,{titulo:'Módulos',icono:'❌',color:'#b91c1c'});
  }
}
function montar(){
  if(rol()!=='ADMINISTRADOR')return false;
  const barra=document.querySelector('#seguridadAccesos .security-subtabs');
  if(!barra)return false;
  if(document.getElementById('securityModulos'))return true;
  css();
  const b=document.createElement('button');
  b.className='security-subtab';b.type='button';b.id='tabModulosClinica';b.setAttribute('data-security-target','securityModulos');
  b.innerHTML='<i class="bi bi-toggles me-1"></i> Módulos';
  b.addEventListener('click',function(){
    if(typeof window.showSecurityPanel==='function')window.showSecurityPanel('securityModulos',b);
    else{document.querySelectorAll('#seguridadAccesos .security-panel').forEach(p=>p.classList.remove('active'));document.getElementById('securityModulos').classList.add('active');document.querySelectorAll('#seguridadAccesos .security-subtab').forEach(t=>t.classList.remove('active'));b.classList.add('active')}
    if(!config)cargar();
  });
  barra.appendChild(b);
  const panel=document.createElement('div');
  panel.id='securityModulos';panel.className='security-panel';
  const ultimo=Array.from(document.querySelectorAll('#seguridadAccesos .security-panel')).pop();
  if(ultimo)ultimo.insertAdjacentElement('afterend',panel);else barra.insertAdjacentElement('afterend',panel);
  panel.innerHTML='<p class="text-muted">Cargando…</p>';
  return true;
}
function abrirDirecto(){
  /* Enlace desde el ERP principal: configuracion.html?panel=modulos */
  try{
    if(new URLSearchParams(location.search).get('panel')!=='modulos')return;
    const t=document.querySelector('.config-tab[data-config-target="seguridadAccesos"]');
    if(t)t.click();
    const b=document.getElementById('tabModulosClinica');
    if(b)b.click();
  }catch(_){}
}
window.AuroModulosPanel={version:'1.1.0',activo,cargar};
function iniciar(){
  let n=0;
  const t=setInterval(()=>{
    n++;
    if(montar()){clearInterval(t);setTimeout(abrirDirecto,300);return}
    if(n>=40)clearInterval(t);
  },500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
})();
