/* ============================================================
 * AUROSANAX · iasyn-capa.js · 1.1.0 (01/12/2026) — FASE 1 + colores de la Fase 2
 * Capa común traída de IASYN 2 (2.5.3) y ADAPTADA a AUROSANAX.
 * No cambia la lógica clínica ni los guardados: solo los rodea.
 *
 *  1) Sesión: el pase auro_sesion (el mismo que ya usa AUROSANAX)
 *  2) Mensajes elegantes en lugar de la ventanita gris (alert)
 *  3) «Guardando… / Guardado», sin doble clic
 *  4) Pantalla protegida por inactividad (no cierra la sesión)
 *  5) Datos de pacientes fuera del navegador permanente
 *  6) Colores de la marca (Fase 2): se aplican solo si el centro eligió una paleta
 *     (logo, a mano o tema). El nombre AUROSANAX NO se reemplaza.
 *  7) Casilla LOPDP al registrar paciente
 *  8) Teléfono, cédula, duplicados y edad al escribir (solo avisos)
 *  9) Preguntas elegantes (iasynSiNo / iasynTextoSN) para la Fase 2
 * 10) Lecturas que salen a la vez viajan juntas en 1 pedido (SCRIB 83)
 * NO incluye: choque de citas (AUROSANAX ya usa disponibilidad), marca blanca,
 * instalador. Para desactivar todo: quitar el <script src="iasyn-capa.js">.
 * 1.2.0 (07/12/2026 · PAQUETE ACORDADO):
 * 13) Sin pase no se piden datos: en las pantallas internas, si no hay sesión, las lecturas
 *     no salen (la pantalla ya va al ingreso). Públicas: formulario de citas, resultados,
 *     ingreso, instalador, privacidad y términos. Freno: localStorage auro_frenar_lecturas = 'no'.
 * 14) Volver a la pantalla pedida después de ingresar (asistente comercial).
 * 15) Actualización automática (version.json), al final del archivo.
 * ============================================================ */
