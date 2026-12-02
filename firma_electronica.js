/* ============================================================
   AUROSANAX ERP - FIRMA ELECTRÓNICA
   Archivo destino: firma_electronica.js
   Versión: 2.1
   Alcance inicial: RECETA
   ------------------------------------------------------------
   CONTRATO ANTIRREGRESIVO:
   - Mantiene window.auroFirmaElectronica.firmarDocumento(data).
   - No contiene certificado .p12, clave privada ni contraseña.
   - No declara una firma válida sin confirmación positiva del backend.
   - Falla cerrado ante configuración incompleta, sesión inválida o error.
   - Conserva aislamiento por id_atencion + id_receta.
   - Evita doble POST/doble firma de la misma receta y mismo contenido.
   - NO descarga ni abre automáticamente el PDF al terminar la firma.
   - Conserva funciones explícitas para VER o DESCARGAR el PDF firmado.
============================================================ */
(function(){
  'use strict';

  const MODULO = 'AUROSANAX FIRMA ELECTRÓNICA';
  const VERSION = '2.1';
  const INTERVALO_CONSULTA_MS = 2500;
  const TIEMPO_MAXIMO_MS = 10 * 60 * 1000;

  /* Una sola operación activa por receta+contenido. */
  const firmasEnCurso = new Map();

  /* Resultado confirmado en esta sesión del navegador.
     La clave incluye la huella del HTML: si la receta cambia, puede firmarse
     nuevamente; si no cambia, no se genera una firma duplicada. */
  const firmasConfirmadas = new Map();
  let ultimoResultadoFirmado = null;

  function texto(valor){
    return String(valor === null || valor === undefined ? '' : valor).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(e){
      return '';
    }
  }

  function mensajeProfesional(mensaje, tipo){
    const txt = texto(mensaje) || 'No fue posible completar la operación de firma electrónica.';
    const clase = tipo === 'ok' ? 'success' : (tipo === 'warn' ? 'warning' : 'danger');

    try{
      if(typeof window.mostrarToast === 'function'){
        window.mostrarToast(txt, clase);
        return;
      }
    }catch(e){}

    alert(txt);
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {
      token: tokenSesion()
    });

    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');

    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la firma electrónica.');
    }
    return json;
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function obtenerBase64Firmado(resultado){
    return texto(resultado && (resultado.pdf_firmado_base64 || resultado.archivo_base64));
  }

  /* Acción EXPLÍCITA: ver. Nunca se llama automáticamente al firmar. */
  function abrirPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const ventana = window.open(url, '_blank', 'noopener');
    if(!ventana){
      URL.revokeObjectURL(url);
      return false;
    }
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
    return true;
  }

  /* Acción EXPLÍCITA: descargar. Nunca se llama automáticamente al firmar. */
  function descargarPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto((r && r.nombre_archivo) || nombrePreferido || 'documento_firmado.pdf');

    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return true;
  }

  function validarSolicitud(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = texto(d.tipo_documento).toUpperCase();
    d.id_atencion = texto(d.id_atencion);
    d.id_receta = texto(d.id_receta || d.id_documento_clinico);
    d.html_documento = texto(d.html_documento);

    if(d.tipo_documento !== 'RECETA'){
      throw new Error('Esta integración de firma está habilitada únicamente para Recetas.');
    }
    if(!d.id_atencion) throw new Error('No existe una atención clínica activa para firmar.');
    if(!d.id_receta) throw new Error('Guarde la receta antes de firmarla electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial de la receta.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(String(valor || ''));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function claveFirma(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return solicitud.id_atencion + '|' + solicitud.id_receta + '|' + huella;
  }

  async function esperarFirma(idSolicitud, solicitud){
    const inicio = Date.now();

    while((Date.now() - inicio) < TIEMPO_MAXIMO_MS){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const valor = texto(estado.estado_firma).toUpperCase();

      if(valor === 'FIRMADO') return estado;
      if(valor === 'ERROR'){
        throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el documento.');
      }
      if(valor === 'EXPIRADA'){
        throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      }
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }

      await esperar(INTERVALO_CONSULTA_MS);
    }

    throw new Error('La firma no se completó dentro del tiempo permitido. Verifique que el motor de firma esté iniciado.');
  }

  async function ejecutarFirma(solicitud, clave){
    const estadoMotor = await post('obtenerEstadoFirmaElectronica', {});
    if(estadoMotor.disponible !== true){
      throw new Error(
        estadoMotor.agente_online === false
          ? 'El motor de firma de Windows no está conectado. Inícielo y vuelva a intentar.'
          : 'La firma electrónica no está disponible en este momento.'
      );
    }

    const creada = await post('firmarDocumento', solicitud);
    const estadoInicial = texto(creada.estado_firma).toUpperCase();

    let resultado;
    if(estadoInicial === 'FIRMADO'){
      resultado = creada;
    }else{
      if(estadoInicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
        throw new Error('El servidor no creó correctamente la solicitud de firma.');
      }
      resultado = await esperarFirma(texto(creada.id_solicitud), solicitud);
    }

    if(texto(resultado.estado_firma).toUpperCase() !== 'FIRMADO'){
      throw new Error('El servidor no confirmó un estado de firma válido.');
    }

    if(!obtenerBase64Firmado(resultado)){
      throw new Error('La firma fue procesada, pero el servidor no devolvió el PDF firmado.');
    }

    /* Se conserva el PDF firmado en memoria para acciones explícitas posteriores.
       NO se abre y NO se descarga aquí. */
    ultimoResultadoFirmado = resultado;
    firmasConfirmadas.set(clave, resultado);

    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
      detail:{
        tipo_documento:solicitud.tipo_documento,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta,
        id_solicitud:texto(resultado.id_solicitud),
        estado_firma:'FIRMADO',
        nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
        sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
        firmado_en:texto(resultado.firmado_en),
        pdf_disponible:true
      }
    }));

    setEstadoBotonesFirma('normal');
    pintarEstadoFirmaInline('Firma completada correctamente.', 'ok');
    mensajeProfesional(
      'Documento firmado electrónicamente. El PDF firmado está listo para ver o descargar.',
      'ok'
    );

    return resultado;
  }

  async function firmarDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      setEstadoBotonesFirma('preparando');
      pintarEstadoFirmaInline('Preparando firma electrónica…', 'info');
      clave = await claveFirma(solicitud);

      /* Si el mismo documento ya fue confirmado en esta sesión, no se vuelve
         a firmar ni se genera otro POST. */
      if(firmasConfirmadas.has(clave)){
        const existente = firmasConfirmadas.get(clave);
        ultimoResultadoFirmado = existente;
        setEstadoBotonesFirma('normal');
        pintarEstadoFirmaInline('Esta receta ya está firmada.', 'ok');
        mensajeProfesional(
          'Esta misma versión de la receta ya fue firmada. No se generó una firma duplicada.',
          'warn'
        );
        return existente;
      }

      /* Si hay una firma en curso, todos los clics posteriores reutilizan la
         misma promesa. Así se evita doble POST incluso con doble clic. */
      if(firmasEnCurso.has(clave)){
        mensajeProfesional('La receta ya se está firmando. Espere la confirmación.', 'warn');
        return firmasEnCurso.get(clave);
      }

      const operacion = ejecutarFirma(solicitud, clave);
      firmasEnCurso.set(clave, operacion);

      try{
        return await operacion;
      }finally{
        firmasEnCurso.delete(clave);
      }
    }catch(error){
      if(clave) firmasEnCurso.delete(clave);
      console.error(MODULO, error);
      const amable = mensajeErrorAmigable(error);
      pintarEstadoFirmaInline(amable, 'error');
      mensajeProfesional(amable, 'error');
      throw error;
    }
  }

  async function obtenerEstado(data){
    return post('obtenerEstadoFirmaElectronica', data || {});
  }

  function obtenerUltimoFirmado(){
    return ultimoResultadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze({
    version:VERSION,
    firmarDocumento:firmarDocumento,
    obtenerEstado:obtenerEstado,
    abrirPdfFirmado:abrirPdfFirmado,
    descargarPdfFirmado:descargarPdfFirmado,
    obtenerUltimoFirmado:obtenerUltimoFirmado
  });
})();

/* ============================================================
   AUROSANAX - OVERRIDE ANTIRREGRESIVO ESTRICTO APPEND-ONLY
   Fecha: 2026-09-14
   - Todo el baseline anterior permanece arriba, byte por byte.
   - El módulo que sigue se carga al final y reemplaza solo la API pública
     window.auroFirmaElectronica para quitar el timeout artificial.
   - No elimina funciones ni líneas del baseline.
============================================================ */

/* ============================================================
   AUROSANAX ERP - FIRMA ELECTRÓNICA
   Archivo destino: firma_electronica.js
   Versión: 2.1
   Alcance inicial: RECETA
   ------------------------------------------------------------
   CONTRATO ANTIRREGRESIVO:
   - Mantiene window.auroFirmaElectronica.firmarDocumento(data).
   - No contiene certificado .p12, clave privada ni contraseña.
   - No declara una firma válida sin confirmación positiva del backend.
   - Falla cerrado ante configuración incompleta, sesión inválida o error.
   - Conserva aislamiento por id_atencion + id_receta.
   - Evita doble POST/doble firma de la misma receta y mismo contenido.
   - NO descarga ni abre automáticamente el PDF al terminar la firma.
   - Conserva funciones explícitas para VER o DESCARGAR el PDF firmado.
============================================================ */
(function(){
  'use strict';

  const MODULO = 'AUROSANAX FIRMA ELECTRÓNICA';
  const VERSION = '2.2-sin-tiempo';
  const INTERVALO_CONSULTA_MS = 2500;

  /* Una sola operación activa por receta+contenido. */
  const firmasEnCurso = new Map();

  /* Resultado confirmado en esta sesión del navegador.
     La clave incluye la huella del HTML: si la receta cambia, puede firmarse
     nuevamente; si no cambia, no se genera una firma duplicada. */
  const firmasConfirmadas = new Map();
  let ultimoResultadoFirmado = null;

  function texto(valor){
    return String(valor === null || valor === undefined ? '' : valor).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(e){
      return '';
    }
  }

  function mensajeProfesional(mensaje, tipo){
    const txt = texto(mensaje) || 'No fue posible completar la operación de firma electrónica.';
    const clase = tipo === 'ok' ? 'success' : (tipo === 'warn' ? 'warning' : 'danger');

    try{
      if(typeof window.mostrarToast === 'function'){
        window.mostrarToast(txt, clase);
        return;
      }
    }catch(e){}

    alert(txt);
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {
      token: tokenSesion()
    });

    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');

    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la firma electrónica.');
    }
    return json;
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function obtenerBase64Firmado(resultado){
    return texto(resultado && (resultado.pdf_firmado_base64 || resultado.archivo_base64));
  }

  /* Acción EXPLÍCITA: ver. Nunca se llama automáticamente al firmar. */
  function abrirPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const ventana = window.open(url, '_blank', 'noopener');
    if(!ventana){
      URL.revokeObjectURL(url);
      return false;
    }
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
    return true;
  }

  /* Acción EXPLÍCITA: descargar. Nunca se llama automáticamente al firmar. */
  function descargarPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto((r && r.nombre_archivo) || nombrePreferido || 'documento_firmado.pdf');

    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return true;
  }

  function validarSolicitud(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = texto(d.tipo_documento).toUpperCase();
    d.id_atencion = texto(d.id_atencion);
    d.id_receta = texto(d.id_receta || d.id_documento_clinico);
    d.html_documento = texto(d.html_documento);

    if(d.tipo_documento !== 'RECETA'){
      throw new Error('Esta integración de firma está habilitada únicamente para Recetas.');
    }
    if(!d.id_atencion) throw new Error('No existe una atención clínica activa para firmar.');
    if(!d.id_receta) throw new Error('Guarde la receta antes de firmarla electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial de la receta.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(String(valor || ''));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function claveFirma(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return solicitud.id_atencion + '|' + solicitud.id_receta + '|' + huella;
  }

  async function esperarFirma(idSolicitud, solicitud){
    /* Sin vencimiento artificial: la espera termina solo por FIRMADO, ERROR
       o por un estado terminal informado explícitamente por el backend. */
    while(true){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const valor = texto(estado.estado_firma).toUpperCase();

      if(valor === 'FIRMADO') return estado;
      if(valor === 'ERROR'){
        throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el documento.');
      }
      if(valor === 'EXPIRADA'){
        throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      }
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }

      await esperar(INTERVALO_CONSULTA_MS);
    }
  }

  async function ejecutarFirma(solicitud, clave){
    const estadoMotor = await post('obtenerEstadoFirmaElectronica', {});
    if(estadoMotor.disponible !== true){
      throw new Error(
        estadoMotor.agente_online === false
          ? 'El motor de firma de Windows no está conectado. Inícielo y vuelva a intentar.'
          : 'La firma electrónica no está disponible en este momento.'
      );
    }

    const creada = await post('firmarDocumento', solicitud);
    const estadoInicial = texto(creada.estado_firma).toUpperCase();

    let resultado;
    if(estadoInicial === 'FIRMADO'){
      resultado = creada;
    }else{
      if(estadoInicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
        throw new Error('El servidor no creó correctamente la solicitud de firma.');
      }
      resultado = await esperarFirma(texto(creada.id_solicitud), solicitud);
    }

    if(texto(resultado.estado_firma).toUpperCase() !== 'FIRMADO'){
      throw new Error('El servidor no confirmó un estado de firma válido.');
    }

    if(!obtenerBase64Firmado(resultado)){
      throw new Error('La firma fue procesada, pero el servidor no devolvió el PDF firmado.');
    }

    /* Se conserva el PDF firmado en memoria para acciones explícitas posteriores.
       NO se abre y NO se descarga aquí. */
    ultimoResultadoFirmado = resultado;
    firmasConfirmadas.set(clave, resultado);

    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
      detail:{
        tipo_documento:solicitud.tipo_documento,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta,
        id_solicitud:texto(resultado.id_solicitud),
        estado_firma:'FIRMADO',
        nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
        sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
        firmado_en:texto(resultado.firmado_en),
        pdf_disponible:true
      }
    }));

    mensajeProfesional(
      'Documento firmado electrónicamente. El PDF firmado está listo para ver o descargar.',
      'ok'
    );

    return resultado;
  }

  async function firmarDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      clave = await claveFirma(solicitud);

      /* Si el mismo documento ya fue confirmado en esta sesión, no se vuelve
         a firmar ni se genera otro POST. */
      if(firmasConfirmadas.has(clave)){
        const existente = firmasConfirmadas.get(clave);
        ultimoResultadoFirmado = existente;
        mensajeProfesional(
          'Esta misma versión de la receta ya fue firmada. No se generó una firma duplicada.',
          'warn'
        );
        return existente;
      }

      /* Si hay una firma en curso, todos los clics posteriores reutilizan la
         misma promesa. Así se evita doble POST incluso con doble clic. */
      if(firmasEnCurso.has(clave)){
        mensajeProfesional('La receta ya se está firmando. Espere la confirmación.', 'warn');
        return firmasEnCurso.get(clave);
      }

      const operacion = ejecutarFirma(solicitud, clave);
      firmasEnCurso.set(clave, operacion);

      try{
        return await operacion;
      }finally{
        firmasEnCurso.delete(clave);
      }
    }catch(error){
      if(clave) firmasEnCurso.delete(clave);
      console.error(MODULO, error);
      mensajeProfesional(error && error.message ? error.message : String(error || ''), 'error');
      throw error;
    }
  }

  async function obtenerEstado(data){
    return post('obtenerEstadoFirmaElectronica', data || {});
  }

  function obtenerUltimoFirmado(){
    return ultimoResultadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze({
    version:VERSION,
    firmarDocumento:firmarDocumento,
    obtenerEstado:obtenerEstado,
    abrirPdfFirmado:abrirPdfFirmado,
    descargarPdfFirmado:descargarPdfFirmado,
    obtenerUltimoFirmado:obtenerUltimoFirmado
  });
})();

