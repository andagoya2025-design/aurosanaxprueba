/* =====================================================================
   AUROSANAX 1.14.5 · RECETA LEGAL Y PREMIUM (archivo AGREGADO)
   Solo vista y avisos. NO guarda recetas, NO cambia el PDF, NO toca firma.
   - A2: aviso «requiere receta especial» (psicotrópicos / estupefacientes,
         AM 00025-2020). Nunca bloquea. Lista editable en Configuración
         (clave receta_especial_lista). Lista por defecto A VALIDAR por la doctora.
   - A5: recordatorio de la parte del paciente (signos de alarma y
         recomendaciones no farmacológicas = módulo Recomendaciones).
   - A8: diagnósticos visibles en el módulo Receta, nombre en una línea,
         aviso «Receta actualizada correctamente».
   Freno: localStorage auro_sin_receta_premium = 1
   ===================================================================== */
(function(){
'use strict';
if(window.AuroRecetaPremium) return;
try{ if(localStorage.getItem('auro_sin_receta_premium') === '1') return; }catch(_){}

const VERSION = '1.14.5';
const LISTA_DEFECTO = [
  'alprazolam','bromazepam','clobazam','clonazepam','diazepam','lorazepam','midazolam','fenobarbital',
  'zolpidem','metilfenidato','morfina','fentanilo','oxicodona','metadona','codeína','petidina','meperidina',
  'buprenorfina','hidromorfona','tapentadol','ketamina'
];

const txt = v => String(v == null ? '' : v).trim();
const plano = v => txt(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const esc = v => txt(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function cfg(){ const c = window.auroConfiguracionCentro; return (c && typeof c === 'object') ? c : {}; }
function listaEspecial(){
  const raw = txt(cfg().receta_especial_lista);
  if(!raw) return LISTA_DEFECTO.slice();
  if(raw.toUpperCase() === 'NINGUNO') return [];
  return raw.split(/[\n,;]+/).map(txt).filter(Boolean);
}
function aviso(texto, op){
  try{ if(typeof window.auroAvisoPremiumV1 === 'function'){ window.auroAvisoPremiumV1(texto, op || {}); return; } }catch(_){}
  try{ console.info('[Receta]', texto); }catch(_){}
}

/* Pastilla corta y sutil que se va sola (no bloquea ni pide clic). */
function pastilla(texto, tipo){
  try{
    let z = document.getElementById('arpPastillas');
    if(!z){ z = document.createElement('div'); z.id = 'arpPastillas';
      z.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:99999;display:grid;gap:8px;max-width:min(380px,calc(100vw - 32px));pointer-events:none';
      document.body.appendChild(z); }
    const c = tipo === 'ok' ? ['#ecfdf5','#047857','#a7f3d0'] : ['#fff7ed','#9a3412','#fdba74'];
    const d = document.createElement('div');
    d.style.cssText = `background:${c[0]};color:${c[1]};border:1px solid ${c[2]};border-radius:14px;padding:10px 14px;font-size:13px;font-weight:700;box-shadow:0 10px 26px rgba(15,23,42,.12);opacity:0;transform:translateY(6px);transition:all .25s`;
    d.textContent = texto; z.appendChild(d);
    requestAnimationFrame(() => { d.style.opacity = '1'; d.style.transform = 'none'; });
    setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 300); }, tipo === 'ok' ? 3500 : 6500);
  }catch(_){}
}

/* ---------- A2: receta especial ---------- */
function encontrados(texto){
  const t = ' ' + plano(texto).replace(/[^a-z0-9]+/g,' ') + ' ';
  return listaEspecial().filter(n => {
    const p = plano(n).replace(/[^a-z0-9]+/g,' ').trim();
    return p && t.indexOf(' ' + p + ' ') >= 0;
  });
}
function textoMedicamentos(){
  const partes = [];
  ['recetas','hc_plan'].forEach(id => {
    const z = document.getElementById(id);
    if(!z) return;
    z.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=date]),textarea').forEach(e => {
      const v = txt(e.value); if(v) partes.push(v);
    });
  });
  return partes.join(' \n ');
}
const yaAvisado = new Set();
function claveP(){
  try{ const p = typeof window.getPacienteActivo === 'function' ? window.getPacienteActivo() : null; return txt(p && (p.id_paciente || p.id)); }catch(_){ return ''; }
}
let tA2 = null;
function revisarEspecial(){
  clearTimeout(tA2);
  tA2 = setTimeout(() => {
    try{
      const lista = encontrados(textoMedicamentos());
      pintarEspecial(lista);
      const nuevos = lista.filter(n => !yaAvisado.has(claveP() + '|' + plano(n)));
      if(!nuevos.length) return;
      nuevos.forEach(n => yaAvisado.add(claveP() + '|' + plano(n)));
      pastilla('⚠️ Requiere receta especial (ACESS): ' + nuevos.join(', ') + '. Solo aviso.', 'warn');
    }catch(_){}
  }, 700);
}