(function (w, d) {
  'use strict';
  if (w.__iasynCapa) return;
  w.__iasynCapa = 'auro-1.2.0';

  var PAGINA = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var PUBLICA = /formulariocitas|resultados|login|asistente_comercial/.test(PAGINA);
  /* 1.2.0 · pantallas que pueden leer sin sesión (el resto espera el ingreso) */
  var LECTURA_LIBRE = /formulariocitas|resultados|login|instalacion|privacidad|terminos/.test(PAGINA);
  var API = String(w.API_URL || (w.IASYN_CONFIG && w.IASYN_CONFIG.apiUrl) || '').trim();
  
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  w.iasynEsc = w.iasynEsc || esc;
  /* 2.5.0: hora sola guardada por Google como «1899-12-30 HH:mm:ss» o «1899-12-30THH:mm» → «HH:mm». */
  w.iasynHoraCorta = function (v) {
    var s = txt(v);
    var m = s.match(/^1899-12-3[01][T ](\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] : s;
  };   /* 2.4.0: escape común para textos de pacientes en pantalla */
  function token() {
    try {
      return txt(sessionStorage.getItem('aurosanax_seguridad_token') || '');
    } catch (_e) { return ''; }
  }
  function listo(fn) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn); else fn(); }

  /* ============ 2) MENSAJES ELEGANTES ============ */
  var alertNativo = w.alert ? w.alert.bind(w) : null;
  w.__iasynAlertNativo = alertNativo;
  var confirmNativo = w.confirm ? w.confirm.bind(w) : function () { return false; };
  var promptNativo = w.prompt ? w.prompt.bind(w) : function () { return null; };
  function asegurarCapaMensajes() {
    var c = d.getElementById('iasynMsgRaiz');
    if (c) return c;
    c = d.createElement('div');
    c.id = 'iasynMsgRaiz';
    (d.body || d.documentElement).appendChild(c);
    return c;
  }
  function tipoDe(msg) {
    var m = String(msg).toLowerCase();
    if (/error|no se pudo|falló|fallo|inválid|invalido|incorrect|bloquead|no tiene permiso|denegad/.test(m)) return 'error';
    if (/correctamente|guardad|listo|exitos|actualizad|creado|firmad/.test(m)) return 'ok';
    if (/atención|atencion|advert|revise|seleccione|debe|falta|complete|ingrese/.test(m)) return 'aviso';
    return 'info';
  }
  var ICONOS = { ok: 'bi-check-circle-fill', error: 'bi-x-octagon-fill', aviso: 'bi-exclamation-triangle-fill', info: 'bi-info-circle-fill', pregunta: 'bi-question-circle-fill' };
  function dialogo(opciones) {
    return new Promise(function (resolver) {
      var raiz = asegurarCapaMensajes();
      var tipo = opciones.tipo || 'info';
      var fondo = d.createElement('div');
      fondo.className = 'iasyn-msg-fondo';
      fondo.setAttribute('role', 'dialog');
      fondo.setAttribute('aria-modal', 'true');
      var campo = opciones.campo ? '<input class="iasyn-msg-campo" type="text" value="' + esc(opciones.valor || '') + '">' : '';
      var botones = (opciones.botones || [{ texto: 'Entendido', valor: true, principal: true }]).map(function (b, i) {
        return '<button type="button" data-i="' + i + '" class="iasyn-msg-btn' + (b.principal ? ' es-principal' : '') + '">' + esc(b.texto) + '</button>';
      }).join('');
      fondo.innerHTML =
        '<div class="iasyn-msg-caja tipo-' + tipo + '">' +
          '<div class="iasyn-msg-icono"><i class="bi ' + (ICONOS[tipo] || ICONOS.info) + '"></i></div>' +
          (opciones.titulo ? '<div class="iasyn-msg-titulo">' + esc(opciones.titulo) + '</div>' : '') +
          '<div class="iasyn-msg-texto">' + esc(opciones.texto).replace(/\n/g, '<br>') + '</div>' +
          campo +
          '<div class="iasyn-msg-botones">' + botones + '</div>' +
        '</div>';
      function cerrar(valor) {
        fondo.classList.add('saliendo');
        setTimeout(function () { try { fondo.remove(); } catch (_e) {} }, 160);
        d.removeEventListener('keydown', tecla, true);
        resolver(valor);
      }
      function tecla(e) {
        if (e.key === 'Escape') { e.stopPropagation(); cerrar(opciones.campo ? null : (opciones.valorEscape !== undefined ? opciones.valorEscape : false)); }
        if (e.key === 'Enter') {
          e.stopPropagation(); e.preventDefault();
          var inp = fondo.querySelector('.iasyn-msg-campo');
          var p = (opciones.botones || []).filter(function (b) { return b.principal; })[0];
          cerrar(opciones.campo ? (inp ? inp.value : '') : (p ? p.valor : true));
        }
      }
      fondo.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.iasyn-msg-btn');
        if (!b) return;
        var def = (opciones.botones || [{ valor: true }])[Number(b.getAttribute('data-i'))] || {};
        var inp = fondo.querySelector('.iasyn-msg-campo');
        cerrar(opciones.campo ? (def.valor === false ? null : (inp ? inp.value : '')) : def.valor);
      });
      d.addEventListener('keydown', tecla, true);
      raiz.appendChild(fondo);
      setTimeout(function () {
        var foco = fondo.querySelector('.iasyn-msg-campo') || fondo.querySelector('.iasyn-msg-btn.es-principal');
        if (foco) foco.focus();
      }, 30);
    });
  }
  /* API pública para los módulos (asíncrona). */
  w.iasynAviso = function (texto, tipo, titulo) {
    return dialogo({ texto: texto, tipo: tipo || tipoDe(texto), titulo: titulo || '' });
  };
  w.iasynConfirmar = function (texto, opciones) {
    opciones = opciones || {};
    return dialogo({
      texto: texto, tipo: opciones.tipo || 'pregunta', titulo: opciones.titulo || '',
      botones: [{ texto: opciones.no || 'Cancelar', valor: false }, { texto: opciones.si || 'Aceptar', valor: true, principal: true }]
    });
  };
  w.iasynPedirTexto = function (texto, valor, opciones) {
    opciones = opciones || {};
    return dialogo({
      texto: texto, tipo: 'pregunta', campo: true, valor: valor || '', titulo: opciones.titulo || '',
      botones: [{ texto: 'Cancelar', valor: false }, { texto: opciones.si || 'Aceptar', valor: true, principal: true }]
    });
  };
  /* IASYN 2.4.0 · Reemplazo directo de confirm()/prompt() en los módulos:
     devuelven una promesa (usar con await). Si la capa de mensajes no puede
     mostrarse, se usa la ventanita del navegador: nunca se pierde la pregunta. */
  w.iasynSiNo = function (texto, opciones) {
    try { return w.iasynConfirmar(String(texto == null ? '' : texto), opciones).catch(function () { return confirmNativo(texto); }); }
    catch (_e) { return Promise.resolve(confirmNativo(texto)); }
  };
  w.iasynTextoSN = function (texto, valor, opciones) {
    try { return w.iasynPedirTexto(String(texto == null ? '' : texto), valor, opciones).catch(function () { return promptNativo(texto, valor); }); }
    catch (_e) { return Promise.resolve(promptNativo(texto, valor)); }
  };
  /* Pastilla corta (no interrumpe). */
  w.iasynNotificar = function (texto, tipo, ms) {
    var raiz = asegurarCapaMensajes();
    var p = d.createElement('div');
    p.className = 'iasyn-pastilla tipo-' + (tipo || tipoDe(texto));
    p.innerHTML = '<i class="bi ' + (ICONOS[tipo || tipoDe(texto)] || ICONOS.info) + '"></i><span>' + esc(texto) + '</span>';
    raiz.appendChild(p);
    setTimeout(function () { p.classList.add('saliendo'); setTimeout(function () { try { p.remove(); } catch (_e) {} }, 300); }, ms || 2600);
    return p;
  };
  /* window.alert → mensaje elegante (alert no devuelve valor: el cambio es seguro).
     confirm/prompt se conservan nativos porque los módulos esperan respuesta inmediata. */
  if (alertNativo) {
    w.alert = function (msg) {
      try {
        if (!d.body) { alertNativo(msg); return; }
        w.iasynAviso(String(msg == null ? '' : msg));
      } catch (_e) { alertNativo(msg); }
    };
  }

  /* ============ 5) DATOS DE PACIENTES FUERA DEL NAVEGADOR PERMANENTE ============ */
  var CLAVES_CLINICAS = {
    aurosanax_atenciones_local_v1: 1,
    aurosanax_recetas_emitidas_v1: 1,
    aurosanax_ginecologia_local_v1: 1,
    aurosanax_obstetricia_local_v1: 1,
    aurosanax_anamnesis_por_atencion_v1: 1
  };
  try {
    var SP = Storage.prototype;
    var setN = SP.setItem, getN = SP.getItem, remN = SP.removeItem;
    /* Copias antiguas en el navegador: se borran (la fuente real es la hoja del centro). */
    Object.keys(CLAVES_CLINICAS).forEach(function (k) { try { remN.call(w.localStorage, k); } catch (_e) {} });
    SP.setItem = function (k, v) {
      if (this === w.localStorage && CLAVES_CLINICAS[k]) return setN.call(w.sessionStorage, k, v);
      return setN.apply(this, arguments);
    };
    SP.getItem = function (k) {
      if (this === w.localStorage && CLAVES_CLINICAS[k]) return getN.call(w.sessionStorage, k);
      return getN.apply(this, arguments);
    };
    SP.removeItem = function (k) {
      if (this === w.localStorage && CLAVES_CLINICAS[k]) return remN.call(w.sessionStorage, k);
      return remN.apply(this, arguments);
    };
    w.iasynBorrarDatosLocales = function () {
      Object.keys(CLAVES_CLINICAS).forEach(function (k) { try { remN.call(w.sessionStorage, k); remN.call(w.localStorage, k); } catch (_e) {} });
      try { remN.call(w.localStorage, 'aurosanax_apoyoIA_contexto'); } catch (_e2) {}
    };
    d.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#auroBtnCerrarSesion,#auroBtnCerrarSesionMobile,#cfgCerrarSesion,#secCerrarSesion,.auro-logout-btn,.auro-session-logout,[data-cerrar-sesion]')) {
        w.iasynBorrarDatosLocales();
      }
    }, true);
  } catch (_eS) {}

  /* ============ 1) 3) 8) 10) PEDIDOS AL SERVIDOR ============ */
  function esApi(url) {
    var u = String(url || '');
    return (API && u.indexOf(API) === 0) || /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/.test(u);
  }
  var enCurso = {};
  var fetchNativo = w.fetch ? w.fetch.bind(w) : null;

  /* ============ 13) 1.2.0 · SIN PASE NO SE PIDEN DATOS ============
     La bitácora (23/11–07/12) mostró que al abrir el ERP sin haber entrado
     (pestaña nueva o ícono) salían 5–7 lecturas sin pase antes de ir al ingreso.
     Ahora esas lecturas no salen: la pantalla recibe «Ingrese de nuevo» y sigue
     su camino al ingreso. Guardar NUNCA se frena aquí. */
  function sinPaseNoSale() {
    if (LECTURA_LIBRE) return false;
    try { if (String(localStorage.getItem('auro_frenar_lecturas') || '').toLowerCase() === 'no') return false; } catch (_e) {}
    return true;
  }
  function respuestaSinPase() {
    var cuerpo = JSON.stringify({ success: false, ok: false, sesion_requerida: true, data: [], message: 'Ingrese de nuevo para ver la información.' });
    try { return Promise.resolve(new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'application/json' } })); }
    catch (_e) { return Promise.reject(new Error('Ingrese de nuevo para ver la información.')); }
  }

  /* ============ 14) 1.2.0 · VOLVER A LA PANTALLA PEDIDA DESPUÉS DE INGRESAR ============ */
  try {
    var volverA = txt(sessionStorage.getItem('auro_volver_a') || '');
    if (volverA && token() && !PUBLICA && /^[a-z0-9_\-]+\.html$/i.test(volverA) && volverA.toLowerCase() !== PAGINA) {
      sessionStorage.removeItem('auro_volver_a');
      w.location.replace(volverA);
    }
  } catch (_eV) {}

  /* ============ 12) 2.5.0 · LECTURAS QUE SALEN JUNTAS → 1 PEDIDO ============
     Al abrir una atención, los módulos piden decenas de lecturas casi a la vez.
     Las que salen dentro de la misma ventana corta (25 ms) se mandan juntas en
     UN pedido (iasynLoteLecturas, SCRIB 24). Cada módulo recibe EXACTAMENTE la
     misma respuesta que antes. Si el lote falla o falta una respuesta, esa
     lectura sale sola como siempre. Solo lecturas (listar/buscar/obtener),
     nunca firma, sesión ni guardados. Freno: localStorage iasyn_juntar_lecturas = 'no'. */
  var LOTE_LECTURA = /^(listar|buscar|obtener)[A-Za-z0-9_]*$/;
  var LOTE_NUNCA = /firma|firmad|token|sesion|usuario|clave|bootstrap|instal|respaldo|lote|logo|segur|bitacora|auditoria/i;
  var LOTE_VENTANA_MS = 25, LOTE_MAX = 60;
  var loteCola = [], loteReloj = null, loteApagado = false;
  try { loteApagado = String(localStorage.getItem('iasyn_juntar_lecturas') || '').toLowerCase() === 'no'; } catch (_eL) {}
  function planSolo() { try { return localStorage.getItem('auro_plan_solo') !== 'no'; } catch (_e) { return true; } }
  function juntarLectura(url, opciones) {
    if (loteApagado || PUBLICA || !fetchNativo || !token()) return null;
    if (opciones && (opciones.body || (opciones.signal && opciones.signal.aborted))) return null;
    var q;
    try { q = new URL(url, location.href).searchParams; } catch (_e) { return null; }
    var accion = txt(q.get('accion'));
    if (!LOTE_LECTURA.test(accion) || LOTE_NUNCA.test(accion)) return null;
    /* AUROSANAX 30/12: los protocolos (solo sugerencias) salen solos, sin esperar a las demás lecturas del grupo. Diagnósticos y Plan cargan como siempre. Freno: localStorage auro_plan_solo = 'no' */
    if (planSolo() && /^buscarProtocolosPorCie10$/.test(accion)) return null;
    if (q.has('token') || q.has('session_token')) return null;   /* lecturas que piden la sesión dentro: salen solas */
    var params = {};
    q.forEach(function (v, k) {
      if (k === 'accion' || k === 'auro_sesion' || k === 'iasyn_token' || k === '_') return;
      if (k === 't' && /^\d{12,14}$/.test(v)) return;   /* marca de tiempo anticaché */
      params[k] = v;
    });
    return new Promise(function (resolver, rechazar) {
      var item = { url: url, opciones: opciones, accion: accion, params: params, resolver: resolver, rechazar: rechazar, listo: false };
      if (opciones && opciones.signal) {
        opciones.signal.addEventListener('abort', function () {
          if (item.listo) return; item.listo = true;
          rechazar(typeof DOMException === 'function' ? new DOMException('Lectura cancelada.', 'AbortError') : new Error('AbortError'));
        });
      }
      loteCola.push(item);
      if (loteCola.length >= LOTE_MAX) { clearTimeout(loteReloj); loteReloj = null; despacharLote(); }
      else if (!loteReloj) loteReloj = setTimeout(function () { loteReloj = null; despacharLote(); }, LOTE_VENTANA_MS);
    });
  }
  function lecturaSola(item) {
    if (item.listo) return;
    fetchNativo(item.url, item.opciones).then(function (r) { if (!item.listo) { item.listo = true; item.resolver(r); } },
      function (e) { if (!item.listo) { item.listo = true; item.rechazar(e); } });
  }
  async function despacharLote() {
    var grupo = loteCola.splice(0, loteCola.length).filter(function (x) { return !x.listo; });
    if (!grupo.length) return;
    if (grupo.length === 1 || loteApagado) { grupo.forEach(lecturaSola); return; }
    /* Lecturas repetidas (misma acción y mismos datos) viajan una sola vez. */
    var unicos = new Map();
    grupo.forEach(function (x) { var k = w.iasynClaveLote(x.accion, x.params); if (!unicos.has(k)) unicos.set(k, { accion: x.accion, params: x.params }); });
    var inicio = Date.now(), mapa = null;
    try { mapa = await w.iasynLeerEnLote(Array.from(unicos.values())); } catch (_e) { mapa = null; }
    if (!mapa) { loteApagado = true; grupo.forEach(lecturaSola); return; }   /* sin SCRIB 24: como antes */
    var juntas = 0;
    grupo.forEach(function (x) {
      if (x.listo) return;
      var k = w.iasynClaveLote(x.accion, x.params);
      if (!mapa.has(k)) { lecturaSola(x); return; }
      x.listo = true; juntas++;
      x.resolver(new Response(JSON.stringify(mapa.get(k)), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
    });
    try { console.info('[AUROSANAX tiempos]', { lectura: 'lecturas juntas', pedidas: grupo.length, en_un_pedido: juntas, ms: Date.now() - inicio }); } catch (_e2) {}
  }
  var ACCIONES_GUARDAR = /^(guardar|editar|registrar|crear|actualizar|anular|finalizar|cerrar)/i;
  var ACCIONES_SILENCIO = /Firma|firmar|Voz|latido|heartbeat|despertar|Bitacora|bitacora|cerrarSesion|validarLogin/i;
  var pastillaGuardando = null, guardandoN = 0;
  function mostrarGuardando() {
    guardandoN++;
    if (pastillaGuardando || PUBLICA) return;
    var raiz = asegurarCapaMensajes();
    pastillaGuardando = d.createElement('div');
    pastillaGuardando.className = 'iasyn-pastilla tipo-info es-guardando';
    pastillaGuardando.innerHTML = '<span class="iasyn-giro"></span><span>Guardando…</span>';
    raiz.appendChild(pastillaGuardando);
  }
  function finGuardando(ok) {
    guardandoN = Math.max(0, guardandoN - 1);
    if (guardandoN > 0 || !pastillaGuardando) return;
    var p = pastillaGuardando; pastillaGuardando = null;
    p.classList.remove('es-guardando', 'tipo-info');
    p.classList.add(ok ? 'tipo-ok' : 'tipo-error');
    p.innerHTML = ok ? '<i class="bi bi-check-circle-fill"></i><span>Guardado</span>'
                     : '<i class="bi bi-wifi-off"></i><span>No se pudo guardar. Sus datos siguen en pantalla: intente otra vez.</span>';
    setTimeout(function () { p.classList.add('saliendo'); setTimeout(function () { try { p.remove(); } catch (_e) {} }, 300); }, ok ? 1400 : 4200);
  }
  function valorCasilla(id) { var el = d.getElementById(id); return el ? !!el.checked : null; }

  async function prepararPost(cuerpo) {
    var b = cuerpo;
    var accion = txt(b.accion);
    var data = b.data && typeof b.data === 'object' ? b.data : null;
    /* 1) sesión */
    var t = token();
    if (t && !b.auro_sesion) b.auro_sesion = t;
    /* 8) LOPDP: obligatoria solo al REGISTRAR un paciente nuevo desde las pantallas con casilla */
    if (accion === 'guardarPaciente' && data) {
      var c = valorCasilla('iasynLopdp_pModal');
      if (c === null) c = valorCasilla('iasynLopdp_secPac');
      if (c === false) {
        w.iasynAviso('Para registrar al paciente marque la casilla de autorización de datos personales (LOPDP).', 'aviso');
        throw new Error('Falta la autorización de datos personales (LOPDP).');
      }
      if (c === true) { data.consentimiento_datos = 'SI'; }
    }
    return { cuerpo: b, accion: accion };
  }

  if (fetchNativo) {
    w.fetch = async function (recurso, opciones) {
      var url = typeof recurso === 'string' ? recurso : (recurso && recurso.url) || '';
      if (!esApi(url)) return fetchNativo(recurso, opciones);
      if (!API) API = String(url).split('?')[0];   /* AUROSANAX define API_URL más abajo en la página */
      opciones = Object.assign({}, opciones || {});
      var metodo = String(opciones.method || 'GET').toUpperCase();
      try {
        if (metodo === 'GET' && typeof recurso === 'string') {
          var t = token();
          if (!t && sinPaseNoSale()) return respuestaSinPase();
          if (t && !/[?&]auro_sesion=/.test(recurso)) recurso += (recurso.indexOf('?') === -1 ? '?' : '&') + 'auro_sesion=' + encodeURIComponent(t);
          var juntada = juntarLectura(recurso, opciones);
          if (juntada) return juntada;
          return fetchNativo(recurso, opciones);
        }
        if (metodo === 'POST' && typeof opciones.body === 'string' && opciones.body.charAt(0) === '{') {
          var cuerpo = JSON.parse(opciones.body);
          var prep = await prepararPost(cuerpo);
          opciones.body = JSON.stringify(prep.cuerpo);
          var accion = prep.accion;
          var mostrar = ACCIONES_GUARDAR.test(accion) && !ACCIONES_SILENCIO.test(accion);
          /* 3) sin doble clic: el mismo pedido en curso se reutiliza */
          var clave = mostrar ? accion + '|' + opciones.body.length + '|' + opciones.body.slice(0, 400) + opciones.body.slice(-400) : '';
          if (clave && enCurso[clave]) return enCurso[clave].then(function (r) { return r.clone(); });
          if (mostrar) mostrarGuardando();
          var promesa = fetchNativo(recurso, opciones);
          if (clave) enCurso[clave] = promesa;
          promesa.then(function (r) {
            if (mostrar) finGuardando(r.ok || r.type === 'opaque');
          }, function () {
            if (mostrar) finGuardando(false);
          }).finally(function () { if (clave) setTimeout(function () { delete enCurso[clave]; }, 800); });
          return clave ? promesa.then(function (r) { return r.clone(); }) : promesa;
        }
      } catch (e) {
        if (/LOPDP/.test(e.message)) throw e;
        /* Cualquier problema de la capa: el pedido sale igual que antes. */
      }
      return fetchNativo(recurso, opciones);
    };
  }
  w.addEventListener('offline', function () { w.iasynNotificar('Sin conexión a internet. No cierre la página: sus datos siguen en pantalla.', 'error', 6000); });
  w.addEventListener('online', function () { w.iasynNotificar('Conexión recuperada.', 'ok'); });

  /* ============ 11) VARIAS LECTURAS EN 1 PEDIDO (SCRIB 24) ============
     Devuelve un Map «clave → respuesta» con EXACTAMENTE la misma respuesta que
     daría cada lectura por separado. Si el servidor aún no tiene SCRIB 24, o
     algo falla, devuelve null y el módulo lee como siempre (sin cambios). */
  w.iasynClaveLote = function (accion, params) {
    var p = params || {};
    return txt(accion) + '|' + Object.keys(p).filter(function (k) {
      return k !== '_' && k !== 'auro_sesion' && k !== 'iasyn_token' && k !== 'token' && p[k] !== undefined && p[k] !== null && txt(p[k]) !== '';
    }).sort().map(function (k) { return k + '=' + txt(p[k]); }).join('&');
  };
  w.iasynLeerEnLote = async function (pedidos, extra) {
    if (!API || !token()) return null;
    try {
      var cuerpo = Object.assign({ pedidos: pedidos || [] }, extra || {});
      var control = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var reloj = control ? setTimeout(function () { control.abort(); }, 90000) : null;
      var r = await w.fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, cache: 'no-store', body: JSON.stringify({ accion: 'iasynLoteLecturas', data: cuerpo }), signal: control ? control.signal : undefined });
      if (reloj) clearTimeout(reloj);
      var j = await r.json();
      if (!j || j.success !== true || !Array.isArray(j.resultados)) return null;
      var mapa = new Map();
      j.resultados.forEach(function (x) { if (x && x.ok) mapa.set(w.iasynClaveLote(x.accion, x.params), x.data); });
      return mapa;
    } catch (_e) { return null; }
  };

  /* ============ 4) BLOQUEO SUAVE POR INACTIVIDAD ============ */
  function iniciarInactividad() {
    if (PUBLICA) return;
    var minutos = 15;
    try { var m = Number((w.auroConfiguracionCentro || {}).inactividad_minutos); if (m >= 2 && m <= 120) minutos = m; } catch (_e) {}
    var ultimo = Date.now(), velo = null;
    function actividad() { ultimo = Date.now(); }
    ['mousemove', 'keydown', 'pointerdown', 'touchstart', 'wheel', 'scroll'].forEach(function (ev) { d.addEventListener(ev, actividad, { passive: true, capture: true }); });
    function cubrir() {
      if (velo || !token()) return;
      velo = d.createElement('div');
      velo.id = 'iasynVeloInactividad';
      velo.innerHTML = '<div class="iasyn-velo-caja"><i class="bi bi-shield-lock-fill"></i><b>Pantalla protegida</b><span>Por privacidad se cubrió la pantalla. Lo escrito sigue aquí.</span><button type="button" class="iasyn-msg-btn es-principal">Continuar</button></div>';
      velo.addEventListener('click', function () { try { velo.remove(); } catch (_e) {} velo = null; ultimo = Date.now(); });
      d.body.appendChild(velo);
    }
    setInterval(function () { if (Date.now() - ultimo > minutos * 60000) cubrir(); }, 20000);
  }

  /* ============ 6) MARCA BLANCA ============ */
  function hexValido(h) { return /^#[0-9a-f]{6}$/i.test(txt(h)); }
  function hexARgb(h) { h = txt(h).replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgbAHex(r) { return '#' + r.map(function (x) { x = Math.max(0, Math.min(255, Math.round(x))); return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function luz(rgb) {
    var a = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  function contraste(a, b) { var l1 = luz(a), l2 = luz(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function mezclar(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  /* Oscurece hasta que el texto blanco se lea bien sobre el color (mínimo 4,5). */
  function legible(rgb) {
    var c = rgb.slice(), n = 0;
    while (contraste(c, [255, 255, 255]) < 4.5 && n < 20) { c = mezclar(c, [0, 0, 0], 0.08); n++; }
    return c;
  }
  function armarPaleta(c1, c2) {
    var p = legible(hexARgb(c1));
    var s = hexValido(c2) ? hexARgb(c2) : mezclar(p, [255, 255, 255], 0.35);
    return {
      color_principal: rgbAHex(p),
      color_secundario: rgbAHex(s),
      color_suave: rgbAHex(mezclar(p, [255, 255, 255], 0.92)),
      color_fondo: rgbAHex(mezclar(p, [255, 255, 255], 0.97)),
      color_texto: rgbAHex(mezclar(p, [0, 0, 0], 0.78))
    };
  }
  w.iasynArmarPaleta = armarPaleta;
  function aplicarMarca(m) {
    if (!m) return;
    var r = d.documentElement.style;
    var c1 = hexValido(m.color_principal) ? m.color_principal : '', c2 = hexValido(m.color_secundario) ? m.color_secundario : '';
    if (c1) {
      var pal = armarPaleta(c1, c2);
      ['suave', 'fondo', 'texto'].forEach(function (k) { if (hexValido(m['color_' + k])) pal['color_' + k] = m['color_' + k]; });
      var mapa = {
        '--iasyn-c1': pal.color_principal, '--iasyn-c2': pal.color_secundario, '--iasyn-suave': pal.color_suave,
        '--iasyn-fondo': pal.color_fondo, '--iasyn-texto': pal.color_texto,
        '--iasyn-c1-rgb': hexARgb(pal.color_principal).join(','),
        '--primary': pal.color_principal, '--primary-2': pal.color_secundario, '--primary2': pal.color_secundario,
        '--primary-3': pal.color_secundario, '--soft': pal.color_suave,
        '--au-primary': pal.color_principal, '--au-primary-dark': pal.color_texto, '--au-primary-soft': pal.color_suave, '--au-secondary': pal.color_secundario
      };
      Object.keys(mapa).forEach(function (k) { r.setProperty(k, mapa[k]); });
      d.documentElement.classList.add('iasyn-con-marca');
      var meta = d.querySelector('meta[name="theme-color"]');
      if (!meta) { meta = d.createElement('meta'); meta.name = 'theme-color'; d.head.appendChild(meta); }
      meta.content = pal.color_principal;
    }
      }
  /* AUROSANAX Fase 2 · COLORES DE LA MARCA (versión final de IASYN 2.6, adaptada).
     El NOMBRE AUROSANAX nunca se reemplaza. Los colores solo cambian cuando el centro
     eligió una paleta (colores del logo, a mano o un tema): se reconoce porque la
     configuración trae color_suave o paleta_origen. Sin eso, AUROSANAX se ve como hoy. */
  var CLAVE_MARCA = 'aurosanax_marca_v1';      /* solo colores: no hay datos de pacientes */
  function tienePaleta(m) { return !!m && (hexValido(m.color_suave) || !!txt(m.paleta_origen)); }
  function guardarMarca(m) {
    var x = {};
    ['color_principal', 'color_secundario', 'color_suave', 'color_fondo', 'color_texto', 'paleta_origen'].forEach(function (k) { x[k] = txt(m[k]); });
    try { localStorage.setItem(CLAVE_MARCA, JSON.stringify(x)); } catch (_e) {}
  }
  w.iasynAplicarMarca = function (cfg) {
    cfg = cfg || {};
    if (!tienePaleta(cfg) || !hexValido(cfg.color_principal)) return false;
    aplicarMarca(cfg);
    guardarMarca(cfg);
    return true;
  };
  /* «Colores originales de AUROSANAX»: quita todo lo que puso la paleta y la página
     vuelve a verse exactamente como siempre (sus propios colores y su logo). */
  w.iasynQuitarMarca = function () {
    var r = d.documentElement.style;
    ['--iasyn-c1', '--iasyn-c2', '--iasyn-suave', '--iasyn-fondo', '--iasyn-texto', '--iasyn-c1-rgb', '--primary', '--primary-2', '--primary2',
     '--primary-3', '--soft', '--au-primary', '--au-primary-dark', '--au-primary-soft', '--au-secondary'].forEach(function (k) { r.removeProperty(k); });
    d.documentElement.classList.remove('iasyn-con-marca');
    try { localStorage.removeItem(CLAVE_MARCA); } catch (_e) {}
  };
  try { var guardada = JSON.parse(localStorage.getItem(CLAVE_MARCA) || 'null'); if (tienePaleta(guardada)) aplicarMarca(guardada); } catch (_eM) {}
  function esperarConfiguracion() {
    var intentos = 0;
    var t = setInterval(function () {
      intentos++;
      var cfg = w.auroConfiguracionCentro || w.auroConfiguracionCentroSecretaria;
      if (cfg && typeof cfg === 'object') {
        var datos = cfg.datos && typeof cfg.datos === 'object' ? cfg.datos : cfg;
        clearInterval(t);
        if (!w.iasynAplicarMarca(datos)) w.iasynQuitarMarca();
        return;
      }
      if (intentos > 40) clearInterval(t);
    }, 500);
  }

  /* ============ 7) COLORES AUTOMÁTICOS DESDE EL LOGO ============ */
  /* Devuelve los colores más representativos (ignora blanco, negro y grises). */
  w.iasynColoresDeImagen = function (fuente) {
    return new Promise(function (resolver, rechazar) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var lado = 80, cv = d.createElement('canvas');
          var esc_ = Math.min(1, lado / Math.max(img.naturalWidth || lado, img.naturalHeight || lado));
          cv.width = Math.max(1, Math.round((img.naturalWidth || lado) * esc_));
          cv.height = Math.max(1, Math.round((img.naturalHeight || lado) * esc_));
          var ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          var px = ctx.getImageData(0, 0, cv.width, cv.height).data, cubos = {};
          for (var i = 0; i < px.length; i += 4) {
            var r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3];
            if (a < 200) continue;
            var max = Math.max(r, g, b), min = Math.min(r, g, b);
            if (max - min < 28 || max < 35 || min > 235) continue;          /* gris, negro o blanco */
            var k = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4);
            var c = cubos[k] || (cubos[k] = { n: 0, r: 0, g: 0, b: 0 });
            c.n++; c.r += r; c.g += g; c.b += b;
          }
          var lista = Object.keys(cubos).map(function (k) { var c = cubos[k]; return { n: c.n, rgb: [c.r / c.n, c.g / c.n, c.b / c.n] }; })
            .sort(function (a, b) { return b.n - a.n; });
          if (!lista.length) { resolver([]); return; }
          var elegidos = [lista[0].rgb];
          for (var j = 1; j < lista.length && elegidos.length < 3; j++) {
            var dist = elegidos.every(function (e) { return Math.abs(e[0] - lista[j].rgb[0]) + Math.abs(e[1] - lista[j].rgb[1]) + Math.abs(e[2] - lista[j].rgb[2]) > 90; });
            if (dist) elegidos.push(lista[j].rgb);
          }
          resolver(elegidos.map(rgbAHex));
        } catch (e) { rechazar(e); }
      };
      img.onerror = function () { rechazar(new Error('No se pudo leer la imagen del logo.')); };
      if (fuente instanceof Blob) {
        var lector = new FileReader();
        lector.onload = function () { img.src = lector.result; };
        lector.onerror = function () { rechazar(new Error('No se pudo leer el archivo.')); };
        lector.readAsDataURL(fuente);
      } else img.src = String(fuente || '');
    });
  };
  /* Panel «Usar estos colores / Ajustar a mano» (configuracion.html). */
  w.iasynPanelColores = function (contenedor, fuente, alGuardar) {
    if (!contenedor) return;
    contenedor.innerHTML = '<div class="iasyn-colores-panel"><span class="iasyn-giro"></span> Detectando colores del logo…</div>';
    /* 2.5.0: si no se pueden leer los colores, se avisa claro y se parte de los colores
       ACTUALES de la marca (no de una paleta morada que parecía venir del logo). */
    function paletaActual() {
      var cs = getComputedStyle(d.documentElement);
      var c1 = txt(cs.getPropertyValue('--iasyn-c1')), c2 = txt(cs.getPropertyValue('--iasyn-c2'));
      return armarPaleta(hexValido(c1) ? c1 : '#8b1e5a', hexValido(c2) ? c2 : '');
    }
    var aviso = '';
    w.iasynColoresDeImagen(fuente).then(function (cols) {
      if (!cols.length) {
        aviso = 'El logo no tiene colores claros para detectar (es blanco, negro o gris). Elija los colores a mano.';
        dibujar(paletaActual(), true);
        return;
      }
      dibujar(armarPaleta(cols[0], cols[1]), false);
    }).catch(function () {
      aviso = 'No se pudieron leer los colores de esta imagen. Suba el logo desde su computadora o elija los colores a mano (abajo están sus colores actuales).';
      dibujar(paletaActual(), true);
    });
    function dibujar(pal, soloMano) {
      var nombres = { color_principal: 'Principal', color_secundario: 'Secundario', color_suave: 'Suave', color_fondo: 'Fondo', color_texto: 'Texto' };
      var html = (aviso ? '<div class="iasyn-colores-panel iasyn-colores-aviso" role="status"><i class="bi bi-info-circle"></i> ' + esc(aviso) + '</div>' : '') +
        '<div class="iasyn-colores-panel"><div class="iasyn-colores-titulo"><i class="bi bi-palette2"></i> ' + (soloMano ? 'Elija los colores de su marca' : 'Colores detectados en su logo') + '</div><div class="iasyn-colores-fila">';
      Object.keys(nombres).forEach(function (k) {
        html += '<label class="iasyn-color-muestra"><input type="color" data-k="' + k + '" value="' + pal[k] + '" ' + (soloMano ? '' : 'disabled') + '><span>' + nombres[k] + '</span></label>';
      });
      html += '</div><div class="iasyn-colores-vista" style="background:linear-gradient(135deg,' + pal.color_principal + ',' + pal.color_secundario + ')">Así se verán sus botones y encabezados</div>' +
        '<div class="iasyn-colores-botones"><button type="button" class="iasyn-msg-btn es-principal" data-accion="usar">Usar estos colores</button>' +
        '<button type="button" class="iasyn-msg-btn" data-accion="mano">Ajustar a mano</button></div></div>';
      contenedor.innerHTML = html;
      contenedor.querySelector('[data-accion="mano"]').onclick = function () {
        contenedor.querySelectorAll('input[type=color]').forEach(function (i) { i.disabled = false; });
      };
      contenedor.querySelectorAll('input[type=color]').forEach(function (i) {
        i.oninput = function () {
          var v = {}; contenedor.querySelectorAll('input[type=color]').forEach(function (x) { v[x.getAttribute('data-k')] = x.value; });
          var p2 = armarPaleta(v.color_principal, v.color_secundario);
          var vista = contenedor.querySelector('.iasyn-colores-vista');
          if (vista) vista.style.background = 'linear-gradient(135deg,' + p2.color_principal + ',' + v.color_secundario + ')';
        };
      });
      contenedor.querySelector('[data-accion="usar"]').onclick = function () {
        var v = { paleta_origen: soloMano ? 'manual' : 'logo' };
        contenedor.querySelectorAll('input[type=color]').forEach(function (x) { v[x.getAttribute('data-k')] = x.value; });
        var fin = armarPaleta(v.color_principal, v.color_secundario);
        ['color_suave', 'color_fondo', 'color_texto'].forEach(function (k) { fin[k] = v[k] || fin[k]; });
        fin.paleta_origen = v.paleta_origen;
        aplicarMarca(fin);
        if (typeof alGuardar === 'function') alGuardar(fin);
      };
    }
  };

  /* ============ 9) PACIENTES: TELÉFONO, CÉDULA, DUPLICADOS, EDAD ============ */
  function normalizarTelefono(v) {
    var t = txt(v); if (!t) return '';
    var dg = t.replace(/\D/g, '');
    if (/^\+/.test(t)) return /^593\d{9}$/.test(dg) ? '0' + dg.slice(3) : '+' + dg;
    if (/^593\d{9}$/.test(dg)) return '0' + dg.slice(3);
    if (/^9\d{8}$/.test(dg)) return '0' + dg;
    if (/^0\d{8,9}$/.test(dg)) return dg;
    return t;
  }
  function telefonoOk(t) { return !t || /^09\d{8}$/.test(t) || /^0[2-7]\d{7}$/.test(t) || /^\+\d{8,15}$/.test(t); }
  function cedulaOk(c) {
    if (!/^\d{10}$/.test(c)) return false;
    var p = Number(c.slice(0, 2)); if (!((p >= 1 && p <= 24) || p === 30) || Number(c[2]) >= 6) return false;
    var s = 0; for (var i = 0; i < 9; i++) { var n = Number(c[i]) * (i % 2 ? 1 : 2); s += n > 9 ? n - 9 : n; }
    return (10 - s % 10) % 10 === Number(c[9]);
  }
  function documentoAviso(v) {
    var t = txt(v).replace(/\s+/g, ''); if (!t) return '';
    if (/^\d{10}$/.test(t)) return cedulaOk(t) ? '' : 'La cédula no parece válida. Revise los números.';
    if (/^\d{13}$/.test(t)) return (t.slice(10) !== '000' && (Number(t[2]) >= 6 || cedulaOk(t.slice(0, 10)))) ? '' : 'El RUC no parece válido.';
    if (/^\d+$/.test(t)) return 'Una cédula tiene 10 números y un RUC 13.';
    return /^[A-Za-z0-9]{5,20}$/.test(t) ? '' : 'Revise el número de documento.';
  }
  w.iasynValidarDocumento = documentoAviso;
  w.iasynNormalizarTelefono = normalizarTelefono;
  function pista(el, texto, tipo) {
    var id = el.id + '__pista', p = d.getElementById(id);
    if (!texto) { if (p) p.remove(); el.classList.remove('iasyn-campo-aviso'); return; }
    if (!p) { p = d.createElement('div'); p.id = id; p.className = 'iasyn-pista'; el.insertAdjacentElement('afterend', p); }
    p.className = 'iasyn-pista tipo-' + (tipo || 'aviso');
    p.textContent = texto;
    el.classList.toggle('iasyn-campo-aviso', tipo !== 'ok');
  }
  function listaPacientes() {
    try { if (Array.isArray(w.patients)) return w.patients; } catch (_e) {}
    try { if (typeof patients !== 'undefined' && Array.isArray(patients)) return patients; } catch (_e2) {}  // eslint-disable-line no-undef
    try { if (Array.isArray(w.secPacientes)) return w.secPacientes; } catch (_e3) {}
    return [];
  }
  function sinTildes(s) { return txt(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' '); }
  function buscarDuplicado(ids) {
    var doc = txt((d.getElementById(ids.doc) || {}).value).replace(/\D/g, '');
    var tel = normalizarTelefono((d.getElementById(ids.tel) || {}).value);
    var nom = sinTildes(((d.getElementById(ids.nom) || {}).value || '') + ' ' + ((d.getElementById(ids.ape) || {}).value || ''));
    var editando = txt((d.getElementById(ids.id) || {}).value) || txt(w.editingPatientId || '');
    var ya = listaPacientes().filter(function (p) {
      var pid = txt(p.id_paciente || p.id);
      if (editando && pid === editando) return false;
      var pdoc = txt(p.numero_documento || p.cedula).replace(/\D/g, '');
      var ptel = normalizarTelefono(p.telefono || p.whatsapp);
      var pnom = sinTildes((p.nombres || '') + ' ' + (p.apellidos || '') || p.nombre);
      return (doc && pdoc && doc === pdoc) || (tel && ptel && tel === ptel && tel.length >= 9) || (nom.length > 8 && pnom === nom);
    });
    var caja = d.getElementById(ids.doc);
    if (!caja) return;
    if (ya.length) {
      var p = ya[0];
      pista(caja, 'Posible paciente repetido: ' + txt((p.nombres || '') + ' ' + (p.apellidos || '') || p.nombre) + (p.numero_documento ? ' · ' + p.numero_documento : '') + '. Revise antes de guardar (solo es un aviso).', 'aviso');
    } else {
      var msg = documentoAviso(caja.value);
      pista(caja, msg, 'aviso');
    }
  }
  function edadDesde(v) {
    var m = txt(v).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return '';
    var n = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), h = new Date();
    var e = h.getFullYear() - n.getFullYear();
    if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) e--;
    return e >= 0 && e < 130 ? e : '';
  }
  function engancharPaciente(ids, casillaId, antesDe) {
    var doc = d.getElementById(ids.doc);
    if (!doc || doc.__iasynCapa) return;
    doc.__iasynCapa = true;
    [ids.tel, ids.telEm].forEach(function (id) {
      var el = d.getElementById(id); if (!el) return;
      el.setAttribute('inputmode', 'tel');
      el.addEventListener('blur', function () {
        var n = normalizarTelefono(el.value);
        if (n !== el.value) el.value = n;
        pista(el, telefonoOk(n) ? '' : 'Use 09XXXXXXXX (celular) o +código del país.', 'aviso');
      });
    });
    [ids.doc, ids.tel, ids.nom, ids.ape].forEach(function (id) {
      var el = d.getElementById(id); if (el) el.addEventListener('blur', function () { buscarDuplicado(ids); });
    });
    var nac = d.getElementById(ids.nac);
    if (nac) {
      var mostrarEdad = function () {
        var e = edadDesde(nac.value);
        pista(nac, e === '' ? '' : 'Edad: ' + e + (e === 1 ? ' año' : ' años'), 'ok');
      };
      nac.addEventListener('change', mostrarEdad);
      nac.addEventListener('input', mostrarEdad);
    }
    /* Casilla LOPDP */
    var ancla = d.getElementById(antesDe);
    if (ancla && !d.getElementById(casillaId)) {
      var envoltura = ancla.closest('.col-12,.col-md-12,.col-md-6,.col-md-4,.col-md-8') || ancla.parentNode;
      var cont = d.createElement('div');
      cont.className = 'col-12';
      cont.innerHTML = '<label class="iasyn-lopdp"><input type="checkbox" id="' + casillaId + '"> <span>El paciente autoriza el uso de sus datos personales y de salud para su atención médica, según la Ley Orgánica de Protección de Datos Personales (LOPDP). <small>Obligatorio al registrar un paciente nuevo.</small></span></label>';
      envoltura.parentNode.insertBefore(cont, envoltura.nextSibling);
    }
  }
  w.iasynEdadDesde = edadDesde;

  /* ============ INICIO ============ */
  listo(function () {
    asegurarCapaMensajes();
    esperarConfiguracion();
    iniciarInactividad();
    var engancharTodos = function () {
      engancharPaciente({ doc: 'pCedula', tel: 'pTelefono', telEm: 'pTelefonoEmergencia', nom: 'pNombres', ape: 'pApellidos', nac: 'pNacimiento', id: '' }, 'iasynLopdp_pModal', 'pNotas');
      engancharPaciente({ doc: 'secPacDocumento', tel: 'secPacTelefono', telEm: 'secPacTelefonoEmergencia', nom: 'secPacNombres', ape: 'secPacApellidos', nac: 'secPacNacimiento', id: 'secPacId' }, 'iasynLopdp_secPac', 'secPacNotas');
    };
    engancharTodos();
    setTimeout(engancharTodos, 2500);
    /* La casilla LOPDP solo es obligatoria al crear: al editar se marca sola. */
    d.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('[onclick*="openPatientModal"],[onclick*="editarPaciente"],[onclick*="abrirModalPaciente"],[onclick*="secPacNuevo"],[onclick*="secPacEditar"]');
      if (!b) return;
      setTimeout(function () {
        ['iasynLopdp_pModal', 'iasynLopdp_secPac'].forEach(function (id) {
          var c = d.getElementById(id); if (!c) return;
          var editando = (id === 'iasynLopdp_pModal') ? !!w.editingPatientId : !!txt((d.getElementById('secPacId') || {}).value);
          c.checked = editando;
        });
      }, 120);
    }, true);
  });
})(window, document);