/* AUROSANAX V2.3 - OVERRIDE FINAL REABRIR PDF PENDIENTE */
/* ============================================================
   AUROSANAX ERP - FIRMA ELECTRÓNICA
   Archivo destino: firma_electronica.js
   Versión: 2.1
   Alcance inicial: RECETA
   ------------------------------------------------------------
   CONTRATO ANTIRREGRESIVO:
   - Mantiene window.auroFirmaElectronica.firmarDocumento(data).
   - No contiene certificado .p12, clave privada ni contraseña.
   - No declara una firma válida sin confirmación positiva del backend.
   - Falla cerrado ante configuración incompleta, sesión inválida o error.
   - Conserva aislamiento por id_atencion + id_receta.
   - Evita doble POST/doble firma de la misma receta y mismo contenido.
   - NO descarga ni abre automáticamente el PDF al terminar la firma.
   - Conserva funciones explícitas para VER o DESCARGAR el PDF firmado.
============================================================ */
(function(){
  'use strict';

  const MODULO = 'AUROSANAX FIRMA ELECTRÓNICA';
  const VERSION = '2.3-sin-tiempo-reabrir';
  const INTERVALO_CONSULTA_MS = 2500;

  /* Una sola operación activa por receta+contenido.
     V2.3: conserva también id_solicitud para REABRIR sin duplicar. */
  const firmasEnCurso = new Map();

  /* Resultado confirmado en esta sesión del navegador.
     La clave incluye la huella del HTML: si la receta cambia, puede firmarse
     nuevamente; si no cambia, no se genera una firma duplicada. */
  const firmasConfirmadas = new Map();
  let ultimoResultadoFirmado = null;

  function texto(valor){
    return String(valor === null || valor === undefined ? '' : valor).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(e){
      return '';
    }
  }

  function mensajeProfesional(mensaje, tipo){
    const txt = texto(mensaje) || 'No fue posible completar la operación de firma electrónica.';
    const clase = tipo === 'ok' ? 'success' : (tipo === 'warn' ? 'warning' : 'danger');

    try{
      if(typeof window.mostrarToast === 'function'){
        window.mostrarToast(txt, clase);
        return;
      }
    }catch(e){}

    alert(txt);
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {
      token: tokenSesion()
    });

    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');

    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la firma electrónica.');
    }
    return json;
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function obtenerBase64Firmado(resultado){
    return texto(resultado && (resultado.pdf_firmado_base64 || resultado.archivo_base64));
  }

  /* Acción EXPLÍCITA: ver. Nunca se llama automáticamente al firmar. */
  function abrirPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const ventana = window.open(url, '_blank', 'noopener');
    if(!ventana){
      URL.revokeObjectURL(url);
      return false;
    }
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
    return true;
  }

  /* Acción EXPLÍCITA: descargar. Nunca se llama automáticamente al firmar. */
  function descargarPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto((r && r.nombre_archivo) || nombrePreferido || 'documento_firmado.pdf');

    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return true;
  }

  function validarSolicitud(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = texto(d.tipo_documento).toUpperCase();
    d.id_atencion = texto(d.id_atencion);
    d.id_receta = texto(d.id_receta || d.id_documento_clinico);
    d.html_documento = texto(d.html_documento);

    if(d.tipo_documento !== 'RECETA'){
      throw new Error('Esta integración de firma está habilitada únicamente para Recetas.');
    }
    if(!d.id_atencion) throw new Error('No existe una atención clínica activa para firmar.');
    if(!d.id_receta) throw new Error('Guarde la receta antes de firmarla electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial de la receta.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(String(valor || ''));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function claveFirma(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return solicitud.id_atencion + '|' + solicitud.id_receta + '|' + huella;
  }

  async function esperarFirma(idSolicitud, solicitud){
    /* Sin vencimiento artificial: la espera termina solo por FIRMADO, ERROR
       o por un estado terminal informado explícitamente por el backend. */
    while(true){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const valor = texto(estado.estado_firma).toUpperCase();

      if(valor === 'FIRMADO') return estado;
      if(valor === 'ERROR'){
        throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el documento.');
      }
      if(valor === 'EXPIRADA'){
        throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      }
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }

      await esperar(INTERVALO_CONSULTA_MS);
    }
  }

  async function ejecutarFirma(solicitud, clave){
    const estadoMotor = await post('obtenerEstadoFirmaElectronica', {});
    if(estadoMotor.disponible !== true){
      throw new Error(
        estadoMotor.agente_online === false
          ? 'El motor de firma de Windows no está conectado. Inícielo y vuelva a intentar.'
          : 'La firma electrónica no está disponible en este momento.'
      );
    }

    const creada = await post('firmarDocumento', solicitud);
    const estadoInicial = texto(creada.estado_firma).toUpperCase();

    let resultado;
    if(estadoInicial === 'FIRMADO'){
      resultado = creada;
    }else{
      if(estadoInicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
        throw new Error('El servidor no creó correctamente la solicitud de firma.');
      }
      const activa = firmasEnCurso.get(clave);
      if(activa) activa.id_solicitud = texto(creada.id_solicitud);
      resultado = await esperarFirma(texto(creada.id_solicitud), solicitud);
    }

    if(texto(resultado.estado_firma).toUpperCase() !== 'FIRMADO'){
      throw new Error('El servidor no confirmó un estado de firma válido.');
    }

    if(!obtenerBase64Firmado(resultado)){
      throw new Error('La firma fue procesada, pero el servidor no devolvió el PDF firmado.');
    }

    /* Se conserva el PDF firmado en memoria para acciones explícitas posteriores.
       NO se abre y NO se descarga aquí. */
    ultimoResultadoFirmado = resultado;
    firmasConfirmadas.set(clave, resultado);

    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
      detail:{
        tipo_documento:solicitud.tipo_documento,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta,
        id_solicitud:texto(resultado.id_solicitud),
        estado_firma:'FIRMADO',
        nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
        sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
        firmado_en:texto(resultado.firmado_en),
        pdf_disponible:true
      }
    }));

    mensajeProfesional(
      'Documento firmado electrónicamente. El PDF firmado está listo para ver o descargar.',
      'ok'
    );

    return resultado;
  }

  async function firmarDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      clave = await claveFirma(solicitud);

      /* Si el mismo documento ya fue confirmado en esta sesión, no se vuelve
         a firmar ni se genera otro POST. */
      if(firmasConfirmadas.has(clave)){
        const existente = firmasConfirmadas.get(clave);
        ultimoResultadoFirmado = existente;
        mensajeProfesional(
          'Esta misma versión de la receta ya fue firmada. No se generó una firma duplicada.',
          'warn'
        );
        return existente;
      }

      /* Si hay una firma en curso, todos los clics posteriores reutilizan la
         misma promesa. Así se evita doble POST incluso con doble clic. */
      if(firmasEnCurso.has(clave)){
        const activa = firmasEnCurso.get(clave);
        setEstadoBotonesFirma(texto(activa && activa.id_solicitud) ? 'proceso' : 'preparando');
        pintarEstadoFirmaInline(
          texto(activa && activa.id_solicitud)
            ? 'La firma ya está en proceso. No necesita volver a presionar.'
            : 'La solicitud se está preparando. Espere un momento.',
          'info'
        );
        return activa && activa.promesa ? activa.promesa : activa;
      }

      const activa = {promesa:null, id_solicitud:''};
      const operacion = ejecutarFirma(solicitud, clave);
      activa.promesa = operacion;
      firmasEnCurso.set(clave, activa);

      try{
        return await operacion;
      }finally{
        firmasEnCurso.delete(clave);
      }
    }catch(error){
      if(clave) firmasEnCurso.delete(clave);
      console.error(MODULO, error);
      mensajeProfesional(error && error.message ? error.message : String(error || ''), 'error');
      throw error;
    }
  }

  async function obtenerEstado(data){
    return post('obtenerEstadoFirmaElectronica', data || {});
  }

  function obtenerUltimoFirmado(){
    return ultimoResultadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze({
    version:VERSION,
    firmarDocumento:firmarDocumento,
    obtenerEstado:obtenerEstado,
    abrirPdfFirmado:abrirPdfFirmado,
    descargarPdfFirmado:descargarPdfFirmado,
    obtenerUltimoFirmado:obtenerUltimoFirmado
  });
})();

/* ============================================================
   AUROSANAX V2.4 - OVERRIDE FINAL: REABRIR + CANCELAR
   Adhesión append-only. Baseline anterior intacto arriba.
============================================================ */
/* ============================================================
   AUROSANAX ERP - FIRMA ELECTRÓNICA
   Archivo destino: firma_electronica.js
   Versión: 2.1
   Alcance inicial: RECETA
   ------------------------------------------------------------
   CONTRATO ANTIRREGRESIVO:
   - Mantiene window.auroFirmaElectronica.firmarDocumento(data).
   - No contiene certificado .p12, clave privada ni contraseña.
   - No declara una firma válida sin confirmación positiva del backend.
   - Falla cerrado ante configuración incompleta, sesión inválida o error.
   - Conserva aislamiento por id_atencion + id_receta.
   - Evita doble POST/doble firma de la misma receta y mismo contenido.
   - NO descarga ni abre automáticamente el PDF al terminar la firma.
   - Conserva funciones explícitas para VER o DESCARGAR el PDF firmado.
============================================================ */
(function(){
  'use strict';

  const MODULO = 'AUROSANAX FIRMA ELECTRÓNICA';
  const VERSION = '2.4-sin-tiempo-reabrir-cancelar';
  const INTERVALO_CONSULTA_MS = 2500;

  /* Una sola operación activa por receta+contenido.
     V2.3: conserva también id_solicitud para REABRIR sin duplicar. */
  const firmasEnCurso = new Map();

  /* Resultado confirmado en esta sesión del navegador.
     La clave incluye la huella del HTML: si la receta cambia, puede firmarse
     nuevamente; si no cambia, no se genera una firma duplicada. */
  const firmasConfirmadas = new Map();
  let ultimoResultadoFirmado = null;
  let claveActivaVisible = '';
  let solicitudActivaVisible = null;

  function texto(valor){
    return String(valor === null || valor === undefined ? '' : valor).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(e){
      return '';
    }
  }

  function mensajeProfesional(mensaje, tipo){
    const txt = texto(mensaje) || 'No fue posible completar la operación de firma electrónica.';
    const clase = tipo === 'ok' ? 'success' : (tipo === 'warn' ? 'warning' : 'danger');

    try{
      if(typeof window.mostrarToast === 'function'){
        window.mostrarToast(txt, clase);
        return;
      }
    }catch(e){}

    alert(txt);
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {
      token: tokenSesion()
    });

    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');

    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la firma electrónica.');
    }
    return json;
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function obtenerBase64Firmado(resultado){
    return texto(resultado && (resultado.pdf_firmado_base64 || resultado.archivo_base64));
  }

  /* Acción EXPLÍCITA: ver. Nunca se llama automáticamente al firmar. */
  function abrirPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const ventana = window.open(url, '_blank', 'noopener');
    if(!ventana){
      URL.revokeObjectURL(url);
      return false;
    }
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
    return true;
  }

  /* Acción EXPLÍCITA: descargar. Nunca se llama automáticamente al firmar. */
  function descargarPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto((r && r.nombre_archivo) || nombrePreferido || 'documento_firmado.pdf');

    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return true;
  }


  function pintarEstadoFirmaInline(mensaje, tipo){
    const txt = texto(mensaje);
    botonesFirmaVisibles().forEach(function(firmar){
      if(!firmar || !firmar.parentNode) return;
      const contexto = contextoBotonFirma(firmar);
      let box = firmar.parentNode.querySelector('.auro-firma-estado-inline[data-auro-contexto="' + contexto + '"]');
      if(!box){
        box = document.createElement('span');
        box.className = 'auro-firma-estado-inline';
        box.setAttribute('data-auro-contexto', contexto);
        box.setAttribute('role','status');
        box.setAttribute('aria-live','polite');
        box.style.display = 'inline-block';
        box.style.marginLeft = '10px';
        box.style.padding = '6px 10px';
        box.style.borderRadius = '999px';
        box.style.fontSize = '12px';
        box.style.fontWeight = '700';
        box.style.verticalAlign = 'middle';
        const cancelar = asegurarBotonCancelarJuntoA(firmar);
        (cancelar || firmar).insertAdjacentElement('afterend', box);
      }
      if(!txt){
        box.style.display = 'none';
        box.textContent = '';
        return;
      }
      box.style.display = 'inline-block';
      box.textContent = txt;
      if(tipo === 'ok'){
        box.style.background = '#dcfce7'; box.style.color = '#166534'; box.style.border = '1px solid #bbf7d0';
      }else if(tipo === 'warn'){
        box.style.background = '#fef3c7'; box.style.color = '#92400e'; box.style.border = '1px solid #fde68a';
      }else if(tipo === 'error'){
        box.style.background = '#fee2e2'; box.style.color = '#991b1b'; box.style.border = '1px solid #fecaca';
      }else{
        box.style.background = '#dbeafe'; box.style.color = '#1e40af'; box.style.border = '1px solid #bfdbfe';
      }
    });
  }

  function setEstadoBotonesFirma(modo){
    botonesFirmaVisibles().forEach(function(btn){
      if(!btn) return;
      if(!btn.dataset.auroFirmaHtmlOriginal){
        btn.dataset.auroFirmaHtmlOriginal = btn.innerHTML || '';
        btn.dataset.auroFirmaTitleOriginal = btn.getAttribute('title') || '';
      }
      if(modo === 'preparando'){
        btn.disabled = true;
        btn.setAttribute('aria-busy','true');
        btn.style.cursor = 'wait';
        btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Preparando firma…';
        btn.title = 'Preparando la solicitud de firma. Espere un momento.';
      }else if(modo === 'proceso'){
        btn.disabled = true;
        btn.setAttribute('aria-busy','true');
        btn.style.cursor = 'wait';
        btn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Firma en proceso…';
        btn.title = window.auroFirmaMotorNuevo ? window.auroFirmaMotorNuevo.texto('La solicitud ya fue enviada. Adobe se abrirá cuando el motor la tome.', 'La solicitud ya fue enviada. Elija «Automática» o «Manual» en la ventana de firma.') : 'La solicitud ya fue enviada. Adobe se abrirá cuando el motor la tome.';
      }else{
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.style.cursor = 'pointer';
        if(btn.dataset.auroFirmaHtmlOriginal) btn.innerHTML = btn.dataset.auroFirmaHtmlOriginal;
        if(btn.dataset.auroFirmaTitleOriginal) btn.title = btn.dataset.auroFirmaTitleOriginal;
      }
    });
  }

  function mensajeErrorAmigable(error){
    const raw = texto(error && error.message ? error.message : error);
    const n = normalizarTextoUI(raw);
    if(n.includes('tiempo de espera') && n.includes('bloqueo')){
      return 'La firma está atendiendo otra operación. Espere unos segundos y vuelva a intentarlo.';
    }
    return raw || 'No fue posible completar la operación de firma electrónica.';
  }

  function ocultarBotonCancelar(){
    const btn = document.getElementById('btnCancelarFirmaElectronicaReceta');
    if(btn) btn.style.display = 'none';
    claveActivaVisible = '';
    solicitudActivaVisible = null;
  }

  function mostrarBotonCancelar(solicitud, clave){
    claveActivaVisible = clave || '';
    solicitudActivaVisible = solicitud || null;

    const firmar = document.getElementById('btnFirmaElectronicaReceta');
    if(!firmar) return;

    let btn = document.getElementById('btnCancelarFirmaElectronicaReceta');
    if(!btn){
      btn = document.createElement('button');
      btn.id = 'btnCancelarFirmaElectronicaReceta';
      btn.type = 'button';
      btn.textContent = 'Cancelar firma';
      btn.title = 'Cancelar la solicitud de firma pendiente sin borrar la receta';
      btn.style.marginLeft = '8px';
      btn.style.cursor = 'pointer';
      firmar.insertAdjacentElement('afterend', btn);
    }

    btn.onclick = async function(){
      try{
        if(!solicitudActivaVisible) return;
        const confirmar = window.confirm(
          '¿Cancelar esta solicitud de firma?\n\nLa receta NO se elimina. Solo se cancela la firma pendiente.'
        );
        if(!confirmar) return;
        await cancelarFirmaDocumento(solicitudActivaVisible);
      }catch(_e){}
    };
    btn.style.display = '';
  }

  async function cancelarFirmaDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      clave = await claveFirma(solicitud);
      const activa = firmasEnCurso.get(clave);

      if(!activa || !texto(activa.id_solicitud)){
        mensajeProfesional('No existe una solicitud de firma pendiente para cancelar.', 'warn');
        return {success:true, estado_firma:'SIN_PENDIENTE'};
      }

      const respuesta = await post('firmarDocumento', {
        operacion_frontend:'CANCELAR',
        id_solicitud:texto(activa.id_solicitud),
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const estado = texto(respuesta.estado_firma).toUpperCase();
      if(estado !== 'CANCELADA'){
        throw new Error('El servidor no confirmó la cancelación de la firma.');
      }

      activa.cancelada = true;
      firmasEnCurso.delete(clave);
      ocultarBotonCancelar();

      window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-cancelada', {
        detail:{
          tipo_documento:solicitud.tipo_documento,
          id_atencion:solicitud.id_atencion,
          id_receta:solicitud.id_receta,
          id_solicitud:texto(respuesta.id_solicitud),
          estado_firma:'CANCELADA'
        }
      }));

      pintarEstadoFirmaInline('Firma cancelada. Puede iniciar una nueva firma.', 'ok');
      setEstadoBotonesFirma('normal');
      mensajeProfesional('Firma cancelada. La receta se conserva sin cambios. Puede iniciar una nueva firma.', 'ok');
      return respuesta;
    }catch(error){
      console.error(MODULO, error);
      mensajeProfesional(error && error.message ? error.message : String(error || ''), 'error');
      throw error;
    }
  }

  function validarSolicitud(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = texto(d.tipo_documento).toUpperCase();
    d.id_atencion = texto(d.id_atencion);
    d.id_receta = texto(d.id_receta || d.id_documento_clinico);
    d.html_documento = texto(d.html_documento);

    if(d.tipo_documento !== 'RECETA'){
      throw new Error('Esta integración de firma está habilitada únicamente para Recetas.');
    }
    if(!d.id_atencion) throw new Error('No existe una atención clínica activa para firmar.');
    if(!d.id_receta) throw new Error('Guarde la receta antes de firmarla electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial de la receta.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(String(valor || ''));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function claveFirma(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return solicitud.id_atencion + '|' + solicitud.id_receta + '|' + huella;
  }

  async function esperarFirma(idSolicitud, solicitud){
    /* Sin vencimiento artificial: la espera termina solo por FIRMADO, ERROR
       o por un estado terminal informado explícitamente por el backend. */
    while(true){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const valor = texto(estado.estado_firma).toUpperCase();

      if(valor === 'FIRMADO') return estado;
      if(valor === 'ERROR'){
        throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el documento.');
      }
      if(valor === 'EXPIRADA'){
        throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      }
      if(valor === 'CANCELADA') return estado;
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }

      await esperar(INTERVALO_CONSULTA_MS);
    }
  }

  async function ejecutarFirma(solicitud, clave){
    const estadoMotor = await post('obtenerEstadoFirmaElectronica', {});
    if(estadoMotor.disponible !== true){
      throw new Error(
        estadoMotor.agente_online === false
          ? 'El motor de firma de Windows no está conectado. Inícielo y vuelva a intentar.'
          : 'La firma electrónica no está disponible en este momento.'
      );
    }

    const creada = await post('firmarDocumento', solicitud);
    const estadoInicial = texto(creada.estado_firma).toUpperCase();

    let resultado;
    if(estadoInicial === 'FIRMADO'){
      resultado = creada;
    }else{
      if(estadoInicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
        throw new Error('El servidor no creó correctamente la solicitud de firma.');
      }
      const activa = firmasEnCurso.get(clave);
      if(activa){
        activa.id_solicitud = texto(creada.id_solicitud);
        activa.solicitud = solicitud;
      }
      mostrarBotonCancelar(solicitud, clave);
      setEstadoBotonesFirma('proceso');
      pintarEstadoFirmaInline(window.auroFirmaMotorNuevo ? window.auroFirmaMotorNuevo.texto('Solicitud enviada. Abriendo Adobe…', 'Solicitud enviada. Elija «Automática» o «Manual» en la ventana de firma…') : 'Solicitud enviada. Abriendo Adobe…', 'info');
      resultado = await esperarFirma(texto(creada.id_solicitud), solicitud);
    }

    if(texto(resultado.estado_firma).toUpperCase() === 'CANCELADA'){
      ocultarBotonCancelar();
      return resultado;
    }

    if(texto(resultado.estado_firma).toUpperCase() !== 'FIRMADO'){
      throw new Error('El servidor no confirmó un estado de firma válido.');
    }

    if(!obtenerBase64Firmado(resultado)){
      throw new Error('La firma fue procesada, pero el servidor no devolvió el PDF firmado.');
    }

    /* Se conserva el PDF firmado en memoria para acciones explícitas posteriores.
       NO se abre y NO se descarga aquí. */
    ultimoResultadoFirmado = resultado;
    firmasConfirmadas.set(clave, resultado);
    ocultarBotonCancelar();

    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
      detail:{
        tipo_documento:solicitud.tipo_documento,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta,
        id_solicitud:texto(resultado.id_solicitud),
        estado_firma:'FIRMADO',
        nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
        sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
        firmado_en:texto(resultado.firmado_en),
        pdf_disponible:true
      }
    }));

    mensajeProfesional(
      'Documento firmado electrónicamente. El PDF firmado está listo para ver o descargar.',
      'ok'
    );

    return resultado;
  }

  async function firmarDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      clave = await claveFirma(solicitud);

      /* Si el mismo documento ya fue confirmado en esta sesión, no se vuelve
         a firmar ni se genera otro POST. */
      if(firmasConfirmadas.has(clave)){
        const existente = firmasConfirmadas.get(clave);
        ultimoResultadoFirmado = existente;
        mensajeProfesional(
          'Esta misma versión de la receta ya fue firmada. No se generó una firma duplicada.',
          'warn'
        );
        return existente;
      }

      /* Si hay una firma en curso, todos los clics posteriores reutilizan la
         misma promesa. Así se evita doble POST incluso con doble clic. */
      if(firmasEnCurso.has(clave)){
        const activa = firmasEnCurso.get(clave);
        if(activa && texto(activa.id_solicitud)){
          await post('firmarDocumento', {
            operacion_frontend:'REABRIR',
            id_solicitud:texto(activa.id_solicitud),
            id_atencion:solicitud.id_atencion,
            id_receta:solicitud.id_receta
          });
          mensajeProfesional('Se solicitó reabrir el mismo PDF pendiente en Acrobat.', 'warn');
        }else{
          mensajeProfesional('La solicitud todavía se está creando. Intente nuevamente en unos segundos.', 'warn');
        }
        return activa && activa.promesa ? activa.promesa : activa;
      }

      const activa = {promesa:null, id_solicitud:'', solicitud:solicitud, cancelada:false};
      const operacion = ejecutarFirma(solicitud, clave);
      activa.promesa = operacion;
      firmasEnCurso.set(clave, activa);

      try{
        return await operacion;
      }finally{
        firmasEnCurso.delete(clave);
      }
    }catch(error){
      if(clave) firmasEnCurso.delete(clave);
      ocultarBotonCancelar();
      setEstadoBotonesFirma('normal');
      console.error(MODULO, error);
      const amable = mensajeErrorAmigable(error);
      pintarEstadoFirmaInline(amable, 'error');
      mensajeProfesional(amable, 'error');
      throw error;
    }
  }

  async function obtenerEstado(data){
    return post('obtenerEstadoFirmaElectronica', data || {});
  }

  function obtenerUltimoFirmado(){
    return ultimoResultadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze({
    version:VERSION,
    firmarDocumento:firmarDocumento,
    cancelarFirmaDocumento:cancelarFirmaDocumento,
    obtenerEstado:obtenerEstado,
    abrirPdfFirmado:abrirPdfFirmado,
    descargarPdfFirmado:descargarPdfFirmado,
    obtenerUltimoFirmado:obtenerUltimoFirmado
  });
})();


