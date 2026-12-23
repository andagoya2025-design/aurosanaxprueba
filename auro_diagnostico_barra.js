/* AUROSANAX · Diagnóstico · barra de avance al guardar (borrador). Adaptado de IASYN 2 (diagnostico_premium.js 1.1.0).
   Solo informa: no guarda, no lee, no cambia datos ni pide nada a Google. No toca diagnosticos.js.
   Muestra «Guardando diagnóstico… N %» y llega a 100 % SOLO cuando el sistema confirma que quedó guardado
   en ESA atención (evento aurosanax:diagnostico-abierto-guardado, que diagnosticos.js emite tras la respuesta del servidor).
   Si cambia la atención mientras guarda, la barra se quita y nunca aparece en otra atención.
   Freno: localStorage auro_sin_diagnostico_barra = '1'. Para deshacer: quitar la línea del script en borrador-erp.html. */
(function(w, d){
  'use strict';
  if(w.__auroDxBarra) return;
  try{ if(localStorage.getItem('auro_sin_diagnostico_barra') === '1') return; }catch(_e){}
  w.__auroDxBarra = true;

  var css =
    '#auroDxBarra{margin:10px 0 14px;padding:12px 16px;border:1px solid #ead7e2;border-radius:16px;background:#fff;font:700 14px Inter,system-ui,sans-serif;color:#7a1a4f;box-shadow:0 8px 22px rgba(122,26,79,.10)}' +
    '#auroDxBarra .t{display:flex;justify-content:space-between;gap:10px;margin-bottom:8px}' +
    '#auroDxBarra .r{height:10px;border-radius:9px;background:#f7e6ef;overflow:hidden}' +
    '#auroDxBarra .r i{display:block;height:100%;width:0;border-radius:9px;background:#7a1a4f;transition:width .25s ease}' +
    '#auroDxBarra.ok{color:#14532d;border-color:#86c79c}#auroDxBarra.ok .r{background:#dcfce7}#auroDxBarra.ok .r i{background:#16a34a}' +
    '#auroDxBarra.no{color:#b42318;border-color:#fecaca}#auroDxBarra.no .r i{background:#d92d20}';
  var st = d.createElement('style'); st.id = 'auroDxBarraCss'; st.textContent = css; d.head.appendChild(st);

  var actual = null;
  function idAtencion(){ try{ return String((w.getIdAtencionActiva && w.getIdAtencionActiva()) || '').trim(); }catch(_e){ return ''; } }
  function quitar(op){
    clearInterval(op.reloj);
    if(op.caja && op.caja.parentNode) op.caja.parentNode.removeChild(op.caja);
    if(actual === op) actual = null;
  }
  function pintar(op, pct, texto){
    op.caja.querySelector('.r i').style.width = pct + '%';
    op.caja.querySelector('.a').textContent = texto;
    op.caja.querySelector('.b').textContent = pct + ' %';
  }
  function empezar(){
    var panel = d.getElementById('hc_diagnostico'); if(!panel) return null;
    if(actual) quitar(actual);
    var caja = d.createElement('div'); caja.id = 'auroDxBarra'; caja.setAttribute('role', 'status');
    caja.innerHTML = '<div class="t"><span class="a"></span><span class="b"></span></div><div class="r"><i></i></div>';
    var ref = d.getElementById('auroDxContextoSuperior');
    if(ref && ref.parentNode) ref.parentNode.insertBefore(caja, ref.nextSibling); else panel.insertBefore(caja, panel.firstChild);
    var op = { caja: caja, id: idAtencion(), t0: Date.now(), ok: false, reloj: 0 };
    pintar(op, 5, 'Guardando diagnóstico…');
    op.reloj = setInterval(function(){
      if(idAtencion() !== op.id){ quitar(op); return; }   /* nunca mostrar el avance en otra atención */
      pintar(op, Math.min(95, Math.round(5 + 90 * (1 - Math.exp(-(Date.now() - op.t0) / 3500)))), 'Guardando diagnóstico…');
    }, 250);
    actual = op; return op;
  }
  function confirmar(op){
    op.ok = true; clearInterval(op.reloj);
    op.caja.className = 'ok'; pintar(op, 100, '✓ Diagnóstico guardado');
    setTimeout(function(){ quitar(op); }, 2200);
  }

  /* Confirmación autoritativa: la emite diagnosticos.js después de la respuesta correcta del servidor. */
  d.addEventListener('aurosanax:diagnostico-abierto-guardado', function(e){
    try{
      var x = e.detail || {};
      if(actual && String(x.id_atencion || '') === actual.id && idAtencion() === actual.id) confirmar(actual);
    }catch(_e){}
  });

  function envolver(nombre, selector){
    var original = w[nombre];
    if(typeof original !== 'function' || original.__auroDxBarra) return;
    var nueva = function(){
      var op = null;
      try{ var b = d.querySelector(selector); if(b && !b.disabled && !actual) op = empezar(); }catch(_e){}
      var r = original.apply(this, arguments);
      if(op){
        var fin = function(){
          if(op.ok || actual !== op) return;
          if(idAtencion() !== op.id){ quitar(op); return; }
          clearInterval(op.reloj); op.caja.className = 'no'; pintar(op, 100, '⚠ No se confirmó el guardado');
          setTimeout(function(){ quitar(op); }, 5000);
        };
        Promise.resolve(r).then(fin, fin);
      }
      return r;
    };
    nueva.__auroDxBarra = true;
    w[nombre] = nueva;
  }
  function instalar(){
    envolver('auroDxGuardarCambiosAtencionAbierta', '#auroDxGuardarCambiosAbiertosBtn');
    envolver('auroDxGuardarCorreccionHistorica', '#auroDxContextoSuperior button[onclick="window.auroDxGuardarCorreccionHistorica()"]');
  }
  instalar();
  if(d.readyState !== 'complete') w.addEventListener('load', instalar);
})(window, document);