/* ============ 15) 1.2.0 · ACTUALIZACIÓN AUTOMÁTICA (como IASYN 2.15.0, adaptada a AUROSANAX) ============
 * Mira version.json (sin caché) al abrir, al volver a la pestaña y cada 15 min.
 * Si hay una versión más nueva:
 *  - recién abierta la pantalla, o al volver a ella, y sin nada escrito → «✨ Actualizando…» y recarga sola (una vez por versión);
 *  - si se escribió algo, Aura está abierta, hay una ventana abierta o se está usando → botón «Actualizar ahora» (nunca se pierde lo escrito).
 * AUROSANAX usa ?v= con fecha en cada archivo: la recarga trae la página nueva (?v= de la página) y ella trae sus archivos nuevos.
 * REGLA al subir: cambiar version.json + AURO_VERSION (aquí abajo) + ?v= de iasyn-capa.js en las pantallas.
 * Numeración que sube: 1.9.0 → 1.9.1 (arreglo) → 1.10.0 (mejora) → 1.11.0 (08/12: Aura 1.7.0, BI-RADS 4/5 sin biopsia) → 1.11.1 (número del script visible) → 1.12.0 (Aura 1.8.0 más rápida) → 1.12.1 (Aura sigue en la misma consulta; «Cloud» en vez de «Script»).
 * Freno: localStorage auro_actualizar_solo = 'no' (solo muestra el botón). */