/* ============================================================
   AUROSANAX V2.5 - OVERRIDE FINAL ANTIRREGRESIVO
   PLAN + RECETAS / CANCELAR + POLLING 1s
   ------------------------------------------------------------
   - Baseline V2.4 completo permanece intacto arriba.
   - NO modifica Plan, Recetas, Index ni backend.
   - Refleja el mismo botón Cancelar firma junto al botón de firma
     ya existente en Recetas y Plan.
   - CANCELAR activo solo con solicitud pendiente.
   - Tras CANCELADA o FIRMADO queda visible pero INACTIVO.
   - Polling frontend: 2500 ms -> 1000 ms.
   - No elimina preflight, no duplica POST, no cambia contratos.
============================================================ */
/* ============================================================
   AUROSANAX ERP - FIRMA ELECTRÓNICA
   Archivo destino: firma_electronica.js
   Versión: 2.1
   Alcance inicial: RECETA
   ------------------------------------------------------------
   CONTRATO ANTIRREGRESIVO:
   - Mantiene window.auroFirmaElectronica.firmarDocumento(data).
   - No contiene certificado .p12, clave privada ni contraseña.
   - No declara una firma válida sin confirmación positiva del backend.
   - Falla cerrado ante configuración incompleta, sesión inválida o error.
   - Conserva aislamiento por id_atencion + id_receta.
   - Evita doble POST/doble firma de la misma receta y mismo contenido.
   - NO descarga ni abre automáticamente el PDF al terminar la firma.
   - Conserva funciones explícitas para VER o DESCARGAR el PDF firmado.
============================================================ */
(function(){
  'use strict';

  const MODULO = 'AUROSANAX FIRMA ELECTRÓNICA';
  const VERSION = '2.7-ux-inmediata-lock-friendly';
  const INTERVALO_CONSULTA_MS = 1000;

  /* Una sola operación activa por receta+contenido.
     V2.3: conserva también id_solicitud para REABRIR sin duplicar. */
  const firmasEnCurso = new Map();

  /* Resultado confirmado en esta sesión del navegador.
     La clave incluye la huella del HTML: si la receta cambia, puede firmarse
     nuevamente; si no cambia, no se genera una firma duplicada. */
  const firmasConfirmadas = new Map();
  let ultimoResultadoFirmado = null;
  let claveActivaVisible = '';
  let solicitudActivaVisible = null;

  function texto(valor){
    return String(valor === null || valor === undefined ? '' : valor).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(e){
      return '';
    }
  }

  function mensajeProfesional(mensaje, tipo){
    const txt = texto(mensaje) || 'No fue posible completar la operación de firma electrónica.';
    const clase = tipo === 'ok' ? 'success' : (tipo === 'warn' ? 'warning' : 'danger');

    try{
      if(typeof window.mostrarToast === 'function'){
        window.mostrarToast(txt, clase);
        return;
      }
    }catch(e){}

    alert(txt);
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {
      token: tokenSesion()
    });

    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');

    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la firma electrónica.');
    }
    return json;
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function obtenerBase64Firmado(resultado){
    return texto(resultado && (resultado.pdf_firmado_base64 || resultado.archivo_base64));
  }

  /* Acción EXPLÍCITA: ver. Nunca se llama automáticamente al firmar. */
  function abrirPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const ventana = window.open(url, '_blank', 'noopener');
    if(!ventana){
      URL.revokeObjectURL(url);
      return false;
    }
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
    return true;
  }

  /* Acción EXPLÍCITA: descargar. Nunca se llama automáticamente al firmar. */
  function descargarPdfFirmado(resultado, nombrePreferido){
    const r = resultado || ultimoResultadoFirmado;
    const base64 = obtenerBase64Firmado(r);
    if(!base64) return false;

    const blob = base64ABlob(base64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto((r && r.nombre_archivo) || nombrePreferido || 'documento_firmado.pdf');

    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return true;
  }


  function normalizarTextoUI(valor){
    return String(valor || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g,'')
      .replace(/\s+/g,' ')
      .trim();
  }

  function botonesFirmaVisibles(){
    const encontrados = [];
    const agregar = function(el){
      if(!el || encontrados.includes(el)) return;
      encontrados.push(el);
    };

    agregar(document.getElementById('btnFirmaElectronicaReceta'));

    document.querySelectorAll(
      '[data-auro-receta-action="firma-electronica"]'
    ).forEach(agregar);

    /*
      PLAN:
      No depende de un ID nuevo ni modifica plan.js/index.
      Solo reconoce el botón de firma que YA exista dentro del módulo Plan.
      Se filtra por texto/title para no tocar otros botones.
    */
    document.querySelectorAll(
      '#hc_plan button, #plan button, [data-auro-modulo="plan"] button'
    ).forEach(function(btn){
      const etiqueta = normalizarTextoUI(
        (btn.textContent || '') + ' ' +
        (btn.getAttribute('title') || '') + ' ' +
        (btn.getAttribute('aria-label') || '')
      );

      if(
        etiqueta.includes('firmar') &&
        (
          etiqueta.includes('receta') ||
          etiqueta.includes('electron')
        )
      ){
        agregar(btn);
      }
    });

    return encontrados;
  }

  function contextoBotonFirma(btn){
    if(!btn) return 'general';
    if(
      btn.closest &&
      btn.closest('#hc_plan, #plan, [data-auro-modulo="plan"]')
    ){
      return 'plan';
    }
    if(
      btn.id === 'btnFirmaElectronicaReceta' ||
      btn.closest?.('#recetas')
    ){
      return 'receta';
    }
    return 'general';
  }

  function asegurarBotonCancelarJuntoA(firmar){
    if(!firmar || !firmar.parentNode) return null;

    const contexto = contextoBotonFirma(firmar);
    const selector = '.auro-cancelar-firma-electronica[data-auro-contexto="' + contexto + '"]';
    let btn = firmar.parentNode.querySelector(selector);

    if(!btn){
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'auro-cancelar-firma-electronica';
      btn.setAttribute('data-auro-contexto', contexto);
      btn.textContent = 'Cancelar firma';
      btn.title = 'Cancelar la solicitud de firma pendiente sin borrar la receta';
      btn.style.marginLeft = '8px';
      btn.style.cursor = 'pointer';

      if(contexto === 'receta' && !document.getElementById('btnCancelarFirmaElectronicaReceta')){
        btn.id = 'btnCancelarFirmaElectronicaReceta';
      }else if(contexto === 'plan' && !document.getElementById('btnCancelarFirmaElectronicaPlan')){
        btn.id = 'btnCancelarFirmaElectronicaPlan';
      }

      firmar.insertAdjacentElement('afterend', btn);
    }

    btn.onclick = async function(){
      if(btn.disabled) return;

      try{
        if(!solicitudActivaVisible) return;

        const confirmar = window.confirm(
          '¿Cancelar esta solicitud de firma?\n\nLa receta NO se elimina. Solo se cancela la firma pendiente.'
        );
        if(!confirmar) return;

        setEstadoBotonesCancelar(false, true);
        await cancelarFirmaDocumento(solicitudActivaVisible);
      }catch(_e){
        if(solicitudActivaVisible){
          setEstadoBotonesCancelar(true, false);
        }
      }
    };

    return btn;
  }

  function setEstadoBotonesCancelar(activos, procesando){
    botonesFirmaVisibles().forEach(function(firmar){
      const btn = asegurarBotonCancelarJuntoA(firmar);
      if(!btn) return;

      btn.style.display = '';
      btn.disabled = !activos;
      btn.setAttribute(
        'aria-disabled',
        activos ? 'false' : 'true'
      );

      if(procesando){
        btn.setAttribute('aria-busy','true');
        btn.textContent = 'Cancelando…';
        btn.title = 'Cancelando la solicitud de firma pendiente';
        btn.style.cursor = 'wait';
      }else{
        btn.removeAttribute('aria-busy');
        btn.textContent = 'Cancelar firma';
        btn.title = activos
          ? 'Cancelar la solicitud de firma pendiente sin borrar la receta'
          : 'No existe una solicitud de firma pendiente';
        btn.style.cursor = activos ? 'pointer' : 'not-allowed';
      }
    });
  }

  function ocultarBotonCancelar(){
    /*
      V2.5:
      No se elimina ni se oculta después de cancelar/firmar.
      Queda INACTIVO, que es el comportamiento solicitado.
    */
    setEstadoBotonesCancelar(false, false);
    claveActivaVisible = '';
    solicitudActivaVisible = null;
  }

  function mostrarBotonCancelar(solicitud, clave){
    claveActivaVisible = clave || '';
    solicitudActivaVisible = solicitud || null;

    /*
      El mismo estado se refleja donde exista el botón de firma:
      Recetas y/o Plan. No crea una segunda solicitud.
    */
    setEstadoBotonesCancelar(true, false);
  }

  async function cancelarFirmaDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      clave = await claveFirma(solicitud);
      const activa = firmasEnCurso.get(clave);

      if(!activa || !texto(activa.id_solicitud)){
        ocultarBotonCancelar();
        mensajeProfesional('No existe una solicitud de firma pendiente para cancelar.', 'warn');
        return {success:true, estado_firma:'SIN_PENDIENTE'};
      }

      const respuesta = await post('firmarDocumento', {
        operacion_frontend:'CANCELAR',
        id_solicitud:texto(activa.id_solicitud),
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const estado = texto(respuesta.estado_firma).toUpperCase();
      if(estado !== 'CANCELADA'){
        throw new Error('El servidor no confirmó la cancelación de la firma.');
      }

      activa.cancelada = true;
      firmasEnCurso.delete(clave);
      ocultarBotonCancelar();

      window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-cancelada', {
        detail:{
          tipo_documento:solicitud.tipo_documento,
          id_atencion:solicitud.id_atencion,
          id_receta:solicitud.id_receta,
          id_solicitud:texto(respuesta.id_solicitud),
          estado_firma:'CANCELADA'
        }
      }));

      mensajeProfesional('Solicitud de firma cancelada. La receta se conserva sin cambios.', 'warn');
      return respuesta;
    }catch(error){
      if(solicitudActivaVisible){
        setEstadoBotonesCancelar(true, false);
      }
      console.error(MODULO, error);
      mensajeProfesional(error && error.message ? error.message : String(error || ''), 'error');
      throw error;
    }
  }

  function validarSolicitud(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = texto(d.tipo_documento).toUpperCase();
    d.id_atencion = texto(d.id_atencion);
    d.id_receta = texto(d.id_receta || d.id_documento_clinico);
    d.html_documento = texto(d.html_documento);

    if(d.tipo_documento !== 'RECETA'){
      throw new Error('Esta integración de firma está habilitada únicamente para Recetas.');
    }
    if(!d.id_atencion) throw new Error('No existe una atención clínica activa para firmar.');
    if(!d.id_receta) throw new Error('Guarde la receta antes de firmarla electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial de la receta.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(String(valor || ''));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function claveFirma(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return solicitud.id_atencion + '|' + solicitud.id_receta + '|' + huella;
  }

  async function esperarFirma(idSolicitud, solicitud){
    /* Sin vencimiento artificial: la espera termina solo por FIRMADO, ERROR
       o por un estado terminal informado explícitamente por el backend. */
    while(true){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta
      });

      const valor = texto(estado.estado_firma).toUpperCase();

      if(valor === 'FIRMADO') return estado;
      if(valor === 'ERROR'){
        throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el documento.');
      }
      if(valor === 'EXPIRADA'){
        throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      }
      if(valor === 'CANCELADA') return estado;
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }

      await esperar(INTERVALO_CONSULTA_MS);
    }
  }

  async function ejecutarFirma(solicitud, clave){
    const operacionAviso = Object.freeze({});
    const emitirAvisoVoz = (fase, idSolicitud) => {
      try {
        window.dispatchEvent(new CustomEvent('aurosanax:firma-receta-aviso', {
          detail:{fase, operacion:operacionAviso, id_atencion:solicitud.id_atencion, id_solicitud:idSolicitud}
        }));
      } catch (_errorAviso) {}
    };
    emitirAvisoVoz('inicio');
    // V2.6: se elimina el preflight redundante.
    // El backend valida disponibilidad/heartbeat del motor al crear la solicitud.
    const creada = await post('firmarDocumento', solicitud);
    const estadoInicial = texto(creada.estado_firma).toUpperCase();

    let resultado;
    let activaAviso;
    if(estadoInicial === 'FIRMADO'){
      resultado = creada;
    }else{
      if(estadoInicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
        throw new Error('El servidor no creó correctamente la solicitud de firma.');
      }
      const activa = firmasEnCurso.get(clave);
      activaAviso = activa;
      if(activa){
        activa.id_solicitud = texto(creada.id_solicitud);
        activa.solicitud = solicitud;
      }
      mostrarBotonCancelar(solicitud, clave);
      resultado = await esperarFirma(texto(creada.id_solicitud), solicitud);
    }

    if(texto(resultado.estado_firma).toUpperCase() === 'CANCELADA'){
      ocultarBotonCancelar();
      return resultado;
    }

    if(texto(resultado.estado_firma).toUpperCase() !== 'FIRMADO'){
      throw new Error('El servidor no confirmó un estado de firma válido.');
    }

    if(!obtenerBase64Firmado(resultado)){
      const error = new Error('La firma fue procesada, pero el servidor no devolvió el PDF firmado.');
      const idSolicitud = texto(creada.id_solicitud);
      if(idSolicitud && texto(resultado.id_solicitud) === idSolicitud && !activaAviso?.cancelada){
        const idArchivo = texto(resultado.archivo_final_drive_file_id);
        Object.defineProperty(error, 'notificarFirmaRecetaPersistente', {
          value: (idRecuperado, archivoRecuperado) => {
            const mismaFirma = idRecuperado
              ? idRecuperado === idSolicitud
              : !!idArchivo && archivoRecuperado === idArchivo;
            if(mismaFirma && !activaAviso?.cancelada){
              emitirAvisoVoz('confirmada', idSolicitud);
            }
          }
        });
      }
      throw error;
    }

    /* Se conserva el PDF firmado en memoria para acciones explícitas posteriores.
       NO se abre y NO se descarga aquí. */
    ultimoResultadoFirmado = resultado;
    firmasConfirmadas.set(clave, resultado);
    ocultarBotonCancelar();

    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
      detail:{
        tipo_documento:solicitud.tipo_documento,
        id_atencion:solicitud.id_atencion,
        id_receta:solicitud.id_receta,
        id_solicitud:texto(resultado.id_solicitud),
        estado_firma:'FIRMADO',
        nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
        sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
        firmado_en:texto(resultado.firmado_en),
        pdf_disponible:true
      }
    }));

    mensajeProfesional(
      'Documento firmado electrónicamente. El PDF firmado está listo para ver o descargar.',
      'ok'
    );

    const idEsperado = texto(creada.id_solicitud);
    const idConfirmado = texto(resultado.id_solicitud);
    if(idEsperado && idConfirmado === idEsperado && !activaAviso?.cancelada){
      emitirAvisoVoz('confirmada', idConfirmado);
    }

    return resultado;
  }


  function prepararControlesCancelar(){
    try{
      setEstadoBotonesCancelar(false, false);
    }catch(_e){}
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', prepararControlesCancelar, {once:true});
  }else{
    prepararControlesCancelar();
  }

  async function firmarDocumento(data){
    let clave = '';
    try{
      const solicitud = validarSolicitud(data);
      clave = await claveFirma(solicitud);

      /* Si el mismo documento ya fue confirmado en esta sesión, no se vuelve
         a firmar ni se genera otro POST. */
      if(firmasConfirmadas.has(clave)){
        const existente = firmasConfirmadas.get(clave);
        ultimoResultadoFirmado = existente;
        mensajeProfesional(
          'Esta misma versión de la receta ya fue firmada. No se generó una firma duplicada.',
          'warn'
        );
        return existente;
      }

      /* Si hay una firma en curso, todos los clics posteriores reutilizan la
         misma promesa. Así se evita doble POST incluso con doble clic. */
      if(firmasEnCurso.has(clave)){
        const activa = firmasEnCurso.get(clave);
        if(activa && texto(activa.id_solicitud)){
          await post('firmarDocumento', {
            operacion_frontend:'REABRIR',
            id_solicitud:texto(activa.id_solicitud),
            id_atencion:solicitud.id_atencion,
            id_receta:solicitud.id_receta
          });
          mensajeProfesional('Se solicitó reabrir el mismo PDF pendiente en Acrobat.', 'warn');
        }else{
          mensajeProfesional('La solicitud todavía se está creando. Intente nuevamente en unos segundos.', 'warn');
        }
        return activa && activa.promesa ? activa.promesa : activa;
      }

      const activa = {promesa:null, id_solicitud:'', solicitud:solicitud, cancelada:false};
      const operacion = ejecutarFirma(solicitud, clave);
      activa.promesa = operacion;
      firmasEnCurso.set(clave, activa);

      try{
        return await operacion;
      }finally{
        firmasEnCurso.delete(clave);
      }
    }catch(error){
      if(clave) firmasEnCurso.delete(clave);
      ocultarBotonCancelar();
      console.error(MODULO, error);
      mensajeProfesional(error && error.message ? error.message : String(error || ''), 'error');
      throw error;
    }
  }

  async function obtenerEstado(data){
    return post('obtenerEstadoFirmaElectronica', data || {});
  }

  function obtenerUltimoFirmado(){
    return ultimoResultadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze({
    version:VERSION,
    firmarDocumento:firmarDocumento,
    cancelarFirmaDocumento:cancelarFirmaDocumento,
    obtenerEstado:obtenerEstado,
    abrirPdfFirmado:abrirPdfFirmado,
    descargarPdfFirmado:descargarPdfFirmado,
    obtenerUltimoFirmado:obtenerUltimoFirmado
  });
})();

