/* AUROSANAX · «Revisión inteligente» de la receta (Plan). Versión 1.0.0 — 23/12/2026. SOLO AVISA: no cambia, no bloquea ni quita nada; el médico decide.
   Solo en borrador-erp.html. No toca plan.js, firma, receta impresa ni certificado. Todo se calcula en el equipo.
   La lista de familias y de tomas habituales es una BASE que debe validar el médico: no detecta todo.
   FRENO: localStorage.auro_sin_analizador='1'. Para deshacer: quitar su línea en borrador-erp.html. */
/* COPIA «_via» (30/12/2026), solo en el borrador: además compara la vía con la indicación y los pocos días con «continuo». Freno: localStorage.auro_sin_via_indicacion='1'. */
(function (w) {
  'use strict';
  if (w.__auroAnalizador) return;
  w.__auroAnalizador = true;
  var d = w.document, CLAVE_OK = 'auro_analizador_revisados', CLAVE_RECETAS = 'aurosanax_recetas_emitidas_v1';

  function limpio(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, media: 0.5, medio: 0.5, '1/2': 0.5 };
  function numero(t) { return NUM[t] != null ? NUM[t] : parseFloat(String(t).replace(',', '.')); }

  /* familias: [nombre visible, patrón, avisa solo si ambos son de acción general] */
  var FAMILIAS = [
    ['nitroimidazoles', /metronidazol|tinidazol|secnidazol|ornidazol/],
    ['antiinflamatorios (AINE)', /ibuprofeno|naproxeno|diclofenac|ketorolac|meloxicam|celecoxib|etoricoxib|ketoprofeno|piroxicam|nimesulid|mefenamico|aspirina|acetilsalicilico/],
    ['antimicóticos azoles', /fluconazol|itraconazol|ketoconazol|voriconazol|clotrimazol|miconazol/],
    ['penicilinas', /amoxicilina|ampicilina|penicilina|dicloxacilina|oxacilina/],
    ['cefalosporinas', /\bcef[a-z]+/],
    ['macrólidos', /azitromicina|claritromicina|eritromicina/],
    ['quinolonas', /floxacin/],
    ['tetraciclinas', /doxiciclina|tetraciclina|minociclina/],
    ['protectores gástricos (IBP)', /omeprazol|pantoprazol|lansoprazol|rabeprazol/],
    ['antihistamínicos', /loratadina|cetirizina|fexofenadina|desloratadina|levocetirizina|clorfenamina|difenhidramina/],
    ['corticoides', /prednison|prednisolona|dexametasona|betametasona|hidrocortisona|deflazacort/],
    ['antihipertensivos IECA / ARA II', /enalapril|captopril|lisinopril|ramipril|losartan|valsartan|irbesartan|telmisartan|candesartan|olmesartan/],
    ['benzodiacepinas', /diazepam|alprazolam|clonazepam|lorazepam|bromazepam|midazolam/],
    ['estatinas', /(atorva|simva|rosuva|prava|lova|pitava)statina/],
    ['antidepresivos ISRS', /fluoxetina|sertralina|paroxetina|escitalopram|citalopram/],
    ['paracetamol (está dos veces)', /paracetamol|acetaminofen/]
  ];
  /* tomas por día habituales como máximo: BASE POR VALIDAR CON EL MÉDICO */
  var HABITUAL = [
    [/clindamicina.*(crema|ovulo|vaginal)/, 1], [/(clotrimazol|miconazol|metronidazol).*(crema|ovulo|vaginal|gel)/, 2],
    [/tinidazol|secnidazol/, 2], [/metronidazol/, 4], [/fluconazol|azitromicina|levofloxacin|levotiroxina|(atorva|simva|rosuva|prava|lova|pitava)statina|loratadina|amlodipino/, 1],
    [/ceftriaxona|losartan|enalapril|omeprazol|esomeprazol|pantoprazol|doxiciclina|moxifloxacin|cetirizina|meloxicam|celecoxib/, 2],
    [/ciprofloxacin|amoxicilina|naproxeno|diclofenac|ketorolac|cefalexina/, 4], [/clindamicina|ibuprofeno|nitrofurantoina/, 4], [/paracetamol|acetaminofen/, 6]
  ];

  /* sugerencias SOLO con fuente oficial revisada (21/12/2026). Dependen del diagnóstico: el médico decide.
     frec/dur = lo que escribe «Poner sugerido»; si faltan, solo se muestra el texto. */
  var CDC_VB = ['CDC 2021 · vaginosis bacteriana', 'https://www.cdc.gov/std/treatment-guidelines/bv.htm'];
  var CDC_VVC = ['CDC 2021 · candidiasis vulvovaginal', 'https://cdc.gov/std/treatment-guidelines/candidiasis.htm'];
  var GUIA = [
    { si: /clindamicina.*crema/, texto: 'Si es vaginosis bacteriana: crema 2 %, cada noche, 7 días', frec: 'cada noche', dur: '7 días', f: CDC_VB },
    { si: /^(?!.*(vaginal|gel|crema|ovulo))metronidazol.*500/, texto: 'Si es vaginosis bacteriana: 500 mg cada 12 horas, 7 días', frec: 'cada 12 horas', dur: '7 días', f: CDC_VB },
    { si: /tinidazol/, texto: 'Si es vaginosis bacteriana: 2 g una vez al día por 2 días, o 1 g una vez al día por 5 días (revise tabletas por toma)', f: CDC_VB },
    { si: /fluconazol.*150/, texto: 'Si es candidiasis no complicada: 150 mg en dosis única', frec: 'dosis única', dur: '1 día', f: CDC_VVC }
  ];
  function conGuia(A, meds) {
    var dado = {}, dudosa = {};
    A.forEach(function (a) { if (a.col === 4 || a.titulo === 'Se contradice') dudosa[a.idx] = 1; });
    A.forEach(function (a) {
      var m = meds[a.idx];
      if (a.poner && dudosa[a.idx]) { a.poner = 0; a.base = 'Cálculo con la frecuencia actual: revise primero la frecuencia'; }
      else if (a.titulo === 'Cantidad no alcanza' || a.titulo === 'Sobra cantidad') a.base = 'Cálculo: tomas por día × días';
      if (a.titulo === 'Duplicado' && /metronidazol.*tinidazol|tinidazol.*metronidazol/.test(limpio(a.msg))) {
        a.sug = { texto: 'En vaginosis bacteriana son alternativas: se usa uno u otro', f: CDC_VB }; return;
      }
      if (a.col !== 4 && !(a.titulo === 'Se contradice' && a.col === 5)) return;
      var t = limpio([m.med, m.pres, m.via].join(' ')), g = GUIA.filter(function (x) { return x.si.test(t); })[0];
      if (g && !dado[a.idx]) { a.sug = { texto: g.texto, frec: g.frec, dur: g.dur, f: g.f }; dado[a.idx] = 1; }
      else if (!g) a.base = 'Base del sistema, sin fuente oficial: confírmelo';
    });
    var alergico = {}; A.forEach(function (a) { if (a.tipo === 'rojo') alergico[a.idx] = 1; });
    A.forEach(function (a) { if (a.sug && alergico[a.idx]) { a.sug.frec = a.sug.dur = ''; } });
    return A;
  }

  function texto(m) { return limpio([m.med, m.pres].join(' ')); }
  function corto(m) { return String(m.med || '').split(/\s+/).slice(0, 2).join(' ') || 'Medicamento'; }
  function local(m) {   /* uso local: no cuenta como «dos de la misma familia» con uno tomado */
    return /vaginal|topic|cutane|oftalm|otic|nasal|crema|pomada|unguento|colirio|shampoo|champu|enjuague/.test(limpio([m.via, m.pres].join(' ')));
  }
  function porDia(frec) {
    var f = limpio(frec), m;
    if (!f || /segun|necesidad|dolor|fiebre|\bsos\b|\bprn\b/.test(f)) return 0;
    if ((m = f.match(/cada\s*(\d+)\s*(h|horas?)\b/))) return +m[1] > 0 && +m[1] <= 24 ? 24 / +m[1] : 0;
    if (/cada\s*(\d+|dos|tres)\s*dias|semana|mes|interdiario|dia por medio/.test(f)) return 0;
    if ((m = f.match(/(\d+|una|dos|tres|cuatro)\s*(vez|veces)\s*(al|por)\s*dia/))) return numero(m[1]);
    if (/cada (noche|dia|manana|24)|diari|antes de dormir|al acostarse/.test(f)) return 1;
    return 0;
  }
  function unica(frec, dur) { return /dosis unica|una sola (vez|dosis)/.test(limpio(frec + ' ' + dur)); }
  function dias(dur) {
    var t = limpio(dur), m;
    if ((m = t.match(/(\d+)\s*(dia|noche)/))) return +m[1];
    if ((m = t.match(/(\d+)\s*semana/))) return +m[1] * 7;
    if ((m = t.match(/(\d+)\s*mes/))) return +m[1] * 30;
    return 0;
  }
  var CONTABLE = /(tableta|capsula|ovulo|comprimido|gragea|sobre|supositorio)s?\b/;
  function porToma(m) {   /* unidades por toma, si el médico las escribió */
    var x = limpio(m.ind).match(/\b(\d+\/\d+|\d+(?:[.,]\d+)?|un|una|dos|tres|cuatro|media|medio)\s*(tabletas?|capsulas?|ovulos?|comprimidos?|grageas?|sobres?|supositorios?)\b/);
    return x ? numero(x[1]) : 1;
  }

  function conVia() { try { return w.localStorage.getItem('auro_sin_via_indicacion') !== '1'; } catch (e) { return true; } }
  var USO_LOCAL = /vaginal|topic|\bcutane|oftalm|ocular|\botic|nasal/;
  /* uso local (por la vía; si está vacía, por la presentación) con una indicación de algo que se traga */
  function viaMal(m) {
    var via = limpio(m.via), donde = USO_LOCAL.test(via) || via === 'vv' ? (via === 'vv' ? 'vaginal' : via.replace(/^via /, '')) : '';
    if (!donde && !via && USO_LOCAL.test(limpio(m.pres))) donde = limpio(m.pres);
    if (!donde) return '';
    var ind = limpio(m.ind)
      .replace(/\b(no|evit\w*|sin)\s+((el|la|los|las|debe|puede)\s+)?(tom|inger|consum|aliment)[^.;,\n]*/g, ' ')        /* «no tomar alcohol», «evitar alimentos picantes» */
      .replace(/\btom\w*\s+(un |una |el |la |los |las )?(sol|duchas?|banos?|agua|liquidos|precaucion\w*|medidas?|temperatura|muestras?|fotos?)\b/g, ' ');
    if (/\b(tomar|tome|tomarla|tomarlo|tomelo|tomela)\b/.test(ind)) return donde + ', pero dice «tomar»';
    if (/\balimentos?\b/.test(ind)) return donde + ', pero habla de alimentos';
    return '';
  }

  /* devuelve [{tipo, titulo, msg, idx, col, clave}] · col = casilla a corregir de la tabla del Plan */
  function analizar(meds, alergias) {
    var A = [], L = (meds || []).filter(function (m) { return m && String(m.med || '').trim(); });
    function add(tipo, titulo, idx, col, msg, poner) {
      var m = meds[idx];
      A.push({ poner: poner, med: limpio(m.med), tipo: tipo, titulo: titulo, idx: idx, col: col, msg: msg, clave: limpio([titulo, msg, m.med, m.pres, m.via, m.cantidad, m.frec, m.dur, m.ind].join('|')) });
    }
    var al = limpio(alergias);
    if (/^(no|ninguna|niega|sin |no registrad|no refiere|nkda)/.test(al)) al = '';

    meds.forEach(function (m, i) {
      if (!m || !String(m.med || '').trim()) return;
      var t = texto(m), ind = limpio(m.ind), f = limpio(m.frec), pd = porDia(m.frec), dd = dias(m.dur), u = unica(m.frec, m.dur), via = limpio(m.via), pres = limpio(m.pres), n = corto(m);

      /* alergia registrada */
      if (al) {
        var palabra = limpio(m.med).split(' ')[0], cruza = palabra.length > 4 && al.indexOf(palabra) >= 0;
        if (/penicilin|amoxicilin/.test(al) && /amoxicilina|ampicilina|penicilina|dicloxacilina|oxacilina|\bcef/.test(t)) cruza = true;
        if (/aine|aspirina|antiinflamatorio/.test(al) && FAMILIAS[1][1].test(t)) cruza = true;
        if (/sulfa/.test(al) && /sulfa|trimetoprim|cotrimoxazol/.test(t)) cruza = true;
        if (/nitroimidazol|metronidazol/.test(al) && FAMILIAS[0][1].test(t)) cruza = true;
        if (cruza) add('rojo', 'Alergia registrada', i, -1, n + ': el paciente registra alergia a «' + String(alergias).slice(0, 60) + '»');
      }

      /* se contradice */
      var noche = /antes de dormir|al acostarse|en la noche|por la noche/.test(ind), manana = /en la manana|por la manana|en ayunas|al despertar/.test(ind);
      if (noche && pd > 1) add('naranja', 'Se contradice', i, 4, n + ': «' + m.frec + '», pero dice «antes de dormir»');
      if (/en ayunas|al despertar/.test(ind) && pd > 1) add('naranja', 'Se contradice', i, 4, n + ': «' + m.frec + '» y en indicaciones «en ayunas»');
      if (manana && /noche|acostar|dormir/.test(f)) add('naranja', 'Se contradice', i, 6, n + ': frecuencia de noche e indicación de mañana');
      if (/antes de (los )?(alimentos|comidas?)|en ayunas/.test(ind) && /(despues|luego) de (los )?(alimentos|comidas?|comer)|con (los )?(alimentos|comidas?)/.test(ind)) add('naranja', 'Se contradice', i, 6, n + ': las indicaciones dicen antes y también con o después de los alimentos');
      if (unica(m.frec, '') && dd > 1) add('naranja', 'Se contradice', i, 5, n + ': «dosis única» con duración de ' + dd + ' días');
      if (u && m.continuo === 'Sí') add('naranja', 'Se contradice', i, -1, n + ': «dosis única» marcada como tratamiento continuo');
      var enTexto = ind.match(/(?:por|durante)\s+(\d+)\s*(dias?|noches?)/);
      if (enTexto && dd && +enTexto[1] !== dd) add('naranja', 'No concuerda', i, 5, n + ': duración ' + dd + ' días, pero las indicaciones dicen ' + enTexto[1]);
      var cadaTexto = ind.match(/cada\s*(\d+)\s*h/), cadaFrec = f.match(/cada\s*(\d+)\s*h/);
      if (cadaTexto && cadaFrec && cadaTexto[1] !== cadaFrec[1]) add('naranja', 'Se contradice', i, 4, n + ': frecuencia cada ' + cadaFrec[1] + ' h e indicaciones cada ' + cadaTexto[1] + ' h');

      /* vía y presentación */
      var mal = '';
      if (/vaginal/.test(pres) && via && !/vaginal/.test(via)) mal = 'presentación vaginal con vía «' + m.via + '»';
      else if (/oftalm|colirio/.test(pres) && via && !/oftalm|ocular|conjuntiv/.test(via)) mal = 'presentación para ojos con vía «' + m.via + '»';
      else if (/vaginal/.test(via) && /tableta|capsula|jarabe|suspension/.test(pres) && !/vaginal/.test(pres)) mal = '«' + m.pres + '» con vía vaginal';
      else if (/oral/.test(via) && /crema|pomada|unguento|supositorio|parche|locion/.test(pres)) mal = '«' + m.pres + '» con vía oral';
      if (mal) add('naranja', 'Vía no concuerda', i, 2, n + ': ' + mal);

      if (conVia()) {
        var vm = viaMal(m); if (vm) add('naranja', 'Vía e indicación', i, 6, n + ': es de uso ' + vm);
        if (m.continuo === 'Sí' && !u && dd && dd <= 14) add('naranja', 'Duración y continuo', i, 7, n + ': dura ' + dd + (dd === 1 ? ' día' : ' días') + ', pero está como tratamiento continuo');
      }

      /* frecuencia inusual */
      if (pd) for (var h = local(m) ? 0 : 2; h < HABITUAL.length; h++) if (HABITUAL[h][0].test(limpio([m.med, m.pres, m.via].join(' ')))) {
        if (local(m) && h > 1) break;   /* gotas, gel, etc.: no se comparan con la toma oral */
        if (pd > HABITUAL[h][1]) add('naranja', 'Frecuencia poco habitual', i, 4, n + ': ' + (Math.round(pd * 10) / 10) + ' veces al día (lo habitual es hasta ' + HABITUAL[h][1] + ')');
        break;
      }

      /* cantidad que no cuadra (solo unidades que se pueden contar) */
      var c = limpio(m.cantidad).match(/^(\d+(?:[.,]\d+)?)\s*([a-z]*)$/);
      if (c && CONTABLE.test(pres) && (!c[2] || CONTABLE.test(c[2])) && m.continuo !== 'Sí') {
        var total = u ? porToma(m) : (pd && dd ? Math.ceil(pd * dd * porToma(m)) : 0), q = numero(c[1]);
        if (total && q !== total) add(q < total ? 'naranja' : 'azul', q < total ? 'Cantidad no alcanza' : 'Sobra cantidad', i, 3, n + ': cantidad ' + q + '; se necesitan ' + total, total);
      }
      if (dd > 21 && /cilina|\bcef|micina|floxacin|nidazol|ciclina/.test(t) && m.continuo !== 'Sí') add('azul', 'Duración larga', i, 5, n + ': antibiótico por ' + dd + ' días');
    });

    /* repetidos y misma familia */
    for (var i = 0; i < meds.length; i++) for (var j = i + 1; j < meds.length; j++) {
      var a = meds[i], b = meds[j]; if (!a || !b || !String(a.med || '').trim() || !String(b.med || '').trim()) continue;
      var ta = texto(a), tb = texto(b);
      if (limpio(a.med) === limpio(b.med)) { add('naranja', 'Duplicado', j, -1, corto(a) + ' está dos veces' + (local(a) !== local(b) ? ' (vías distintas)' : '')); continue; }
      if (local(a) || local(b)) continue;
      for (var k = 0; k < FAMILIAS.length; k++) if (FAMILIAS[k][1].test(ta) && FAMILIAS[k][1].test(tb)) {
        add('naranja', 'Duplicado', j, -1, corto(a) + ' y ' + corto(b) + ': ' + FAMILIAS[k][0]); break;
      }
    }
    var peso = { rojo: 0, naranja: 1, azul: 2 };
    return L.length ? conGuia(A, meds).sort(function (x, y) { return peso[x.tipo] - peso[y.tipo] || x.idx - y.idx; }) : [];
  }

  /* ---------- pantalla ---------- */
  function activo() { try { return localStorage.getItem('auro_sin_analizador') !== '1'; } catch (e) { return false; } }
  function atencion() { try { var a = w.getAtencionActiva && w.getAtencionActiva(); return String((a && (a.id_atencion || a.id)) || ''); } catch (e) { return ''; } }
  function alergias() {
    var v = '', p = null;
    try { p = w.getPacienteActivo && w.getPacienteActivo(); } catch (e) {}
    var h = d.getElementById('hcAlergias');
    v = (h && h.value.trim()) || (p && p.alergias) || '';
    return String(v);
  }
  var memoria = {};
  function leidos() { try { return JSON.parse(localStorage.getItem(CLAVE_OK) || '{}') || {}; } catch (e) { return memoria; } }
  function marca(clave) { var s = atencion() + '|' + clave, h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'k' + h; }
  function revisar(clave, si) {
    var o = leidos(); if (si) o[marca(clave)] = 1; else delete o[marca(clave)];
    var k = Object.keys(o); while (k.length > 300) delete o[k.shift()];
    memoria = o; try { localStorage.setItem(CLAVE_OK, JSON.stringify(o)); } catch (e) {}
  }
  function estilo() {
    if (d.getElementById('an-css')) return;
    var s = d.createElement('style'); s.id = 'an-css';
    s.textContent = '.an-sitio{margin-left:auto}.an-ventana{display:flex;justify-content:flex-end;margin-bottom:6px}'
      + '.an-pill{border:0;border-radius:20px;padding:6px 14px;font:700 13px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap;color:#fff;background:linear-gradient(135deg,#8b1e5a,#c23b83);box-shadow:0 3px 10px rgba(139,30,90,.30)}'
      + '.an-pill.rojo{background:#b3202a}.an-pill.ok{background:#eaf8ef;color:#17703a;box-shadow:none}'
      + '#an-fondo{position:fixed;inset:0;z-index:2147483000;background:rgba(20,10,20,.45);display:flex;justify-content:flex-end;font-family:Inter,system-ui,sans-serif}'
      + '.an-panel{background:#fff;width:400px;max-width:100%;height:100%;display:flex;flex-direction:column;box-shadow:-12px 0 40px rgba(0,0,0,.28)}'
      + '.an-cab{display:flex;gap:10px;align-items:center;padding:16px 18px;background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff}.an-cab div{flex:1}'
      + '.an-cab b{display:block;font-size:17px}.an-cab small{display:block;font-size:13px;opacity:.92}'
      + '.an-x{background:rgba(255,255,255,.2);border:0;color:#fff;width:36px;height:36px;border-radius:50%;font-size:16px;cursor:pointer;flex:none}'
      + '.an-lista{flex:1;overflow:auto;padding:4px 0}'
      + '.an-fila{margin:10px 14px;padding:14px;border:1px solid #efdfe7;border-radius:14px;background:#fff}'
      + '.an-fila.rojo{background:#fdf0f0;border-color:#efc0c3}'
      + '.an-txt{font-size:14px;color:#2a1020;line-height:1.45}.an-txt b{display:block;font-size:15px;margin:8px 0 2px}.an-txt p{margin:0;font-size:14px;color:#55404b;text-wrap:pretty}'
      + '.an-tipo{display:inline-block;font-size:13px;font-weight:700;border-radius:20px;padding:2px 10px;background:#fff0d6;color:#8a4b00}'
      + '.an-fila.rojo .an-tipo{background:#b3202a;color:#fff}.an-fila.azul .an-tipo{background:#e6effb;color:#27508f}'
      + '.an-bts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.an-bts .an-todo{grid-column:1/-1}'
      + '.an-sug{margin-top:10px;padding:10px 12px;border-radius:12px;background:#f3f9f5;border:1px solid #cfe6d8;font-size:13px;color:#1f3d2b}.an-sug b{display:block;font-size:13px;margin:0 0 2px;color:#17703a}'
      + '.an-sug a{display:block;margin-top:6px;font-size:13px;color:#6b5560;text-decoration:underline}.an-base{display:block;margin-top:6px;font-size:13px;color:#7a6570}'
      + '.an-bts button{border:0;border-radius:10px;height:40px;padding:0 4px;white-space:nowrap;font:700 13px Inter,system-ui,sans-serif;cursor:pointer;background:#f3e3ec;color:#8b1e5a}'
      + '.an-bts button.an-prim{background:linear-gradient(135deg,#8b1e5a,#c23b83);color:#fff}'
      + '.an-pie{padding:10px 18px;border-top:1px solid #f3e3ec;font-size:13px;color:#6b5560;background:#fff8fb;display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between}'
      + '.an-pie button{border:0;background:none;color:#8b1e5a;font:700 13px Inter,system-ui,sans-serif;cursor:pointer;padding:0}'
      + '@media(max-width:600px){#apr-avance .an-sitio{width:100%;margin:4px 0 0}#apr-avance .an-pill{width:100%;height:40px}#an-fondo{align-items:flex-end}.an-panel{width:100%;height:82vh;border-radius:20px 20px 0 0;overflow:hidden}}'
      + '@media print{#an-fondo,.an-sitio,.an-ventana{display:none!important}}';
    d.head.appendChild(s);
  }
  function pendientes(avisos) { var ok = leidos(); return avisos.filter(function (a) { return !ok[marca(a.clave)]; }); }
  /* la pastilla: lo único que se ve sin tocar. Roja si hay alergia. */
  function pastilla(avisos) {
    var p = pendientes(avisos), rojo = p.some(function (a) { return a.tipo === 'rojo'; });
    var t = rojo ? '⚠ Alergia · ' + p.length + (p.length === 1 ? ' punto' : ' puntos') : p.length ? '✦ ' + p.length + (p.length === 1 ? ' sugerencia' : ' sugerencias') : '✓ Revisado';
    return '<button type="button" class="an-pill' + (rojo ? ' rojo' : p.length ? '' : ' ok') + '" data-an="abrir" aria-haspopup="dialog">' + t + '</button>';
  }
  function cuerpoPanel(avisos) {
    var pend = pendientes(avisos), vistos = avisos.length - pend.length;
    var h = '<div class="an-cab"><div><b>Revisión inteligente</b><small>Son sugerencias: usted decide.</small></div><button type="button" class="an-x" data-an="cerrar" aria-label="Cerrar">✕</button></div><div class="an-lista">';
    if (!pend.length) h += '<div class="an-fila azul"><div class="an-txt">Sin puntos pendientes.</div></div>';
    pend.forEach(function (a) {
      var n = avisos.indexOf(a);
      var k = a.msg.indexOf(': '), quien = k > 0 ? a.msg.slice(0, k) : a.titulo, que = k > 0 ? a.msg.slice(k + 2) : a.msg;
      if (a.titulo === 'Duplicado' && k > 0) que = 'Misma familia: ' + que;
      que = que.charAt(0).toUpperCase() + que.slice(1);
      h += '<div class="an-fila ' + a.tipo + '"><div class="an-txt"><span class="an-tipo">' + esc(a.titulo) + '</span><b>' + esc(quien) + '</b><p>' + esc(que) + '</p>' + detalle(a) + '</div><div class="an-bts">'
        + (a.sug && a.sug.frec && !deVentana ? '<button type="button" class="an-prim an-todo" data-an="sugerido" data-n="' + n + '">Poner sugerido</button>' : '')
        + (a.poner && !deVentana ? '<button type="button" class="an-prim an-todo" data-an="poner" data-n="' + n + '">Poner ' + a.poner + '</button>' : '')
        + (a.col >= 0 ? '<button type="button"' + ((a.poner || (a.sug && a.sug.frec)) && !deVentana ? '' : ' class="an-prim"') + ' data-an="corregir" data-n="' + n + '">' + (a.col === 7 ? 'Cambiar a No' : 'Corregir') + '</button>' : '')
        + '<button type="button"' + (a.col >= 0 ? '' : ' class="an-todo"') + ' data-an="ok" data-n="' + n + '">Dejar así</button></div></div>';
    });
    return h + '</div><div class="an-pie"><span>Apoyo: no detecta todo ni reemplaza su criterio.</span>' + (vistos ? '<button type="button" data-an="ver">Ver ' + vistos + ' revisado' + (vistos > 1 ? 's' : '') + '</button>' : '') + '</div>';
  }
  function detalle(a) {
    if (a.sug) return '<div class="an-sug"><b>Sugerido</b>' + esc(a.sug.texto) + '<a href="' + a.sug.f[1] + '" target="_blank" rel="noopener">Fuente: ' + esc(a.sug.f[0]) + ' ↗</a></div>';
    return a.base ? '<small class="an-base">' + esc(a.base) + '</small>' : '';
  }
  var actuales = [], deVentana = false;
  function cerrarPanel() { var f = d.getElementById('an-fondo'); if (f) f.remove(); }
  function pintarPanel() {
    var f = d.getElementById('an-fondo'); if (!f) return;
    var h = cuerpoPanel(actuales), c = f.firstChild;
    if (c.getAttribute('data-h') !== h) { c.setAttribute('data-h', h); c.innerHTML = h; }
  }
  function abrirPanel() {
    cerrarPanel(); estilo();
    var f = d.createElement('div'); f.id = 'an-fondo';
    f.innerHTML = '<div class="an-panel" role="dialog" aria-modal="true" aria-label="Revisión inteligente"></div>';
    d.body.appendChild(f); pintarPanel();
    var x = f.querySelector('.an-x'); if (x) x.focus();
  }
  function poner(barra, avisos) {
    var c = barra.querySelector('.an-sitio'), h = avisos.length ? pastilla(avisos) : '';
    if (!h) { if (c) c.remove(); return; }
    if (!c) { c = d.createElement('span'); c.className = 'an-sitio'; barra.appendChild(c); }
    if (c.getAttribute('data-h') !== h) { c.setAttribute('data-h', h); c.innerHTML = h; }
  }
  function pintarPlan() {
    var barra = d.querySelector('#apr-avance .apr-av-t');
    if (!barra) return;
    var meds = Array.isArray(w.medicamentosPlanSeleccionados) ? w.medicamentosPlanSeleccionados : [];
    var lista = activo() ? analizar(meds, alergias()) : [];
    if (lista.length) estilo();
    poner(barra, lista);
    if (!deVentana) { actuales = lista; pintarPanel(); }
  }
  function medsGuardados() { return []; }
  function pintar() { try { pintarPlan(); } catch (e) { if (w.console) w.console.warn('analizador', e); } }

  if (d) {
    d.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'an-fondo') { cerrarPanel(); return; }
      var b = e.target && e.target.closest && e.target.closest('[data-an]'); if (!b) return;
      var q = b.getAttribute('data-an'), a = actuales[+b.getAttribute('data-n')];
      if (q === 'abrir') {
        deVentana = !!b.closest('#apr-fondo');
        actuales = analizar(deVentana ? medsGuardados() : (w.medicamentosPlanSeleccionados || []), alergias()); abrirPanel(); return;
      }
      if (q === 'cerrar') { cerrarPanel(); return; }
      if (q === 'ver') actuales.forEach(function (x) { revisar(x.clave, false); });
      else if (q === 'ok' && a) revisar(a.clave, true);
      else if (q === 'poner' && a && a.poner && !deVentana) {
        /* usa el mismo guardado que la casilla de la tabla; solo si el médico toca el botón */
        var vivo = (w.medicamentosPlanSeleccionados || [])[a.idx], P = w.auroPlanRapidoPrueba;
        if (vivo && limpio(vivo.med) === a.med && P) {
          P.abrirCelda(a.idx, 3);
          var caja = d.querySelector('#hcMedicamentosTableBody .apr-input');
          if (caja) { caja.value = String(a.poner); caja.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
          actuales = analizar(w.medicamentosPlanSeleccionados || [], alergias());
        }
      }
      else if (q === 'sugerido' && a && a.sug && a.sug.frec && !deVentana) {
        var viva = (w.medicamentosPlanSeleccionados || [])[a.idx], R = w.auroPlanRapidoPrueba;
        if (viva && limpio(viva.med) === a.med && R) {
          [[4, a.sug.frec], [5, a.sug.dur]].forEach(function (par) {
            R.abrirCelda(a.idx, par[0]);
            var c = d.querySelector('#hcMedicamentosTableBody .apr-input');
            if (c) { c.value = par[1]; c.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
          });
          actuales = analizar(w.medicamentosPlanSeleccionados || [], alergias());
        }
      }
      else if (q === 'corregir' && a) {
        cerrarPanel();
        if (deVentana) { var rc = d.getElementById('apr-fondo'); if (rc) rc.remove(); }
        var fila = a.idx;
        if (deVentana) (w.medicamentosPlanSeleccionados || []).some(function (m, i) { var n = limpio(m.med); if (n && a.med.indexOf(n) === 0) { fila = i; return true; } return false; });
        var cu = d.getElementById('hcMedicamentosTableBody'), tr = cu && cu.children[fila];
        if (tr && a.col === 7) {   /* el médico tocó «Cambiar a No»: mismo toque de la casilla */
          var mc = (w.medicamentosPlanSeleccionados || [])[fila]; tr.scrollIntoView({ block: 'center' });
          if (mc && limpio(mc.med) === a.med && mc.continuo === 'Sí' && tr.children[7]) tr.children[7].dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        } else if (tr) { tr.scrollIntoView({ block: 'center' }); if (w.auroPlanRapidoPrueba) w.auroPlanRapidoPrueba.abrirCelda(fila, a.col); }
        return;
      }
      pintarPanel(); pintar();
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarPanel(); });
    var t = null, luego = function () { if (t) return; t = w.setTimeout(function () { t = null; pintar(); }, 160); };
    var arrancar = function () { if (w.MutationObserver && activo()) new w.MutationObserver(luego).observe(d.body, { childList: true, subtree: true }); };
    if (d.body) arrancar(); else d.addEventListener('DOMContentLoaded', arrancar);
  }
  w.auroAnalizadorReceta = { analizar: analizar, pintar: pintar, viaMal: viaMal, conVia: conVia, pendientes: function (meds) { return pendientes(analizar(meds, alergias())); } };
})(typeof window !== 'undefined' ? window : globalThis);