(function (w, d) {
  'use strict';
  var AURO_VERSION = '1.18.2';
  w.AUROSANAX_VERSION = AURO_VERSION;
  if (!w.fetch || w.__auroActualizador) return; w.__auroActualizador = true;
  function mayor(a, b) {
    var x = String(a).split('.'), y = String(b).split('.');
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var n = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0); if (n) return n > 0; }
    return false;
  }
  var abierta = Date.now(), volvio = 0, escribio = false;
  d.addEventListener('input', function (e) { if (e && e.isTrusted !== false) escribio = true; }, true);
  function ocupado() {
    if (escribio) return true;
    try {
      var p = d.getElementById('auraErpPanel'); if (p && p.classList.contains('abierto')) return true;
      if (w.speechSynthesis && w.speechSynthesis.speaking) return true;
      if (d.querySelector('.modal.show,.modalx.show,.modalx.open,.modalx.active,[role="dialog"][aria-modal="true"]:not([hidden])')) return true;
    } catch (_e) {}
    return false;
  }
  function soloBoton() { try { return String(localStorage.getItem('auro_actualizar_solo') || '').toLowerCase() === 'no'; } catch (_e) { return false; } }
  function irA(v) { try { var u = new URL(w.location.href); u.searchParams.set('v', v); w.location.replace(u.toString()); } catch (e) { w.location.reload(); } }
  function cinta(texto, boton, v) {
    var id = 'auroVerNueva', b = d.getElementById(id);
    if (!b) {
      b = d.createElement(boton ? 'button' : 'div'); b.id = id; if (boton) b.type = 'button';
      b.setAttribute('role', 'status');
      b.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(16px + env(safe-area-inset-bottom));margin:0 auto;width:max-content;max-width:94vw;z-index:2147483000;' +
        'border:0;border-radius:999px;padding:12px 20px;cursor:' + (boton ? 'pointer' : 'default') + ';color:#fff;' +
        'font:700 14px/1.2 var(--iasyn-letra,Inter,system-ui,sans-serif);background:var(--iasyn-c1,#8b1e5a);' +
        'box-shadow:0 12px 30px rgba(var(--iasyn-c1-rgb,139,30,90),.35),0 2px 6px rgba(17,24,39,.12)';
      (d.body || d.documentElement).appendChild(b);
    }
    b.textContent = texto;
    if (boton) b.onclick = function () { b.textContent = '✨ Actualizando…'; irA(v); };
  }
  function revisar() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && String(j.version || ''); if (!v || !mayor(v, AURO_VERSION)) return;
      var clave = 'auro_recargado', ya = '';
      try { ya = sessionStorage.getItem(clave) || ''; } catch (e) {}
      var momento = (Date.now() - abierta < 20000) || (volvio && Date.now() - volvio < 20000);
      if (ya === v || !momento || ocupado() || soloBoton()) { cinta('✨ Hay una versión nueva · Actualizar ahora', true, v); return; }
      try { sessionStorage.setItem(clave, v); } catch (e) {}
      cinta('✨ Actualizando…', false, v);
      setTimeout(function () { irA(v); }, 700);
    }).catch(function () {});
  }
  /* Versión visible arriba, junto al nombre (solo texto; no cambia nada más). */
  function ponerVersion() {
    try {
      var marca = d.querySelector('.brand'); if (!marca || d.getElementById('auroVersionMarca')) return;
      var caja = marca.querySelector(':scope > div:not(.brand-logo)') || marca;
      var v = d.createElement('span'); v.id = 'auroVersionMarca'; v.textContent = 'v' + AURO_VERSION;
      v.title = 'Versión del sistema AUROSANAX';
      v.style.cssText = 'display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;font:700 10.5px/1.4 var(--iasyn-letra,Inter,system-ui,sans-serif);' +
        'letter-spacing:.03em;color:#fff;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.32)';
      caja.appendChild(d.createElement('br')); caja.appendChild(v);
      ponerScript(v);
    } catch (_e) {}
  }
  /* 1.11.1 · Número del script junto a la versión. 1.12.1: se muestra como «v1.12.1 · Cloud 96» (pedido del usuario: nunca la palabra «script» en pantalla) (pregunta pública auroScriptVersion,
     1 vez por pestaña; si el script es viejo y no responde, no se muestra nada). */
  function ponerScript(v) {
    if (/formulariocitas|resultados/i.test(location.pathname)) return; /* pantallas de pacientes: sin número del script */
    /* 1.12.1 · solo el ADMINISTRADOR ve «· Cloud NN»; médicos, secretaría y la pantalla de ingreso ven solo la versión */
    var rol = '';
    try { var u = JSON.parse(sessionStorage.getItem('aurosanax_seguridad_usuario') || sessionStorage.getItem('aurosanax_seguridad_sesion') || '{}'); rol = String((u && u.rol) || '').toUpperCase(); } catch (_eR) {}
    if (rol !== 'ADMINISTRADOR') return;
    var clave = 'auro_scrib_numero';
    function pintar(n) { if (n) { v.textContent = 'v' + AURO_VERSION + ' · Cloud ' + n; v.title = 'Versión del sistema AUROSANAX · Cloud ' + n; } }
    /* 1.14.2 · se muestra el número guardado y, en segundo plano, se vuelve a preguntar
       al abrir cada pantalla: si el Cloud cambió, se corrige solo. Si no responde, queda el guardado. */
    try { var g = sessionStorage.getItem(clave); if (g) pintar(g); } catch (_e) {}
    setTimeout(function () {
      var api = String(w.API_URL || (w.AUROSANAX_CONFIG && w.AUROSANAX_CONFIG.API_URL) || (w.IASYN_CONFIG && w.IASYN_CONFIG.apiUrl) || '').trim();
      if (!api) return;
      fetch(api + (api.indexOf('?') === -1 ? '?' : '&') + 'accion=auroScriptVersion&t=' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        var n = j && j.success && parseInt(j.scrib, 10);
        if (!n) return;
        try { sessionStorage.setItem(clave, String(n)); } catch (_e) {}
        pintar(String(n));
      }).catch(function () {});
    }, 2500);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', ponerVersion); else ponerVersion();
  setTimeout(revisar, 3000); setInterval(revisar, 15 * 60000);
  d.addEventListener('visibilitychange', function () { if (!d.hidden) { volvio = Date.now(); revisar(); } });
})(window, document);