/* ============================================================
   AUROSANAX V2.8 - PUENTE PERSISTENTE DE DOCUMENTOS FIRMADOS
   Adhesión append-only / antirregresiva.
   ------------------------------------------------------------
   - Conserva íntegra la API efectiva V2.7 anterior.
   - NO modifica el flujo Firmar / Reabrir / Cancelar.
   - documentos_firmados pasa a ser la fuente persistente para
     consultar firmas históricas entre sesiones y dispositivos.
   - Consulta por IDs clínicos; no usa localStorage como verdad.
   - Apertura persistente compatible con bloqueo de popups móvil:
     abre la pestaña en el gesto del usuario antes de esperar red.
============================================================ */
(function(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.firmarDocumento !== 'function'){
    console.error('AUROSANAX FIRMA ELECTRÓNICA V2.8: no se encontró la API V2.7 previa.');
    return;
  }

  const VERSION = '2.8-persistente-multidispositivo';

  function texto(valor){
    return String(valor === null || valor === undefined ? '' : valor).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(_e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(_e){
      return '';
    }
  }

  async function postPersistente(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {
      token:tokenSesion()
    });

    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok){
      throw new Error('El servidor respondió HTTP ' + res.status + '.');
    }

    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(
        texto(json && json.message) ||
        'No fue posible consultar el documento firmado.'
      );
    }
    return json;
  }

  function normalizarFiltro(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = texto(d.tipo_documento || 'RECETA').toUpperCase();
    d.id_firma_documento = texto(d.id_firma_documento);
    d.id_paciente = texto(d.id_paciente);
    d.id_atencion = texto(d.id_atencion);
    d.id_receta = texto(d.id_receta || d.id_documento_clinico);

    if(
      !d.id_firma_documento &&
      !d.id_paciente &&
      !d.id_atencion &&
      !d.id_receta
    ){
      throw new Error('La consulta de firma requiere un identificador clínico.');
    }
    return d;
  }

  async function consultarDocumentosFirmados(data){
    const d = normalizarFiltro(data);
    const r = await postPersistente('consultarDocumentosFirmados', d);
    const documentos = Array.isArray(r.documentos) ? r.documentos : [];
    return Object.assign({}, r, {
      documentos:documentos,
      total:Number(r.total || documentos.length || 0),
      documento:r.documento || (documentos.length ? documentos[0] : null)
    });
  }

  async function obtenerDocumentoFirmado(data){
    const r = await consultarDocumentosFirmados(data);
    return r.documento || null;
  }

  async function obtenerDocumentoFirmadoPorReceta(idAtencion, idReceta){
    const atencion = texto(idAtencion);
    const receta = texto(idReceta);
    if(!atencion || !receta){
      throw new Error('Se requiere id_atencion + id_receta para consultar la receta firmada.');
    }
    return obtenerDocumentoFirmado({
      tipo_documento:'RECETA',
      id_atencion:atencion,
      id_receta:receta
    });
  }

  async function obtenerPdfFirmadoPersistente(data){
    const d = normalizarFiltro(data);
    if(!d.id_firma_documento && (!d.id_atencion || !d.id_receta)){
      throw new Error(
        'Para obtener el PDF firmado se requiere id_firma_documento o id_atencion + id_receta.'
      );
    }
    return postPersistente('obtenerPdfFirmadoPersistente', d);
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function base64Pdf(resultado){
    return texto(resultado && (
      resultado.pdf_firmado_base64 ||
      resultado.archivo_base64
    ));
  }

  async function abrirPdfFirmadoPersistente(data){
    /*
      La ventana se crea ANTES del await. Esto conserva el gesto directo
      del usuario y reduce bloqueos en Safari/iPhone y navegadores móviles.
    */
    const ventana = window.open('', '_blank');
    if(!ventana){
      throw new Error(
        'El navegador bloqueó la nueva pestaña. Habilite ventanas emergentes para ver el PDF firmado.'
      );
    }

    try{
      ventana.document.title = 'Cargando receta firmada…';
      ventana.document.body.innerHTML =
        '<p style="font-family:Arial,sans-serif;padding:20px">Cargando PDF firmado…</p>';

      const r = await obtenerPdfFirmadoPersistente(data);
      const b64 = base64Pdf(r);
      if(!b64) throw new Error('El servidor no devolvió el PDF firmado.');

      const blob = base64ABlob(b64, 'application/pdf');
      const url = URL.createObjectURL(blob);
      ventana.location.replace(url);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
      return r;
    }catch(error){
      try{ ventana.close(); }catch(_e){}
      throw error;
    }
  }

  async function descargarPdfFirmadoPersistente(data, nombrePreferido){
    const r = await obtenerPdfFirmadoPersistente(data);
    const b64 = base64Pdf(r);
    if(!b64) throw new Error('El servidor no devolvió el PDF firmado.');

    const blob = base64ABlob(b64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto(
      r.nombre_archivo || nombrePreferido || 'documento_firmado.pdf'
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return r;
  }

  const api = Object.assign({}, anterior, {
    version:VERSION,
    consultarDocumentosFirmados:consultarDocumentosFirmados,
    obtenerDocumentoFirmado:obtenerDocumentoFirmado,
    obtenerDocumentoFirmadoPorReceta:obtenerDocumentoFirmadoPorReceta,
    obtenerPdfFirmadoPersistente:obtenerPdfFirmadoPersistente,
    abrirPdfFirmadoPersistente:abrirPdfFirmadoPersistente,
    descargarPdfFirmadoPersistente:descargarPdfFirmadoPersistente
  });

  window.auroFirmaElectronica = Object.freeze(api);

  window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-persistente-lista', {
    detail:{version:VERSION}
  }));
})();

/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.0
   ESTADOS VISUALES + IDENTIDAD EXACTA DE VERSIÓN FIRMADA
   ------------------------------------------------------------
   CORRECCIÓN ANTIRREGRESIVA SOBRE V2.8:
   - Conserva íntegro todo el baseline V2.1 -> V2.8 anterior.
   - Sustituye únicamente la adhesión V2.9 final.
   - Mantiene Firmar / Reabrir / Cancelar / PDF persistente.
   - Mantiene polling efectivo existente de 1000 ms.
   - NO añade polling, esperas ni consultas periódicas nuevas.
   - Corrige la huella documental usando EXACTAMENTE la misma
     normalización de entrada que usa el motor frontend efectivo:
     String(...).trim() antes de SHA-256.
   - Confirma en memoria la versión que acaba de devolver FIRMADO,
     evitando que una consulta inmediata la reclasifique como nueva.
   - En recarga/otro dispositivo, documentos_firmados sigue siendo
     la fuente persistente de verdad.
