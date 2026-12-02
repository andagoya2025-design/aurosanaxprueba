/* ============================================================
   AUROSANAX · CENTRO DE CONFIGURACIÓN DE ESTA INSTALACIÓN
   ------------------------------------------------------------
   Aquí van SOLO los datos que cambian de una clínica a otra.
   Todas las páginas leen de aquí la dirección de su script.
   El instalador cambia ÚNICAMENTE la línea API_URL.
   No cambie el nombre «API_URL».
   ============================================================ */
window.AUROSANAX_CONFIG = Object.freeze(Object.assign({
  API_URL: "https://script.google.com/macros/s/AKfycbxaB6gz0bXnLnCKOBwEU8jGhRGqrql2o83OeG5_xc6ijnnEoG9L9_v9sMgK5OphMs7mow/exec",
  /* Dominio de la página de resultados. Vacío = el de siempre. */
  RESULTADOS_DOMINIO: ""
}, (typeof window.AUROSANAX_CONFIG === 'object' && window.AUROSANAX_CONFIG) || {}));
