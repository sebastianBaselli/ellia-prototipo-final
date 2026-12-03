/* Prototipo final (v2) de Ellia. Parte del prototipo 4 (v1). Etapa 1: panel con Ellia neutra y los niveles 1, 2 y 3.
   Antes: prototipo 4, aplicación funcional de Ellia. Borrador v0.1 (etapa 3: pantallas y navegación).
   Reúne el primer uso, las cinco pestañas, la alerta de nivel 3 y la conversación (js/chat.js).
   Los textos salen de data/textos.json y data/respuestas.json. Las cifras las calcula js/calculo.js
   con los datos de data/escenarios.json. En la Ellia neutra, la cuenta, el perfil y las consultas se guardan solo en este teléfono (localStorage). */
(function () {
  'use strict';

  var C = window.ElliaCalculo;
  var params = new URLSearchParams(location.search);
  var conPanel = params.get('panel') === '1';
  var T, DATOS, RESP, RESP_BASE;   // RESP_BASE: textos de la conversación con sus marcadores, antes de calcular las cifras
  var alTerminarEdicion = null;
  var uid = 0;

  // ---------- estado (solo en memoria) ----------
  var est;
  // Estados del panel: 'neutra' (Ellia recién instalada, con el primer uso) y 'n1', 'n2', 'n3' (Ellia en cada nivel de intervención).
  // Operación de los niveles: 'credito' (crédito de consumo, por la consulta) o 'compra' (compra en cuotas, por el aviso), de la Tabla 35.
  // En la Ellia neutra, el nivel de las consultas lo fija el selector del panel (3 por defecto), porque los umbrales no están fijados.
  function estadoInicial(inicio, op, nivelConsulta) {
    var nivelEstado = { n1: 1, n2: 2, n3: 3 }[inicio];
    return {
      inicio: inicio,
      nivel: nivelEstado || nivelConsulta || 3,
      esc: inicio === 'neutra' ? '1' : (op === 'compra' ? '2' : '1'),
      primerUsoHecho: false,
      autorizacion: 'apps',           // por defecto: "Autorizo en aplicaciones elegidas"
      permiso: true,                  // permiso de notificaciones del sistema
      avisoRecibido: false,           // llegó la notificación del escenario 2
      avisoPendiente: false,          // indicador sobre la pestaña Notificaciones
      ops: {},                        // por escenario: { estado, tomada, recordatorio }
      nombre: '', correo: '',
      cuentaCreada: false,
      perfil: inicio === 'neutra' ? null : perfilTabla35(),
      apps: [],
      operaciones: {},             // consultas con datos propios: { plantilla, perfil, operacion }
      chats: [],                   // conversaciones anteriores: { id, titulo, fecha, html }
      frecuencia: 1, intensidad: 1
    };
  }

  // ---------- utilidades ----------
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, texto) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texto !== undefined) n.textContent = texto;
    return n;
  }
  function vaciar(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function relleno(txt, valores) {
    return txt.replace(/\{(\w+)\}/g, function (m, k) { return valores[k] !== undefined ? valores[k] : m; });
  }
  function opDe(e) { return est.operaciones[e] || { plantilla: e, perfil: DATOS.perfil, operacion: DATOS.escenarios[e] }; }
  function calc(e) { var o = opDe(e); return C.calcular(o.perfil, o.operacion); }
  function cifras(e) {
    var r = calc(e);
    return {
      margen: C.pesos(r.margenConCuota), total: C.pesos(r.total), costo: C.pesos(r.costo), cuota: C.pesos(r.cuota),
      peso: C.porcentaje(r.pesoConCuotaPorcentaje, 1), pesoConCuota: C.porcentaje(r.pesoConCuotaPorcentaje, 1),
      cuotas: String(opDe(e).operacion.cuotas)
    };
  }
  // Nombre, título y motivo de cada operación: los de la Tabla 35 salen de textos.json y los de una consulta propia se arman con sus datos.
  function info(e) {
    if (T.escenarios[e]) return T.escenarios[e];
    var op = opDe(e).operacion; var tipo = op.tipoOperacion;
    return { nombre: tipo, operacion: tipo, titulo: tipo + ', ' + C.pesos(op.monto) + ' en ' + op.cuotas + ' cuotas', porque: RESP.consultaPropia.textos.porque };
  }
  function estadoPanel(txt) { var o = $('panel-estado'); if (o) o.textContent = txt; if (window.console) console.log('[prototipo final] ' + txt); }

  // ---------- guardado en el teléfono (solo la Ellia neutra) ----------
  // La contraseña no se guarda. Los estados de nivel son demostraciones con la Tabla 35 y no guardan nada.
  var CLAVE = 'ellia-prototipo-final';
  function leerGuardado() { try { var x = localStorage.getItem(CLAVE); return x ? JSON.parse(x) : null; } catch (err) { return null; } }
  function guardar() {
    if (!est || est.inicio !== 'neutra' || !est.cuentaCreada) return;
    var ops = {}, operaciones = {};
    Object.keys(est.ops).forEach(function (k) { if (k.charAt(0) === 'c' && est.operaciones[k]) { ops[k] = est.ops[k]; operaciones[k] = est.operaciones[k]; } });
    var d = { nombre: est.nombre, correo: est.correo, perfil: est.perfil, autorizacion: est.autorizacion, apps: est.apps, permiso: est.permiso,
      frecuencia: est.frecuencia, intensidad: est.intensidad, ops: ops, operaciones: operaciones, chats: est.chats };
    try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (err) { /* sin almacenamiento disponible: sigue en memoria */ }
  }
  function borrarGuardado() { try { localStorage.removeItem(CLAVE); } catch (err) { /* nada que borrar */ } }
  function cargarGuardado(d) {
    ['nombre', 'correo', 'perfil', 'autorizacion', 'apps', 'permiso', 'frecuencia', 'intensidad'].forEach(function (k) { if (d[k] !== undefined) est[k] = d[k]; });
    est.ops = d.ops || {}; est.operaciones = d.operaciones || {}; est.chats = d.chats || []; est.cuentaCreada = true;
  }

  // ---------- perfil financiero de la persona ----------
  function perfilVacio() {
    return { ingreso: 0, tipoIngreso: -1, periodicidad: '', segunda: 0, compromisos: [], gastosVariables: 0, productos: [], tieneDeudas: -1, deudas: [], objetivo: '', plazo: '' };
  }
  function perfilTabla35() {
    var P = DATOS.perfil;
    return { ingreso: P.ingresoMensualLiquido, tipoIngreso: -1, periodicidad: '', segunda: 0,
      compromisos: P.compromisosDePago.map(function (x) { return { tipo: x.tipo, monto: x.monto }; }), gastosVariables: 0, productos: [],
      tieneDeudas: 0, deudas: P.deudasActuales.map(function (d) { return { tipo: d.tipo, adeudado: 0, cuota: d.cuotaMensual, pendientes: d.cuotasRestantes }; }),
      objetivo: P.objetivo.descripcion, plazo: P.objetivo.plazoMeses + ' ' + T.confirmacion.meses };
  }
  // Perfil en el formato que usa calculo.js (el mismo de la Tabla 35).
  function perfilCalculo() {
    var p = est.perfil || perfilVacio();
    return { ingresoMensualLiquido: p.ingreso || 0, segundaFuente: p.segunda || 0, gastosVariables: p.gastosVariables || 0,
      compromisosDePago: p.compromisos.map(function (x) { return { tipo: x.tipo, monto: x.monto || 0 }; }),
      deudasActuales: p.deudas.map(function (d) { return { tipo: d.tipo, cuotaMensual: d.cuota || 0 }; }) };
  }
  function tieneIngreso() { return !!(est.perfil && est.perfil.ingreso > 0); }
  function num(v) { var d = String(v || '').replace(/\D/g, ''); return d ? parseInt(d, 10) : 0; }

  // ---------- conversación con los datos de la persona ----------
  function copia(x) { return JSON.parse(JSON.stringify(x)); }
  function listaEs(items) { return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1]; }
  // Arma la conversación de una operación desde los textos con marcadores (plantilla 1 para crédito, 2 para compra en cuotas).
  // En una consulta propia, las respuestas que en la Tabla 35 nombran datos fijos (2.4, 2.5, 3.1 y 3.2) se cambian por versiones con los datos declarados.
  function resolverPlantilla(pl, perfil, operacion, propio) {
    var P = window.ElliaPlantillas; var b = copia(RESP_BASE[pl]);
    var r = C.calcular(perfil, operacion);
    var cf = P.cifrasDe(C, perfil, operacion);
    cf.faltante = C.pesos(Math.max(0, -r.margenConCuota));
    if (propio) {
      var X = RESP.consultaPropia.textos;
      var poner = function (id, texto) { b.respuestas.forEach(function (x) { if (x.id === id) x.texto = [texto]; }); };
      var conVar = r.gastosVariables > 0;
      poner('2.4', conVar ? X.margenConVariables : X.margenSinVariables);
      var partes = perfil.compromisosDePago.map(function (c) { return c.tipo.toLowerCase(); });
      if (perfil.deudasActuales.length) partes.push(X.cuotasDeudas);
      poner('2.5', partes.length ? relleno(X.compromisos, { lista: listaEs(partes) }) : X.sinCompromisos);
      poner('3.1', X.porQue);
      poner('3.2', conVar ? X.datosConVariables : X.datosSinVariables);
      var S = b.recorrido.simulacion;
      S.porque = X.porque;
      if (conVar) [S.barra.actual, S.barra.conOperacion].forEach(function (barra) { barra.items.splice(barra.items.length - 1, 0, [X.gastosVariables, '{gastosVariables}']); });
      if (conVar) S.cifras.forEach(function (c) { if (c.valor === '{margen}') c.texto = X.margenCifraConVariables; });
      if (r.margenConCuota < 0) { S.numeros.aFavor = []; S.numeros.aConsiderar.unshift(X.margenNegativo); }
      if (operacion.referencial) S.numeros.aConsiderar.push(RESP.consultaPropia.tasaReferencialNota);
    }
    return P.resolver(b, cf);
  }
  function resolverConsulta(d) {
    if (!tieneIngreso()) return null;
    var id = 'c' + Date.now();
    var operacion = { tipoOperacion: d.tipo, monto: d.monto, cuotas: d.cuotas, tasaAnualPorcentaje: d.tasa, referencial: !!d.referencial };
    var perfil = perfilCalculo();
    var pl = d.tipo === RESP.consultaPropia.tipo.opciones[1] ? '2' : '1';
    est.operaciones[id] = { plantilla: pl, perfil: perfil, operacion: operacion };
    return { id: id, escenario: resolverPlantilla(pl, perfil, operacion, true) };
  }

  // ---------- iconos (trazo, 24 px) ----------
  var ICONOS = {
    ellia: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 5v14M12 5v14" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M18 12v7" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="18" cy="7.5" r="1.4" fill="currentColor"/></svg>',
    notificaciones: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z M10 21a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    proyecciones: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M4 5v14h16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 14l3.5-4 3 3L19 8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    historial: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    perfil: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    volver: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    ok: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4.5 10.5l3.8 3.8L15.5 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    aviso: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M10 2.8 18 16.6H2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4M10 14.2v.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    pausa: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M7 5v10M13 5v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    cerrar: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    flecha: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function icono(nombre) { var s = el('span', 'ico'); s.innerHTML = ICONOS[nombre]; s.setAttribute('aria-hidden', 'true'); return s; }

  // ---------- componentes ----------
  function boton(texto, cls, alClic) {
    var b = el('button', 'boton' + (cls ? ' ' + cls : ''), texto); b.type = 'button';
    if (alClic) b.addEventListener('click', alClic);
    return b;
  }
  function enlace(texto, alClic) {
    var b = el('button', 'enlace', texto); b.type = 'button';
    if (alClic) b.addEventListener('click', alClic);
    return b;
  }
  // Campo de pesos: muestra el monto con puntos de miles mientras se escribe.
  function pesosCampo(etiqueta, valor, ejemplo, alCambiar) {
    var f = campo(etiqueta, { valor: valor ? C.pesos(valor) : '', ayuda: ejemplo, modo: 'numeric' });
    f.input.addEventListener('input', function () { var n = num(f.input.value); f.input.value = n ? C.pesos(n) : ''; if (alCambiar) alCambiar(n); });
    f.valor = function () { return num(f.input.value); };
    return f;
  }
  function campo(etiqueta, o) {
    o = o || {};
    var w = el('div', 'campo-form');
    var id = 'cf' + (++uid);
    var l = el('label', null, etiqueta); l.setAttribute('for', id);
    var i = el('input'); i.id = id; i.type = o.tipo || 'text'; i.value = o.valor || ''; i.placeholder = o.ayuda || '';
    i.autocomplete = 'off'; i.setAttribute('autocapitalize', 'off'); i.spellcheck = false;
    if (o.modo) i.setAttribute('inputmode', o.modo);
    w.appendChild(l); w.appendChild(i);
    return { nodo: w, input: i };
  }
  function chipsUnicos(etiquetas, inicial, alCambiar) {
    var g = el('div', 'fila-chips'); g.setAttribute('role', 'group');
    var sel = inicial;
    var bs = etiquetas.map(function (t, i) {
      var b = el('button', 'chip chip-sel', t); b.type = 'button';
      b.addEventListener('click', function () { sel = i; bs.forEach(function (x) { x.pintar(); }); if (alCambiar) alCambiar(sel); });
      b.pintar = function () { b.setAttribute('aria-pressed', sel === i ? 'true' : 'false'); };
      b.pintar();
      g.appendChild(b);
      return b;
    });
    return { nodo: g, valor: function () { return sel; } };
  }
  function casilla(texto, marcada, alCambiar) {
    var b = el('button', 'casilla'); b.type = 'button'; b.setAttribute('role', 'checkbox');
    var caja = el('span', 'caja'); caja.innerHTML = ICONOS.ok; caja.setAttribute('aria-hidden', 'true');
    b.appendChild(caja); b.appendChild(el('span', 'txt', texto));
    var v = !!marcada;
    function pintar() { b.setAttribute('aria-checked', v ? 'true' : 'false'); }
    b.addEventListener('click', function () { v = !v; pintar(); if (alCambiar) alCambiar(v); });
    pintar();
    b.valor = function () { return v; };
    return b;
  }
  // Observación 1: casilla cuyo texto incluye el enlace al documento legal. La casilla y el enlace son controles separados
  // (un botón no puede contener otro botón). Tocar el texto fuera del enlace también marca la casilla.
  function casillaLegal(plantilla, textoEnlace, alAbrir, alCambiar) {
    var w = el('div', 'casilla casilla-legal'); var id = 'cl' + (++uid);
    var b = el('button', 'caja-boton'); b.type = 'button'; b.setAttribute('role', 'checkbox'); b.setAttribute('aria-labelledby', id);
    var caja = el('span', 'caja'); caja.innerHTML = ICONOS.ok; caja.setAttribute('aria-hidden', 'true'); b.appendChild(caja);
    var tx = el('span', 'txt'); tx.id = id;
    var partes = plantilla.split('{enlace}');
    tx.appendChild(document.createTextNode(partes[0]));
    var a = el('button', 'enlace-texto', textoEnlace); a.type = 'button';
    a.addEventListener('click', function (ev) { ev.stopPropagation(); alAbrir(); });
    tx.appendChild(a); tx.appendChild(document.createTextNode(partes[1] || ''));
    w.appendChild(b); w.appendChild(tx);
    var v = false;
    function pintar() { b.setAttribute('aria-checked', v ? 'true' : 'false'); w.setAttribute('data-marcada', v ? 'true' : 'false'); }
    function cambiar() { v = !v; pintar(); if (alCambiar) alCambiar(v); }
    b.addEventListener('click', cambiar);
    tx.addEventListener('click', function (ev) { if (ev.target !== a) cambiar(); });
    pintar();
    w.valor = function () { return v; };
    return w;
  }
  function interruptor(texto, activo) {
    var b = el('button', 'interruptor'); b.type = 'button'; b.setAttribute('role', 'switch');
    b.appendChild(el('span', 'txt', texto));
    var pista = el('span', 'pista'); pista.appendChild(el('span', 'bola')); b.appendChild(pista);
    var v = !!activo;
    function pintar() { b.setAttribute('aria-checked', v ? 'true' : 'false'); }
    b.addEventListener('click', function () { v = !v; pintar(); });
    pintar();
    b.valor = function () { return v; };
    return b;
  }
  function pasos(n, de, etiqueta) {
    var w = el('div', 'pasos');
    var seg = el('div', 'segmentos'); seg.setAttribute('aria-hidden', 'true');
    for (var i = 1; i <= de; i++) seg.appendChild(el('span', i <= n ? 'lleno' : ''));
    w.appendChild(seg); w.appendChild(el('p', 'pie', etiqueta));
    return w;
  }

  // ---------- pila de pantallas ----------
  var pila = [];
  var nodoPila = $('pila');
  function pantalla(o) {
    var s = el('section', 'pantalla' + (o.cls ? ' ' + o.cls : ''));
    if (o.encabezado !== false) {
      var h = el('header', 'enc-pantalla');
      if (o.volver) {
        var v = el('button', 'volver'); v.type = 'button'; v.setAttribute('aria-label', T.volver); v.appendChild(icono('volver'));
        v.addEventListener('click', o.volver); h.appendChild(v);
      }
      // Observación 6: los títulos largos usan un tamaño menor para quedar en una línea.
      if (o.titulo) h.appendChild(el('h1', 'enc-titulo' + (o.titulo.length > 30 ? ' enc-largo' : ''), o.titulo));
      s.appendChild(h);
    }
    var cuerpo = el('div', 'cuerpo'); s.appendChild(cuerpo);
    s.cuerpo = cuerpo;
    return s;
  }
  function empujar(nodo) {
    var ant = pila[pila.length - 1]; if (ant) ant.hidden = true;
    pila.push(nodo); nodoPila.appendChild(nodo); nodoPila.hidden = false;
    $('telefono').classList.add('con-pila');
    var f = nodo.querySelector('h1, h2, input, button'); if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) {} }
  }
  function sacar() {
    var n = pila.pop(); if (n) n.remove();
    var ant = pila[pila.length - 1];
    if (ant) ant.hidden = false; else { nodoPila.hidden = true; $('telefono').classList.remove('con-pila'); }
  }
  function vaciarPila() { pila.forEach(function (n) { n.remove(); }); pila = []; nodoPila.hidden = true; $('telefono').classList.remove('con-pila'); }

  function hoja(titulo, filas, textoConfirmar, textoCorregir, alConfirmar) {
    var v = el('div', 'velo-hoja');
    var h = el('section', 'hoja'); h.setAttribute('role', 'dialog'); h.setAttribute('aria-modal', 'true'); h.setAttribute('aria-label', titulo);
    h.appendChild(el('h2', null, titulo));
    if (filas.length) {
      var dl = el('dl', 'datos');
      filas.forEach(function (f) { dl.appendChild(el('dt', null, f[0])); dl.appendChild(el('dd', null, f[1])); });
      h.appendChild(dl);
    }
    h.appendChild(boton(textoConfirmar, '', function () { v.remove(); alConfirmar(); }));
    h.appendChild(boton(textoCorregir, 'secundario', function () { v.remove(); }));
    v.appendChild(h);
    pila[pila.length - 1].appendChild(v);
    var b = h.querySelector('button'); if (b) b.focus();
  }

  // ---------- aviso del sistema (alerta y permiso) ----------
  function avisoSistema(titulo, texto, botones, remitente) {
    var s = $('sistema'); vaciar(s); s.hidden = false;
    var v = el('div', 'velo'); var a = el('div', 'aviso-sistema'); a.setAttribute('role', 'alertdialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-label', titulo);
    var tx = el('div', 'aviso-texto');
    if (remitente) tx.appendChild(el('p', 'aviso-remitente', remitente));   // ajuste 2: el aviso dice que lo envía Ellia
    tx.appendChild(el('h2', null, titulo)); tx.appendChild(el('p', null, texto)); a.appendChild(tx);
    botones.forEach(function (b) {
      var x = el('button', 'aviso-boton' + (b.cls ? ' ' + b.cls : ''), b.texto); x.type = 'button';
      x.addEventListener('click', function () { s.hidden = true; vaciar(s); b.alClic(); });
      a.appendChild(x);
    });
    v.appendChild(a); s.appendChild(v);
    var p = a.querySelector('button'); if (p) p.focus();
  }

  // ---------- pestañas ----------
  var TABS = ['ellia', 'notificaciones', 'proyecciones', 'historial', 'perfil'];
  function armarTabs() {
    var nav = vaciar($('tabs'));
    TABS.forEach(function (id, i) {
      var b = el('button', 'tab'); b.type = 'button'; b.dataset.tab = id;
      var p = el('span', 'pildora'); p.appendChild(icono(id));
      if (id === 'notificaciones') { var pt = el('span', 'punto'); pt.setAttribute('aria-hidden', 'true'); pt.hidden = true; pt.id = 'punto-notif'; p.appendChild(pt); }
      b.appendChild(p); b.appendChild(el('span', 'etq', T.tabs[i]));
      b.addEventListener('click', function () { irTab(id, true); });
      nav.appendChild(b);
    });
  }
  function irTab(id, desdeToque) {
    if (desdeToque) vaciarPila();
    TABS.forEach(function (t) { $('v-' + t).hidden = (t !== id); });
    Array.prototype.forEach.call($('tabs').children, function (b) {
      if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (id === 'notificaciones') est.avisoPendiente = false;
    pintarPunto();
    if (id === 'notificaciones') renderNotificaciones();
    if (id === 'proyecciones') renderProyecciones();
    if (id === 'historial') renderHistorial();
    if (id === 'perfil') renderPerfil();
    estadoPanel('Pestaña ' + T.tabs[TABS.indexOf(id)]);
  }
  function pintarPunto() { var p = $('punto-notif'); if (p) p.hidden = !est.avisoPendiente; }

  function vacio(titulo, texto) {
    var v = el('div', 'estado-vacio');
    v.appendChild(el('h2', null, titulo)); v.appendChild(el('p', null, texto));
    return v;
  }
  function vistaTab(id, titulo) {
    var s = vaciar($('v-' + id));
    var h = el('header', 'enc-pantalla enc-tab'); h.appendChild(el('h1', 'enc-titulo', titulo)); s.appendChild(h);
    var c = el('div', 'cuerpo'); s.appendChild(c);
    return c;
  }

  // ---------- Notificaciones ----------
  function renderNotificaciones() {
    var c = vistaTab('notificaciones', T.avisos.titulo);
    if (est.autorizacion === 'no' || !est.permiso) { c.appendChild(vacio(T.avisos.sinAutTitulo, T.avisos.sinAutTexto)); return; }
    if (!est.avisoRecibido) { c.appendChild(vacio(T.avisos.vacioTitulo, T.avisos.vacioTexto)); return; }
    var v = cifras('2');
    c.appendChild(el('p', 'hoy', T.historial.hoy));
    var f = el('button', 'fila fila-aviso'); f.type = 'button';
    var tx = el('span', 'fila-texto');
    tx.appendChild(el('span', 'fila-titulo', relleno(T.avisos.fila, { nivel: est.nivel, operacion: info('2').nombre })));
    tx.appendChild(el('span', 'fila-detalle', relleno(T.avisos.porque, v)));
    f.appendChild(tx);
    f.addEventListener('click', abrirEllia);
    c.appendChild(f);
  }

  // ---------- Proyecciones ----------
  function barraDe(e) {
    // Composición del mes con la operación. Solo presentación: usa las cifras de calculo.js.
    var r = calc(e);
    var partes = [['compromisos', r.compromisosDePago], ['deudas', r.cuotasDeudas], ['otro', r.gastosVariables], ['nueva', r.cuota], ['margen', Math.max(0, r.margenConCuota)]];
    var b = el('div', 'barra'); b.setAttribute('aria-hidden', 'true');
    partes.forEach(function (p) { var s = el('span', 'seg seg-' + p[0]); s.style.flexGrow = p[1]; b.appendChild(s); });
    return b;
  }
  function renderProyecciones() {
    var c = vistaTab('proyecciones', T.proyecciones.titulo);
    var tomadas = Object.keys(est.ops).filter(function (e) { return est.ops[e] && est.ops[e].tomada; });
    if (!tomadas.length) { c.appendChild(vacio(T.proyecciones.vacioTitulo, T.proyecciones.vacioTexto)); return; }
    c.appendChild(el('p', 'subtitulo-tab', T.proyecciones.subtitulo));
    tomadas.forEach(function (e) {
      var v = cifras(e);
      var t = el('article', 'tarjeta tarjeta-fija');
      t.appendChild(el('p', null, relleno(T.proyecciones.fila, { operacion: info(e).nombre, margen: v.margen, peso: v.peso })));
      t.appendChild(barraDe(e));
      t.appendChild(el('p', 'apoyo', relleno(T.proyecciones.linea, { cuota: v.cuota, cuotas: v.cuotas })));
      c.appendChild(t);
    });
    c.appendChild(el('p', 'apoyo', T.proyecciones.pie));
  }

  // ---------- Historial ----------
  function renderHistorial() {
    var c = vistaTab('historial', T.historial.titulo);
    var hay = Object.keys(est.ops).filter(function (e) { return est.ops[e]; });
    if (!hay.length) { c.appendChild(vacio(T.historial.vacioTitulo, T.historial.vacioTexto)); return; }
    hay.forEach(function (e) {
      c.appendChild(el('p', 'hoy', T.historial.hoy));
      var f = el('button', 'fila'); f.type = 'button';
      f.appendChild(el('span', 'fila-titulo', info(e).titulo));
      var op = est.ops[e];
      var s = el('span', 'estado'); s.appendChild(icono(op.estado === 'pausa' ? 'pausa' : 'ok')); s.appendChild(el('span', null, T.historial.estados[op.estado]));
      f.appendChild(s);
      f.addEventListener('click', function () { detalleOperacion(e); });
      c.appendChild(f);
    });
  }
  function detalleOperacion(e) {
    var v = cifras(e);
    var p = pantalla({ titulo: info(e).operacion, volver: sacar });
    var c = p.cuerpo;
    var t = el('article', 'tarjeta tarjeta-fija');
    t.appendChild(el('p', 'texto-fuerte', T.historial.guardadas));
    // Ajuste 4: primero la cuota mensual y luego el margen, cada una con su etiqueta, y la nota de lo que no incluyen.
    [['cuota', v.cuota], ['margen', v.margen], ['total', v.total], ['peso', v.peso]].forEach(function (k, i) {
      var d = el('div', 'cifra cifra-' + (i + 1));
      var tx = T.cifrasClave[k[0]];
      if (k[0] === 'margen' && calc(e).gastosVariables > 0) tx = RESP.consultaPropia.textos.margenCifraConVariables;
      d.appendChild(el('span', 'valor', k[1])); d.appendChild(el('span', 'texto', tx));
      t.appendChild(d);
    });
    t.appendChild(el('p', 'nota-cifras', T.cifrasNota));
    t.appendChild(barraDe(e));
    t.appendChild(el('p', 'apoyo', info(e).porque));
    c.appendChild(t);
    // Ajuste 7: la simulación completa se puede volver a ver desde cada operación del Historial.
    c.appendChild(boton(T.historial.verSimulacion, 'secundario', function () { verSimulacionDe(e); }));
    c.appendChild(boton(T.historial.tomada, '', function () { est.ops[e].tomada = true; guardar(); vaciarPila(); irTab('proyecciones'); }));
    c.appendChild(boton(T.historial.pausar, 'secundario', function () { recordatorio(e); }));
    c.appendChild(el('p', 'apoyo', T.historial.nota));
    empujar(p);
  }
  function escenarioDe(e) {
    var o = est.operaciones[e];
    return o ? resolverPlantilla(o.plantilla, o.perfil, o.operacion, true) : RESP.escenarios[e];
  }
  function verSimulacionDe(e) {
    var E = escenarioDe(e);
    var p = pantalla({ titulo: E.recorrido.simulacion.subtitulo, volver: sacar });
    p.classList.add('pantalla-simulacion');
    p.cuerpo.appendChild(window.ElliaChat.construirSimulacion(E));
    empujar(p);
  }
  function recordatorio(e) {
    var p = pantalla({ titulo: T.historial.recordatorio, volver: sacar });
    var c = p.cuerpo;
    c.appendChild(el('p', null, T.historial.recordatorioTexto));
    var sw = interruptor(T.historial.activarRecordatorio, false);
    c.appendChild(sw);
    c.appendChild(boton(T.historial.guardar, '', function () {
      est.ops[e].estado = 'pausa'; est.ops[e].recordatorio = sw.valor(); guardar(); vaciarPila(); irTab('historial');
    }));
    empujar(p);
  }

  // ---------- Perfil ----------
  function renderPerfil() {
    var c = vistaTab('perfil', T.perfilTab.titulo);
    var lista = el('ul', 'lista-perfil');
    var acc = [f02, f03, f04, f05, f06];
    T.perfilTab.filas.forEach(function (t, i) {
      var li = el('li'); var b = el('button', 'fila-perfil'); b.type = 'button';
      b.appendChild(el('span', null, t)); b.appendChild(icono('flecha'));
      b.addEventListener('click', acc[i]);
      li.appendChild(b); lista.appendChild(li);
    });
    c.appendChild(lista);
  }
  function f02() {
    var F = T.perfilTab.f02; var d = est.perfil || perfilVacio();
    var p = pantalla({ titulo: F.titulo, volver: sacar }); var c = p.cuerpo;
    var dl = el('dl', 'datos datos-perfil');
    function fila(a, b) { dl.appendChild(el('dt', null, a)); dl.appendChild(el('dd', null, b || F.sinDato)); }
    fila(F.nombre, est.nombre); fila(F.correo, est.correo);
    fila(F.ingreso, d.ingreso ? C.pesos(d.ingreso) : '');
    fila(F.segunda, d.segunda ? C.pesos(d.segunda) : '');
    fila(F.compromisos, d.compromisos.map(function (x) { return x.tipo + ' ' + C.pesos(x.monto || 0); }).join(', '));
    fila(F.variables, d.gastosVariables ? C.pesos(d.gastosVariables) : '');
    fila(F.productos, d.productos.map(function (x) { return x.institucion ? x.tipo + ' (' + x.institucion + ')' : x.tipo; }).join(', '));
    fila(F.deudas, d.tieneDeudas === 1 ? T.confirmacion.ninguna : d.deudas.map(function (x) { return x.tipo + ' ' + C.pesos(x.cuota || 0); }).join(', '));
    fila(F.objetivo, [d.objetivo, d.plazo].filter(Boolean).join(', '));
    c.appendChild(dl);
    // En los estados de nivel el perfil es el de la Tabla 35 y no se edita.
    if (est.inicio === 'neutra') c.appendChild(boton(F.editar, '', function () { sacar(); empujar(pSeccion(1, true)); }));
    empujar(p);
  }
  function f03() {
    var F = T.perfilTab.f03;
    var p = pantalla({ titulo: F.titulo, volver: sacar }); var c = p.cuerpo;
    var t1 = el('article', 'tarjeta tarjeta-fija'); t1.appendChild(el('h2', null, F.autorizacion)); t1.appendChild(el('p', null, F.estados[est.autorizacion])); c.appendChild(t1);
    var t2 = el('article', 'tarjeta tarjeta-fija'); t2.appendChild(el('h2', null, F.datos)); t2.appendChild(el('p', null, F.datosTexto)); c.appendChild(t2);
    c.appendChild(boton(F.cambiar, 'secundario', function () { sacar(); empujar(pAutorizacion(true)); }));
    c.appendChild(boton(F.corregir, 'secundario', function () { sacar(); f02(); }));
    empujar(p);
  }
  function f04() {
    var F = T.perfilTab.f04;
    var p = pantalla({ titulo: F.titulo, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('p', 'etiqueta', F.frecuencia));
    c.appendChild(chipsUnicos(F.frecuencias, est.frecuencia, function (v) { est.frecuencia = v; }).nodo);
    c.appendChild(el('p', 'etiqueta', F.intensidad));
    c.appendChild(chipsUnicos(F.intensidades, est.intensidad, function (v) { est.intensidad = v; }).nodo);
    c.appendChild(el('p', 'apoyo', F.nota));
    empujar(p);
  }
  function f05() {
    var F = T.perfilTab.f05;
    var p = pantalla({ titulo: F.titulo, volver: sacar }); var c = p.cuerpo;
    var t = el('article', 'tarjeta tarjeta-fija'); t.appendChild(el('p', null, F.texto)); c.appendChild(t);
    var t2 = el('article', 'tarjeta tarjeta-fija'); t2.appendChild(el('h2', null, F.limitesTitulo)); t2.appendChild(el('p', null, F.limitesTexto)); c.appendChild(t2);
    empujar(p);
  }
  function f06() {
    var F = T.perfilTab.f06;
    var p = pantalla({ titulo: F.titulo, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('p', null, F.texto));
    c.appendChild(el('p', 'apoyo', F.nota));
    c.appendChild(boton(F.borrar, '', function () {
      // Observación 7: antes de borrar se pide confirmación en una alerta.
      avisoSistema(F.confirmarTitulo, F.confirmarTexto, [
        { texto: F.confirmarBorrar, cls: 'peligro', alClic: function () {
          // Borra de verdad lo guardado en el teléfono y vuelve a la Ellia recién instalada.
          if (est.inicio !== 'neutra') { sacar(); return; }
          borrarGuardado(); iniciarSesion('neutra', 'credito', est.nivel);
        } },
        { texto: F.confirmarCancelar, alClic: function () {} }
      ]);
    }));
    c.appendChild(boton(F.cancelar, 'secundario', sacar));
    empujar(p);
  }

  // ---------- conversaciones (ajuste 8) ----------
  // Panel lateral con "Iniciar nuevo chat" y las conversaciones anteriores. Al iniciar un chat nuevo, la conversación actual
  // se guarda como copia de solo lectura. En la Ellia neutra se guarda en el teléfono; en los estados de nivel, solo en memoria.
  var MAX_CHATS = 20;
  function fechaCorta(ms) {
    try { return new Date(ms).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
    catch (err) { return ''; }
  }
  function cerrarCajon() { var v = document.querySelector('.cajon-velo'); if (v) v.remove(); var b = $('abrir-chats'); if (b) b.focus(); }
  function abrirCajon() {
    var X = T.chats; cerrarCajon();
    var velo = el('div', 'cajon-velo');
    velo.addEventListener('click', function (ev) { if (ev.target === velo) cerrarCajon(); });
    var c = el('aside', 'cajon'); c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-label', X.titulo);
    var enc = el('div', 'cajon-enc'); enc.appendChild(el('h2', null, X.titulo));
    var bx = el('button', 'boton-icono'); bx.type = 'button'; bx.setAttribute('aria-label', X.cerrar); bx.appendChild(icono('cerrar'));
    bx.addEventListener('click', cerrarCajon); enc.appendChild(bx); c.appendChild(enc);
    c.appendChild(boton(X.nuevo, '', nuevoChat));
    c.appendChild(el('p', 'etiqueta', X.anteriores));
    if (!est.chats.length) c.appendChild(el('p', 'apoyo', X.vacio));
    est.chats.forEach(function (h) {
      var f = el('button', 'fila-chat'); f.type = 'button';
      f.appendChild(el('span', 'fila-titulo', h.titulo)); f.appendChild(el('span', 'fecha', fechaCorta(h.fecha)));
      f.addEventListener('click', function () { cerrarCajon(); verChat(h); });
      c.appendChild(f);
    });
    velo.appendChild(c); $('telefono').appendChild(velo);
    var primero = c.querySelector('.boton'); if (primero) primero.focus();
  }
  function nuevoChat() {
    var f = window.ElliaChat.instantanea();
    if (f.conContenido) {
      est.chats.unshift({ id: 'h' + Date.now(), titulo: f.conSimulacion ? info(f.esc).titulo : f.primerMensaje, fecha: Date.now(), html: f.html });
      est.chats = est.chats.slice(0, MAX_CHATS);
      guardar();
    }
    cerrarCajon(); vaciarPila();
    window.ElliaChat.iniciar({ esc: est.esc, modo: 'inicio', consulta: est.esc !== '2', editable: est.inicio === 'neutra', nivel: est.nivel });
    irTab('ellia');
  }
  function verChat(h) {
    var p = pantalla({ titulo: h.titulo, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('p', 'apoyo', T.chats.soloLectura));
    var hl = el('div', 'hilo hilo-lectura'); hl.innerHTML = h.html;
    Array.prototype.forEach.call(hl.querySelectorAll('.escribiendo'), function (x) { x.remove(); });
    Array.prototype.forEach.call(hl.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
    Array.prototype.forEach.call(hl.querySelectorAll('button, input'), function (x) { x.disabled = true; });
    hl.setAttribute('inert', '');
    c.appendChild(hl);
    empujar(p);
  }

  // ---------- alerta de nivel 3 (A02) y apertura de Ellia ----------
  // Al tocar el aviso: en el nivel 3 se abre la pantalla de alerta; en los niveles 1 y 2 se abre Ellia con el chat (capítulo 9).
  function tocarAviso() {
    if (est.esc !== '2') return;
    est.avisoRecibido = true; est.avisoPendiente = true; pintarPunto();
    if (est.nivel === 3) mostrarAlerta(); else abrirEllia();
  }
  function mostrarAlerta() {
    estadoPanel('Compra en cuotas: alerta de nivel 3');
    avisoSistema(T.alerta.titulo, relleno(T.alerta.texto, cifras('2')), [
      { texto: T.alerta.botones[0], alClic: function () { cerrarAviso('siguio'); } },
      { texto: T.alerta.botones[1], alClic: function () { cerrarAviso('acepto'); } },
      { texto: T.alerta.botones[2], alClic: abrirEllia }
    ], T.alerta.remitente);
  }
  // Ajuste 3: el estado nombra lo que hizo la persona (antes, "Ignorada").
  function cerrarAviso(estado) {
    // Seguir con la tarea y Aceptar la alerta llevan al Historial, como en el prototipo de interfaz.
    est.ops['2'] = { estado: estado, tomada: false };
    vaciarPila(); irTab('historial');
  }
  function abrirEllia() {
    vaciarPila();
    window.ElliaChat.iniciar({ esc: '2', modo: 'aviso', consulta: false, nivel: est.nivel });
    irTab('ellia');
  }

  // ---------- fin del recorrido del chat ----------
  window.ElliaChat.alFin(function (e) {
    est.ops[e] = { estado: 'decidida', tomada: false };
    guardar();
    irTab('historial');
  });

  // ---------- primer uso ----------
  function iniciarPrimerUso() { vaciarPila(); $('telefono').classList.add('sin-tabs'); empujar(pAcceso()); }
  function terminarPrimerUso() {
    est.primerUsoHecho = true;
    $('telefono').classList.remove('sin-tabs');
    vaciarPila();
    guardar();
    window.ElliaChat.iniciar({ esc: est.esc || '1', modo: 'inicio', consulta: est.esc !== '2', editable: est.inicio === 'neutra', nivel: est.nivel });
    irTab('ellia');
    estadoPanel('Primer uso terminado');
  }

  function pAcceso() {
    var p = pantalla({ encabezado: false, cls: 'pantalla-acceso' }); var c = p.cuerpo;
    c.appendChild(el('div', 'espacio'));
    var logo = el('img', 'logo-grande'); logo.src = 'img/ellia-isologo.png'; logo.alt = 'Ellia'; logo.width = 234; c.appendChild(logo);
    c.appendChild(el('p', 'lema', T.acceso.lema));
    c.appendChild(el('div', 'espacio'));
    c.appendChild(boton(T.acceso.iniciar, '', function () { empujar(pLogin()); }));
    c.appendChild(boton(T.acceso.crear, 'secundario', function () { empujar(pPrivacidad()); }));
    return p;
  }
  function pLogin() {
    var L = T.login; var p = pantalla({ volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('h2', 'titulo-pantalla', L.titulo));
    var m = campo(L.correo + ' (' + L.correoEjemplo + ')', { tipo: 'email', modo: 'email' });
    c.appendChild(m.nodo);
    c.appendChild(campo(L.contrasena, { tipo: 'password' }).nodo);
    // Revisión del autor: acceso a recuperar la contraseña, bajo el campo de la contraseña.
    var fo = el('div', 'olvido'); var bo = el('button', 'enlace-texto', L.olvido); bo.type = 'button';
    bo.addEventListener('click', function () { empujar(pRecuperar(m.input.value.trim())); });
    fo.appendChild(bo); c.appendChild(fo);
    c.appendChild(el('p', 'apoyo', L.nota));
    c.appendChild(el('div', 'espacio'));
    c.appendChild(boton(L.boton, '', function () {
      // Recupera la cuenta guardada en este teléfono. La contraseña no se guarda, por lo que solo se compara el correo.
      var d = leerGuardado(); var correo = m.input.value.trim().toLowerCase();
      if (d && (!d.correo || d.correo.toLowerCase() === correo)) { cargarGuardado(d); terminarPrimerUso(); return; }
      avisoSistema(L.sinCuenta, '', [{ texto: L.volver, alClic: function () {} }]);
    }));
    return p;
  }
  // Recuperar la contraseña. El prototipo no tiene servidor de correo: la pantalla muestra el flujo y la confirmación,
  // sin enviar nada (límite declarado en el capítulo 13).
  function pRecuperar(correoInicial) {
    var R = T.login.recuperar; var p = pantalla({ titulo: R.encabezado, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('h2', 'titulo-pantalla', R.titulo));
    c.appendChild(el('p', null, R.texto));
    var m = campo(T.login.correo + ' (' + T.login.correoEjemplo + ')', { tipo: 'email', modo: 'email', valor: correoInicial });
    c.appendChild(m.nodo);
    c.appendChild(el('div', 'espacio'));
    var b = boton(R.boton, '', function () {
      avisoSistema(R.listoTitulo, R.listoTexto, [{ texto: R.listoVolver, alClic: sacar }]);
    });
    function validar() { b.disabled = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.input.value.trim()); }
    m.input.addEventListener('input', validar); validar();
    c.appendChild(b);
    return p;
  }
  // Pantalla de privacidad antes de crear la cuenta (14.1).
  function pPrivacidad() {
    var Q = T.privacidadInicio; var p = pantalla({ titulo: T.cuenta.encabezado, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('h2', 'titulo-pantalla', Q.titulo));
    Q.puntos.forEach(function (t) { c.appendChild(el('p', null, t)); });
    c.appendChild(enlace(T.cuenta.leerPrivacidad, function () { empujar(pLegal('privacidad')); }));
    c.appendChild(el('div', 'espacio'));
    c.appendChild(boton(Q.boton, '', function () { empujar(pCuenta()); }));
    return p;
  }
  function pLegal(clave) {
    var L = T.legal[clave]; var p = pantalla({ titulo: L.titulo, volver: sacar }); var c = p.cuerpo;
    L.secciones.forEach(function (x) {
      c.appendChild(el('h2', 'titulo-legal', x.titulo));
      x.parrafos.forEach(function (t) { c.appendChild(el('p', null, t)); });
    });
    c.appendChild(el('p', 'apoyo', L.pie));
    return p;
  }
  function pCuenta() {
    var K = T.cuenta; var p = pantalla({ titulo: K.encabezado, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('h2', 'titulo-pantalla', K.titulo));
    var n = campo(K.nombre + ' (' + K.nombreAyuda + ')');
    var m = campo(K.correo + ' (' + K.correoEjemplo + ')', { tipo: 'email', modo: 'email' });
    c.appendChild(n.nodo); c.appendChild(m.nodo);
    c.appendChild(campo(K.contrasena, { tipo: 'password' }).nodo);
    c.appendChild(campo(K.confirmar, { tipo: 'password' }).nodo);
    var bc;
    function actualizar() { bc.disabled = !(t1.valor() && t2.valor()); }
    var t1 = casillaLegal(K.terminos, K.terminosEnlace, function () { empujar(pLegal('terminos')); }, actualizar);
    var t2 = casillaLegal(K.privacidad, K.privacidadEnlace, function () { empujar(pLegal('privacidad')); }, actualizar);
    c.appendChild(t1); c.appendChild(t2);
    c.appendChild(el('div', 'espacio'));
    bc = boton(K.boton, '', function () {
      est.nombre = n.input.value.trim(); est.correo = m.input.value.trim(); est.cuentaCreada = true; est.perfil = perfilVacio();
      empujar(pSeccion(1));
    });
    bc.disabled = true; c.appendChild(bc);
    return p;
  }

  // ---------- perfil financiero en 5 pasos ----------
  // Sin valores precargados: cada campo muestra un ejemplo en gris. En edición (desde Perfil o desde el chat) muestra lo ya declarado
  // y, al terminar, vuelve a donde estaba la persona.
  function pSeccion(n, edicion) {
    var S = T.perfil['s' + n]; var P = T.perfil;
    if (!est.perfil) est.perfil = perfilVacio();
    var p = pantalla({ titulo: P.encabezado, volver: sacar }); var c = p.cuerpo;
    c.appendChild(pasos(n, 5, S.paso));
    c.appendChild(el('h2', 'titulo-pantalla', S.titulo));
    var bContinuar = boton(P.continuar, '', function () {
      hoja(T.confirmacion.titulo, sec.filas(), T.confirmacion.confirmar, T.confirmacion.corregir, function () { sec.guardar(); guardar(); siguiente(); });
    });
    var sec = [null, seccion1, seccion2, seccion3, seccion4, seccion5][n](c, S, est.perfil, bContinuar);
    c.appendChild(el('div', 'espacio'));
    c.appendChild(bContinuar);
    c.appendChild(enlace(P.omitir, function () { hoja(T.omitir.texto, [], T.omitir.omitir, T.omitir.volver, siguiente); }));
    function siguiente() {
      if (n < 5) { empujar(pSeccion(n + 1, edicion)); return; }
      if (!edicion) { empujar(pAutorizacion(false)); return; }
      vaciarPila(); var f = alTerminarEdicion; alTerminarEdicion = null; if (f) f();
    }
    return p;
  }
  function selector(etiqueta, opciones, valor) {
    var w = el('div', 'campo-form'); var id = 'cf' + (++uid);
    var l = el('label', null, etiqueta); l.setAttribute('for', id);
    var sel = el('select'); sel.id = id;
    opciones.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.value = valor || '';
    w.appendChild(l); w.appendChild(sel);
    return { nodo: w, sel: sel };
  }
  // Paso 1, ingresos. Continuar se activa con un ingreso mayor que cero (también se puede omitir).
  function seccion1(c, S, D, bC) {
    var K = T.confirmacion;
    var ing = pesosCampo(S.ingreso, D.ingreso, S.ingresoEjemplo, function (v) { bC.disabled = !(v > 0); });
    bC.disabled = !(D.ingreso > 0);
    c.appendChild(ing.nodo);
    c.appendChild(el('p', 'etiqueta', S.tipo));
    var tipo = chipsUnicos(S.tipos, D.tipoIngreso); c.appendChild(tipo.nodo);
    var per = selector(S.periodicidad, [['', S.periodicidadAyuda]].concat(S.periodicidades.map(function (o) { return [o, o]; })), D.periodicidad);
    c.appendChild(per.nodo);
    var seg = pesosCampo(S.segunda, D.segunda, S.segundaAyuda); c.appendChild(seg.nodo);
    return {
      guardar: function () { D.ingreso = ing.valor(); D.tipoIngreso = tipo.valor(); D.periodicidad = per.sel.value; D.segunda = seg.valor(); },
      filas: function () {
        var f = [[K.ingreso, C.pesos(ing.valor())]];
        if (tipo.valor() >= 0) f.push([K.tipoIngresos, S.tipos[tipo.valor()]]);
        if (per.sel.value) f.push([K.periodicidad, per.sel.value]);
        if (seg.valor()) f.push([K.segunda, C.pesos(seg.valor())]);
        return f;
      }
    };
  }
  // Paso 2, compromisos. Cada compromiso marcado pide su monto y se suma un total. "Otro" pide cuál es y puede repetirse.
  function seccion2(c, S, D) {
    var K = T.confirmacion; var bloques = [];
    var totalP = el('p', 'total-compromisos');
    function marcados() { return bloques.filter(function (b) { return b.casilla.valor(); }); }
    function nombre(b) { return b.cual ? (b.cual.input.value.trim() || S.otro) : b.tipo; }
    function total() { return marcados().reduce(function (a, b) { return a + b.monto.valor(); }, 0); }
    function pintarTotal() { totalP.textContent = relleno(S.total, { total: C.pesos(total()) }); }
    function bloque(tipo, previo, dentro, esOtro, marcado) {
      var w = el('div', 'bloque-check'); var det = el('div', 'detalle-check');
      var cual = esOtro ? campo(S.otroCual, { valor: previo ? previo.tipo : '', ayuda: S.otroCualEjemplo }) : null;
      var m = pesosCampo(relleno(S.montoDe, { tipo: (previo && esOtro ? previo.tipo : tipo).toLowerCase() }), previo ? previo.monto : 0, S.montoEjemplo, pintarTotal);
      if (cual) {
        det.appendChild(cual.nodo);
        cual.input.addEventListener('input', function () { m.nodo.querySelector('label').textContent = relleno(S.montoDe, { tipo: (cual.input.value.trim() || S.otro).toLowerCase() }); });
      }
      det.appendChild(m.nodo);
      var activo = !!(previo || marcado);
      var cs = casilla(tipo, activo, function (v) { det.hidden = !v; pintarTotal(); });
      det.hidden = !activo;
      w.appendChild(cs); w.appendChild(det); dentro.appendChild(w);
      bloques.push({ tipo: tipo, casilla: cs, monto: m, cual: cual });
    }
    c.appendChild(el('p', 'etiqueta', S.tipos));
    S.opciones.forEach(function (o) {
      if (o === S.otro) return;
      bloque(o, D.compromisos.filter(function (x) { return x.tipo === o; })[0], c, false);
    });
    var zona = el('div', 'bloque-check'); c.appendChild(zona);
    var otros = D.compromisos.filter(function (x) { return S.opciones.indexOf(x.tipo) < 0 || x.tipo === S.otro; });
    if (otros.length) otros.forEach(function (x) { bloque(S.otro, x, zona, true); }); else bloque(S.otro, null, zona, true);
    c.appendChild(enlace(S.agregarOtro, function () { bloque(S.otro, null, zona, true, true); }));
    c.appendChild(totalP); pintarTotal();
    var vars = pesosCampo(S.variables, D.gastosVariables, S.variablesEjemplo); c.appendChild(vars.nodo);
    return {
      guardar: function () { D.compromisos = marcados().map(function (b) { return { tipo: nombre(b), monto: b.monto.valor() }; }); D.gastosVariables = vars.valor(); },
      filas: function () {
        var f = marcados().map(function (b) { return [nombre(b), C.pesos(b.monto.valor())]; });
        if (!f.length) f.push([K.compromisos, T.perfilTab.f02.sinDato]); else f.push([K.total, C.pesos(total())]);
        if (vars.valor()) f.push([K.variables, C.pesos(vars.valor())]);
        return f;
      }
    };
  }
  // Paso 3, cuentas y productos financieros, con la institución opcional y sin números de cuenta.
  function seccion3(c, S, D) {
    var K = T.confirmacion; var bloques = [];
    c.appendChild(el('p', 'etiqueta', S.pregunta));
    S.opciones.forEach(function (o) {
      var esOtro = o === S.otro;
      var previo = D.productos.filter(function (x) { return esOtro ? (S.opciones.indexOf(x.tipo) < 0 || x.tipo === S.otro) : x.tipo === o; })[0];
      var w = el('div', 'bloque-check'); var det = el('div', 'detalle-check');
      var cual = esOtro ? campo(T.perfil.s2.otroCual, { valor: previo ? previo.tipo : '' }) : null;
      if (cual) det.appendChild(cual.nodo);
      var inst = campo(S.institucion, { valor: previo ? previo.institucion : '', ayuda: S.institucionEjemplo }); det.appendChild(inst.nodo);
      var cs = casilla(o, !!previo, function (v) { det.hidden = !v; });
      det.hidden = !previo;
      w.appendChild(cs); w.appendChild(det); c.appendChild(w);
      bloques.push({ tipo: o, casilla: cs, cual: cual, inst: inst });
    });
    c.appendChild(el('p', 'apoyo', S.nota));
    function productos() {
      return bloques.filter(function (b) { return b.casilla.valor(); }).map(function (b) {
        return { tipo: b.cual ? (b.cual.input.value.trim() || S.otro) : b.tipo, institucion: b.inst.input.value.trim() };
      });
    }
    return {
      guardar: function () { D.productos = productos(); },
      filas: function () {
        var f = productos().map(function (x) { return [x.tipo, x.institucion || S.sinInstitucion]; });
        return f.length ? f : [[K.productos, T.perfilTab.f02.sinDato]];
      }
    };
  }
  // Paso 4, deudas. Se pueden agregar varias. Los tipos de deuda salen de los productos declarados en el paso 3.
  function seccion4(c, S, D) {
    var K = T.confirmacion; var bloques = [];
    c.appendChild(el('p', 'etiqueta', S.pregunta));
    var zona = el('div', 'bloque-check');
    var resp = chipsUnicos(S.respuestas, D.tieneDeudas, function (v) {
      zona.hidden = v !== 0; agregar.hidden = v !== 0;
      if (v === 0 && !bloques.length) bloque(null);
    });
    c.appendChild(resp.nodo); c.appendChild(zona);
    function opcionesTipo() {
      var t = [];
      D.productos.forEach(function (x) { if (S.tipos[x.tipo] && t.indexOf(S.tipos[x.tipo]) < 0) t.push(S.tipos[x.tipo]); });
      if (!t.length) t = Object.keys(S.tipos).map(function (k) { return S.tipos[k]; });
      t.push(S.otraDeuda);
      return t;
    }
    function numerar() { bloques.forEach(function (b, i) { b.h.textContent = relleno(S.deuda, { n: i + 1 }); b.quitar.hidden = bloques.length < 2; }); }
    function bloque(previo) {
      var w = el('div', 'bloque-deuda'); var h = el('h3'); w.appendChild(h);
      var ops = opcionesTipo(); if (previo && ops.indexOf(previo.tipo) < 0) ops.unshift(previo.tipo);
      var tp = selector(S.tipo, ops.map(function (o) { return [o, o]; }), previo ? previo.tipo : ops[0]); w.appendChild(tp.nodo);
      var ad = pesosCampo(S.adeudado, previo ? previo.adeudado : 0, ''); w.appendChild(ad.nodo);
      var cu = pesosCampo(S.cuota, previo ? previo.cuota : 0, S.cuotaEjemplo); w.appendChild(cu.nodo);
      var pe = campo(S.pendientes, { valor: previo && previo.pendientes ? String(previo.pendientes) : '', modo: 'numeric' }); w.appendChild(pe.nodo);
      var b = { h: h, sel: tp.sel, ad: ad, cu: cu, pe: pe };
      b.quitar = enlace(S.quitar, function () { w.remove(); bloques.splice(bloques.indexOf(b), 1); numerar(); });
      w.appendChild(b.quitar);
      zona.appendChild(w); bloques.push(b); numerar();
    }
    var agregar = enlace(S.agregar, function () { bloque(null); }); c.appendChild(agregar);
    if (D.tieneDeudas === 0) { D.deudas.forEach(function (d) { bloque(d); }); if (!D.deudas.length) bloque(null); }
    zona.hidden = D.tieneDeudas !== 0; agregar.hidden = D.tieneDeudas !== 0;
    function deudas() { return bloques.map(function (b) { return { tipo: b.sel.value, adeudado: b.ad.valor(), cuota: b.cu.valor(), pendientes: num(b.pe.input.value) }; }); }
    return {
      guardar: function () { D.tieneDeudas = resp.valor(); D.deudas = resp.valor() === 0 ? deudas() : []; },
      filas: function () {
        if (resp.valor() === 1) return [[K.sinDeudas, K.ninguna]];
        if (resp.valor() !== 0) return [[K.sinDeudas, T.perfilTab.f02.sinDato]];
        var ds = deudas();
        var f = ds.map(function (d) { return [d.tipo, C.pesos(d.cuota)]; });
        f.push([K.totalDeudas, C.pesos(ds.reduce(function (a, d) { return a + d.cuota; }, 0))]);
        return f;
      }
    };
  }
  // Paso 5, objetivo.
  function seccion5(c, S, D) {
    var K = T.confirmacion; var sd = T.perfilTab.f02.sinDato;
    var ob = campo(S.objetivo, { valor: D.objetivo, ayuda: S.objetivoEjemplo }); c.appendChild(ob.nodo);
    var pl = campo(S.plazo, { valor: D.plazo, ayuda: S.plazoEjemplo }); c.appendChild(pl.nodo);
    return {
      guardar: function () { D.objetivo = ob.input.value.trim(); D.plazo = pl.input.value.trim(); },
      filas: function () { return [[K.objetivo, ob.input.value.trim() || sd], [K.plazo, pl.input.value.trim() || sd]]; }
    };
  }

  function pAutorizacion(edicion) {
    var A = T.autorizacion; var p = pantalla({ titulo: A.encabezado, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('h2', 'titulo-pantalla titulo-medio', A.titulo));
    c.appendChild(el('p', null, A.texto));
    var elegido = est.autorizacion;
    var grupo = el('div', 'opciones'); grupo.setAttribute('role', 'radiogroup'); grupo.setAttribute('aria-label', A.titulo);
    var bs = A.opciones.map(function (o) {
      var b = el('button', 'opcion'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.id = o.id;
      var tx = el('span', 'opcion-texto'); tx.appendChild(el('span', 'opcion-titulo', o.titulo)); tx.appendChild(el('span', 'opcion-detalle', o.detalle)); b.appendChild(tx);
      b.addEventListener('click', function () { elegido = o.id; pintar(); });
      grupo.appendChild(b); return b;
    });
    function pintar() { bs.forEach(function (b) { b.setAttribute('aria-checked', b.dataset.id === elegido ? 'true' : 'false'); }); }
    pintar(); c.appendChild(grupo);
    c.appendChild(el('div', 'espacio'));
    c.appendChild(boton(A.boton, '', function () {
      est.autorizacion = elegido;
      if (edicion) { sacar(); return; }
      if (elegido === 'apps') empujar(pAplicaciones());
      else if (elegido === 'general') empujar(pNotificaciones());
      else empujar(pSinAutorizacion());
    }));
    return p;
  }
  // Aplicaciones autorizadas: las instituciones declaradas en el paso 3 o, si no hay, un campo para escribirlas.
  function pAplicaciones() {
    var A = T.aplicaciones; var p = pantalla({ titulo: T.autorizacion.encabezado, volver: sacar }); var c = p.cuerpo;
    c.appendChild(el('h2', 'titulo-pantalla titulo-medio', A.titulo));
    var inst = [];
    (est.perfil ? est.perfil.productos : []).forEach(function (x) { var i = (x.institucion || '').trim(); if (i && inst.indexOf(i) < 0) inst.push(i); });
    var bc, cs = [], escrito = null;
    function actualizar() { bc.disabled = escrito ? !escrito.input.value.trim() : !cs.some(function (x) { return x.valor(); }); }
    if (inst.length) cs = inst.map(function (a) { var x = casilla(a, false, actualizar); c.appendChild(x); return x; });
    else {
      c.appendChild(el('p', null, A.sinInstituciones));
      escrito = campo(A.escribir, { ayuda: A.escribirEjemplo }); escrito.input.addEventListener('input', actualizar); c.appendChild(escrito.nodo);
    }
    c.appendChild(el('p', 'apoyo', A.ayuda));
    c.appendChild(el('div', 'espacio'));
    bc = boton(A.boton, '', function () {
      est.apps = escrito ? escrito.input.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : inst.filter(function (a, i) { return cs[i].valor(); });
      empujar(pNotificaciones());
    });
    bc.disabled = true; c.appendChild(bc);
    return p;
  }
  function pNotificaciones() {
    var N = T.notificaciones; var p = pantalla({ encabezado: false }); var c = p.cuerpo;
    c.appendChild(el('div', 'espacio'));
    var ic = el('div', 'icono-grande'); ic.innerHTML = ICONOS.notificaciones; ic.setAttribute('aria-hidden', 'true'); c.appendChild(ic);
    c.appendChild(el('h2', 'titulo-pantalla titulo-centro', N.titulo));
    c.appendChild(el('p', 'centro', N.texto));
    c.appendChild(el('div', 'espacio'));
    c.appendChild(boton(N.activar, '', pedirPermiso));
    c.appendChild(enlace(N.ahoraNo, terminarPrimerUso));
    return p;
  }
  function pedirPermiso() {
    var S = T.permisoSistema;
    avisoSistema(S.titulo, S.texto, [
      { texto: S.noPermitir, alClic: function () { est.permiso = false; empujar(pSinAutorizacion()); } },
      { texto: S.permitir, alClic: function () { est.permiso = true; terminarPrimerUso(); } }
    ]);
  }
  function pSinAutorizacion() {
    var S = T.sinAutorizacion; var p = pantalla({ encabezado: false }); var c = p.cuerpo;
    c.appendChild(el('div', 'espacio'));
    c.appendChild(el('h2', 'titulo-pantalla titulo-centro', S.titulo));
    c.appendChild(el('p', 'centro', S.texto));
    c.appendChild(el('div', 'espacio'));
    c.appendChild(boton(S.boton, '', terminarPrimerUso));
    return p;
  }

  // ---------- arranque y panel ----------
  function iniciarSesion(inicio, op, nivelConsulta) {
    est = estadoInicial(inicio, op, nivelConsulta);
    vaciarPila(); $('sistema').hidden = true; vaciar($('sistema'));
    $('telefono').classList.remove('sin-tabs');
    armarTabs();
    if (conPanel) pintarPanel();
    window.ElliaChat.iniciar({ esc: est.esc, modo: 'inicio', consulta: est.esc !== '2', editable: inicio === 'neutra', nivel: est.nivel });
    irTab('ellia');
    if (inicio === 'neutra') iniciarPrimerUso();
    else if (entradaAviso && est.esc === '2') { entradaAviso = false; tocarAviso(); }
    estadoPanel('Inicio: ' + inicio + ', ' + (est.esc === '2' ? 'compra en cuotas' : 'crédito de consumo') + ', nivel ' + est.nivel);
  }
  function pintarPanel() {
    var esNivel = est.inicio !== 'neutra';
    $('panel-estado-ellia').value = est.inicio;
    $('panel-op').value = est.esc === '2' ? 'compra' : 'credito';
    $('panel-fila-op').hidden = !esNivel;
    $('panel-fila-nivel').hidden = esNivel;
    $('panel-alerta').hidden = !(esNivel && est.esc === '2');
    $('panel-pushcut').hidden = !(esNivel && est.esc === '2');
    $('pc-nombre').value = 'ellia-aviso-nivel-' + est.nivel;
    $('pc-tipo').textContent = est.nivel === 3 ? 'Tipo: urgente (nivel 3)' : 'Tipo: normal (nivel ' + est.nivel + ')';
    var urlBase = location.origin + location.pathname.replace(/[^\/]*$/, '');
    $('pc-url').value = /^https?:$/.test(location.protocol) ? urlBase + '?estado=' + est.inicio + '&op=compra&entrada=aviso' : '';
  }
  function reiniciarDesdePanel() {
    iniciarSesion($('panel-estado-ellia').value, $('panel-op').value, parseInt($('panel-nivel').value, 10));
  }
  var entradaAviso = params.get('entrada') === 'aviso';
  function estadoDesdeUrl() {
    var e = params.get('estado');
    return ['neutra', 'n1', 'n2', 'n3'].indexOf(e) >= 0 ? e : 'neutra';
  }

  Promise.all([
    fetch('data/textos.json').then(function (r) { return r.json(); }),
    fetch('data/respuestas.json').then(function (r) { return r.json(); }),
    fetch('data/escenarios.json').then(function (r) { return r.json(); })
  ]).then(function (r) {
    T = r[0]; RESP = r[1]; DATOS = r[2];
    RESP_BASE = copia(RESP.escenarios);
    // Las cifras de la conversación se calculan con las reglas de calculo.js y se insertan en los marcadores de respuestas.json.
    ['1', '2'].forEach(function (e) {
      RESP.escenarios[e] = window.ElliaPlantillas.resolver(RESP.escenarios[e],
        window.ElliaPlantillas.cifrasDe(window.ElliaCalculo, DATOS.perfil, DATOS.escenarios[e]));
    });
    window.ElliaChat.cargar(RESP);
    // Consulta con datos propios (Ellia neutra): el chat pide los datos de la operación y la aplicación calcula con el perfil de la persona.
    $('abrir-chats').setAttribute('aria-label', T.chats.abrir);
    $('abrir-chats').addEventListener('click', abrirCajon);
    window.ElliaChat.configurar({
      perfilListo: tieneIngreso,
      resolverConsulta: resolverConsulta,
      completarPerfil: function (alTerminar) { alTerminarEdicion = alTerminar; empujar(pSeccion(1, true)); }
    });
    // La simulación se muestra en una pantalla aparte, a la que se llega desde el chat (9.3.4). Al volver, sigue la conversación.
    window.ElliaChat.abrirSimulacion(function (nodo, rotulo, alCerrar) {
      var p = pantalla({ titulo: rotulo, volver: function () { sacar(); if (alCerrar) alCerrar(); } });
      p.classList.add('pantalla-simulacion');
      p.cuerpo.appendChild(nodo); empujar(p);
      nodo.scrollIntoView && nodo.scrollIntoView({ block: 'start' });
    });
    if (conPanel) {
      $('panel').hidden = false;
      $('panel-nivel').value = String(parseInt(params.get('nivel'), 10) || 3);
      ['panel-estado-ellia', 'panel-op', 'panel-nivel'].forEach(function (id) { $(id).addEventListener('change', reiniciarDesdePanel); });
      $('panel-reiniciar').addEventListener('click', reiniciarDesdePanel);
      $('panel-alerta').addEventListener('click', tocarAviso);
      // Envío del aviso con Pushcut. La clave solo se lee del campo en el momento del clic y no se guarda.
      // La dirección al tocar el aviso se propone en pintarPanel(), solo si la página se abrió desde http o https.
      $('pc-enviar').addEventListener('click', function () {
        var sal = $('pc-estado'); sal.textContent = 'Enviando...';
        window.ElliaPushcut.programar({
          clave: $('pc-clave').value.trim(), nombre: $('pc-nombre').value.trim(),
          retrasoSegundos: $('pc-retraso').value, urlDestino: $('pc-url').value.trim(),
          urgente: est.nivel === 3   // capítulo 9: solo el nivel 3 llega como notificación urgente
        }).then(function (r) { sal.textContent = r.mensaje; });
      });
    }
    iniciarSesion(estadoDesdeUrl(), params.get('op') === 'compra' ? 'compra' : 'credito', parseInt(params.get('nivel'), 10) || 3);
  }).catch(function (err) {
    var m = el('p', null, 'No se pudieron cargar los datos del prototipo. Ábrelo desde la dirección publicada o con un servidor local (por ejemplo Live Server de Visual Studio Code). ' + (err && err.message ? err.message : ''));
    m.style.padding = '1.5rem'; document.body.appendChild(m);
  });
})();