============================================================ */
(function auroFirmaEstadosUniversalesV30(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.firmarDocumento !== 'function') return;

  const VERSION = '3.0-estado-version-firmada';
  const versionesFirmadasSesion = new Map();

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function emitir(estado, detalle){
    try{
      window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-estado', {
        detail:Object.assign({estado:estado}, detalle || {})
      }));
    }catch(_e){}
  }

  function botonesFirma(){
    const arr = [];
    const add = function(el){
      if(el && !arr.includes(el)) arr.push(el);
    };
    add(document.getElementById('btnFirmaElectronicaReceta'));
    add(document.getElementById('btnFirmaElectronicaPlanReceta'));
    document.querySelectorAll('[data-auro-receta-action="firma-electronica"]').forEach(add);
    return arr;
  }

  function pintar(modo){
    botonesFirma().forEach(function(btn){
      if(!btn) return;

      if(!btn.dataset.auroV30HtmlReposo){
        btn.dataset.auroV30HtmlReposo = btn.innerHTML || '';
        btn.dataset.auroV30TitleReposo = btn.getAttribute('title') || '';
      }

      if(modo === 'PREPARANDO'){
        btn.disabled = true;
        btn.setAttribute('aria-busy','true');
        btn.setAttribute('data-auro-firma-operativa','PREPARANDO');
        btn.style.cursor = 'wait';
        btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Preparando firma…';
        btn.title = 'Preparando la solicitud de firma. Espere un momento.';
      }else if(modo === 'PROCESO'){
        btn.disabled = true;
        btn.setAttribute('aria-busy','true');
        btn.setAttribute('data-auro-firma-operativa','PROCESO');
        btn.style.cursor = 'wait';
        btn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Firma en proceso…';
        btn.title = 'La solicitud de firma está en proceso.';
      }else{
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.removeAttribute('data-auro-firma-operativa');
        btn.style.cursor = 'pointer';
        /*
          Recetas/Plan siguen siendo propietarios del estado documental
          de reposo. Este módulo solo publica el estado operativo/documental.
        */
      }
    });
  }

  async function sha256TextoNormalizado(valor){
    /*
      IMPORTANTE:
      validarSolicitud() del flujo efectivo V2.7 normaliza html_documento
      mediante texto(), es decir String(...).trim(), ANTES del POST.
      La identidad documental debe calcularse sobre esa misma cadena.
    */
    const normalizado = texto(valor);
    const datos = new TextEncoder().encode(normalizado);
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function identidadVersion(data){
    const d = Object.assign({}, data || {});
    const idAtencion = texto(d.id_atencion);
    const idReceta = texto(d.id_receta || d.id_documento_clinico);
    const html = texto(d.html_documento);

    if(!idAtencion || !idReceta || !html) return null;

    const huella = await sha256TextoNormalizado(html);
    return {
      id_atencion:idAtencion,
      id_receta:idReceta,
      huella:huella,
      clave:idAtencion + '|' + idReceta + '|' + huella
    };
  }

  async function obtenerEstadoVersionDocumento(data){
    const identidad = await identidadVersion(data);

    if(!identidad){
      return {success:false, estado:'NO_DISPONIBLE', total_firmas:0};
    }

    /*
      Confirmación inmediata:
      si ESTA MISMA versión acaba de obtener FIRMADO en esta sesión,
      no se contradice con una consulta persistente que todavía esté
      propagándose. No genera red, espera ni polling adicional.
    */
    if(versionesFirmadasSesion.has(identidad.clave)){
      const confirmado = versionesFirmadasSesion.get(identidad.clave);
      return {
        success:true,
        estado:'FIRMADA',
        total_firmas:Number(confirmado.total_firmas || 1),
        documento:confirmado.documento || null,
        confirmacion:'SESION'
      };
    }

    if(typeof anterior.consultarDocumentosFirmados !== 'function'){
      return {success:false, estado:'NO_DISPONIBLE', total_firmas:0};
    }

    const r = await anterior.consultarDocumentosFirmados({
      tipo_documento:'RECETA',
      id_atencion:identidad.id_atencion,
      id_receta:identidad.id_receta
    });

    const docs = Array.isArray(r && r.documentos) ? r.documentos : [];
    const firmada = docs.find(function(doc){
      return texto(doc && doc.sha256_origen).toLowerCase() === identidad.huella;
    }) || null;

    if(firmada){
      versionesFirmadasSesion.set(identidad.clave, {
        documento:firmada,
        total_firmas:docs.length
      });
    }

    return {
      success:true,
      estado:firmada ? 'FIRMADA' : (docs.length ? 'NUEVA_VERSION' : 'SIN_FIRMA'),
      total_firmas:docs.length,
      documento:firmada,
      confirmacion:firmada ? 'PERSISTENTE' : ''
    };
  }

  async function firmarDocumento(data){
    const detalle = {
      tipo_documento:texto(data && data.tipo_documento).toUpperCase(),
      id_atencion:texto(data && data.id_atencion),
      id_receta:texto(data && (data.id_receta || data.id_documento_clinico))
    };

    pintar('PREPARANDO');
    emitir('PREPARANDO', detalle);

    requestAnimationFrame(function(){
      pintar('PROCESO');
      emitir('PROCESO', detalle);
    });

    try{
      const resultado = await anterior.firmarDocumento(data);
      const estado = texto(resultado && resultado.estado_firma).toUpperCase();

      if(estado === 'FIRMADO'){
        /*
          Registrar primero la identidad EXACTA de los datos que entraron al
          flujo de firma. Esto es O(1), local y no añade latencia de red.
        */
        const identidad = await identidadVersion(data);
        if(identidad){
          versionesFirmadasSesion.set(identidad.clave, {
            documento:null,
            total_firmas:1
          });
        }

        emitir('FIRMADO', Object.assign({}, detalle, {
          id_solicitud:texto(resultado && resultado.id_solicitud),
          sha256_origen:identidad ? identidad.huella : ''
        }));
      }else if(estado === 'CANCELADA'){
        emitir('CANCELADA', detalle);
      }else{
        emitir('NORMAL', detalle);
      }

      return resultado;
    }catch(error){
      emitir('ERROR', Object.assign({}, detalle, {
        message:texto(error && error.message)
      }));
      throw error;
    }finally{
      pintar('NORMAL');
      emitir('NORMAL', detalle);
    }
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    firmarDocumento:firmarDocumento,
    obtenerEstadoVersionDocumento:obtenerEstadoVersionDocumento
  }));
})();
/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.1
   PUENTE ANTIRREGRESIVO PARA CERTIFICADO - ETAPA 2
   ------------------------------------------------------------
   - Adhesión append-only sobre el baseline estable V3.0.
   - RECETA delega íntegramente al motor estable anterior.
   - CERTIFICADO usa identidad propia:
       tipo_documento = CERTIFICADO
       id_documento_origen = id_certificado
       id_atencion = atención exacta
       id_receta = vacío
   - No modifica backend, Drive, Sheets, Index ni certificado.js.
   - No convierte id_certificado en id_receta.
   - No declara FIRMADO sin confirmación positiva del backend.
============================================================ */
(function auroFirmaCertificadoEtapa2V31(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.firmarDocumento !== 'function'){
    console.error('AUROSANAX FIRMA 3.1: no se encontró el motor estable anterior.');
    return;
  }

  const VERSION = '3.1-certificado-etapa2-antirregresivo';
  const INTERVALO_CONSULTA_MS = 1000;
  const certificadosEnCurso = new Map();
  const certificadosConfirmados = new Map();
  let ultimoCertificadoFirmado = null;

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(_e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(_e){
      return '';
    }
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {token:tokenSesion()});
    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');
    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la operación de firma electrónica.');
    }
    return json;
  }

  function validarCertificado(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = 'CERTIFICADO';
    d.id_atencion = texto(d.id_atencion);
    d.id_certificado = texto(d.id_certificado || d.id_documento_origen || d.id_documento_clinico);
    d.id_documento_origen = d.id_certificado;
    d.id_receta = '';
    d.html_documento = texto(d.html_documento);

    if(!d.id_atencion) throw new Error('No existe una atención clínica válida para firmar el certificado.');
    if(!d.id_certificado) throw new Error('Guarde el certificado antes de firmarlo electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial del certificado.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(texto(valor));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function identidadCertificado(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return {
      huella:huella,
      clave:'CERTIFICADO|' + solicitud.id_atencion + '|' + solicitud.id_documento_origen + '|' + huella
    };
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  async function esperarFirmaCertificado(idSolicitud, solicitud){
    while(true){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        tipo_documento:'CERTIFICADO',
        id_documento_origen:solicitud.id_documento_origen,
        id_certificado:solicitud.id_certificado,
        id_atencion:solicitud.id_atencion,
        id_receta:''
      });

      const valor = texto(estado.estado_firma).toUpperCase();
      if(valor === 'FIRMADO') return estado;
      if(valor === 'CANCELADA') return estado;
      if(valor === 'ERROR') throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el certificado.');
      if(valor === 'EXPIRADA') throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }
      await esperar(INTERVALO_CONSULTA_MS);
    }
  }

  async function firmarCertificado(data){
    const solicitud = validarCertificado(data);
    const identidad = await identidadCertificado(solicitud);

    if(certificadosConfirmados.has(identidad.clave)){
      ultimoCertificadoFirmado = certificadosConfirmados.get(identidad.clave);
      return ultimoCertificadoFirmado;
    }

    if(certificadosEnCurso.has(identidad.clave)){
      return certificadosEnCurso.get(identidad.clave);
    }

    const operacion = (async function(){
      const creada = await post('firmarDocumento', solicitud);
      const inicial = texto(creada.estado_firma).toUpperCase();
      let resultado = creada;

      if(inicial !== 'FIRMADO'){
        if(inicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
          throw new Error('El servidor no creó correctamente la solicitud de firma del certificado.');
        }
        resultado = await esperarFirmaCertificado(texto(creada.id_solicitud), solicitud);
      }

      const final = texto(resultado.estado_firma).toUpperCase();
      if(final === 'CANCELADA') return resultado;
      if(final !== 'FIRMADO') throw new Error('El servidor no confirmó un estado de firma válido para el certificado.');

      ultimoCertificadoFirmado = resultado;
      certificadosConfirmados.set(identidad.clave, resultado);

      try{
        window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
          detail:{
            tipo_documento:'CERTIFICADO',
            id_atencion:solicitud.id_atencion,
            id_documento_origen:solicitud.id_documento_origen,
            id_certificado:solicitud.id_certificado,
            id_receta:'',
            id_solicitud:texto(resultado.id_solicitud),
            estado_firma:'FIRMADO',
            nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
            sha256_origen:identidad.huella,
            sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
            firmado_en:texto(resultado.firmado_en),
            pdf_disponible:true
          }
        }));
      }catch(_e){}

      return resultado;
    })();

    certificadosEnCurso.set(identidad.clave, operacion);
    try{
      return await operacion;
    }finally{
      certificadosEnCurso.delete(identidad.clave);
    }
  }

  async function firmarDocumento(data){
    const tipo = texto(data && data.tipo_documento).toUpperCase();

    /* Blindaje principal: RECETA conserva exactamente el flujo V3.0/V2.8. */
    if(tipo === 'RECETA' || !tipo){
      return anterior.firmarDocumento(data);
    }

    if(tipo === 'CERTIFICADO'){
      return firmarCertificado(data);
    }

    throw new Error('Tipo de documento no habilitado para firma electrónica: ' + tipo + '.');
  }

  function obtenerUltimoCertificadoFirmado(){
    return ultimoCertificadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    firmarDocumento:firmarDocumento,
    firmarCertificado:firmarCertificado,
    obtenerUltimoCertificadoFirmado:obtenerUltimoCertificadoFirmado
  }));

  try{
    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-certificado-lista', {
      detail:{version:VERSION}
    }));
  }catch(_e){}
})();
/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.2
   CERTIFICADO — CANCELACIÓN POR SOLICITUD EXACTA
   ------------------------------------------------------------
   ADHESIÓN APPEND-ONLY ANTIRREGRESIVA.
   - Conserva íntegro el baseline anterior.
   - RECETA delega sin cambios al motor estable anterior.
   - CERTIFICADO conserva id_solicitud mientras la firma está activa.
   - Expone cancelarFirmaCertificado(data).
   - No modifica PDF, Drive, persistencia ni representación documental.
============================================================ */
(function auroFirmaCertificadoCancelacionV32(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.firmarDocumento !== 'function'){
    console.error('AUROSANAX FIRMA 3.2: no se encontró el motor anterior.');
    return;
  }

  const VERSION = '3.2-certificado-cancelacion-antirregresiva';
  const INTERVALO_CONSULTA_MS = 1000;
  const certificadosEnCurso = new Map();
  const certificadosConfirmados = new Map();
  let ultimoCertificadoFirmado = null;

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function apiUrl(){
    try{
      if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL);
    }catch(_e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }

  function tokenSesion(){
    try{
      return texto(sessionStorage.getItem('aurosanax_seguridad_token'));
    }catch(_e){
      return '';
    }
  }

  async function post(accion, data){
    const url = apiUrl();
    if(!url) throw new Error('No se encontró la conexión segura con el servidor del ERP.');

    const payload = Object.assign({}, data || {}, {token:tokenSesion()});
    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({accion:accion, data:payload}),
      cache:'no-store'
    });

    if(!res.ok) throw new Error('El servidor de firma respondió HTTP ' + res.status + '.');
    const json = await res.json();
    if(!json || json.success !== true){
      throw new Error(texto(json && json.message) || 'El servidor no confirmó la operación de firma electrónica.');
    }
    return json;
  }

  function validarCertificado(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = 'CERTIFICADO';
    d.id_atencion = texto(d.id_atencion);
    d.id_certificado = texto(d.id_certificado || d.id_documento_origen || d.id_documento_clinico);
    d.id_documento_origen = d.id_certificado;
    d.id_receta = '';
    d.html_documento = texto(d.html_documento);

    if(!d.id_atencion) throw new Error('No existe una atención clínica válida para firmar el certificado.');
    if(!d.id_certificado) throw new Error('Guarde el certificado antes de firmarlo electrónicamente.');
    if(!d.html_documento) throw new Error('No fue posible preparar el documento oficial del certificado.');
    return d;
  }

  async function sha256Texto(valor){
    const datos = new TextEncoder().encode(texto(valor));
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map(function(b){ return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  async function identidadCertificado(solicitud){
    const huella = await sha256Texto(solicitud.html_documento);
    return {
      huella:huella,
      clave:'CERTIFICADO|' + solicitud.id_atencion + '|' + solicitud.id_documento_origen + '|' + huella
    };
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  async function esperarFirmaCertificado(idSolicitud, solicitud){
    while(true){
      const estado = await post('obtenerEstadoFirmaElectronica', {
        id_solicitud:idSolicitud,
        tipo_documento:'CERTIFICADO',
        id_documento_origen:solicitud.id_documento_origen,
        id_certificado:solicitud.id_certificado,
        id_atencion:solicitud.id_atencion,
        id_receta:''
      });

      const valor = texto(estado.estado_firma).toUpperCase();
      if(valor === 'FIRMADO') return estado;
      if(valor === 'CANCELADA') return estado;
      if(valor === 'ERROR') throw new Error(texto(estado.error) || 'El motor local informó un error al firmar el certificado.');
      if(valor === 'EXPIRADA') throw new Error(texto(estado.error) || 'La solicitud de firma expiró. Vuelva a intentarlo.');
      if(valor !== 'PENDIENTE' && valor !== 'TOMADA'){
        throw new Error('El servidor devolvió un estado de firma no reconocido.');
      }
      await esperar(INTERVALO_CONSULTA_MS);
    }
  }

  async function firmarCertificado(data){
    const solicitud = validarCertificado(data);
    const identidad = await identidadCertificado(solicitud);

    if(certificadosConfirmados.has(identidad.clave)){
      ultimoCertificadoFirmado = certificadosConfirmados.get(identidad.clave);
      return ultimoCertificadoFirmado;
    }

    if(certificadosEnCurso.has(identidad.clave)){
      const activa = certificadosEnCurso.get(identidad.clave);
      return activa && activa.promesa ? activa.promesa : activa;
    }

    const activa = {
      promesa:null,
      id_solicitud:'',
      solicitud:solicitud,
      cancelada:false
    };

    const operacion = (async function(){
      const creada = await post('firmarDocumento', solicitud);
      const inicial = texto(creada.estado_firma).toUpperCase();
      let resultado = creada;

      if(inicial !== 'FIRMADO'){
        if(inicial !== 'PENDIENTE' || !texto(creada.id_solicitud)){
          throw new Error('El servidor no creó correctamente la solicitud de firma del certificado.');
        }
        activa.id_solicitud = texto(creada.id_solicitud);
        resultado = await esperarFirmaCertificado(activa.id_solicitud, solicitud);
      }

      const final = texto(resultado.estado_firma).toUpperCase();
      if(final === 'CANCELADA'){
        activa.cancelada = true;
        return resultado;
      }
      if(final !== 'FIRMADO') throw new Error('El servidor no confirmó un estado de firma válido para el certificado.');

      ultimoCertificadoFirmado = resultado;
      certificadosConfirmados.set(identidad.clave, resultado);

      try{
        window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-completada', {
          detail:{
            tipo_documento:'CERTIFICADO',
            id_atencion:solicitud.id_atencion,
            id_documento_origen:solicitud.id_documento_origen,
            id_certificado:solicitud.id_certificado,
            id_receta:'',
            id_solicitud:texto(resultado.id_solicitud),
            estado_firma:'FIRMADO',
            nombre_archivo:texto(resultado.nombre_archivo || solicitud.nombre_archivo),
            sha256_origen:identidad.huella,
            sha256_pdf_firmado:texto(resultado.sha256_pdf_firmado),
            firmado_en:texto(resultado.firmado_en),
            pdf_disponible:true
          }
        }));
      }catch(_e){}

      return resultado;
    })();

    activa.promesa = operacion;
    certificadosEnCurso.set(identidad.clave, activa);

    try{
      return await operacion;
    }finally{
      certificadosEnCurso.delete(identidad.clave);
    }
  }

  async function cancelarFirmaCertificado(data){
    const solicitud = validarCertificado(data);
    const identidad = await identidadCertificado(solicitud);
    const activa = certificadosEnCurso.get(identidad.clave);

    if(!activa || !texto(activa.id_solicitud)){
      return {
        success:true,
        estado_firma:'SIN_PENDIENTE',
        tipo_documento:'CERTIFICADO',
        id_certificado:solicitud.id_certificado,
        id_documento_origen:solicitud.id_documento_origen,
        id_atencion:solicitud.id_atencion,
        id_receta:''
      };
    }

    const respuesta = await post('firmarDocumento', {
      operacion_frontend:'CANCELAR',
      tipo_documento:'CERTIFICADO',
      id_solicitud:texto(activa.id_solicitud),
      id_documento_origen:solicitud.id_documento_origen,
      id_certificado:solicitud.id_certificado,
      id_atencion:solicitud.id_atencion,
      id_receta:''
    });

    const estado = texto(respuesta.estado_firma).toUpperCase();
    if(estado !== 'CANCELADA'){
      throw new Error('El servidor no confirmó la cancelación de la firma del certificado.');
    }

    activa.cancelada = true;

    try{
      window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-cancelada', {
        detail:{
          tipo_documento:'CERTIFICADO',
          id_atencion:solicitud.id_atencion,
          id_documento_origen:solicitud.id_documento_origen,
          id_certificado:solicitud.id_certificado,
          id_receta:'',
          id_solicitud:texto(respuesta.id_solicitud || activa.id_solicitud),
          estado_firma:'CANCELADA'
        }
      }));
    }catch(_e){}

    return respuesta;
  }

  async function firmarDocumento(data){
    const tipo = texto(data && data.tipo_documento).toUpperCase();

    if(tipo === 'CERTIFICADO'){
      return firmarCertificado(data);
    }

    /* Todo documento ajeno a CERTIFICADO conserva exactamente el motor anterior. */
    return anterior.firmarDocumento(data);
  }

  function obtenerUltimoCertificadoFirmado(){
    return ultimoCertificadoFirmado;
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    firmarDocumento:firmarDocumento,
    firmarCertificado:firmarCertificado,
    cancelarFirmaCertificado:cancelarFirmaCertificado,
    obtenerUltimoCertificadoFirmado:obtenerUltimoCertificadoFirmado
  }));
})();


