/* AUROSANAX · Documentos premium. Solo visual.
   Capa aparte: no toca documentos.js, resultados.js, datos, firma ni guardado.
   Freno: localStorage auro_sin_documentos_premium = '1'.
   Para deshacer: quitar la línea del script en borrador-erp.html. */
(function(){
  'use strict';
  if(window.__auroDocsPremium) return;
  window.__auroDocsPremium = true;
  try{ if(localStorage.getItem('auro_sin_documentos_premium') === '1') return; }catch(_e){}

  var D = '#auroDocumentosApp.idp', R = '#auroResultadosMount.idp';
  var MARCA = 'linear-gradient(135deg,#8b1e5a,#c23b83)';

  function estilos(){
    if(document.getElementById('auroDocsPremiumCss')) return;
    var s = document.createElement('style');
    s.id = 'auroDocsPremiumCss';
    s.textContent = [
      D+' .auro-doc-category{display:flex;flex-direction:column;border-radius:18px;border-color:#ead7e2}',
      D+' .auro-doc-category-top{min-height:46px}',
      D+' .auro-doc-category b{font-size:14px}',
      D+' .auro-doc-count{display:table;margin-top:3px;font-size:13px;padding:1px 9px;border-radius:999px;background:#f1f5f9;color:#475569}',
      D+' .dp-con{border-color:#d9a8c4;background:linear-gradient(180deg,#fff,#fdf7fa)}',
      D+' .dp-con .auro-doc-count{background:#fbe9f3;color:#7a1a4f}',
      D+' .auro-doc-queue{margin-top:auto}',
      D+' .auro-doc-queue-info{font-size:13px}',
      D+' .auro-doc-upload-btn,'+D+' .auro-doc-save-btn{min-height:44px;font-size:13.5px}',
      D+' .auro-doc-save-btn:disabled{opacity:1;background:#eef0f3;color:#6b7280}',
      D+' .auro-doc-save-btn:disabled:last-of-type,'+D+' .auro-doc-save-btn:disabled{grid-column:1/-1}',
      D+' .auro-doc-clear-btn{min-width:44px}',
      D+' .auro-doc-clear-btn:disabled{display:none}',
      D+' .auro-doc-note{font-size:13px}',
      D+' .auro-doc-card-head{background:'+MARCA+'}',
      D+' .auro-doc-card-head b{font-size:15px}',
      D+' .auro-doc-card-head small{display:none}',
      D+' #auroDocProgresoCard .auro-doc-card-head small{display:block;font-size:13px}',
      D+' .auro-doc-filter,'+D+' .auro-doc-refresh{font-size:13px;padding:8px 12px}',
      D+' .auro-doc-row{padding:13px;gap:12px;border-color:#efe2e9;border-radius:16px}',
      D+' .auro-doc-file-icon{background:#fbe9f3;width:44px;height:44px;font-size:20px}',
      D+' .dp-titulo{font-size:14.5px;font-weight:800;color:#3d0a25;line-height:1.35;overflow-wrap:anywhere}',
      D+' .auro-doc-file-name{font-size:13px;font-weight:600;color:#64748b;margin-top:2px}',
      D+' .auro-doc-file-meta{font-size:13px;font-weight:600}',
      D+' .dp-repetida{display:none}',
      D+' .auro-doc-btn{font-size:13px;min-height:40px;padding:8px 12px;border-radius:11px;background:#fff;border-color:#d9d2d8;color:#374151}',
      D+' .auro-doc-btn.open{background:#7a1a4f;border-color:#7a1a4f;color:#fff}',
      D+' .auro-doc-btn.whatsapp{color:#166534}',
      D+' .auro-doc-btn.danger{margin-left:14px;border-color:transparent;background:transparent;color:#9f1239}',
      '@media(max-width:640px){'+D+' .auro-doc-queue{margin-top:0}'+D+' .auro-doc-file-actions .auro-doc-btn.danger{grid-column:2;margin:4px 0 0;justify-self:end}}',
      R+' .ar-head{background:'+MARCA+'}',
      R+' .ar-head p,'+R+' .ar-note,'+R+' .ar-status,'+R+' .ar-pill,'+R+' .ar-field,'+R+' .ar-subtitle,'+R+' .ar-empty,'+R+' .ar-file-name,'+R+' .ar-file-meta,'+R+' .ar-group-head{font-size:13px}',
      R+' .ar-btn{font-size:13px;min-height:42px}',
      R+' .ar-fields{grid-template-columns:repeat(2,minmax(0,220px))}',
      R+' .ar-input{font-size:14px}',
      R+' .ar-textarea{min-height:240px;font-size:13.5px}',
      R+' .ar-actions .ar-btn:disabled{opacity:1;background:#eef0f3;color:#6b7280;border:0;box-shadow:none}',
      R+' .dp-ayuda{font-size:13px;color:#7a1a4f;background:#fbe9f3;border-radius:11px;padding:9px 12px}',
      '@media(max-width:640px){'+R+' .ar-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function texto(el, t){ if(el && el.textContent !== t) el.textContent = t; }

  function documentos(){
    var app = document.getElementById('auroDocumentosApp');
    if(!app) return;
    app.classList.add('idp');
    var nota = app.querySelector('.auro-doc-note');
    if(nota && !nota.dataset.dp){
      var mb = (nota.textContent.match(/(\d+)\s*MB/) || [])[1] || '5';
      nota.dataset.dp = '1';
      nota.textContent = 'PDF máximo ' + mb + ' MB · Las imágenes se convierten a JPG · Se sube únicamente al pulsar Guardar.';
    }
    app.querySelectorAll('.auro-doc-category').forEach(function(c){
      var n = c.querySelector('.auro-doc-count');
      c.classList.toggle('dp-con', !!n && parseInt(n.textContent, 10) > 0);
    });
    app.querySelectorAll('.auro-doc-row').forEach(function(f){
      var main = f.querySelector('.auro-doc-file-main');
      if(!main || main.querySelector('.dp-titulo')) return;
      var metas = main.querySelectorAll('.auro-doc-file-meta');
      var desc = metas[1];
      var t = desc ? desc.textContent.trim() : String((metas[0] || {}).textContent || '').split('·')[0].trim();
      if(!t) return;
      var d = document.createElement('div');
      d.className = 'dp-titulo'; d.textContent = t;
      main.insertBefore(d, main.firstChild);
      if(desc) desc.classList.add('dp-repetida');
    });
  }

  function resultados(){
    var m = document.getElementById('auroResultadosMount');
    if(!m) return;
    m.classList.add('idp');
    var gen = m.querySelector('[data-res-generar]'), acc = m.querySelector('.ar-actions');
    if(!gen || !acc) return;
    var hay = m.querySelector('input[data-res-id]'), marcado = m.querySelector('input[data-res-id]:checked');
    var rec = m.querySelector('[data-res-recargar]');
    var t = gen.disabled && !marcado && rec && !rec.disabled ? (hay ? 'Para activar los botones, primero marque un archivo.' : 'Para activar los botones, pulse «Actualizar lista» y marque un archivo.') : '';
    var a = m.querySelector('.dp-ayuda');
    if(!t){ if(a) a.remove(); return; }
    if(!a){ a = document.createElement('div'); a.className = 'dp-ayuda'; acc.parentNode.insertBefore(a, acc); }
    texto(a, t);
  }

  function mejorar(){ documentos(); resultados(); }

  function iniciar(){
    var panel = document.getElementById('hc_docs');
    if(!panel) return;
    estilos();
    new MutationObserver(mejorar).observe(panel, { childList:true, subtree:true });
    mejorar();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
