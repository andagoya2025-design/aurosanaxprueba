/* AUROSANAX · ANTECEDENTES PREMIUM 1.0.0 (adaptado de IASYN 2). SOLO apariencia: no lee, no guarda, no envía ni mueve campos.
   Freno: localStorage.auro_sin_antecedentes_premium='1'. Para deshacer: quitar su línea en la página. */
(function (w, d) {
  'use strict';
  try { if (w.localStorage.getItem('auro_sin_antecedentes_premium') === '1') return; } catch (e) {}
  if (d.getElementById('auro-ant-premium-css')) return;
  var css = `
A{--v:#8b1e5a;--r:#c23b83;--t:#24101b;--s:#6d5a65;--l:#e9dde4;color:var(--t)}
A>.row{--bs-gutter-y:30px}
/* títulos */
A .clinical-subtitle,A>.row>[class*="col-"]>label.form-label.fw-bold{display:flex;align-items:center;gap:12px;margin:0 0 12px!important;padding:0!important;border:0!important;font-size:18px!important;font-weight:800!important;letter-spacing:-.01em;line-height:1.25;color:var(--t)!important}
A .clinical-subtitle>i{display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 38px;width:38px;height:38px;margin:0!important;border-radius:12px;background:linear-gradient(140deg,var(--v),var(--r));color:#fff!important;font-size:18px}
A>.clinical-subtitle:first-of-type{font-size:21px!important;margin-bottom:18px!important}
/* notas técnicas fuera; la de alergias es clínica y se queda */
A .clinical-note:not(.auro-alergias-note){display:none!important}
A .auro-alergias-note{border:0!important;background:#f7f2f5!important;color:var(--s)!important;border-radius:14px!important;font-size:14px!important}

/* tablas: un solo estilo para todas */
A [class*="table-wrap"],A .auro-alergias-card{border:1px solid var(--l)!important;border-radius:18px!important;background:#fff!important;box-shadow:0 18px 40px -30px rgba(70,10,45,.45)!important}
A table{width:100%!important}
A table thead th{padding:12px!important;background:#f7f2f5!important;color:var(--v)!important;font-size:13px!important;font-weight:700!important;letter-spacing:0!important;text-transform:none!important;line-height:1.25!important;border:0!important;border-bottom:1px solid var(--l)!important}
A table tbody td{padding:7px 12px!important;border-color:#f3ebef!important;font-size:14px!important;vertical-align:middle}
A td:is(.patologia-nombre,.cirugia-nombre,.alergia-nombre,.habito-nombre,.obstetrico-descripcion,.ginecologico-descripcion,.vacuna-biologico,.estilo-actividad,.estilo-descripcion,.auro-familiares-label){font-weight:650!important;color:var(--t)!important}
A tr:has(>.check-cell input:checked)>td{background:#fdf0f7}
A td .input-unit span{font-size:13px!important;color:var(--s)!important}

/* casillas para escribir */
A :is(.form-control,.form-select){min-height:42px!important;border:1px solid #e2d3dc!important;border-radius:12px!important;font-size:14px!important;color:var(--t)}
A :is(.form-control,.form-select):hover:not(:disabled){border-color:#cfaebf!important}
A :is(.form-control,.form-select):focus{border-color:var(--r)!important;box-shadow:0 0 0 3px rgba(194,59,131,.3)!important}
A .form-control::placeholder{color:#8f7c87!important;font-weight:400!important;opacity:1}
A select.form-select{font-weight:600!important}
A input[type=date]{font-weight:500!important}
A textarea.form-control{padding:12px 14px!important;line-height:1.55}

/* marcar: grande y claro */
A :is(input[type=checkbox],input[type=radio]){-webkit-appearance:none;appearance:none;box-sizing:border-box;width:24px!important;height:24px!important;flex:0 0 24px;margin:0!important;border:1.5px solid #bfa3b2!important;border-radius:8px!important;background:#fff no-repeat center/15px;cursor:pointer;vertical-align:middle}
A input[type=radio]{border-radius:50%!important}
A input[type=checkbox]:checked{border-color:var(--v)!important;background-color:var(--v)!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 8.5l3.2 3.2L13 4.8'/%3E%3C/svg%3E")!important}
A input[type=radio]:checked{border:7px solid var(--v)!important}
A :is(input[type=checkbox],input[type=radio]):focus-visible{outline:3px solid var(--r);outline-offset:2px}
A :is(.habito-radio,.gine-radio) label{display:inline-flex!important;align-items:center;gap:8px;min-height:42px;font-size:14px!important;cursor:pointer}

/* ayudas rápidas */
A #auroV21AntecedentesHelp{border:1px solid var(--l)!important;border-radius:18px!important;background:#f7f2f5!important;box-shadow:none!important}
A #auroV21AntecedentesHelp small{font-size:13px!important;font-weight:500!important;color:var(--s)!important}
A :is(.auro-v21-helper-btn,.auro-previos-hide,.auro-gine-repetible-agregar,.auro-gine-repetible-eliminar){min-height:44px!important;font-size:13.5px!important;border-radius:12px!important}
A .auro-v21-helper-btn:not(.auro-v21-helper-active):not(.auro-v21-helper-registrado):not([aria-pressed="true"]){background:#fff!important;border:1px solid #dcc3d0!important;color:var(--v)!important;box-shadow:none!important}

/* antecedentes ya guardados */
A .auro-previos-box{border:1px solid var(--l)!important;border-radius:18px!important;background:#fff!important;box-shadow:0 18px 40px -30px rgba(70,10,45,.45)!important}
A .auro-previos-box small{font-size:13px!important}
A .auro-previos-line>span{font-size:14px!important;letter-spacing:0!important;text-transform:none!important}
A .auro-previos-mini-row{min-height:0!important;font-size:14px}
A .auro-previos-mini-row::before{display:none!important}

/* alimentación y familiares: mismo lenguaje */
A .alimentacion-card-head{padding:12px 16px!important;background:#f7f2f5!important;color:var(--v)!important;font-size:14px!important;border-bottom:1px solid var(--l)}
A .alimentacion-field label,A .alimentacion-card label{font-size:14px!important;font-weight:650!important;color:var(--t)!important}
A .auro-familiares-kicker{display:none!important}
A .auro-familiares-head{background:#fff!important}
A .auro-familiares-section-title{font-size:15px!important;color:var(--t)!important}

@media (min-width:761px){
/* vacunas: entra completa, sin columna cortada */
A .vacunas-table-wrap{overflow-x:auto}
A .vacunas-table{min-width:860px!important;table-layout:fixed}
A .vacunas-table :is(th,td){padding-left:7px!important;padding-right:7px!important}
A .vacunas-table th:nth-child(1){width:14%!important}A .vacunas-table th:nth-child(2){width:15%!important}A .vacunas-table th:nth-child(3){width:9%!important}
A .vacunas-table th:nth-child(4){width:17%!important}A .vacunas-table th:nth-child(5){width:17%!important}A .vacunas-table th:nth-child(6){width:9%!important}A .vacunas-table th:nth-child(7){width:19%!important}
A .vacunas-table .form-control{width:100%!important;min-width:0!important;padding-left:8px!important;padding-right:6px!important;font-size:13px!important}
A .vacunas-table td.vacuna-aplicada{text-align:center}
}
@media (max-width:760px){
A>.row{--bs-gutter-y:14px}
A .auro-ant-mobile-section>:is(.clinical-subtitle,label.form-label.fw-bold){display:none!important}
A .auro-ant-mobile-toggle{min-height:56px;font-size:16px!important;color:var(--t)!important}
A :is(.form-control,.form-select){min-height:46px!important;font-size:16px!important}
A table tbody td{padding:4px!important}
A tr:has(>.check-cell input:checked)>td{background:transparent}
A tr:has(>.check-cell input:checked){background:#fdf0f7!important}
A .auro-familiares-head p{font-size:13px!important}
A .auro-gine-repetible-detalle-fecha-wrap{grid-template-columns:1fr!important;flex-wrap:wrap}
A .auro-gine-repetible-detalle-fecha-wrap>*{flex:1 1 100%!important;width:100%!important}
A td>div:has(>#hcGinOtrosDetalle){grid-template-columns:1fr!important}
A textarea.form-control{min-height:112px!important}
A :is(.vacuna-dosis,.estilo-actividad,.estilo-descripcion){font-size:14px!important}
A .auro-vacuna-mobile-toggle{min-height:56px}
A .auro-vacuna-mobile-toggle-title{white-space:normal!important;font-size:14px!important;color:var(--t)!important}
A .auro-vacuna-mobile-toggle-hint{display:none!important}
A tr.auro-vacuna-mobile-item>td.vacuna-dosis,A tr.auro-vacuna-mobile-item>td.vacuna-biologico{display:none!important}
A td[data-auro-vacuna-mobile-label]::before,A td.check-cell::before,A td.obstetrico-no-aplica::before{font-size:13px!important;color:var(--s)!important}
/* alergias: el detalle usa todo el ancho */
A .auro-alergias-card .antecedentes-table tr{display:flex!important;flex-wrap:wrap;align-items:center;gap:4px 10px!important;padding:10px 12px!important}
A .auro-alergias-card .antecedentes-table td{padding:0!important;min-width:0!important;max-width:none!important}
A .auro-alergias-card .antecedentes-table td.alergia-nombre{flex:1 1 0!important;width:auto!important;font-size:14px!important}
A .auro-alergias-card .antecedentes-table td.check-cell{flex:0 0 auto!important;width:auto!important}
A .auro-alergias-card .antecedentes-table td.check-cell::before{content:"Sí"!important}
A .auro-alergias-card .antecedentes-table td:last-child{display:block!important;flex:0 0 100%!important;width:100%!important}
A .auro-alergias-card .antecedentes-table td:last-child::before{display:none!important}
A .auro-alergias-card .hcAlergiaDetalle{width:100%!important;max-width:none!important}
A .auro-alergias-card::before{font-size:14px!important;color:var(--s)!important}
/* familiares: una tarjeta por fila, nada cortado */
A .auro-familiares-table-wrap{overflow:visible!important;border:0!important;box-shadow:none!important}
A .auro-familiares-table,A .auro-familiares-table tbody{display:block!important;min-width:0!important;width:100%!important}
A .auro-familiares-table thead{display:none!important}
A .auro-familiares-table tr{display:block;margin-bottom:10px;padding:8px 0;border:1px solid var(--l);border-radius:16px}
A .auro-familiares-table td{display:block!important;width:100%!important;padding:4px 12px!important;border:0!important;font-size:15px!important}
}
@media print{A tr:has(>.check-cell input:checked)>td{background:#fff}A :is(input[type=checkbox],input[type=radio]){-webkit-appearance:auto;appearance:auto}}`;
  var s = d.createElement('style');
  s.id = 'auro-ant-premium-css';
  /* «A » = la ventana de Antecedentes */
  s.textContent = css.replace(/(^|[\n,{}])A(?=[ >{])/g, '$1#historia #hc_antecedentes');
  d.head.appendChild(s);

})(window, document);