/* ---------- A8 + A5: tarjetas en el módulo Receta ---------- */
function css(){
  if(document.getElementById('auroRecetaPremiumCSS')) return;
  const st = document.createElement('style');
  st.id = 'auroRecetaPremiumCSS';
  st.textContent = `
    #recetas .auro-receta-context-name{white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:100%}
    #auroRxPremium{display:grid;gap:10px;margin:12px 0}
    #auroRxPremium .arp-card{background:#fff;border:1px solid #f3d4e8;border-radius:16px;padding:11px 14px;box-shadow:0 6px 18px rgba(139,30,90,.07)}
    #auroRxPremium .arp-t{font-size:11px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:#8b1e5a;margin-bottom:6px;display:flex;align-items:center;gap:6px}
    #auroRxPremium .arp-dx{display:inline-flex;align-items:baseline;gap:6px;background:#fdf2f8;border:1px solid #fbcfe8;color:#7a174f;border-radius:999px;padding:5px 11px;font-size:13px;margin:3px 5px 3px 0;max-width:100%}
    #auroRxPremium .arp-dx b{font-weight:900}
    #auroRxPremium .arp-dx small{font-size:10.5px;font-weight:800;color:#8b1e5a;opacity:.8}
    #auroRxPremium .arp-vacio{color:#64748b;font-size:13px}
    #auroRxPremium .arp-esp{background:#fff7ed;border:1px solid #fdba74;color:#9a3412;border-radius:12px;padding:8px 11px;font-size:13px}
    #auroRxPremium .arp-pac{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;font-size:13px;color:#334155}
    #auroRxPremium .arp-btn{border:1px solid #f3d4e8;background:#fff;color:#8b1e5a;border-radius:999px;padding:6px 12px;font-weight:800;font-size:12.5px;cursor:pointer}
    #auroRxPremium .arp-btn:hover{background:#fdf2f8}
    @media(max-width:700px){#auroRxPremium .arp-dx{font-size:12.5px}}
  `;
  document.head.appendChild(st);
}
function montar(){
  const sec = document.getElementById('recetas');
  if(!sec) return null;
  let box = document.getElementById('auroRxPremium');
  if(box && sec.contains(box)) return box;
  const ancla = sec.querySelector('.module-patient-card[data-module-patient="Recetas"]');
  if(!ancla) return null;
  css();
  box = document.createElement('div');
  box.id = 'auroRxPremium';
  box.innerHTML = `
    <div class="arp-card" id="arpDxCard"><div class="arp-t">🩺 Diagnósticos de la consulta</div><div id="arpDx" class="arp-vacio">—</div></div>
    <div id="arpEspCard" class="arp-card" hidden><div class="arp-t">⚠️ Receta especial</div><div id="arpEsp" class="arp-esp"></div></div>
    <div class="arp-card"><div class="arp-pac"><span><b>Parte del paciente:</b> signos de alarma y recomendaciones van en <b>Recomendaciones</b> (hoja firmada aparte).</span><button type="button" class="arp-btn" id="arpIrRec">Ir a Recomendaciones</button></div></div>`;
  ancla.insertAdjacentElement('afterend', box);
  box.querySelector('#arpIrRec').addEventListener('click', irRecomendaciones);
  return box;
}
function irRecomendaciones(){
  try{
    if(typeof window.showScreen === 'function') window.showScreen('historia');
    setTimeout(() => {
      const b = Array.from(document.querySelectorAll('[onclick*="hc_recomendaciones"]')).find(x => x.offsetParent !== null) ||
                document.querySelector('[onclick*="hc_recomendaciones"]');
      if(b) b.click();
    }, 80);
  }catch(_){}
}
function pintarDx(){
  const box = montar(); if(!box) return;
  const zona = box.querySelector('#arpDx');
  let lista = [];
  try{ if(typeof window.auroRecetaDiagnosticosVista === 'function') lista = window.auroRecetaDiagnosticosVista() || []; }catch(_){}
  if(!lista.length){
    const cie = txt((document.getElementById('recCie10') || {}).value);
    const dx = txt((document.getElementById('recDiagnostico') || {}).value);
    if(cie || dx) lista = [{codigo:cie, texto:dx, principal:true}];
  }
  if(!lista.length){ zona.className = 'arp-vacio'; zona.textContent = 'Sin diagnósticos en esta atención.'; return; }
  zona.className = '';
  zona.innerHTML = lista.map(d => {
    const texto = txt(d.texto).replace(new RegExp('^' + txt(d.codigo).replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + '\\s*[-–:]?\\s*','i'), '');
    return `<span class="arp-dx">${d.codigo ? `<b>${esc(d.codigo)}</b>` : ''}<span>${esc(texto || d.texto)}</span>${d.principal ? '<small>· principal</small>' : ''}</span>`;
  }).join('');
}
function pintarEspecial(lista){
  const box = montar(); if(!box) return;
  const card = box.querySelector('#arpEspCard'), zona = box.querySelector('#arpEsp');
  if(!lista || !lista.length){ card.hidden = true; return; }
  card.hidden = false;
  zona.textContent = 'Requiere receta especial (ACESS): ' + lista.join(', ') + '. Solo aviso, no bloquea.';
}
let tPint = null;
function refrescar(){
  clearTimeout(tPint);
  tPint = setTimeout(() => { try{ pintarDx(); pintarEspecial(encontrados(textoMedicamentos())); }catch(_){} }, 250);
}

