/* ==========================================================================
 * BORRADOR 28/12 (copia de boton_progreso.js 1.14.14; la principal no cambia).
 * AUROSANAX 1.14.9 · BOTÓN QUE SE VUELVE BARRITA AL GUARDAR (15/12/2026)
 * --------------------------------------------------------------------------
 * Idea de la plataforma IASYN DIGITAL (barra de la compra): al tocar un botón
 * «Guardar…» o «Actualizar…», el MISMO botón se vuelve barrita: dice
 * «Guardando 35 %» y se va llenando. Sube sola hasta 92 % mientras se espera a
 * Google y llega a 100 % «✓ Guardado» cuando el sistema responde que guardó.
 * Si el servidor responde que NO guardó: «⚠ No se guardó». Si el envío no da
 * respuesta legible (Anamnesis usa no-cors) la barrita solo se quita (1.14.11).
 * - SOLO VISUAL: no cambia el texto del botón, no lo bloquea, no envía nada,
 *   no lee nada extra. Solo mira el guardado que el módulo ya hace.
 * - Fuera: firmar, QR, PDF, imprimir, descargar, motor, sesión.
 * - Si algo falla aquí, el guardado sigue igual (todo va en try/catch).
 * Freno sin publicar: localStorage auro_sin_boton_progreso = 1
 * Para deshacer: quitar la línea <script src="boton_progreso.js"> de index.html.
 * ========================================================================== */