/* ============ AUROSANAX 1.13.0 · SESIÓN SIN PERDER NADA (módulo aparte, adaptado de IASYN 2 2.19.0) ============
 * Si la sesión termina mientras se trabaja:
 *  - Lo que se estaba guardando o leyendo ESPERA (no se pierde) y sale «Su sesión terminó»
 *    con usuario y contraseña aquí mismo. Al entrar, lo pendiente se envía solo.
 *  - Copia de respaldo de lo escrito (solo esta pestaña; nunca contraseñas; se borra al cerrar sesión).
 *    Si hubo que ir al inicio de sesión, al volver ofrece «Restaurar» SOLO en la misma consulta
 *    (mismo usuario y misma atención) y nunca pisa lo que ya está escrito.
 *  - Si entra OTRA persona, lo pendiente del anterior no se envía.
 * No cambia el servidor, ni el inicio de sesión normal, ni permisos, ni datos clínicos.
 * Sin el medidor de velocidad de IASYN (no se portó).
 * FRENO (en esa computadora): localStorage aurosanax_sesion_segura = 'no'. */
(function (w, d) {
  'use strict';
  if (w.__auroSesion113 || !w.fetch) return; w.__auroSesion113 = true;

  var PAGINA = (location.pathname.split('/').pop() || 'index.html').toLowerCase().replace(/^([^.]+)$/, '$1.html');
  var PUBLICA = /formulariocitas|resultados|login|instalacion/.test(PAGINA);
  var ES_LOGIN = /^login/.test(PAGINA);
  var API = String(w.API_URL || (w.AUROSANAX_CONFIG && w.AUROSANAX_CONFIG.API_URL) || (w.IASYN_CONFIG && w.IASYN_CONFIG.apiUrl) || '').trim();
  var K = { token: 'aurosanax_seguridad_token', sesion: 'aurosanax_seguridad_sesion', usuario: 'aurosanax_seguridad_usuario',
            expira: 'aurosanax_seguridad_expira_en', ultima: 'aurosanax_seguridad_ultima_validacion' };
  var K_PERDIDA = 'aurosanax_sesion_perdida_v1', K_BORR = 'aurosanax_borrador_v1:';
  var APAGADO = false;
  try { APAGADO = String(localStorage.getItem('aurosanax_sesion_segura') || '').toLowerCase() === 'no'; } catch (_e) {}

  function txt(v) { return String(v == null ? '' : v).trim(); }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (_e) {} return null; }
  function json(s) { try { return JSON.parse(s || 'null'); } catch (_e) { return null; } }
  function token() { return txt(ss(K.token) || ''); }
  function usuarioActual() { var u = json(ss(K.usuario)); return u && typeof u === 'object' ? u : null; }
  function nombreUsuario(u) { return txt(u && (u.usuario || u.username || u.login || '')).toLowerCase(); }
  function atencionActiva() {
    try { if (typeof w.getIdAtencionActiva === 'function') { var g = txt(w.getIdAtencionActiva()); if (g) return g; } } catch (_eG) {}
    var ks = ['aurosanax_id_atencion_activa', 'aurosanax_id_atencion_seleccionada', 'id_atencion_activa'];
    for (var i = 0; i < ks.length; i++) { var v = ''; try { v = sessionStorage.getItem(ks[i]) || localStorage.getItem(ks[i]) || ''; } catch (_e) {} if (v) return txt(v); }
    return '';
  }
  function esApi(url) {
    var u = String(url || '');
    return (API && u.indexOf(API) === 0) || /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/.test(u);
  }
  function accionDe(url, body) {
    try { if (typeof body === 'string' && body.charAt(0) === '{') { var b = JSON.parse(body); if (b && b.accion) return txt(b.accion); } } catch (_e) {}
    try { return txt(new URL(url, location.href).searchParams.get('accion')) || '(sin nombre)'; } catch (_e2) { return '(sin nombre)'; }
  }
  function listo(fn) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn); else fn(); }

  /* ---------- estilos (color de la clínica) ---------- */
  function estilos() {
    if (d.getElementById('iasyn219css')) return;
    var s = d.createElement('style'); s.id = 'iasyn219css';
    s.textContent =
      
      '.ias219-fondo{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.48);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:var(--iasyn-letra,Inter,system-ui,sans-serif)}' +
      '.ias219-caja{background:#fff;width:100%;max-width:400px;border-radius:20px;padding:24px 22px 20px;box-shadow:0 24px 60px rgba(17,24,39,.28);color:#1f2937;animation:ias219in .22s ease-out}' +
      '@keyframes ias219in{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}' +
      '.ias219-sello{width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff;background:var(--iasyn-c1,#8b1e5a);box-shadow:0 8px 20px rgba(var(--iasyn-c1-rgb,139,30,90),.3);margin-bottom:12px}' +
      '.ias219-tit{font-size:19px;font-weight:800;margin:0 0 6px;color:var(--iasyn-texto,#1f2937)}' +
      '.ias219-txt{font-size:14px;line-height:1.5;color:#4b5563;margin:0 0 14px}' +
      '.ias219-ok{display:flex;gap:8px;align-items:flex-start;background:#ecfdf5;color:#065f46;border-radius:12px;padding:10px 12px;font-size:13px;font-weight:600;margin-bottom:14px}' +
      '.ias219-caja label{display:block;font-size:12px;font-weight:700;color:#6b7280;margin:0 0 4px}' +
      '.ias219-caja input{width:100%;box-sizing:border-box;border:1.5px solid #e5e7eb;border-radius:12px;padding:11px 12px;font:inherit;font-size:15px;margin-bottom:10px;outline:none;background:#fff;color:#111827}' +
      '.ias219-caja input:focus{border-color:var(--iasyn-c1,#8b1e5a);box-shadow:0 0 0 3px rgba(var(--iasyn-c1-rgb,139,30,90),.15)}' +
      '.ias219-clave{position:relative}.ias219-ojo{position:absolute;right:8px;top:7px;border:0;background:transparent;font-size:17px;cursor:pointer;padding:4px 6px;color:#6b7280}' +
      '.ias219-err{display:none;background:#fef2f2;color:#991b1b;border-radius:10px;padding:9px 11px;font-size:13px;margin-bottom:10px}' +
      '.ias219-btn{width:100%;border:0;border-radius:12px;padding:13px;font:inherit;font-size:15px;font-weight:800;color:#fff;cursor:pointer;background:var(--iasyn-c1,#8b1e5a);box-shadow:0 10px 24px rgba(var(--iasyn-c1-rgb,139,30,90),.28)}' +
      '.ias219-btn[disabled]{opacity:.7;cursor:wait}' +
      '.ias219-pie{display:flex;justify-content:space-between;margin-top:12px;font-size:13px}' +
      '.ias219-pie button{border:0;background:transparent;color:var(--iasyn-c1,#8b1e5a);font:inherit;font-weight:700;cursor:pointer;padding:4px 2px}' +
      '.ias219-pie button.gris{color:#6b7280}' +
      '.ias219-pastilla{position:fixed;left:0;right:0;margin:0 auto;bottom:calc(18px + env(safe-area-inset-bottom));width:max-content;max-width:94vw;z-index:2147483100;display:flex;gap:10px;align-items:center;border-radius:999px;padding:9px 10px 9px 16px;background:#111827;color:#fff;font:600 14px/1.25 var(--iasyn-letra,Inter,system-ui,sans-serif);box-shadow:0 14px 34px rgba(17,24,39,.3)}' +
      '.ias219-pastilla button{border:0;border-radius:999px;padding:8px 14px;font:inherit;font-weight:800;cursor:pointer;background:var(--iasyn-c1,#8b1e5a);color:#fff}' +
      '.ias219-pastilla button.gris{background:rgba(255,255,255,.14)}';
    (d.head || d.documentElement).appendChild(s);
  }


  function anotar() {}   /* AUROSANAX: sin medidor */

  /* ================= SESIÓN SIN PERDER NADA ================= */
  var proteger = !APAGADO && !PUBLICA;
  
  var tuvoSesion = false, ultimoToken = '', ultimoUsuario = null, cerrandoManual = false, enPausa = false, pospuesto = false, cola = [], CARGA = Date.now();
  function recordar() {
    var t = token();
    if (t) { tuvoSesion = true; ultimoToken = t; var u = usuarioActual(); if (u) ultimoUsuario = u; }
    return t;
  }
  recordar();
  d.addEventListener('click', function (e) {
    try {
      if (e.target && e.target.closest && e.target.closest('#auroBtnCerrarSesion,#auroBtnCerrarSesionMobile,#cfgCerrarSesion,#secCerrarSesion,.auro-logout-btn,.auro-session-logout,[data-cerrar-sesion],[onclick*="cerrarSesion"]')) {
        cerrandoManual = true; borrarBorradores(); ss(K_PERDIDA, null);
      }
    } catch (_e) {}
  }, true);

  var NO_ESPERAR = /^(validarLoginSeguro|cerrarSesion)$|firma|Firma|firmar|instal|Instal/;
  var RX_SESION = /sesi[oó]n/i, RX_FIN = /(termin|venci|venc[ií]|expir|inv[aá]lid|no es v[aá]lid|no existe|vuelva a (ingresar|iniciar|entrar)|inicie sesi)/i;
  function esFinDeSesion(j) {
    return !!(j && typeof j === 'object' && j.success === false && (j.sesion_requerida === true || RX_SESION.test(String(j.message || j.error || '')) && RX_FIN.test(String(j.message || j.error || ''))));
  }
  function cambiarToken(s, viejo, nuevo) { s = String(s); return viejo && nuevo && viejo !== nuevo ? s.split(viejo).join(nuevo).split(encodeURIComponent(viejo)).join(encodeURIComponent(nuevo)) : s; }

  var fetchAntes = w.fetch;   /* = la capa de arriba (sesión, guardando, lecturas juntas) */
  function esperar(recurso, opciones, viejo) {
    return new Promise(function (resolver, rechazar) {
      var item = { recurso: recurso, opciones: opciones || {}, viejo: viejo, resolver: resolver, rechazar: rechazar, hecho: false };
      var sen = item.opciones.signal;
      if (sen) sen.addEventListener('abort', function () {
        if (item.hecho) return; item.hecho = true;
        rechazar(typeof DOMException === 'function' ? new DOMException('Pedido cancelado.', 'AbortError') : new Error('AbortError'));
      });
      cola.push(item);
      perderSesion();
    });
  }
  function reenviarCola() {
    var nuevo = token(), lista = cola.splice(0, cola.length);
    lista.forEach(function (it) {
      if (it.hecho) return;
      var rec = it.recurso, op = Object.assign({}, it.opciones);
      if (typeof rec === 'string') rec = cambiarToken(rec, it.viejo, nuevo);
      if (typeof op.body === 'string') op.body = cambiarToken(op.body, it.viejo, nuevo);
      llamar(rec, op, true).then(function (r) { if (!it.hecho) { it.hecho = true; it.resolver(r); } },
        function (e) { if (!it.hecho) { it.hecho = true; it.rechazar(e); } });
    });
  }
  async function llamar(recurso, opciones, reintento) {
    var url = typeof recurso === 'string' ? recurso : (recurso && recurso.url) || '';
    if (!esApi(url)) return fetchAntes(recurso, opciones);
    var op = opciones || {}, metodo = String(op.method || 'GET').toUpperCase();
    var accion = accionDe(url, op.body);
    var vigilar = proteger && !NO_ESPERAR.test(accion);
    var t = recordar();
    /* sin sesión en una pantalla que SÍ la tenía: el pedido espera a que vuelva a entrar */
    if (vigilar && !t && tuvoSesion && !cerrandoManual) return esperar(recurso, op, ultimoToken);
    if (vigilar && enPausa && !reintento) return esperar(recurso, op, ultimoToken || t);
    var inicio = (w.performance && performance.now) ? performance.now() : Date.now();
    var r;
    try { r = await fetchAntes(recurso, opciones); }
    catch (e) { anotar(accion, metodo, ((w.performance && performance.now) ? performance.now() : Date.now()) - inicio, false); throw e; }
    var ms = ((w.performance && performance.now) ? performance.now() : Date.now()) - inicio;
    if (!vigilar || !r || r.type === 'opaque') { anotar(accion, metodo, ms, r && (r.ok || r.type === 'opaque')); return r; }
    var j = null;
    try { var s = await r.clone().text(); if (s && s.length < 4000 && s.charAt(0) === '{') j = JSON.parse(s); } catch (_e) {}
    anotar(accion, metodo, ms, r.ok && !(j && j.success === false));
    if (esFinDeSesion(j) && !cerrandoManual && (tuvoSesion || t)) return esperar(recurso, op, t || ultimoToken);
    return r;
  }
  w.fetch = function (recurso, opciones) { return llamar(recurso, opciones, false); };

  /* ---------- copia de respaldo de lo escrito (solo esta pestaña) ---------- */
  function borrarBorradores() {
    try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf(K_BORR) === 0) sessionStorage.removeItem(k); }); } catch (_e) {}
  }
  function campoValido(el) {
    if (!el || !el.id || el.disabled || el.readOnly) return false;
    if (el.closest && el.closest('.ias219-fondo,.ias219-med')) return false;
    var tag = el.tagName, tipo = String(el.type || '').toLowerCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return tag === 'INPUT' && !/^(password|hidden|file|checkbox|radio|button|submit|reset|image)$/.test(tipo);
  }
  var relojBorr = null;
  function guardarBorrador() {
    if (!proteger || !tuvoSesion) return;
    var campos = {}, n = 0;
    d.querySelectorAll('input[id],textarea[id],select[id]').forEach(function (el) {
      if (!campoValido(el)) return;
      var v = String(el.value || ''); if (!v || v === el.defaultValue) return;
      if (el.tagName === 'SELECT' && el.selectedIndex <= 0) return;
      campos[el.id] = v.slice(0, 20000); n++;
    });
    if (!n) return;
    var b = { u: nombreUsuario(ultimoUsuario), a: atencionActiva(), h: Date.now(), c: campos };
    var s = JSON.stringify(b); if (s.length > 300000) return;
    ss(K_BORR + PAGINA, s);
  }
  if (proteger) {
    d.addEventListener('input', function (e) { if (!e || !campoValido(e.target)) return; clearTimeout(relojBorr); relojBorr = setTimeout(guardarBorrador, 1200); }, true);
    w.addEventListener('pagehide', function () { if (cerrandoManual) return; guardarBorrador(); if (tuvoSesion && !token() && !ss(K_PERDIDA)) marcarPerdida(); });
  }

  /* ---------- ventana «Su sesión terminó» con entrada aquí mismo ---------- */
  var fondo = null, pastilla = null;
  function marcarPerdida() {
    guardarBorrador();
    ss(K_PERDIDA, JSON.stringify({ url: (location.pathname.split('/').pop() || 'index.html') + location.search + location.hash, p: PAGINA, u: nombreUsuario(ultimoUsuario), h: Date.now() }));
  }
  function perderSesion() {
    if (!proteger || cerrandoManual) return;
    if (!enPausa) { enPausa = true; marcarPerdida(); }
    listo(function () { if (!pospuesto) mostrarVentana(); });
  }
  function quitarPastilla() { if (pastilla) { try { pastilla.remove(); } catch (_e) {} pastilla = null; } }
  function mostrarVentana() {
    estilos(); quitarPastilla();
    if (fondo && fondo.parentNode) { var c = fondo.querySelector('#ias219Clave'); if (c) c.focus(); return; }
    var usu = nombreUsuario(ultimoUsuario);
    var pend = cola.filter(function (x) { return !x.hecho; }).length;
    fondo = d.createElement('div'); fondo.className = 'ias219-fondo'; fondo.setAttribute('role', 'alertdialog'); fondo.setAttribute('aria-modal', 'true');
    fondo.innerHTML =
      '<form class="ias219-caja" autocomplete="on" novalidate>' +
      '<div class="ias219-sello">🔒</div>' +
      '<h3 class="ias219-tit">Su sesión terminó</h3>' +
      '<p class="ias219-txt">Por seguridad, vuelva a entrar. No salga de esta pantalla.</p>' +
      '<div class="ias219-ok">✅ <span>Lo que escribió está a salvo' + (pend ? ' y lo pendiente se guardará solo al entrar' : '') + '.</span></div>' +
      '<label for="ias219Usu">Usuario</label><input id="ias219Usu" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + usu.replace(/"/g, '') + '">' +
      '<label for="ias219Clave">Contraseña</label><div class="ias219-clave"><input id="ias219Clave" name="password" type="password" autocomplete="current-password"><button type="button" class="ias219-ojo" aria-label="Ver contraseña">👁</button></div>' +
      '<div class="ias219-err" role="alert"></div>' +
      '<button type="submit" class="ias219-btn">Volver a entrar</button>' +
      '<div class="ias219-pie"><button type="button" class="gris" data-x="luego">Ahora no</button><button type="button" data-x="salir">Ir al inicio de sesión</button></div>' +
      '</form>';
    var form = fondo.querySelector('form'), err = fondo.querySelector('.ias219-err'), btn = fondo.querySelector('.ias219-btn');
    var iu = fondo.querySelector('#ias219Usu'), ic = fondo.querySelector('#ias219Clave');
    fondo.querySelector('.ias219-ojo').addEventListener('click', function () { ic.type = ic.type === 'password' ? 'text' : 'password'; ic.focus(); });
    fondo.addEventListener('click', function (e) {
      var x = e.target && e.target.getAttribute && e.target.getAttribute('data-x');
      if (x === 'luego') { pospuesto = true; fondo.remove(); fondo = null; mostrarPastilla(); }
      if (x === 'salir') { marcarPerdida(); try { location.replace('login.html'); } catch (_e) {} }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = txt(iu.value).toLowerCase(), c = String(ic.value || '');
      if (!u || !c) { err.textContent = 'Escriba su usuario y contraseña.'; err.style.display = 'block'; (u ? ic : iu).focus(); return; }
      err.style.display = 'none'; btn.disabled = true; btn.textContent = 'Verificando…';
      entrar(u, c).then(function (res) {
        if (!res.ok) { err.textContent = res.msg; err.style.display = 'block'; btn.disabled = false; btn.textContent = 'Volver a entrar'; ic.value = ''; ic.focus(); return; }
        btn.textContent = '✓ Listo';
        setTimeout(function () { if (fondo) { fondo.remove(); fondo = null; } }, 350);
      });
    });
    (d.body || d.documentElement).appendChild(fondo);
    setTimeout(function () { try { (usu ? ic : iu).focus(); } catch (_e) {} }, 60);
  }
  function mostrarPastilla() {
    estilos(); quitarPastilla();
    pastilla = d.createElement('div'); pastilla.className = 'ias219-pastilla'; pastilla.setAttribute('role', 'status');
    pastilla.innerHTML = '<span>🔒 Sesión terminada · lo escrito está a salvo</span><button type="button">Volver a entrar</button>';
    pastilla.querySelector('button').addEventListener('click', function () { pospuesto = false; mostrarVentana(); });
    (d.body || d.documentElement).appendChild(pastilla);
  }
  function aviso(t) { try { if (w.iasynNotificar) w.iasynNotificar(t, 'ok', 3500); } catch (_e) {} }
  async function entrar(usuario, clave) {
    var j = null;
    try {
      var disp = 'AUROSANAX · ' + (navigator.platform || '') + ' · ' + String(navigator.userAgent || '').slice(0, 80);
      var r = await fetchAntes(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, cache: 'no-store',
        body: JSON.stringify({ accion: 'validarLoginSeguro', data: { usuario: usuario, clave: clave, dispositivo: disp } }) });
      j = await r.json();
    } catch (_e) { return { ok: false, msg: 'Sin conexión. Revise el internet e intente otra vez.' }; }
    if (!j || j.success !== true || !j.token) return { ok: false, msg: (j && j.message) || 'Usuario o contraseña incorrectos.' };
    /* misma forma de guardar la sesión que seguridad.js (guardarSesionSegura) */
    var seg2 = Number(j.expira_en_segundos || 0), exp = seg2 > 0 ? Date.now() + seg2 * 1000 : 0;
    ss(K.token, j.token);
    ss(K.sesion, JSON.stringify({ token: j.token, id_sesion: j.id_sesion || '', usuario: j.usuario || {}, requiere_cambio_clave: j.requiere_cambio_clave === true, expira_en: exp }));
    ss(K.usuario, JSON.stringify(j.usuario || {}));
    if (exp) ss(K.expira, String(exp)); else ss(K.expira, null);
    ss(K.ultima, String(Date.now()));
    var antes = nombreUsuario(ultimoUsuario), ahora = nombreUsuario(j.usuario || {}) || usuario;
    enPausa = false; pospuesto = false; ss(K_PERDIDA, null);
    if (antes && ahora && antes !== ahora) {
      /* entró OTRA persona: lo pendiente era del usuario anterior → no se envía; la pantalla se abre para el nuevo */
      cola.splice(0, cola.length).forEach(function (it) { if (!it.hecho) { it.hecho = true; it.rechazar(new Error('La sesión cambió de usuario.')); } });
      borrarBorradores(); ultimoUsuario = j.usuario || null; recordar();
      setTimeout(function () { location.reload(); }, 300);
      return { ok: true };
    }
    var pend = cola.filter(function (x) { return !x.hecho; }).length;
    recordar(); reenviarCola();
    aviso(pend ? '✅ Sesión renovada. Lo pendiente se está guardando.' : '✅ Sesión renovada. Siga donde estaba.');
    return { ok: true };
  }

  /* vigilancia: la sesión venció por tiempo o se cerró en otra pestaña */
  function revisar() {
    if (!proteger || cerrandoManual || enPausa) return;
    if (recordar()) return;
    if (tuvoSesion) perderSesion();
  }
  if (proteger) {
    setTimeout(revisar, 3000); setInterval(revisar, 15000);
    w.addEventListener('focus', revisar);
    d.addEventListener('visibilitychange', function () { if (!d.hidden) revisar(); });
  }

  /* ---------- al volver a la pantalla tras entrar: ofrecer lo escrito ---------- */
  function ofrecerRestaurar() {
    var perd = json(ss(K_PERDIDA)), b = json(ss(K_BORR + PAGINA));
    if (!perd || !b || perd.p !== PAGINA || perd.h >= CARGA || enPausa) return;   /* solo lo perdido ANTES de abrir esta pantalla */
    ss(K_PERDIDA, null);
    var u = nombreUsuario(usuarioActual());
    if (!u || (b.u && b.u !== u) || Date.now() - b.h > 12 * 3600000) return;
    /* AUROSANAX: lo escrito en una consulta solo se ofrece cuando esa MISMA consulta está abierta otra vez. */
    if (b.a && atencionActiva() !== b.a) { esperarConsulta(b, perd); return; }
    var ids = Object.keys(b.c || {}); if (!ids.length) return;
    estilos(); quitarPastilla();
    pastilla = d.createElement('div'); pastilla.className = 'ias219-pastilla'; pastilla.setAttribute('role', 'status');
    pastilla.innerHTML = '<span>📝 Recuperamos lo que estaba escribiendo</span><button type="button" data-r="si">Restaurar</button><button type="button" class="gris" data-r="no">Descartar</button>';
    pastilla.addEventListener('click', function (e) {
      var r = e.target && e.target.getAttribute && e.target.getAttribute('data-r'); if (!r) return;
      quitarPastilla();
      if (r === 'no') { ss(K_BORR + PAGINA, null); return; }
      var puestos = 0;
      ids.forEach(function (id) {
        var el = d.getElementById(id); if (!campoValido(el)) return;
        if (String(el.value || '') && el.value !== el.defaultValue) return;   /* nunca pisa lo que ya hay */
        el.value = b.c[id]; puestos++;
        try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch (_e) {}
      });
      try { if (w.iasynNotificar) w.iasynNotificar(puestos ? '✅ Se restauró lo escrito (' + puestos + (puestos === 1 ? ' campo' : ' campos') + '). Revíselo y guarde.' : 'Lo escrito era de una ventana que no está abierta ahora.', puestos ? 'ok' : 'aviso', 5000); } catch (_e) {}
    });
    (d.body || d.documentElement).appendChild(pastilla);
  }
  var esperando = null;
  function esperarConsulta(b, perd) {
    if (esperando) return;
    var vueltas = 0;
    esperando = setInterval(function () {
      if (++vueltas > 400 || enPausa) { clearInterval(esperando); esperando = null; return; }   /* hasta ~20 min */
      if (atencionActiva() !== b.a) return;
      clearInterval(esperando); esperando = null;
      setTimeout(function () { ss(K_PERDIDA, JSON.stringify(perd)); ofrecerRestaurar(); }, 2500);   /* deja que la consulta termine de cargar */
    }, 3000);
  }
  if (proteger) listo(function () { setTimeout(ofrecerRestaurar, 2500); });

  /* ---------- login.html: después de entrar, volver a donde estaba (mismo usuario) ---------- */
  if (ES_LOGIN && !APAGADO) {
    var perd = json(ss(K_PERDIDA));
    if (perd && perd.url && Date.now() - perd.h < 12 * 3600000 && /^[a-z0-9_-]+(\.html)?([?#].*)?$/i.test(perd.url) && !/^(login|instalacion)/i.test(perd.url)) {
      var vueltas = 0, reloj = setInterval(function () {
        if (++vueltas > 6000) { clearInterval(reloj); return; }
        if (!token()) return;
        clearInterval(reloj);
        var u = nombreUsuario(usuarioActual());
        if (perd.u && u && perd.u !== u) { ss(K_PERDIDA, null); borrarBorradores(); return; }   /* otra persona: va a su inicio normal */
        try { location.replace(perd.url); } catch (_e) {}
      }, 100);
    }
  }
})(window, document);