/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.3
   PUENTE PERSISTENTE ANTIRREGRESIVO - VER CERTIFICADO FIRMADO
   ------------------------------------------------------------
   - Adhesión append-only sobre el archivo estable actual.
   - NO modifica Firmar ni Cancelar CERTIFICADO.
   - NO modifica el flujo persistente de RECETA.
   - CERTIFICADO se localiza por:
       tipo_documento = CERTIFICADO
       id_documento_origen / id_certificado
       id_atencion exacta
   - Una vez localizado, reutiliza el lector persistente V2.8 por
     id_firma_documento; no crea un segundo contrato con Drive/backend.
============================================================ */
(function auroFirmaVerCertificadoPersistenteV33(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(
    !anterior ||
    typeof anterior.consultarDocumentosFirmados !== 'function' ||
    typeof anterior.obtenerPdfFirmadoPersistente !== 'function'
  ){
    console.error('AUROSANAX FIRMA 3.3: no se encontró el puente persistente estable anterior.');
    return;
  }

  const VERSION = '3.3-ver-certificado-firmado-persistente';

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function esCertificado(data){
    return texto(data && data.tipo_documento).toUpperCase() === 'CERTIFICADO';
  }

  function identidadCertificado(data){
    const d = Object.assign({}, data || {});
    const idCertificado = texto(d.id_certificado || d.id_documento_origen || d.id_documento_clinico);
    const idAtencion = texto(d.id_atencion);
    if(!idCertificado) throw new Error('No se encontró el identificador del certificado firmado.');
    if(!idAtencion) throw new Error('No se encontró la atención del certificado firmado.');
    return {id_certificado:idCertificado, id_atencion:idAtencion};
  }

  async function localizarCertificadoFirmado(data){
    const id = identidadCertificado(data);
    const r = await anterior.consultarDocumentosFirmados({
      tipo_documento:'CERTIFICADO',
      id_documento_origen:id.id_certificado,
      id_certificado:id.id_certificado,
      id_atencion:id.id_atencion,
      id_receta:''
    });

    const docs = Array.isArray(r && r.documentos) ? r.documentos : [];
    const doc = docs.find(function(x){
      const tipo = texto(x && x.tipo_documento).toUpperCase();
      const origen = texto(x && (x.id_documento_origen || x.id_certificado || x.id_documento_clinico));
      const atencion = texto(x && x.id_atencion);
      const estado = texto(x && (x.estado_firma || x.estado)).toUpperCase();
      return tipo === 'CERTIFICADO' &&
             origen === id.id_certificado &&
             atencion === id.id_atencion &&
             (!estado || estado === 'FIRMADO');
    }) || null;

    if(!doc) throw new Error('No se encontró el certificado firmado persistido para esta atención.');
    if(!texto(doc.id_firma_documento)){
      throw new Error('El registro del certificado firmado no contiene id_firma_documento.');
    }
    return doc;
  }

  async function obtenerPdfFirmadoPersistente(data){
    if(!esCertificado(data)){
      return anterior.obtenerPdfFirmadoPersistente(data);
    }
    const doc = await localizarCertificadoFirmado(data);
    return anterior.obtenerPdfFirmadoPersistente({
      id_firma_documento:texto(doc.id_firma_documento),
      tipo_documento:'CERTIFICADO'
    });
  }

  function base64ABlob(base64, mime){
    const limpio = texto(base64).replace(/^data:[^;]+;base64,/, '');
    const bin = atob(limpio);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], {type:mime || 'application/pdf'});
  }

  function base64Pdf(resultado){
    return texto(resultado && (resultado.pdf_firmado_base64 || resultado.archivo_base64));
  }

  async function abrirPdfFirmadoPersistente(data){
    if(!esCertificado(data)){
      return anterior.abrirPdfFirmadoPersistente(data);
    }

    /* Abrir dentro del gesto del usuario para conservar compatibilidad con popups. */
    const ventana = window.open('', '_blank');
    if(!ventana){
      throw new Error('El navegador bloqueó la nueva pestaña. Habilite ventanas emergentes para ver el PDF firmado.');
    }

    try{
      ventana.document.title = 'Cargando certificado firmado…';
      ventana.document.body.innerHTML =
        '<p style="font-family:Arial,sans-serif;padding:20px">Cargando certificado firmado…</p>';

      const r = await obtenerPdfFirmadoPersistente(data);
      const b64 = base64Pdf(r);
      if(!b64) throw new Error('El servidor no devolvió el PDF firmado del certificado.');

      const blob = base64ABlob(b64, 'application/pdf');
      const url = URL.createObjectURL(blob);
      ventana.location.replace(url);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60 * 1000);
      return r;
    }catch(error){
      try{ ventana.close(); }catch(_e){}
      throw error;
    }
  }

  async function descargarPdfFirmadoPersistente(data, nombrePreferido){
    if(!esCertificado(data)){
      return anterior.descargarPdfFirmadoPersistente(data, nombrePreferido);
    }

    const r = await obtenerPdfFirmadoPersistente(data);
    const b64 = base64Pdf(r);
    if(!b64) throw new Error('El servidor no devolvió el PDF firmado del certificado.');

    const blob = base64ABlob(b64, 'application/pdf');
    const url = URL.createObjectURL(blob);
    const nombre = texto(r.nombre_archivo || nombrePreferido || 'certificado_firmado.pdf');
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre.toLowerCase().endsWith('.pdf') ? nombre : nombre + '.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return r;
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    obtenerPdfFirmadoPersistente:obtenerPdfFirmadoPersistente,
    abrirPdfFirmadoPersistente:abrirPdfFirmadoPersistente,
    descargarPdfFirmadoPersistente:descargarPdfFirmadoPersistente
  }));
})();
/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.4
   PUENTE QUIRÚRGICO — CANCELAR FIRMA DE CERTIFICADO
   ------------------------------------------------------------
   ADHESIÓN APPEND-ONLY ANTIRREGRESIVA.
   - Conserva íntegro TODO el baseline V2.1 -> V3.3 anterior.
   - NO modifica RECETA, PLAN, PDF persistente, Drive ni backend.
   - Conserva el payload completo del CERTIFICADO mientras la
     operación está activa para que CANCELAR reutilice EXACTAMENTE
     la misma identidad documental, aunque certificado.js envíe
     al cancelar solamente IDs clínicos.
   - Mantiene cancelarFirmaCertificado(data) como contrato oficial.
   - Añade aliases de compatibilidad SOLO para CERTIFICADO:
       cancelarFirmaElectronica(data)
       cancelarFirma(data)
       cancelarDocumento(data)
     sin reemplazar contratos previos para otros documentos.
   - No declara CANCELADA sin confirmación positiva del backend.
============================================================ */
(function auroFirmaCancelarCertificadoV34(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(
    !anterior ||
    typeof anterior.firmarDocumento !== 'function' ||
    typeof anterior.cancelarFirmaCertificado !== 'function'
  ){
    console.error('AUROSANAX FIRMA 3.4: no se encontró el contrato estable de certificado V3.2/V3.3.');
    return;
  }

  const VERSION = '3.4-cancelar-certificado-puente-quirurgico';
  const certificadosActivos = new Map();

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function esCertificado(data){
    const d = data || {};
    const tipo = texto(d.tipo_documento).toUpperCase();
    return tipo === 'CERTIFICADO' || !!texto(d.id_certificado || d.id_documento_origen);
  }

  function normalizarCertificado(data){
    const d = Object.assign({}, data || {});
    d.tipo_documento = 'CERTIFICADO';
    d.id_atencion = texto(d.id_atencion);
    d.id_certificado = texto(d.id_certificado || d.id_documento_origen || d.id_documento_clinico);
    d.id_documento_origen = d.id_certificado;
    d.id_receta = '';
    if(Object.prototype.hasOwnProperty.call(d, 'html_documento')){
      d.html_documento = texto(d.html_documento);
    }
    return d;
  }

  function claveCertificado(data){
    const d = normalizarCertificado(data);
    if(!d.id_atencion || !d.id_certificado) return '';
    return d.id_atencion + '|' + d.id_certificado;
  }

  function combinarConActivo(data){
    const recibido = normalizarCertificado(data);
    const clave = claveCertificado(recibido);
    const activo = clave ? certificadosActivos.get(clave) : null;

    /*
      El payload activo contiene html_documento y la identidad exacta usada
      al iniciar la firma. Los valores recibidos al cancelar tienen prioridad
      para IDs explícitos, pero nunca se pierde el HTML activo requerido por
      el contrato V3.2 para localizar la solicitud exacta.
    */
    return normalizarCertificado(Object.assign({}, activo || {}, recibido, {
      html_documento:texto(recibido.html_documento || (activo && activo.html_documento))
    }));
  }

  async function firmarDocumento(data){
    if(!esCertificado(data)){
      return anterior.firmarDocumento(data);
    }

    const solicitud = normalizarCertificado(data);
    const clave = claveCertificado(solicitud);

    if(clave){
      certificadosActivos.set(clave, Object.assign({}, solicitud));
    }

    try{
      return await anterior.firmarDocumento(solicitud);
    }finally{
      /*
        El motor V3.2 es la autoridad de estado y conserva internamente la
        solicitud durante PENDIENTE/TOMADA. Este mapa es solo un puente de
        parámetros para la llamada de cancelación y no sustituye al backend.
      */
      if(clave) certificadosActivos.delete(clave);
    }
  }

  async function cancelarFirmaCertificado(data){
    const solicitud = combinarConActivo(data);

    if(!solicitud.id_atencion){
      throw new Error('No existe una atención clínica válida para cancelar la firma del certificado.');
    }
    if(!solicitud.id_certificado){
      throw new Error('No se encontró el certificado cuya firma se desea cancelar.');
    }
    if(!solicitud.html_documento){
      throw new Error('No se pudo recuperar la solicitud activa del certificado. Vuelva a iniciar la firma y cancele desde la misma operación.');
    }

    const respuesta = await anterior.cancelarFirmaCertificado(solicitud);
    const estado = texto(respuesta && respuesta.estado_firma).toUpperCase();

    if(estado !== 'CANCELADA' && estado !== 'SIN_PENDIENTE'){
      throw new Error('El servidor no confirmó la cancelación de la firma del certificado.');
    }

    if(estado === 'CANCELADA'){
      const clave = claveCertificado(solicitud);
      if(clave) certificadosActivos.delete(clave);
    }

    return respuesta;
  }

  function delegarCancelacionPrevia(nombre, data){
    const fn = anterior && anterior[nombre];
    if(typeof fn === 'function') return fn.call(anterior, data);
    throw new Error('La cancelación solicitada no está disponible para este tipo de documento.');
  }

  async function cancelarFirmaElectronica(data){
    if(esCertificado(data)) return cancelarFirmaCertificado(data);
    return delegarCancelacionPrevia('cancelarFirmaElectronica', data);
  }

  async function cancelarFirma(data){
    if(esCertificado(data)) return cancelarFirmaCertificado(data);
    return delegarCancelacionPrevia('cancelarFirma', data);
  }

  async function cancelarDocumento(data){
    if(esCertificado(data)) return cancelarFirmaCertificado(data);
    return delegarCancelacionPrevia('cancelarDocumento', data);
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    firmarDocumento:firmarDocumento,
    cancelarFirmaCertificado:cancelarFirmaCertificado,
    cancelarFirmaElectronica:cancelarFirmaElectronica,
    cancelarFirma:cancelarFirma,
    cancelarDocumento:cancelarDocumento
  }));

  try{
    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-certificado-cancelacion-lista', {
      detail:{version:VERSION}
    }));
  }catch(_e){}
})();
/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.5
   ENRUTAMIENTO LOCAL MULTIDISPOSITIVO
   ------------------------------------------------------------
   ADHESIÓN APPEND-ONLY ANTIRREGRESIVA.
   - Conserva íntegro TODO el baseline V2.1 -> V3.4 anterior.
   - Antes de CREAR una firma consulta el motor de ESTA computadora.
   - Obtiene /health -> id_equipo y lo envía como id_equipo_destino.
   - Falla de forma segura si no existe motor local: nunca crea una
     solicitud sin destino que pueda ser tomada por otra computadora.
   - No modifica RECETA/CERTIFICADO/RECOMENDACION, PDF, Drive,
     cancelación, persistencia ni backend.
============================================================ */
(function auroFirmaEnrutamientoLocalV35(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.firmarDocumento !== 'function'){
    console.error('AUROSANAX FIRMA 3.5: no se encontró el contrato estable V3.4.');
    return;
  }

  const VERSION = '3.8-ruta-rapida-id-pc-antirregresiva';
  const HEALTH_URL = 'http://127.0.0.1:8080/health';

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  /*
    V3.8 RUTA RÁPIDA ANTIRREGRESIVA:
    conserva el ID independiente por computadora, pero evita que el clic
    de Firmar tenga que esperar siempre un /health nuevo.
    El ID se precarga y se reutiliza brevemente; si no existe caché válida,
    se valida localmente antes de delegar al flujo estable.
  */
  let idEquipoCache_ = '';
  let idEquipoCacheEn_ = 0;
  let promesaEquipo_ = null;
  const TTL_EQUIPO_MS_ = 60 * 1000; // V3.9: 1 min (antes 5). /health es local; evita firmar con el motor ya cerrado.

  async function consultarEquipoLocal_(){
    const controlador = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const temporizador = controlador ? setTimeout(() => controlador.abort(), 1500) : null;
    try{
      const respuesta = await fetch(HEALTH_URL, {
        method:'GET',
        cache:'no-store',
        signal:controlador ? controlador.signal : undefined
      });
      if(!respuesta.ok){
        throw new Error('El motor local respondió HTTP ' + respuesta.status + '.');
      }
      const salud = await respuesta.json();
      const idEquipo = texto(salud && salud.id_equipo);
      if(!salud || salud.success !== true || !idEquipo){
        throw new Error('El motor local no devolvió una identidad de equipo válida.');
      }
      idEquipoCache_ = idEquipo;
      idEquipoCacheEn_ = Date.now();
      return idEquipo;
    }catch(error){
      throw new Error(
        'No se pudo identificar esta computadora para la firma electrónica. ' +
        'Verifique que el motor AUROSANAX esté iniciado en esta misma PC. ' +
        (error && error.name === 'AbortError'
          ? 'El diagnóstico local no respondió a tiempo.'
          : texto(error && error.message))
      );
    }finally{
      if(temporizador) clearTimeout(temporizador);
    }
  }

  async function obtenerEquipoLocal_(){
    if(idEquipoCache_ && (Date.now() - idEquipoCacheEn_) < TTL_EQUIPO_MS_){
      return idEquipoCache_;
    }
    if(promesaEquipo_) return promesaEquipo_;
    promesaEquipo_ = consultarEquipoLocal_();
    try{
      return await promesaEquipo_;
    }finally{
      promesaEquipo_ = null;
    }
  }

  function precargarEquipoLocal_(){
    obtenerEquipoLocal_().catch(function(){});
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', precargarEquipoLocal_, {once:true});
  }else{
    setTimeout(precargarEquipoLocal_, 0);
  }

  async function firmarDocumento(data){
    const solicitud = Object.assign({}, data || {});

    /*
      Se fija SIEMPRE el destino al equipo local inmediatamente antes
      de delegar al contrato estable. Así todos los tipos documentales
      soportados por el baseline heredan el mismo aislamiento por PC.
    */
    const idEquipo = await obtenerEquipoLocal_();
    solicitud.id_equipo_destino = idEquipo;
    solicitud.id_equipo_origen = idEquipo;

    return anterior.firmarDocumento(solicitud);
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    firmarDocumento:firmarDocumento,
    obtenerEquipoLocal:obtenerEquipoLocal_
  }));

  try{
    window.dispatchEvent(new CustomEvent('aurosanax:firma-electronica-multidispositivo-lista', {
      detail:{version:VERSION}
    }));
  }catch(_e){}
})();