(function(){
  'use strict';
  if(window.__auroBotonProgreso1149) return;
  window.__auroBotonProgreso1149 = true;
  /* BORRADOR 28/12: receta, plan y corrección leen antes de guardar; la barrita espera hasta 20 s. */
  var VENTANA_LARGA_MS = 20000;

  var fetchAnterior = window.fetch;
  if(typeof fetchAnterior !== 'function') return;

  var DESTINO = /^https:\/\/script\.google\.com\/macros\/s\//;
  var ES_GUARDADO = /^(guardar|editar|actualizar|registrar|crear)[A-Za-z0-9_]*$/;
  var NUNCA_ACCION = /firma|firmad|lote|sesion|token|login|clave|motor|qr|pdf|latido|respaldo/i;
  var TEXTO_BOTON = /\b(guardar|actualizar|grabar)\b/i;
  var NUNCA_BOTON = /\bfirm|\bqr\b|pdf|imprim|descarg|motor|clave|contrase|ingresar|login|sesi[oó]n/i;   /* \b: «Confirma» no cuenta como firma */
  var VENTANA_MS = 3000;
  var armado = null;
  var ultimoSinConfirmar = null;
  var ultimoClic = null;
  /* 1.14.12 · Anamnesis: la barrita sigue SUS avisos (empieza al sincronizar, verde al confirmar). */
  var anaBoton = null;
  function botonAnamnesis(){
    var u = ultimoClic;
    if(u && (Date.now() - u.t) < 15000 && document.contains(u.boton)) return u.boton;
    var x = ultimoSinConfirmar;
    if(x && (Date.now() - x.t) < 20000 && document.contains(x.boton)) return x.boton;
    return null;
  }
  window.addEventListener('aurosanax:anamnesis-sincronizando', function(){
    try{
      if(apagado()) return;
      var b = botonAnamnesis(); if(!b) return;
      anaBoton = b;
      if(!(b.__auroBP && b.__auroBP.activo)){ var st = empezar(b); st.anamnesis = true; }
      else b.__auroBP.anamnesis = true;
    }catch(_e){}
  });
  window.addEventListener('aurosanax:anamnesis-confirmada', function(){
    try{
      var b = anaBoton || botonAnamnesis(); anaBoton = null; ultimoSinConfirmar = null;
      if(!b || !document.contains(b) || apagado()) return;
      var st = b.__auroBP;
      if(st){ clearInterval(st.reloj); st.activo = false; st.esperando = false; st.pendientes = 0; }
      estilos();
      b.classList.add('auro-bp1149','auro-bp-ok');
      pintar(b, 100, '✓ Guardado 100 %');
      setTimeout(function(){ if(!(b.__auroBP && b.__auroBP.activo)) quitar(b); }, 1800);
    }catch(_e){}
  });
  window.addEventListener('aurosanax:anamnesis-sincronizacion-pendiente', function(){
    try{
      var b = anaBoton; anaBoton = null;
      if(!b) return;
      var st = b.__auroBP;
      if(st){ clearInterval(st.reloj); st.activo = false; st.esperando = false; st.pendientes = 0; }
      quitar(b);
    }catch(_e){}
  });

  function apagado(){ try{ return localStorage.getItem('auro_sin_boton_progreso') === '1'; }catch(_e){ return false; } }

  function estilos(){
    if(document.getElementById('auroBP1149Css')) return;
    var st = document.createElement('style');
    st.id = 'auroBP1149Css';
    /* El mismo botón se vuelve barrita: una capa cubre el botón con su mismo color
       y el texto «Guardando N %», y encima se va llenando de izquierda a derecha.
       El texto real del botón no se toca (queda debajo de la capa). */
    st.textContent =
      '.auro-bp1149{position:relative;overflow:hidden}' +
      '.auro-bp1149::after{content:attr(data-auro-bp);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
        'background:inherit;color:inherit;font-weight:800;white-space:nowrap;border-radius:inherit;pointer-events:none;z-index:2}' +
      '.auro-bp1149::before{content:"";position:absolute;left:0;top:0;bottom:0;width:var(--auro-bp,0%);' +
        'background:rgba(255,255,255,.28);transition:width .35s ease;pointer-events:none;z-index:3}' +
      '.auro-bp1149.auro-bp-ok::after{background:#15803d;color:#fff}' +
      '.auro-bp1149.auro-bp-ok::before{width:0}' +
      '.auro-bp1149.auro-bp-err::after{background:#b42318;color:#fff}' +
      '.auro-bp1149.auro-bp-err::before{width:0}' +
      /* Un solo aviso: mientras el botón es la barrita, no sale además la pastilla azul (los errores sí). */
      'body:has(.auro-bp1149) .iasyn-pastilla.es-guardando,body:has(.auro-bp1149) .iasyn-pastilla.tipo-ok{display:none!important}' +
      '@media print{.auro-bp1149::before,.auro-bp1149::after{display:none!important}}';
    document.head.appendChild(st);
  }

  function botonDe(el){
    try{
      var b = el && el.closest ? el.closest('button, .btn, [role="button"], input[type="button"], input[type="submit"]') : null;
      if(!b) return null;
      if(b.closest('#auro1146Motivo, #auro1144Aviso')) return null;
      var texto = String(b.innerText || b.value || b.textContent || '').trim();
      var marcas = [b.id, b.className, b.getAttribute('data-accion'), b.title].join(' ');
      if(!TEXTO_BOTON.test(texto)) return null;
      if(NUNCA_BOTON.test(texto) || NUNCA_BOTON.test(marcas)) return null;
      return b;
    }catch(_e){ return null; }
  }

  document.addEventListener('click', function(e){
    try{
      if(apagado()) return;
      var b = botonDe(e.target);
      /* Elegir el motivo toma tiempo: al pulsar en ese cuadro la barrita sigue esperando. */
      if(armado && e.target && e.target.closest && e.target.closest('#auroCorreccionClinicaPremium, #auro1146Motivo')){ armado.t = Date.now(); return; }
      if(b){ armado = { boton:b, t:Date.now(), texto:String(b.textContent || '').trim() }; ultimoClic = { boton:b, t:Date.now() }; }
    }catch(_e){}
  }, true);

  /* ---------- barrita en el botón ---------- */
  function empezar(b){
    if(b.__auroBP && b.__auroBP.activo){ b.__auroBP.pendientes++; return b.__auroBP; }
    /* 1.14.14: el módulo manda otro envío (Examen físico: examen → detalle → diagnósticos):
       la MISMA barrita sigue, sin volver a 5 % ni ponerse verde antes de tiempo. */
    if(b.__auroBP && b.__auroBP.cerrando && b.classList.contains('auro-bp1149')){
      var sc = b.__auroBP;
      clearTimeout(sc.limpiar); sc.cerrando = false; sc.activo = true; sc.pendientes = 1;
      b.classList.remove('auro-bp-ok','auro-bp-err');
      clearInterval(sc.reloj); sc.reloj = setInterval(function(){ tic(b, sc); }, 250);
      return sc;
    }
    estilos();
    if(b.__auroBP){ clearTimeout(b.__auroBP.limpiar); clearTimeout(b.__auroBP.tope); }
    var posAntes = b.style.position;
    var ponerPos = false;
    try{ ponerPos = getComputedStyle(b).position === 'static'; }catch(_e){}
    var st = { activo:true, pendientes:1, ok:true, cancelado:false, sinConfirmar:false, t0:Date.now(), posAntes:posAntes, ponerPos:ponerPos, reloj:null, limpiar:null };
    b.__auroBP = st;
    st.max = Number(b.__auroAvisoPct) || 0;   /* sigue desde el % del clic, sin retroceder */
    if(st.max) st.t0 += 3500 * Math.log(Math.max(0.05, 1 - (st.max - 5) / 87));
    b.classList.remove('auro-bp-ok','auro-bp-err');
    b.classList.add('auro-bp1149');
    pintar(b, st.max || 5, 'Guardando… ' + (st.max || 5) + ' %');
    /* 1.14.12: tope de seguridad: si nada responde en 40 s, la barrita se quita sola. */
    st.tope = setTimeout(function(){ try{ if(b.__auroBP === st && (st.activo || st.esperando)){ clearInterval(st.reloj); st.activo = false; st.esperando = false; quitar(b); } }catch(_e){} }, 40000);
    st.reloj = setInterval(function(){ tic(b, st); }, 250);
    return st;
  }
  function tic(b, st){
    /* 1.14.14: mientras la tarjeta pide el motivo, todavía no se guarda nada: no avanza. */
    if(document.getElementById('auro1146Motivo')){ st.t0 += 250; pintar(b, 0, 'Esperando el motivo…'); return; }
    var s = (Date.now() - st.t0) / 1000;
    var pct = Math.max(st.max || 0, Math.min(92, Math.round(5 + 87 * (1 - Math.exp(-s / 3.5)))));
    st.max = pct;   /* 1.14.14: nunca retrocede */
    pintar(b, pct, 'Guardando… ' + pct + ' %');
  }
  function pintar(b, pct, txt){
    try{ b.style.setProperty('--auro-bp', pct + '%'); b.setAttribute('data-auro-bp', txt); }catch(_e){}
  }
  function quitar(b){
    try{
      b.classList.remove('auro-bp1149','auro-bp-ok','auro-bp-err');
      b.style.removeProperty('--auro-bp');
      b.removeAttribute('data-auro-bp');
    }catch(_e){}
  }
  function terminar(b, st){
    clearInterval(st.reloj);
    st.activo = false;
    if(st.cancelado){ quitar(b); return; }
    /* 1.14.11: envío «a ciegas» (Anamnesis usa no-cors) o corte de red: el módulo
       confirma por su cuenta → la barrita solo se quita, sin verde ni rojo. */
    if(st.sinConfirmar && st.ok){
      ultimoSinConfirmar = { boton:b, t:Date.now() };
      if(st.anamnesis){ st.esperando = true; pintar(b, 96, 'Confirmando… 96 %'); return; }   /* Anamnesis confirma con su aviso (tope 40 s) */
      quitar(b); return;
    }
    if(st.ok){
      /* 1.14.12: el módulo sigue trabajando (vuelve a leer, confirma) con el botón apagado:
         se queda en «Confirmando… 96 %» hasta que el botón vuelve a estar libre (máx. 25 s). */
      var t0 = Date.now();
      st.cerrando = true;
      var listo = function(){
        if(st.activo) return;   /* empezó otro guardado */
        /* 1.14.14: espera 1,5 s de calma por si el módulo manda otro envío seguido. */
        /* Si el botón ya dice «guardada/actualizada ✓», llega a 100 % en ese momento. */
        var yaDice = /(receta|plan) (guardad|actualizad)[ao] ✓/i.test(b.textContent || '');
        if(!yaDice && (Date.now() - t0) < 1500){ tic(b, st); st.limpiar = setTimeout(listo, 200); return; }   /* sigue avanzando, sin saltos */
        if(!yaDice && b.disabled && (Date.now() - t0) < 25000){ pintar(b, 96, 'Confirmando… 96 %'); st.limpiar = setTimeout(listo, 200); return; }
        st.cerrando = false;
        b.classList.add('auro-bp-ok');
        pintar(b, 100, '✓ Guardado 100 %');
        st.limpiar = setTimeout(function(){ quitar(b); }, 1800);
      };
      listo();
    }else{
      b.classList.add('auro-bp-err');
      pintar(b, 100, '⚠ No se guardó');
      st.limpiar = setTimeout(function(){ quitar(b); }, 4000);
    }
  }
  function revisarRespuesta(res, st){
    try{
      if(!res){ st.sinConfirmar = true; return Promise.resolve(); }
      if(res.type === 'opaque' || res.status === 0){ st.sinConfirmar = true; return Promise.resolve(); }
      if(!res.ok){ st.ok = false; return Promise.resolve(); }
      return res.clone().json().then(function(j){
        if(j && j.cancelado_por_usuario) st.cancelado = true;
        else if(j && (j.success === false || j.ok === false || j.bloqueado === true)) st.ok = false;
      }, function(){ /* respuesta sin JSON: se toma como guardado si el servidor respondió OK */ });
    }catch(_e){ return Promise.resolve(); }
  }

  window.fetch = function(input, init){
    var b = null;
    try{
      var ventana = (armado && /receta|plan|correcci/i.test(armado.texto || '')) ? VENTANA_LARGA_MS : VENTANA_MS;
      if(armado && !apagado() && (Date.now() - armado.t) < ventana){
        var url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
        var metodo = String((init && init.method) || 'GET').toUpperCase();
        if(url && DESTINO.test(url) && metodo === 'POST' && init && typeof init.body === 'string' && init.body.charAt(0) === '{'){
          var c = JSON.parse(init.body);
          var accion = String((c && (c.accion || c.action)) || '').trim();
          if(ES_GUARDADO.test(accion) && !NUNCA_ACCION.test(accion) && document.contains(armado.boton)){
            b = armado.boton;
            armado.t = Date.now();   /* un mismo guardado puede enviar 2 o 3 pedidos seguidos */
          }
        }
      }
    }catch(_e){ b = null; }

    var p = fetchAnterior.apply(this, arguments);
    if(!b) return p;

    var st;
    try{ st = empezar(b); }catch(_e){ return p; }
    var fin = function(){
      try{
        if(armado && armado.boton === b) armado.t = Date.now();   /* 1.14.14: el siguiente envío del mismo guardado se junta */
        st.pendientes--;
        if(st.pendientes <= 0) terminar(b, st);
      }catch(_e){}
    };
    p.then(function(res){ return revisarRespuesta(res, st).then(fin, fin); },
           function(){ try{ st.sinConfirmar = true; }catch(_e){} fin(); });   /* corte/aborto: el módulo decide, aquí no se pinta rojo */
    return p;
  };
})();