/* ---------- A8: aviso al guardar ---------- */
function envolverGuardar(){
  const o = window.guardarRecetaERP;
  if(typeof o !== 'function' || o.__auroPremium1145) return;
  const w = async function(){
    const antes = (document.querySelector('#recetas .btn-auro') || {}).textContent || '';
    const r = await o.apply(this, arguments);
    try{
      setTimeout(() => {
        const botones = Array.from(document.querySelectorAll('#recetas button, #hc_plan button')).map(b => b.textContent || '');
        if(botones.some(t => /Receta actualizada ✓/.test(t))) pastilla('✓ Receta actualizada correctamente', 'ok');
        else if(botones.some(t => /Receta guardada ✓/.test(t)) && !/guardada ✓/.test(antes)) pastilla('✓ Receta guardada correctamente', 'ok');
        refrescar();
      }, 120);
    }catch(_){}
    return r;
  };
  w.__auroPremium1145 = true;
  window.guardarRecetaERP = w;
}

/* ---------- A2: lista editable en Configuración (solo administrador) ---------- */
function api(){ try{ return txt((typeof API_URL !== 'undefined' && API_URL) || window.API_URL || ''); }catch(_){ return txt(window.API_URL || ''); } }
function pintarConfig(){
  const card = document.getElementById('auroRecetasConfigCard');
  if(!card || card.querySelector('#arpCfgEsp')) return;
  const lista = card.querySelector('.arc-lista') || card;
  const div = document.createElement('div');
  div.className = 'arc-item';
  div.id = 'arpCfgEsp';
  div.innerHTML = `<div><b>Medicamentos de receta especial</b><small>Psicotrópicos y estupefacientes (AM 00025-2020). Al escribirlos en Plan o Receta sale un aviso; nunca bloquea. Uno por línea o separados por coma. Escriba NINGUNO para apagar. La lista inicial debe validarla la doctora.</small></div>
    <div><textarea class="form-control" rows="4" id="arpCfgEspTxt"></textarea><button type="button" class="btn-soft mt-2" id="arpCfgEspBtn">Guardar lista</button></div>`;
  lista.appendChild(div);
  const ta = div.querySelector('#arpCfgEspTxt');
  ta.value = txt(cfg().receta_especial_lista) || LISTA_DEFECTO.join(', ');
  div.querySelector('#arpCfgEspBtn').addEventListener('click', async ev => {
    const btn = ev.currentTarget; btn.disabled = true;
    const valor = txt(ta.value);
    try{
      const r = await fetch(api(), {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'},
        body:JSON.stringify({accion:'guardarConfiguracion', data:{clave:'receta_especial_lista', valor, descripcion:'Medicamentos de receta especial', modulo:'recetas', tipo_dato:'texto', estado:'Activo'}})});
      let j = null; try{ j = await r.json(); }catch(_){}
      if(!j || j.success === false) throw new Error((j && j.message) || 'El servidor no confirmó el cambio.');
      if(window.auroConfiguracionCentro && typeof window.auroConfiguracionCentro === 'object') window.auroConfiguracionCentro.receta_especial_lista = valor;
      aviso('Guardado: medicamentos de receta especial.');
    }catch(e){
      aviso('No se guardó la lista: ' + e.message, {titulo:'Recetas', icono:'❌', color:'#b91c1c'});
    }finally{ btn.disabled = false; }
  });
}

/* ---------- arranque ---------- */
function iniciar(){
  envolverGuardar();
  document.addEventListener('input', ev => {
    const t = ev.target;
    if(t && t.closest && (t.closest('#recetas') || t.closest('#hc_plan'))) revisarEspecial();
  }, true);
  document.addEventListener('change', ev => {
    const t = ev.target;
    if(t && t.closest && (t.closest('#recetas') || t.closest('#hc_plan'))){ revisarEspecial(); refrescar(); }
  }, true);
  const o = window.showScreen;
  if(typeof o === 'function' && !o.__auroRxPremium){
    const w = function(id){
      const r = o.apply(this, arguments);
      try{
        if(id === 'recetas'){ setTimeout(refrescar, 120); setTimeout(revisarEspecial, 200); }
        if(id === 'configuracion') setTimeout(pintarConfig, 400);
      }catch(_){}
      return r;
    };
    w.__auroRxPremium = true;
    Object.keys(o).forEach(k => { try{ w[k] = o[k]; }catch(_){} });
    window.showScreen = w;
  }
  /* Configuración: su tarjeta se pinta después; se revisa unas pocas veces. */
  let n = 0; const t = setInterval(() => { n++; pintarConfig(); if(document.getElementById('arpCfgEsp') || n > 20) clearInterval(t); }, 1500);
  setTimeout(() => { envolverGuardar(); refrescar(); }, 1500);
}
window.AuroRecetaPremium = {version:VERSION, encontrados, refrescar, listaEspecial};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