/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.6
   CONFIRMACIÓN ANTIRREGRESIVA DE RECETA FIRMADA PERSISTENTE
   ------------------------------------------------------------
   ADHESIÓN APPEND-ONLY.
   OBJETIVO ÚNICO:
   - Evitar el falso negativo:
     "La firma fue procesada, pero el servidor no devolvió el PDF firmado."
     cuando la RECETA ya quedó FIRMADA y su PDF persistente está disponible.
   BLINDAJE:
   - NO altera motor local, Adobe, SCRIB, Drive ni base de datos.
   - NO modifica las versiones históricas anteriores.
   - NO oculta errores distintos.
   - NO convierte PENDIENTE/CANCELADA/ERROR en FIRMADO.
   - Solo recupera el PDF persistente de la MISMA id_atencion + id_receta.
   - Si el PDF persistente tampoco aparece, conserva el error original.
============================================================ */
(function auroFirmaConfirmacionPersistenteV36(){
  'use strict';

  const anterior = window.auroFirmaElectronica;
  if(
    !anterior ||
    typeof anterior.firmarDocumento !== 'function' ||
    typeof anterior.obtenerPdfFirmadoPersistente !== 'function'
  ){
    console.error('AUROSANAX FIRMA 3.6: no se encontró el contrato estable anterior.');
    return;
  }

  const VERSION = '3.6-confirmacion-receta-pdf-persistente';
  const ERROR_BASE64 =
    'La firma fue procesada, pero el servidor no devolvió el PDF firmado.';

  function texto(v){
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function esReceta(data){
    return texto(data && data.tipo_documento).toUpperCase() === 'RECETA';
  }

  function tieneIdentidadReceta(data){
    return !!(texto(data && data.id_atencion) && texto(data && data.id_receta));
  }

  function base64Firmado(r){
    return texto(r && (r.pdf_firmado_base64 || r.archivo_base64));
  }

  function esperar(ms){
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
  }

  async function recuperarPdfPersistenteReceta_(solicitud){
    /*
      Ventana corta de conciliación:
      el índice persistente puede quedar disponible unos instantes después
      de que el flujo inmediato ya informó FIRMADO.
    */
    let ultimoError = null;

    for(let intento = 0; intento < 5; intento++){
      if(intento > 0) await esperar(400);

      try{
        const persistente = await anterior.obtenerPdfFirmadoPersistente({
          tipo_documento:'RECETA',
          id_atencion:texto(solicitud.id_atencion),
          id_receta:texto(solicitud.id_receta)
        });

        if(base64Firmado(persistente)){
          return persistente;
        }
      }catch(error){
        ultimoError = error;
      }
    }

    if(ultimoError) throw ultimoError;
    throw new Error(ERROR_BASE64);
  }

  async function firmarDocumento(data){
    const solicitud = Object.assign({}, data || {});

    try{
      return await anterior.firmarDocumento(solicitud);
    }catch(error){
      const mensaje = texto(error && error.message);

      /*
        Intervención quirúrgica:
        SOLO intercepta el falso negativo exacto, SOLO para RECETA y
        SOLO cuando existe identidad clínica suficiente para consultar
        exactamente el mismo documento persistente.
      */
      if(
        mensaje !== ERROR_BASE64 ||
        !esReceta(solicitud) ||
        !tieneIdentidadReceta(solicitud)
      ){
        throw error;
      }

      let persistente;
      try{
        persistente = await recuperarPdfPersistenteReceta_(solicitud);
      }catch(_errorPersistente){
        /* Si no se logra demostrar persistencia, se conserva el error original. */
        throw error;
      }

      const resultado = Object.assign({}, persistente, {
        estado_firma:'FIRMADO',
        id_atencion:texto(persistente.id_atencion || solicitud.id_atencion),
        id_receta:texto(persistente.id_receta || solicitud.id_receta),
        tipo_documento:'RECETA'
      });

      try{
        window.dispatchEvent(new CustomEvent(
          'aurosanax:firma-electronica-completada',
          {
            detail:{
              tipo_documento:'RECETA',
              id_atencion:resultado.id_atencion,
              id_receta:resultado.id_receta,
              id_solicitud:texto(resultado.id_solicitud),
              estado_firma:'FIRMADO',
              nombre_archivo:texto(resultado.nombre_archivo),
              sha256_pdf_firmado:texto(
                resultado.sha256_pdf_firmado || resultado.sha256_firmado
              ),
              firmado_en:texto(resultado.firmado_en),
              pdf_disponible:true,
              origen_confirmacion:'PDF_PERSISTENTE'
            }
          }
        ));
      }catch(_e){}

      const notificar = error.notificarFirmaRecetaPersistente;
      const idRecuperado = texto(persistente.id_solicitud);
      const archivoRecuperado = texto(persistente.drive_file_id);
      if(typeof notificar === 'function' && (idRecuperado || archivoRecuperado)){
        setTimeout(() => notificar(idRecuperado, archivoRecuperado), 0);
      }

      return resultado;
    }
  }

  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:VERSION,
    firmarDocumento:firmarDocumento
  }));

  try{
    window.dispatchEvent(new CustomEvent(
      'aurosanax:firma-electronica-confirmacion-persistente-lista',
      {detail:{version:VERSION}}
    ));
  }catch(_e){}
})();

/* ============================================================
   AUROSANAX FIRMA ELECTRONICA 3.7
   COMPATIBILIDAD DE CONSULTA PERSISTENTE DE RECETAS
   - No altera el proceso de firma ni registra nuevas firmas.
   - Normaliza respuestas {documentos}, {documento} y {data}.
   - Si la consulta exacta no devuelve documentos, intenta buscar
     por atencion y verifica estrictamente la identidad de receta.
   - Nunca convierte REVISION, PENDIENTE o ERROR en FIRMADO.
============================================================ */
(function auroFirmaConsultaRecetasV37(){
  'use strict';
  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.consultarDocumentosFirmados !== 'function'){
    console.error('AUROSANAX FIRMA 3.7: API persistente no disponible.');
    return;
  }
  const texto = v => String(v == null ? '' : v).trim();
  function lista(r){
    const candidatos = [r, r && r.data, r && r.resultado];
    const vistos = new Set();
    const out = [];
    for(const c of candidatos){
      if(!c || typeof c !== 'object') continue;
      const grupos = [c.documentos, c.documento, c.registros];
      for(const grupo of grupos){
        for(const doc of Array.isArray(grupo) ? grupo : (grupo && typeof grupo === 'object' ? [grupo] : [])){
          if(!doc || typeof doc !== 'object') continue;
          const clave = texto(doc.id_firma_documento) || JSON.stringify(doc);
          if(vistos.has(clave)) continue;
          vistos.add(clave);
          out.push(doc);
        }
      }
    }
    return out;
  }
  function esMismaReceta(doc, atencion, receta){
    const tipo = texto(doc.tipo_documento || 'RECETA').toUpperCase();
    const a = texto(doc.id_atencion);
    const r = texto(doc.id_receta || doc.id_documento_clinico || doc.id_documento_origen);
    // En búsqueda ampliada ambos identificadores son obligatorios.
    return tipo === 'RECETA' && a === atencion && r === receta;
  }
  async function consultarDocumentosFirmados(data){
    const d = Object.assign({}, data || {});
    if(texto(d.tipo_documento).toUpperCase() !== 'RECETA' || !texto(d.id_atencion) || !texto(d.id_receta)){
      return anterior.consultarDocumentosFirmados(d);
    }
    const atencion = texto(d.id_atencion), receta = texto(d.id_receta);
    const respuesta = await anterior.consultarDocumentosFirmados(d);
    const exactos = lista(respuesta).filter(x => {
      const a = texto(x.id_atencion), r = texto(x.id_receta || x.id_documento_clinico || x.id_documento_origen);
      return (!a || a === atencion) && (!r || r === receta) && texto(x.tipo_documento || 'RECETA').toUpperCase() === 'RECETA';
    });
    if(exactos.length){
      return Object.assign({}, respuesta, {documentos:exactos, documento:exactos[0], total:exactos.length});
    }
    // Compatibilidad con índices antiguos que no filtran por id_receta.
    // El resultado ampliado se admite SOLO si acredita ambas identidades.
    try{
      const ampliada = await anterior.consultarDocumentosFirmados({tipo_documento:'RECETA', id_atencion:atencion});
      const seguros = lista(ampliada).filter(x => esMismaReceta(x, atencion, receta));
      if(seguros.length){
        return Object.assign({}, respuesta, {documentos:seguros, documento:seguros[0], total:seguros.length});
      }
    }catch(error){
      console.warn('AUROSANAX FIRMA 3.7: búsqueda ampliada no disponible', error && error.message);
    }
    return Object.assign({}, respuesta, {documentos:[], documento:null, total:0});
  }
  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:'3.7-consulta-receta-persistente',
    consultarDocumentosFirmados:consultarDocumentosFirmados
  }));
})();


/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 3.8
   COMPATIBILIDAD SHA-256 DE RECETAS — SOLO LECTURA
   - Preserva firma, cancelación y PDFs persistentes.
   - Acepta hash de HTML original o HTML trim(), exclusivamente
     para consultar la identidad de una versión ya firmada.
   - Exige FIRMADO y ambos identificadores cuando consten.
   - No inventa firmas, no escribe en Apps Script ni en Sheets.
   - El módulo Recetas que calcule por su cuenta la huella debe
     usar esta API para aprovechar la compatibilidad.
============================================================ */
(function auroFirmaCompatibilidadShaV38(){
  'use strict';
  const anterior = window.auroFirmaElectronica;
  if(!anterior || typeof anterior.consultarDocumentosFirmados !== 'function') return;
  const texto = v => String(v == null ? '' : v).trim();
  async function sha256(valor){
    const bytes = new TextEncoder().encode(String(valor == null ? '' : valor));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  }
  async function obtenerEstadoVersionDocumento(data){
    const d = Object.assign({}, data || {});
    const atencion = texto(d.id_atencion);
    const receta = texto(d.id_receta || d.id_documento_clinico);
    const html = String(d.html_documento == null ? '' : d.html_documento);
    if(!atencion || !receta || !html.trim()){
      return {success:false, estado:'NO_DISPONIBLE', total_firmas:0, documento:null};
    }
    const [original, normalizado] = await Promise.all([sha256(html), sha256(html.trim())]);
    const respuesta = await anterior.consultarDocumentosFirmados({
      tipo_documento:'RECETA', id_atencion:atencion, id_receta:receta
    });
    const docs = Array.isArray(respuesta && respuesta.documentos) ? respuesta.documentos : [];
    const validos = docs.filter(doc => {
      if(!doc || typeof doc !== 'object') return false;
      const tipo = texto(doc.tipo_documento || 'RECETA').toUpperCase();
      const idA = texto(doc.id_atencion);
      const idR = texto(doc.id_receta || doc.id_documento_clinico || doc.id_documento_origen);
      return tipo === 'RECETA' && (!idA || idA === atencion) &&
        (!idR || idR === receta) && texto(doc.estado_firma).toUpperCase() === 'FIRMADO';
    });
    const exacto = validos.find(doc => {
      const hash = texto(doc.sha256_origen).toLowerCase();
      return hash && (hash === original || hash === normalizado);
    }) || null;
    return {
      success:true,
      estado:exacto ? 'FIRMADA' : (validos.length ? 'NUEVA_VERSION' : 'SIN_FIRMA'),
      total_firmas:validos.length,
      documento:exacto,
      documentos_historicos:validos,
      coincidencia_sha:exacto ? (texto(exacto.sha256_origen).toLowerCase() === original ? 'ORIGINAL' : 'TRIM') : ''
    };
  }
  window.auroFirmaElectronica = Object.freeze(Object.assign({}, anterior, {
    version:'3.8-compatibilidad-sha-recetas',
    obtenerEstadoVersionDocumento:obtenerEstadoVersionDocumento
  }));
})();


