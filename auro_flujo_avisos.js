/* AUROSANAX · Plan: aviso inmediato en los botones y botones parejos.
   No cambia datos, firma, motor ni la receta impresa. Frenos (localStorage = '1'):
   auro_sin_avisos_flujo · auro_sin_botones_parejos. Para deshacer: quitar la línea del script. */
(function(){
  'use strict';
  if(window.__auroFlujo) return;
  window.__auroFlujo = true;
  function frenado(n){ try{ return localStorage.getItem('auro_sin_' + n) === '1'; }catch(_e){ return false; } }
  var P = '#auroPlanActionButtons';
  var OCUPADO = '.auro-av,.auro-bp1149:not(.auro-bp-ok):not(.auro-bp-err)';

  function estilos(){
    if(document.getElementById('auroFlujoCss')) return;
    var c = '';
    if(!frenado('botones_parejos')) c +=
      P + '{align-items:stretch}' +
      P + '>button{height:48px!important;min-height:48px!important;display:inline-flex;align-items:center;justify-content:center;gap:4px;box-sizing:border-box;border:1px solid transparent}' +
      P + '>button.btn-soft{border-color:#c9a3b9!important}' +
      '@media(min-width:768px){' + P + '>button:not(#auroRecetaCelularBtn){min-width:164px}}' +
      P + '>button.auro-av,' + P + '>button.auro-bp1149{margin:0!important;transform:none!important}' +
      P + '>#auroPlanResetGrupoV25{display:inline-flex;align-items:stretch;gap:6px}' + P + '>#auroPlanResetGrupoV25>button:not(.d-none){height:48px!important;min-height:48px!important;width:100%}' +
      '@media(max-width:600px){' + P + '{display:grid!important;grid-template-columns:1fr 1fr;gap:8px}' + P + '>button{width:100%;margin:0}' + P + '>button:last-child:nth-child(odd){grid-column:1/-1}}';
    if(!frenado('avisos_flujo')) c +=
      P + '>button.auro-av,' + P + '>button.auro-bp1149{position:relative;overflow:hidden;opacity:1!important}' +
      P + '>button.btn-soft.auro-av,' + P + '>button.btn-soft.auro-bp1149{background:#f6eaf1!important;color:#3d0a25!important;--auro-bp-fondo:#f6eaf1!important}' +
      P + '>button.auro-av::after{content:attr(data-auro-av);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#f6eaf1;color:#3d0a25;font-weight:800;white-space:nowrap;font-size:13px;z-index:2}' +
      P + '>button.auro-av::before{content:"";position:absolute;left:0;top:0;bottom:0;width:var(--auro-av,0%);background:rgba(194,59,131,.28);z-index:3;transition:width .3s}' +
      P + '>button.btn-soft.auro-bp1149:not(.auro-bp-ok):not(.auro-bp-err)::before{background:rgba(194,59,131,.28)}' +
      P + '>button.auro-av{pointer-events:none}' +
      P + ':has(' + OCUPADO + ')>button:not(.auro-av):not(.auro-bp1149){pointer-events:none;opacity:.55!important}' +
      P + ':has(' + OCUPADO + ') #auroPlanResetGrupoV25 button{pointer-events:none}';
    var s = document.createElement('style'); s.id = 'auroFlujoCss'; s.textContent = c; document.head.appendChild(s);
  }

  /* Barrita desde el clic hasta que la toma boton_progreso o termina la tarea. Nunca retrocede. */
  function seguir(btn, texto, tarea){
    if(!btn || frenado('avisos_flujo')) return tarea();
    var t0 = Date.now(), pct = 5, tomo = false, reloj;
    var ancho = btn.style.minWidth; btn.style.minWidth = Math.max(btn.offsetWidth, 164) + 'px';   /* no se encoge ni corta el texto */
    function quitar(){ btn.classList.remove('auro-av'); btn.removeAttribute('data-auro-av'); btn.style.removeProperty('--auro-av'); }
    function tic(){
      var cuadro = document.getElementById('auroCorreccionClinicaPremium');
      var barra = btn.classList.contains('auro-bp1149');
      if(cuadro){ quitar(); t0 += 200; return; }
      if(barra){ tomo = true; quitar(); return; }
      if(tomo){ quitar(); return; }
      pct = Math.max(pct, Math.min(90, Math.round(5 + 85 * (1 - Math.exp(-(Date.now() - t0) / 3000)))));
      btn.__auroAvisoPct = pct;
      btn.classList.add('auro-av');
      btn.setAttribute('data-auro-av', texto + '… ' + pct + ' %');
      btn.style.setProperty('--auro-av', pct + '%');
    }
    function fin(){ clearInterval(reloj); quitar(); btn.style.minWidth = ancho; btn.__auroAvisoPct = 0; btn.__auroOcupado = false; }
    btn.__auroOcupado = true;
    tic(); reloj = setInterval(tic, 200);
    var p;
    try{ p = Promise.resolve(tarea()); }catch(e){ fin(); throw e; }
    return p.then(function(r){ fin(); return r; }, function(e){ fin(); throw e; });
  }

  function envolver(){
    var receta = window.auroRecetaAccionDesdePlan;
    if(typeof receta === 'function' && !receta.__fAuro){
      window.auroRecetaAccionDesdePlan = function(){
        var btn = document.querySelector(P + ' [data-auro-receta-plan-btn]');
        if(btn && btn.__auroOcupado) return Promise.resolve({success:false, message:'En curso'});
        var t = btn ? btn.textContent : '';
        var texto = /editar/i.test(t) ? 'Abriendo' : (/correcci/i.test(t) ? 'Preparando' : 'Guardando');
        var self = this, args = arguments;
        return seguir(btn, texto, function(){ return receta.apply(self, args); });
      };
      window.auroRecetaAccionDesdePlan.__fAuro = true;
    }
    var plan = window.guardarPlanClinicoConUX;
    if(typeof plan === 'function' && !plan.__fAuro){
      window.guardarPlanClinicoConUX = function(btn){
        if(btn && btn.__auroOcupado) return Promise.resolve({success:false, message:'En curso'});
        var self = this, args = arguments;
        return seguir(btn, 'Guardando', function(){ return plan.apply(self, args); });
      };
      window.guardarPlanClinicoConUX.__fAuro = true;
    }
  }

  estilos();
  envolver();
  if(document.readyState !== 'complete') window.addEventListener('load', envolver);
})();