/* ============================================================
   AUROSANAX FIRMA ELECTRÓNICA 4.0 — MOTOR NUEVO «AUROSANAX Firma»
   (01/12/2026) ADHESIÓN APPEND-ONLY. No modifica los bloques 2.1 → 3.8.
   ------------------------------------------------------------
   - Solo actúa si se cumplen las DOS cosas:
       1) el motor nuevo responde en ESTA computadora (127.0.0.1:48762), y
       2) el interruptor del servidor (SCRIB 85) está en «NUEVO».
     Si no, todo sigue exactamente igual que antes (motor actual, 8080).
   - Engancha en un solo lugar (fetch), como IASYN 3.1: Receta, Certificado,
     Orden médica y Recomendación usan el motor nuevo sin cambiar su lógica.
   - Vínculo de un solo uso con el motor de ESTA computadora (V3): la firma
     nunca se abre en otra PC. Se prepara al acercarse a «Firmar» (rápido).
   - Aviso al motor para que tome la firma al instante (sin esperar su ciclo).
   - Tarjeta de avance elegante (Enviando → Automática o Manual → Firmado).
   - No toca: HTML del documento, QR, PDF de pantalla, paginación, Ver firmado.
============================================================ */
(function auroFirmaMotorNuevoV40(){
  'use strict';
  if(window.auroFirmaMotorNuevo) return;
  if(typeof window.fetch !== 'function') return;

  const VERSION = '4.0.0-motor-nuevo-48762';
  const LOCAL = 'http://127.0.0.1:48762';
  const MARCA = 'AUROSANAX_NUEVO';
  const HEALTH_VIEJO = 'http://127.0.0.1:8080/health';
  const VIGENCIA_MODO_MS = 60000;
  const VIGENCIA_PREVINCULO_MS = 40000;
  const fetchOriginal = window.fetch;

  function texto(v){ return String(v === null || v === undefined ? '' : v).trim(); }
  function apiUrl(){
    try{ if(typeof API_URL !== 'undefined' && API_URL) return texto(API_URL); }catch(_e){}
    if(window.API_URL) return texto(window.API_URL);
    const input = document.getElementById('appsScriptUrl');
    return input ? texto(input.value) : '';
  }
  function tokenSesion(){
    try{ return texto(sessionStorage.getItem('aurosanax_seguridad_token')); }catch(_e){ return ''; }
  }
  function conTiempo(ms){
    const c = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = c ? setTimeout(function(){ c.abort(); }, ms) : null;
    return { signal:c ? c.signal : undefined, fin:function(){ if(t) clearTimeout(t); } };
  }
  async function erp(accion, data){
    const url = apiUrl(), token = tokenSesion();
    if(!url || !token) throw new Error('No hay conexión o sesión activa para firmar.');
    const r = await fetchOriginal.call(window, url, {
      method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, cache:'no-store',
      body:JSON.stringify({accion:accion, data:Object.assign({}, data || {}, {token:token, motor_firma:MARCA})})
    });
    if(!r.ok) throw new Error('El servidor respondió HTTP ' + r.status + '.');
    return r.json();
  }

  /* ---------- ¿Usar el motor nuevo en esta computadora? ---------- */
  const modo = { local:null, localEn:0, servidor:'', servidorEn:0, promesa:null };
  async function motorLocalResponde(){
    const t = conTiempo(1200);
    try{
      const r = await fetchOriginal.call(window, LOCAL + '/iasyn/v3/despertar', {method:'POST', mode:'cors', cache:'no-store', signal:t.signal});
      return !!(r && r.ok);
    }catch(_e){ return false; }finally{ t.fin(); }
  }
  async function revisarModo(){
    const local = await motorLocalResponde();
    modo.local = local; modo.localEn = Date.now();
    /* Sin motor nuevo en esta PC no se pregunta nada al servidor: cero costo. */
    if(!local){ return false; }
    try{
      const j = await erp('obtenerEstadoFirmaElectronica', {});
      modo.servidor = texto(j && j.motor_firma).toUpperCase() === 'NUEVO' ? 'NUEVO' : 'AURO';
    }catch(_e){
      if(!modo.servidor) modo.servidor = 'AURO';
    }
    modo.servidorEn = Date.now();
    return enUsoAhora();
  }
  function enUsoAhora(){ return modo.local === true && modo.servidor === 'NUEVO'; }
  function vigente(){ return modo.local !== null && Date.now() - modo.localEn < VIGENCIA_MODO_MS && (!modo.local || Date.now() - modo.servidorEn < VIGENCIA_MODO_MS); }
  function actualizar(){
    if(modo.promesa) return modo.promesa;
    modo.promesa = revisarModo().catch(function(){ return false; }).finally(function(){ modo.promesa = null; });
    return modo.promesa;
  }
  async function usarNuevo(){
    if(!tokenSesion() || !apiUrl()) return false;
    if(modo.local === null) return actualizar();       /* primera vez: esperar */
    if(!vigente()) actualizar();                        /* después: al instante y se renueva en segundo plano */
    return enUsoAhora();
  }
  function marcarMotorActual(){ modo.servidor = 'AURO'; modo.servidorEn = Date.now(); previnculo = null; }

  /* ---------- vínculo de un solo uso con el motor de ESTA computadora ---------- */
  let previnculo = null, previnculoPromesa = null;
  async function vincularUnaVez(){
    const reto = await erp('obtenerEstadoFirmaElectronica', {operacion_frontend:'INICIAR_VINCULO_LOCAL_V3'});
    if(reto && reto.codigo === 'AURO_S85_MOTOR_CAMBIADO'){ marcarMotorActual(); throw Object.assign(new Error(reto.message), {motorCambiado:true}); }
    const nonce = texto(reto && reto.nonce_vinculo_local_v3);
    if(!reto || reto.success !== true || !/^[a-f0-9]{64}$/i.test(nonce)){
      throw new Error(texto(reto && reto.message) || 'El servidor no inició la firma en esta computadora.');
    }
    const t = conTiempo(13000);
    let r;
    try{
      r = await fetchOriginal.call(window, LOCAL + '/iasyn/v3/vincular', {
        method:'POST', mode:'cors', cache:'no-store', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({nonce:nonce}), signal:t.signal
      });
    }catch(_e){
      throw Object.assign(new Error('No se pudo comunicar con el motor de firma de ESTA computadora.'), {transitorio:true});
    }finally{ t.fin(); }
    if(!r.ok){
      if(r.status === 403) throw new Error('El motor de firma rechazó esta página. En el Configurador ponga «Dominio del ERP» = ' + location.origin + '.');
      throw Object.assign(new Error('El motor de esta computadora no confirmó la firma (HTTP ' + r.status + ').'), {transitorio:r.status === 409 || r.status >= 500});
    }
    const ok = await r.json().catch(function(){ return null; });
    if(!ok || ok.success !== true || !ok.vinculado_local_v3 || !texto(ok.id_equipo)){
      throw new Error('La identificación del motor local fue rechazada. No se enviará la firma a otra computadora.');
    }
    return {nonce:nonce, id_equipo:texto(ok.id_equipo), token:tokenSesion(), en:Date.now()};
  }
  async function vincular(){
    for(let intento = 1; intento <= 2; intento++){
      try{ return await vincularUnaVez(); }
      catch(error){
        if(!error || error.transitorio !== true || intento === 2) throw error;
        await new Promise(function(r){ setTimeout(r, 300); });
      }
    }
    throw new Error('No se confirmó el motor local.');
  }
  function previnculoVigente(margen){
    return !!(previnculo && previnculo.token === tokenSesion() && Date.now() - previnculo.en < VIGENCIA_PREVINCULO_MS - (margen || 0));
  }
  function precalentar(){
    if(previnculoPromesa) return previnculoPromesa;
    if(previnculoVigente(10000)) return Promise.resolve(previnculo);
    previnculoPromesa = vincular().then(function(v){ previnculo = v; return v; })
      .catch(function(){ return null; }).finally(function(){ previnculoPromesa = null; });
    return previnculoPromesa;
  }
  async function obtenerVinculo(){
    if(previnculoPromesa){ try{ await previnculoPromesa; }catch(_e){} }
    const listo = previnculoVigente(0) ? previnculo : null;
    previnculo = null; /* un solo uso */
    return listo || vincular();
  }
  let ultimoDespertar = 0;
  function despertar(){
    const ahora = Date.now();
    if(ahora - ultimoDespertar < 400) return;
    ultimoDespertar = ahora;
    const t = conTiempo(1500);
    fetchOriginal.call(window, LOCAL + '/iasyn/v3/despertar', {method:'POST', mode:'cors', cache:'no-store', signal:t.signal})
      .catch(function(){}).finally(t.fin);
  }

  /* ---------- tarjeta de avance (solo con el motor nuevo) ---------- */
  const NOMBRES = {RECETA:'Receta', CERTIFICADO:'Certificado', RECOMENDACION:'Recomendación', ORDEN_MEDICA:'Orden médica'};
  const PASOS = [
    {clave:'ENVIO', texto:'Enviando a la firma de esta computadora'},
    {clave:'PENDIENTE', texto:'El motor de firma recibió el documento'},
    {clave:'TOMADA', texto:'Elija «Automática» o «Manual» en la ventana de firma'},
    {clave:'FIRMADO', texto:'Firmado y archivado'}
  ];
  const activas = {};
  let tarjeta = null, ocultarEn = null;
  function estilos(){
    if(document.getElementById('auroFirmaNuevoEstilos')) return;
    const s = document.createElement('style');
    s.id = 'auroFirmaNuevoEstilos';
    s.textContent =
      '#auroFirmaNuevoAvance{position:fixed;right:18px;bottom:18px;z-index:2147483000;width:min(340px,calc(100vw - 36px));' +
      'background:#fff;color:#1f2937;border-radius:14px;box-shadow:0 12px 32px rgba(15,23,42,.18),0 2px 6px rgba(15,23,42,.08);' +
      'border:1px solid rgba(15,23,42,.08);font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden;' +
      'transform:translateY(12px);opacity:0;transition:opacity .2s ease,transform .2s ease}' +
      '#auroFirmaNuevoAvance.visible{transform:none;opacity:1}' +
      '#auroFirmaNuevoAvance .afn-cab{display:flex;align-items:center;gap:8px;padding:12px 14px 8px;font-weight:600}' +
      '#auroFirmaNuevoAvance .afn-cab i{color:#0f766e;font-size:18px}' +
      '#auroFirmaNuevoAvance .afn-doc{margin-left:auto;font-weight:500;color:#64748b;font-size:12px}' +
      '#auroFirmaNuevoAvance ol{list-style:none;margin:0;padding:2px 14px 12px}' +
      '#auroFirmaNuevoAvance li{display:flex;gap:8px;align-items:flex-start;padding:4px 0;color:#94a3b8}' +
      '#auroFirmaNuevoAvance li .afn-p{flex:0 0 18px;height:18px;border-radius:50%;border:2px solid currentColor;margin-top:1px}' +
      '#auroFirmaNuevoAvance li.hecho{color:#0f766e}' +
      '#auroFirmaNuevoAvance li.hecho .afn-p{background:#0f766e;border-color:#0f766e;box-shadow:inset 0 0 0 3px #fff}' +
      '#auroFirmaNuevoAvance li.actual{color:#1f2937;font-weight:600}' +
      '#auroFirmaNuevoAvance li.actual .afn-p{border-color:#0f766e;border-right-color:transparent;animation:afnGiro .8s linear infinite}' +
      '#auroFirmaNuevoAvance .afn-barra{height:3px;background:#e2e8f0}#auroFirmaNuevoAvance .afn-barra span{display:block;height:100%;background:#0f766e;transition:width .35s ease}' +
      '#auroFirmaNuevoAvance.error .afn-cab i{color:#b91c1c}#auroFirmaNuevoAvance .afn-msg{padding:0 14px 12px;color:#b91c1c;font-size:13px}' +
      '@keyframes afnGiro{to{transform:rotate(360deg)}}' +
      '@media (prefers-reduced-motion:reduce){#auroFirmaNuevoAvance,#auroFirmaNuevoAvance li .afn-p{transition:none;animation:none}}';
    document.head.appendChild(s);
  }
  function pintar(estado, tipo, mensaje){
    try{
      if(!document.body) return;
      estilos();
      if(!tarjeta){
        tarjeta = document.createElement('div');
        tarjeta.id = 'auroFirmaNuevoAvance';
        tarjeta.setAttribute('role', 'status');
        tarjeta.setAttribute('aria-live', 'polite');
        document.body.appendChild(tarjeta);
      }
      if(ocultarEn){ clearTimeout(ocultarEn); ocultarEn = null; }
      const final = ['FIRMADO','CANCELADA','ERROR','EXPIRADA'].indexOf(estado) !== -1;
      const indice = estado === 'FIRMADO' ? PASOS.length : Math.max(0, PASOS.findIndex(function(p){ return p.clave === estado; }));
      const error = final && estado !== 'FIRMADO';
      tarjeta.className = 'visible' + (error ? ' error' : '');
      const titulo = estado === 'FIRMADO' ? 'Documento firmado' : estado === 'CANCELADA' ? 'Firma cancelada' :
        error ? 'No se completó la firma' : 'Firmando documento';
      const icono = estado === 'FIRMADO' ? 'bi-patch-check-fill' : error || estado === 'CANCELADA' ? 'bi-x-circle-fill' : 'bi-shield-lock-fill';
      const porcentaje = estado === 'FIRMADO' ? 100 : Math.round(((indice + 0.5) / PASOS.length) * 100);
      tarjeta.innerHTML =
        '<div class="afn-cab"><i class="bi ' + icono + '"></i><span>' + titulo + '</span><span class="afn-doc"></span></div>' +
        (error || estado === 'CANCELADA' ? '<div class="afn-msg"></div>' :
        '<ol>' + PASOS.map(function(p, i){
          const clase = i < indice || estado === 'FIRMADO' ? 'hecho' : (i === indice ? 'actual' : '');
          return '<li class="' + clase + '"><span class="afn-p"></span><span></span></li>';
        }).join('') + '</ol>') +
        '<div class="afn-barra"><span style="width:' + porcentaje + '%"></span></div>';
      tarjeta.querySelector('.afn-doc').textContent = NOMBRES[tipo] || '';
      const items = tarjeta.querySelectorAll('li > span:last-child');
      PASOS.forEach(function(p, i){ if(items[i]) items[i].textContent = p.texto; });
      const msg = tarjeta.querySelector('.afn-msg');
      if(msg) msg.textContent = estado === 'CANCELADA' ? 'La solicitud se canceló. El documento no cambió.' : (mensaje || 'Vuelva a pulsar Firmar.');
      if(final) ocultarEn = setTimeout(function(){ if(tarjeta) tarjeta.className = ''; }, estado === 'FIRMADO' ? 2600 : 6000);
    }catch(_e){}
  }

  /* ---------- enganche único: fetch ---------- */
  function cuerpoErp(input, init){
    if(!init || typeof init.body !== 'string') return null;
    if(texto(init.method || 'GET').toUpperCase() !== 'POST') return null;
    const url = typeof input === 'string' ? input : (input && (input.url || input.href)) || '';
    if(url !== apiUrl() && !/^https:\/\/script\.google\.com\/macros\/s\//.test(url)) return null;
    if(init.body.indexOf('firmarDocumento') === -1 && init.body.indexOf('obtenerEstadoFirmaElectronica') === -1) return null;
    let p;
    try{ p = JSON.parse(init.body); }catch(_e){ return null; }
    if(!p || !p.data || typeof p.data !== 'object') return null;
    if(p.accion !== 'firmarDocumento' && p.accion !== 'obtenerEstadoFirmaElectronica') return null;
    if(texto(p.data.operacion_agente)) return null;
    return p;
  }
  function esHealthViejo(input, init){
    const url = typeof input === 'string' ? input : (input && (input.url || input.href)) || '';
    return url.indexOf(HEALTH_VIEJO) === 0 && texto((init && init.method) || 'GET').toUpperCase() === 'GET';
  }
  async function fetchMotorNuevo(input, init){
    const args = arguments;
    /* Identificación de la PC (usada por Orden y Recomendación): con el motor
       nuevo en uso responde la identidad del motor nuevo, confirmada por el ERP. */
    if(esHealthViejo(input, init)){
      if(await usarNuevo()){
        const v = await precalentar();
        if(v && v.id_equipo){
          return new Response(JSON.stringify({success:true, id_equipo:v.id_equipo, motor:MARCA, version:VERSION}),
            {status:200, headers:{'Content-Type':'application/json'}});
        }
      }
      return fetchOriginal.apply(window, args);
    }
    const p = cuerpoErp(input, init);
    if(!p) return fetchOriginal.apply(window, args);
    const op = texto(p.data.operacion_frontend).toUpperCase();
    const esCrear = p.accion === 'firmarDocumento' && (!op || op === 'REABRIR') && !!(p.data.tipo_documento || p.data.id_solicitud);
    const esConsulta = p.accion === 'obtenerEstadoFirmaElectronica' && !!texto(p.data.id_solicitud);
    const esCancelar = p.accion === 'firmarDocumento' && op === 'CANCELAR';
    /* La consulta general («¿hay motor?») va sin marca: el servidor ya cuenta el motor nuevo. */
    if(!esCrear && !esConsulta && !esCancelar) return fetchOriginal.apply(window, args);
    if(!(await usarNuevo())) return fetchOriginal.apply(window, args);

    const tipo = texto(p.data.tipo_documento).toUpperCase();
    const data = Object.assign({}, p.data, {motor_firma:MARCA});
    if(esCrear){
      pintar('ENVIO', tipo);
      try{ Object.assign(data, {nonce_vinculo_local_v3:(await obtenerVinculo()).nonce}); }
      catch(error){
        pintar('ERROR', tipo, error && error.message);
        if(error && error.motorCambiado) return fetchOriginal.apply(window, args);
        throw error;
      }
    }
    const nuevoInit = Object.assign({}, init, {body:JSON.stringify(Object.assign({}, p, {data:data}))});
    const resp = await fetchOriginal.call(window, input, nuevoInit);
    let j = null;
    try{ j = await resp.clone().json(); }catch(_e){ j = null; }
    if(j && j.codigo === 'AURO_S85_MOTOR_CAMBIADO'){ marcarMotorActual(); }
    if(esCrear){
      if(j && j.success === true && texto(j.id_solicitud)){
        despertar();
        setTimeout(despertar, 900);
        activas[texto(j.id_solicitud)] = tipo;
        pintar(texto(j.estado_firma).toUpperCase() === 'TOMADA' ? 'TOMADA' : 'PENDIENTE', tipo);
      }else{
        pintar('ERROR', tipo, j && j.message);
      }
    }else if(j && j.success === true && activas[texto(j.id_solicitud)]){
      const estado = texto(j.estado_firma).toUpperCase();
      pintar(estado, activas[texto(j.id_solicitud)], j.error);
      if(['FIRMADO','CANCELADA','ERROR','EXPIRADA'].indexOf(estado) !== -1) delete activas[texto(j.id_solicitud)];
    }
    return resp;
  }
  window.fetch = fetchMotorNuevo;

  /* ---------- rapidez: preparar todo al acercarse a «Firmar» ---------- */
  function esBotonFirmar(objetivo){
    const b = objetivo && objetivo.closest ? objetivo.closest('button,[role="button"]') : null;
    if(!b || b.disabled) return false;
    const t = String(b.textContent || '').toLowerCase();
    return /\bfirmar\b/.test(t) && !/cancelar|ver |descargar|imprimir/.test(t);
  }
  let ultimoAcercamiento = 0;
  async function alAcercarse(ev){
    if(!esBotonFirmar(ev && ev.target)) return;
    const ahora = Date.now();
    if(ahora - ultimoAcercamiento < 3000) return;
    ultimoAcercamiento = ahora;
    if(await usarNuevo()) precalentar();
  }
  try{
    document.addEventListener('pointerover', alAcercarse, {passive:true, capture:true});
    document.addEventListener('touchstart', alAcercarse, {passive:true, capture:true});
    document.addEventListener('focusin', alAcercarse, true);
  }catch(_e){}
  function precargar(){ if(tokenSesion() && apiUrl() && (modo.local === null || !vigente())) actualizar(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(precargar, 400); }, {once:true});
  else setTimeout(precargar, 400);

  window.auroFirmaMotorNuevo = Object.freeze({
    version:VERSION,
    get enUso(){ return enUsoAhora(); },
    usarNuevo:usarNuevo,
    actualizar:actualizar,
    precalentar:precalentar,
    despertar:despertar,
    texto:function(actual, nuevo){ return enUsoAhora() ? nuevo : actual; }
  });
  try{ window.dispatchEvent(new CustomEvent('aurosanax:firma-motor-nuevo-listo', {detail:{version:VERSION}})); }catch(_e){}
})();
