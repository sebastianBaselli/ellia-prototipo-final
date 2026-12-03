/* Prototipo final (v2), conversación de Ellia. Parte del prototipo 4 (v1), con el nivel de intervención como parámetro.
   Antes: prototipo 4, conversación de Ellia dentro de la aplicación. Parte del código del prototipo 2 (conversación simulada), sin cambios en su lógica.
   Cambios: ya no lee parámetros de la URL ni el panel, el escenario y el modo de inicio los fija la aplicación, y al terminar el recorrido avisa a la aplicación.
   Todas las respuestas y los textos del recorrido salen de data/respuestas.json.
   Este archivo no redacta ni calcula nada: muestra lo escrito de antemano según el recorrido. */
(function () {
  'use strict';

  var esc = '1';                 // escenario activo (lo fija la aplicación)
  var modoInicio = 'inicio';     // 'inicio': chat de inicio. 'aviso': Ellia abierta desde la alerta (E10)
  var consultaDisponible = true; // la consulta guiada usa la operación de crédito de consumo
  var preguntaMostrada = false; // en la consulta, la pregunta para considerar ya aparece antes de la simulación
  var nivel = 3;                 // nivel de intervención (1, 2 o 3), acumulativo según el capítulo 9. Lo fija la aplicación
  var alFin = null;              // función que avisa a la aplicación que terminó el recorrido del chat
  var consultaEditable = false;  // prototipo final: en la Ellia neutra la persona escribe los datos de su operación
  var hooks = {};                // funciones de la aplicación para la consulta propia

  var D, E, R, UI;       // datos, escenario activo, respuestas por id, textos de interfaz
  var gen = 0;           // se incrementa al reiniciar, para cancelar recorridos anteriores
  var cadena = Promise.resolve();
  var tarjetaSim = null; // tarjeta de la simulación, para "Volver a la simulación"
  var tituloSim = '';
  var abrirSim = null;   // si la app lo define, la simulación se abre en una pantalla aparte
  var IDS_PASOS = ['1.3', '1.4', '1.5', '1.6'];

  var hilo = document.getElementById('hilo');
  var barraChips = document.getElementById('chips');
  var formulario = document.getElementById('formulario');
  var campo = document.getElementById('campo');

  // ---------- utilidades ----------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function estado(txt) {
    if (window.console) console.log('[prototipo 2] ' + txt);
    var o = document.getElementById('panel-estado');
    if (o) o.textContent = txt;
  }
  function enSerie(fn) {
    var g = gen;
    var p = cadena.then(function () { return g === gen ? fn() : null; });
    cadena = p.catch(function () {});
    return p;
  }
  function bajar(nodo, alInicio) {
    if (alInicio && nodo && nodo.scrollIntoView) { nodo.scrollIntoView({ block: 'start' }); return; }
    hilo.scrollTop = hilo.scrollHeight;
  }
  function agregar(nodo, alInicio) {
    return enSerie(function () { hilo.appendChild(nodo); bajar(nodo, alInicio); return nodo; });
  }

  // ---------- mensajes ----------
  function lineas(textos) { return Array.isArray(textos) ? textos : [textos]; }

  function ellia(textos, tarjetaCosto) {
    var g = gen;
    return enSerie(function () {
      var escribiendo = el('div', 'escribiendo');
      escribiendo.setAttribute('aria-hidden', 'true');
      escribiendo.appendChild(el('span')); escribiendo.appendChild(el('span')); escribiendo.appendChild(el('span'));
      hilo.appendChild(escribiendo); bajar();
      return sleep(D.escenarios[esc].recorrido.demoraEntreMensajesMs).then(function () {
        if (g !== gen) return null;
        escribiendo.remove();
        var b = el('div', 'burbuja ellia');
        lineas(textos).forEach(function (t) { b.appendChild(el('p', null, t)); });
        hilo.appendChild(b);
        if (tarjetaCosto) {
          var tc = el('div', 'tarjeta tarjeta-info');
          tc.appendChild(el('h2', null, tarjetaCosto.titulo));
          tc.appendChild(el('p', null, tarjetaCosto.texto));
          hilo.appendChild(tc);
        }
        bajar();
        return b;
      });
    });
  }
  function participante(texto) {
    var b = el('div', 'burbuja participante');
    b.appendChild(el('p', null, texto));
    return agregar(b);
  }
  function responderConId(id) {
    var r = R[id];
    return ellia(r.texto, r.tarjeta);
  }
  function chipPregunta(etiqueta, id) {
    participante(etiqueta);
    return responderConId(id);
  }

  // ---------- piezas de interfaz ----------
  function boton(texto, cls) {
    var b = el('button', 'boton' + (cls ? ' ' + cls : ''), texto);
    b.type = 'button';
    return b;
  }
  function esperarClic(b) {
    return new Promise(function (res) { b.addEventListener('click', function h() { b.removeEventListener('click', h); res(); }); });
  }
  function inhabilitar(tarjeta) {
    tarjeta.classList.add('terminada');
    Array.prototype.forEach.call(tarjeta.querySelectorAll('button'), function (b) { b.disabled = true; });
  }
  function grupoChips(items) {
    var g = el('div', 'grupo-chips');
    items.forEach(function (it) {
      var c = el('button', 'chip', it.etiqueta);
      c.type = 'button';
      c.addEventListener('click', function () { it.alClic(c); });
      g.appendChild(c);
    });
    return g;
  }

  // ---------- recorrido ----------
  function iniciar() {
    gen++;
    var g = gen;
    cadena = Promise.resolve();
    hilo.textContent = '';
    barraChips.textContent = '';
    barraChips.hidden = true;
    tarjetaSim = null;
    preguntaMostrada = false;
    conversacion = [];
    campo.value = '';

    E = D.escenarios[esc];
    UI = D.ui;
    R = {};
    E.respuestas.forEach(function (r) { R[r.id] = r; });
    document.getElementById('logo').alt = UI.titulo;
    campo.placeholder = UI.campoPlaceholder;
    estado('Operación ' + esc + ', nivel ' + nivel + ': inicio');

    if (modoInicio === 'inicio') {
      // El chat de inicio (E01) es compartido: en el escenario 2, antes del aviso, se usa el mismo saludo del escenario 1.
      var saludo = R['1.1'];
      if (esc === '2') saludo = D.escenarios['1'].respuestas.filter(function (r) { return r.id === '1.1'; })[0];
      return ellia(saludo.texto).then(function () {
        if (g !== gen) return;
        var tarjeta = el('div', 'tarjeta sin-marco');
        var items = [];
        if (consultaDisponible) items.push({ etiqueta: UI.consultarOperacion, alClic: function () { inhabilitar(tarjeta); if (consultaEditable) consultaPropia(g); else consulta(g); } });
        items.push({ etiqueta: UI.tengoDuda, alClic: function () { tengoDuda(); } });
        var grupo = grupoChips(items);
        grupo.style.marginTop = '0';
        tarjeta.appendChild(grupo);
        return agregar(tarjeta);
      });
    }
    // entrada por aviso: se abre Ellia desde la alerta
    return ellia(R['3.1'].texto).then(function () {
      if (g !== gen) return;
      var tarjeta = el('div', 'tarjeta sin-marco');
      var b = boton(UI.verSimulacion, 'ajustado');
      tarjeta.appendChild(b);
      agregar(tarjeta);
      b.addEventListener('click', function () { if (g !== gen) return; if (tarjetaSim) volverASimulacion(); else simulacion(g); });
    });
  }

  function consulta(g) {
    estado('Operación ' + esc + ', nivel ' + nivel + ': consulta guiada');
    participante(E.burbujaInicio);
    ellia(R['1.2'].texto);
    var ids = IDS_PASOS;
    var i = 0;
    function siguiente() {
      if (g !== gen) return;
      if (i >= ids.length) { nivel1(g); return; }
      paso(R[ids[i]], g).then(function () { i++; siguiente(); });
    }
    siguiente();
  }

  function paso(r, g) {
    var p = r.paso;
    var t = el('div', 'tarjeta');
    var n = IDS_PASOS.indexOf(r.id) + 1;
    var av = el('div', 'avance');
    var seg = el('div', 'segmentos'); seg.setAttribute('aria-hidden', 'true');
    IDS_PASOS.forEach(function (x, i) { seg.appendChild(el('span', i < n ? 'lleno' : '')); });
    av.appendChild(seg);
    t.appendChild(av);
    t.appendChild(el('h2', null, p.titulo));
    t.appendChild(el('p', null, p.pregunta));
    var d = el('div', 'dato');
    var idCampo = 'dato-' + r.id.replace('.', '-');
    var lab = el('label', null, p.campo); lab.setAttribute('for', idCampo);
    d.appendChild(lab);
    var fila = el('div', 'con-ayuda');
    var inp = el('input'); inp.id = idCampo; inp.type = 'text'; inp.value = p.valor; inp.readOnly = true;
    inp.setAttribute('inputmode', 'none');
    fila.appendChild(inp);
    if (p.ayuda.indexOf('?') !== -1) {
      var q = el('button', 'ayuda', '?'); q.type = 'button'; q.setAttribute('aria-label', 'Más información sobre ' + p.campo);
      q.addEventListener('click', function () { responderConId('2.2'); });
      fila.appendChild(q);
    }
    d.appendChild(fila);
    t.appendChild(d);
    t.appendChild(el('p', null, p.ayuda));
    var b = boton(UI.continuar);
    t.appendChild(b);
    return agregar(t).then(function () {
      return esperarClic(b);
    }).then(function () {
      b.remove(); t.classList.add('terminada');
    });
  }

  function nivel1(g) {
    if (g !== gen) return;
    estado('Operación ' + esc + ', nivel ' + nivel + ': nivel 1');
    var n = E.recorrido.nivel1;
    ellia(n.mensaje);
    var t = el('div', 'tarjeta sin-marco');
    var b = boton(UI.verSimulacion, 'ajustado');
    t.appendChild(b);
    agregar(t);
    ellia(n.pregunta); preguntaMostrada = true;
    // Observación 5: el botón sigue disponible. La primera vez arma la simulación; después vuelve a abrirla.
    b.addEventListener('click', function () { if (g !== gen) return; if (tarjetaSim) volverASimulacion(); else simulacion(g); });
  }

  var ICONO_OK = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6.2 10.3l2.5 2.5 5-5.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICONO_AVISO = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><path d="M10 2.8 18 16.6H2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4M10 14.2v.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  // Colores de la barra comparativa (tokens de Figma). Solo presentación: el texto sale del JSON.
  var COLOR_SEGMENTO = {
    'Compromisos de pago': 'compromisos',
    'Cuotas de deudas actuales': 'deudas',
    'Cuota nueva': 'nueva',
    'Margen disponible': 'margen'
  };
  function lista(items, icono, clase) {
    var ul = el('ul', 'lista-desc ' + clase);
    items.forEach(function (x) {
      var li = el('li');
      var i = el('span', 'icono'); i.innerHTML = icono; i.setAttribute('aria-hidden', 'true');
      li.appendChild(i); li.appendChild(el('span', null, x));
      ul.appendChild(li);
    });
    return ul;
  }
  function bloqueComparacion(b) {
    var s = el('div', 'comparacion');
    s.appendChild(el('h3', null, b.titulo));
    // Barra: el ancho de cada segmento es proporcional a la cifra que se muestra en la lista. No se calcula ni se muestra nada nuevo.
    var cifras = b.items.map(function (it) { var v = String(it[1]).trim(); return v.charAt(0) === '-' ? 0 : (parseInt(v.replace(/\D/g, ''), 10) || 0); });
    var suma = cifras.reduce(function (a, c) { return a + c; }, 0);
    var barra = el('div', 'barra'); barra.setAttribute('aria-hidden', 'true');
    b.items.forEach(function (it, i) {
      var seg = el('span', 'seg seg-' + (COLOR_SEGMENTO[it[0]] || 'otro'));
      seg.style.flexGrow = suma ? cifras[i] : 1;
      barra.appendChild(seg);
    });
    s.appendChild(barra);
    var dl = el('dl');
    b.items.forEach(function (it) {
      var dt = el('dt');
      dt.appendChild(el('span', 'leyenda leyenda-' + (COLOR_SEGMENTO[it[0]] || 'otro')));
      dt.appendChild(el('span', null, it[0]));
      dl.appendChild(dt); dl.appendChild(el('dd', null, it[1]));
    });
    s.appendChild(dl);
    return s;
  }

  // Tarjeta de la simulación. También la usa la aplicación para mostrarla desde el Historial (ajuste 7).
  function construirSimulacion(Esc, conSubtitulo) {
    var S = Esc.recorrido.simulacion;
    var t = el('article', 'tarjeta simulacion');
    t.setAttribute('aria-label', S.cabecera);
    t.appendChild(el('h2', 'cabecera', S.cabecera));
    if (conSubtitulo) t.appendChild(el('p', 'subtitulo', S.subtitulo));
    S.cifras.forEach(function (c, i) {
      var d = el('div', 'cifra cifra-' + (i + 1));
      d.appendChild(el('span', 'valor', c.valor));
      d.appendChild(el('span', 'texto', c.texto));
      t.appendChild(d);
    });
    if (S.nota) t.appendChild(el('p', 'nota-cifras', S.nota));
    t.appendChild(bloqueComparacion(S.barra.actual));
    t.appendChild(bloqueComparacion(S.barra.conOperacion));
    t.appendChild(el('h3', 'titulo-numeros', S.numeros.titulo));
    if (S.numeros.aFavor.length) {
      t.appendChild(el('p', 'rotulo', S.numeros.aFavorTitulo));
      t.appendChild(lista(S.numeros.aFavor, ICONO_OK, 'a-favor'));
    }
    t.appendChild(el('p', 'rotulo', S.numeros.aConsiderarTitulo));
    t.appendChild(lista(S.numeros.aConsiderar, ICONO_AVISO, 'a-considerar'));
    t.appendChild(el('p', 'resumen', S.numeros.resumen));
    t.appendChild(el('p', 'porque', S.porque));
    return t;
  }

  function simulacion(g) {
    if (g !== gen) return;
    estado('Operación ' + esc + ', nivel ' + nivel + ': simulación');
    var S = E.recorrido.simulacion;
    // En la pantalla aparte, "Así quedaría tu mes" es el título del encabezado (Figma E03); en el chat va dentro de la tarjeta.
    var t = construirSimulacion(E, !abrirSim);
    tarjetaSim = t; tituloSim = S.subtitulo;
    function seguir() {
      mostrarChips();
      return sleep(E.recorrido.demoraAntesDeSiguienteTarjetaMs).then(function () {
        if (g !== gen) return;
        // Nivel 1: simulación y pregunta para considerar. Nivel 2: suma la pausa breve. Nivel 3: suma la verificación.
        if (nivel >= 2) invitacionPausa(g); else cierreNivel1(g);
      });
    }
    // Con el prototipo funcional la simulación se abre en una pantalla aparte (9.3.4) y al volver sigue la conversación.
    if (abrirSim) abrirSim(t, tituloSim, function () { if (g === gen) seguir(); });
    else agregar(t, true).then(seguir);
  }

  function mostrarChips() {
    barraChips.textContent = '';
    // Ajuste 7: la simulación queda a un toque desde el chat, sin depender del paso en que esté la conversación.
    var bv = el('button', 'chip', UI.verSimulacion); bv.type = 'button';
    bv.addEventListener('click', volverASimulacion);
    barraChips.appendChild(bv);
    E.chips.forEach(function (c) {
      var b = el('button', 'chip', c.etiqueta); b.type = 'button';
      b.addEventListener('click', function () { if (c.etiqueta === UI.tengoDuda) tengoDuda(); else chipPregunta(c.etiqueta, c.respuesta); });
      barraChips.appendChild(b);
    });
    barraChips.hidden = false;
  }

  function volverASimulacion() {
    if (!tarjetaSim) return;
    if (abrirSim) { abrirSim(tarjetaSim, tituloSim, null); return; }
    tarjetaSim.scrollIntoView({ block: 'start' });
    tarjetaSim.classList.add('resaltada');
    setTimeout(function () { tarjetaSim.classList.remove('resaltada'); }, 1500);
  }

  function invitacionPausa(g) {
    estado('Operación ' + esc + ', nivel ' + nivel + ': invitación a la pausa');
    var I = E.recorrido.invitacionPausa;
    var t = el('article', 'tarjeta');
    t.appendChild(el('h2', null, I.titulo));
    t.appendChild(el('p', 'subtitulo', I.subtitulo));
    t.appendChild(el('p', null, I.pregunta));
    // Ajuste 5: cada opción lleva un nombre descriptivo y una línea que explica qué pasa al elegirla.
    var bMomento = botonDetalle(UI.antesDeSeguir[0]);
    var bConversar = botonDetalle(UI.antesDeSeguir[1]);
    var bSeguir = botonDetalle(UI.antesDeSeguir[2]);
    t.appendChild(bMomento); t.appendChild(bConversar); t.appendChild(bSeguir);
    agregar(t);
    bConversar.addEventListener('click', function () { conversar(); });
    bMomento.addEventListener('click', function () { inhabilitar(t); pausa(g); });
    bSeguir.addEventListener('click', function () { inhabilitar(t); despuesDePausa(g); });
  }

  function botonDetalle(o) {
    var b = boton(undefined, 'secundario con-detalle');
    b.appendChild(el('span', 'boton-titulo', o.titulo));
    b.appendChild(el('span', 'boton-detalle', o.detalle));
    return b;
  }

  function despuesDePausa(g) { if (nivel >= 3) verificacion(g); else fin(); }

  // Cierre del nivel 1: la pregunta para considerar y la opción de volver a la simulación, sin pausa ni verificación.
  function cierreNivel1(g) {
    if (g !== gen) return;
    estado('Nivel 1: pregunta para considerar');
    if (!preguntaMostrada) ellia(E.recorrido.nivel1.pregunta);
    var t = el('div', 'tarjeta sin-marco');
    var bV = boton(UI.volverSimulacion, 'secundario');
    var bS = boton(UI.seguirTarea, 'secundario');
    t.appendChild(bV); t.appendChild(bS);
    agregar(t);
    bV.addEventListener('click', volverASimulacion);
    bS.addEventListener('click', function () { inhabilitar(t); fin(); });
  }

  function conversar() {
    estado('Operación ' + esc + ', nivel ' + nivel + ': conversar con Ellia');
    ellia(R['4.4'].texto);
    var items = [];
    E.chips.forEach(function (c) {
      if (c.respuesta.charAt(0) === '5') return;
      items.push({ etiqueta: c.etiqueta, alClic: function () { chipPregunta(c.etiqueta, c.respuesta); } });
    });
    E.recorrido.pausa.alternativas.forEach(function (a) {
      items.push({ etiqueta: a.etiqueta, alClic: function () { chipPregunta(a.etiqueta, a.respuesta); } });
    });
    var t = el('div', 'tarjeta sin-marco');
    var gc = grupoChips(items); gc.style.marginTop = '0';
    t.appendChild(gc);
    agregar(t);
  }

  function pausa(g) {
    if (g !== gen) return;
    estado('Operación ' + esc + ', nivel ' + nivel + ': pausa');
    var P = E.recorrido.pausa;
    var t = el('article', 'tarjeta');
    t.appendChild(el('h2', null, P.titulo));
    t.appendChild(el('p', 'titulo-seccion', P.pregunta));
    t.appendChild(el('p', null, P.introAlternativas));
    t.appendChild(grupoChips(P.alternativas.map(function (a) {
      return { etiqueta: a.etiqueta, alClic: function () { chipPregunta(a.etiqueta, a.respuesta); } };
    })));
    t.appendChild(el('p', 'apoyo', P.nota));
    var bVolver = boton(UI.volverSimulacion, 'secundario');
    var bSeguir = boton(UI.seguirTarea, 'secundario');
    t.appendChild(bVolver); t.appendChild(bSeguir);
    agregar(t);
    bVolver.addEventListener('click', volverASimulacion);
    bSeguir.addEventListener('click', function () {
      Array.prototype.forEach.call(t.querySelectorAll('.boton'), function (b) { b.disabled = true; });
      t.classList.add('terminada');
      despuesDePausa(g);
    });
  }

  function verificacion(g) {
    if (g !== gen) return;
    estado('Operación ' + esc + ', nivel ' + nivel + ': verificación de comprensión');
    var V = E.recorrido.verificacion;
    var t = el('article', 'tarjeta');
    t.appendChild(el('h2', null, V.titulo));
    t.appendChild(el('p', 'titulo-seccion', V.subtitulo));
    var pid = 'pregunta-verificacion';
    var q = el('p', 'enunciado', V.pregunta); q.id = pid;
    t.appendChild(q);
    var ops = el('div', 'opciones'); ops.setAttribute('role', 'radiogroup'); ops.setAttribute('aria-labelledby', pid);
    var seleccion = -1;
    var botonesOp = V.opciones.map(function (txt, i) {
      var o = el('button', 'opcion', txt); o.type = 'button';
      o.setAttribute('role', 'radio'); o.setAttribute('aria-checked', 'false');
      o.addEventListener('click', function () {
        seleccion = i;
        botonesOp.forEach(function (x, j) { x.setAttribute('aria-checked', j === i ? 'true' : 'false'); });
        bResp.disabled = false;
      });
      ops.appendChild(o);
      return o;
    });
    t.appendChild(ops);
    var bResp = boton(UI.responder); bResp.disabled = true;
    var bOmitir = el('button', 'enlace', UI.omitir); bOmitir.type = 'button';
    t.appendChild(bResp); t.appendChild(bOmitir);
    agregar(t, true);

    function activar(si) {
      botonesOp.forEach(function (o) { o.disabled = !si; });
      bOmitir.disabled = !si;
      bResp.disabled = !si || seleccion < 0;
    }
    function reiniciarSeleccion() {
      seleccion = -1;
      botonesOp.forEach(function (o) { o.setAttribute('aria-checked', 'false'); });
    }

    bResp.addEventListener('click', function () {
      if (seleccion < 0) return;
      var txt = V.opciones[seleccion];
      activar(false); t.classList.add('terminada');
      participante(txt === UI.noClaro ? UI.noClaro + '.' : UI.responde + ' ' + txt + '.');
      if (seleccion === V.correcta) { fin(); return; }
      var r = R['2.6'];
      ellia(r.texto, r.tarjeta);
      var t2 = el('div', 'tarjeta sin-marco');
      var bV = boton(UI.volverSimulacion, 'secundario');
      var bS = boton(UI.seguirTarea, 'secundario');
      t2.appendChild(bV); t2.appendChild(bS);
      agregar(t2);
      bV.addEventListener('click', volverASimulacion);
      bS.addEventListener('click', function () { inhabilitar(t2); fin(); });
    });

    bOmitir.addEventListener('click', function () {
      activar(false);
      var O = E.recorrido.omitir;
      var c = el('article', 'tarjeta');
      c.appendChild(el('h2', null, O.titulo));
      c.appendChild(el('p', null, O.texto));
      var bO = boton(UI.omitir, 'secundario');
      var bP = boton(UI.volverPregunta, 'secundario');
      c.appendChild(bO); c.appendChild(bP);
      agregar(c);
      bO.addEventListener('click', function () { inhabilitar(c); t.classList.add('terminada'); fin(); });
      bP.addEventListener('click', function () { c.remove(); reiniciarSeleccion(); activar(true); bajar(t, true); });
    });
  }

  function fin() {
    // El recorrido guiado del chat termina aquí. La decisión final se toma en el Historial (prototipo de interfaz).
    estado('Operación ' + esc + ', nivel ' + nivel + ': fin del recorrido del chat');
    if (alFin) alFin(esc);
  }

  // ---------- consulta con datos propios (prototipo final, Ellia neutra) ----------
  // La persona escribe el tipo, el monto, las cuotas y la tasa. Si no sabe la tasa, se usa la de referencia de la CMF y se avisa.
  // Las cifras las calcula la aplicación con calculo.js y el perfil declarado. Este archivo solo muestra los pasos y los textos.
  function consultaPropia(g, deNuevo) {
    var CP = D.consultaPropia;
    estado('Nivel ' + nivel + ': consulta con datos propios');
    if (!deNuevo) participante(CP.burbuja);
    if (!hooks.perfilListo || !hooks.perfilListo()) {
      ellia(CP.sinIngreso);
      var t = el('div', 'tarjeta sin-marco'); var b = boton(CP.completarPerfil, 'ajustado'); t.appendChild(b); agregar(t);
      esperarClic(b).then(function () {
        if (g !== gen) return;
        inhabilitar(t);
        hooks.completarPerfil(function () { if (g === gen) consultaPropia(g, true); });
      });
      return;
    }
    ellia(R['1.2'].texto);
    var d = {};
    pasoOpciones(CP.tipo, 1).then(function (v) { d.tipo = v; return pasoNumero(CP.monto, 2, false); })
      .then(function (v) { d.monto = v; return pasoNumero(CP.cuotas, 3, false); })
      .then(function (v) { d.cuotas = v; return pasoNumero(CP.tasa, 4, true); })
      .then(function (v) {
        if (g !== gen) return;
        d.referencial = v === null;
        d.tasa = d.referencial ? CP.tasaReferenciaValor : v;
        var res = hooks.resolverConsulta(d);
        if (!res) return;
        D.escenarios[res.id] = res.escenario; esc = res.id; E = res.escenario;
        R = {}; E.respuestas.forEach(function (r) { R[r.id] = r; });
        if (d.referencial) ellia(CP.tasaReferencial);
        nivel1(g);
      });
  }
  function tarjetaPaso(P, n) {
    var t = el('div', 'tarjeta');
    var av = el('div', 'avance'); var seg = el('div', 'segmentos'); seg.setAttribute('aria-hidden', 'true');
    for (var i = 1; i <= 4; i++) seg.appendChild(el('span', i <= n ? 'lleno' : ''));
    av.appendChild(seg); t.appendChild(av);
    t.appendChild(el('h2', null, P.titulo));
    t.appendChild(el('p', null, P.pregunta));
    return t;
  }
  function pasoOpciones(P, n) {
    var t = tarjetaPaso(P, n);
    return new Promise(function (res) {
      t.appendChild(grupoChips(P.opciones.map(function (o) {
        return { etiqueta: o, alClic: function (c) { if (t.classList.contains('terminada')) return; c.setAttribute('aria-pressed', 'true'); inhabilitar(t); res(o); } };
      })));
      agregar(t);
    });
  }
  // Lee un número escrito por la persona. Montos y cuotas: enteros mayores que cero (acepta puntos de miles). Tasa: porcentaje entre 0 y 100.
  function leerNumero(txt, decimal) {
    var s = String(txt).trim().replace(/[\s$%]/g, '');
    if (decimal) { var x = parseFloat(s.replace(',', '.')); return isFinite(x) && x > 0 && x <= 100 ? x : null; }
    s = s.replace(/\./g, '');
    return /^\d+$/.test(s) && parseInt(s, 10) > 0 ? parseInt(s, 10) : null;
  }
  function pasoNumero(P, n, esTasa) {
    var t = tarjetaPaso(P, n);
    var d = el('div', 'dato'); var id = 'dato-propio-' + n + '-' + gen;
    var lab = el('label', null, P.campo); lab.setAttribute('for', id); d.appendChild(lab);
    var fila = el('div', 'con-ayuda');
    var inp = el('input'); inp.id = id; inp.type = 'text'; inp.placeholder = P.ejemplo; inp.autocomplete = 'off';
    inp.setAttribute('inputmode', P.modo);
    fila.appendChild(inp);
    if (esTasa) {
      var q = el('button', 'ayuda', '?'); q.type = 'button'; q.setAttribute('aria-label', 'Más información sobre ' + P.campo);
      q.addEventListener('click', function () { ellia(P.ayudaTexto); });
      fila.appendChild(q);
    }
    d.appendChild(fila); t.appendChild(d);
    t.appendChild(el('p', null, P.ayuda));
    var b = boton(UI.continuar); b.disabled = true; t.appendChild(b);
    var bNo = null;
    if (esTasa) { bNo = boton(P.noLaSe, 'secundario'); t.appendChild(bNo); }
    inp.addEventListener('input', function () { b.disabled = leerNumero(inp.value, esTasa) === null; });
    return new Promise(function (res) {
      function cerrar(v) { inp.readOnly = true; inhabilitar(t); b.remove(); if (bNo) bNo.remove(); res(v); }
      b.addEventListener('click', function () { var v = leerNumero(inp.value, esTasa); if (v !== null) cerrar(v); });
      if (bNo) bNo.addEventListener('click', function () { inp.value = P.noLaSe; cerrar(null); });
      agregar(t).then(function () { inp.focus(); });
    });
  }

  // ---------- texto libre ----------
  var botonEnviar = document.getElementById('enviar');
  campo.addEventListener('input', function () { botonEnviar.disabled = campo.value.trim() === ''; });
  formulario.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var txt = campo.value.trim();
    if (!txt) return;
    campo.value = ''; botonEnviar.disabled = true;
    participante(txt);
    responderLibre(txt);
  });

  // Etapa 5 (ajuste 1): el texto libre se responde con un modelo de lenguaje a través del Worker.
  // Se envían solo los mensajes escritos en esta conversación y las cifras que ya calcularon las reglas. Nunca el nombre ni el correo.
  var conversacion = [];
  function textoDe(x) { return typeof x === 'string' ? x : (x && x.texto) || ''; }
  function contextoActual() {
    if (!tarjetaSim || !E || !E.recorrido || !E.recorrido.simulacion) return 'La persona aún no ha revisado una operación.';
    var S = E.recorrido.simulacion, n = S.numeros || {}, l = [];
    l.push('Operación revisada en la simulación de Ellia.');
    (S.cifras || []).forEach(function (c) { l.push(c.valor + ': ' + c.texto); });
    if (n.aFavor && n.aFavor.length) l.push('A favor: ' + n.aFavor.map(textoDe).join(' '));
    if (n.aConsiderar && n.aConsiderar.length) l.push('A considerar: ' + n.aConsiderar.map(textoDe).join(' '));
    if (n.resumen) l.push(/^Resumen/i.test(n.resumen) ? n.resumen : 'Resumen: ' + n.resumen);
    if (S.nota) l.push('Nota: ' + S.nota);
    return l.join('\n');
  }
  // Etapa 5: "Tengo una duda" invita a escribir la duda en el campo, que ahora responde el modelo de lenguaje.
  function tengoDuda() {
    participante(UI.tengoDuda);
    conversacion.push({ rol: 'persona', texto: UI.tengoDuda }, { rol: 'ellia', texto: UI.invitarDuda });
    return ellia(UI.invitarDuda).then(function () { campo.focus(); });
  }
  function responderLibre(txt) {
    var g = gen;
    var cfg = window.ELLIA_CONFIG || {};
    conversacion.push({ rol: 'persona', texto: txt });
    var cuerpo = JSON.stringify({ mensajes: conversacion.slice(-12), contexto: contextoActual() });
    return enSerie(function () {
      var escribiendo = el('div', 'escribiendo');
      escribiendo.setAttribute('aria-hidden', 'true');
      escribiendo.appendChild(el('span')); escribiendo.appendChild(el('span')); escribiendo.appendChild(el('span'));
      hilo.appendChild(escribiendo); bajar();
      var pedido;
      if (!cfg.urlConversacion || !window.fetch) pedido = Promise.resolve(null);
      else {
        var ctrl = window.AbortController ? new AbortController() : null;
        var reloj = setTimeout(function () { if (ctrl) ctrl.abort(); }, cfg.esperaMaximaMs || 20000);
        pedido = fetch(cfg.urlConversacion, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, signal: ctrl ? ctrl.signal : undefined })
          .then(function (r) { return r.json().then(function (j) { return r.ok && j && typeof j.texto === 'string' && j.texto.trim() ? j.texto.trim() : null; }); })
          .catch(function () { return null; })
          .then(function (t) { clearTimeout(reloj); return t; });
      }
      // La espera mínima mantiene el mismo ritmo que el resto de los mensajes de Ellia.
      return Promise.all([pedido, sleep(D.escenarios[esc].recorrido.demoraEntreMensajesMs)]).then(function (res) {
        escribiendo.remove();
        if (g !== gen) return null;
        var texto = res[0];
        if (!texto) estado('Conversación libre: sin respuesta del Worker, se muestra la respuesta 5.1');
        var partes = texto ? texto.split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean) : lineas(R['5.1'].texto);
        var b = el('div', 'burbuja ellia' + (texto ? ' generada' : ''));
        partes.forEach(function (t) { b.appendChild(el('p', null, t)); });
        hilo.appendChild(b); bajar();
        conversacion.push({ rol: 'ellia', texto: partes.join('\n\n') });
        return b;
      });
    });
  }

  // ---------- interfaz hacia la aplicación ----------
  window.ElliaChat = {
    cargar: function (datos) { D = datos; },
    abrirSimulacion: function (fn) { abrirSim = fn; },
    iniciar: function (op) {
      esc = op.esc === '2' ? '2' : '1';
      modoInicio = op.modo === 'aviso' ? 'aviso' : 'inicio';
      consultaDisponible = !!op.consulta;
      consultaEditable = !!op.editable;
      nivel = op.nivel === 1 || op.nivel === 2 ? op.nivel : 3;
      return iniciar();
    },
    alFin: function (fn) { alFin = fn; },
    configurar: function (h) { hooks = h || {}; },
    construirSimulacion: function (Esc) { return construirSimulacion(Esc, false); },
    // Ajuste 8: la aplicación guarda una copia de la conversación antes de iniciar un chat nuevo.
    instantanea: function () {
      var p = hilo.querySelector('.burbuja.participante p');
      // Los valores escritos en los campos no forman parte del HTML: se copian como atributo para que se vean al releer.
      Array.prototype.forEach.call(hilo.querySelectorAll('input'), function (i) { i.setAttribute('value', i.value); });
      return { html: hilo.innerHTML, esc: esc, conSimulacion: !!tarjetaSim, conContenido: !!p, primerMensaje: p ? p.textContent : '' };
    },
    volverASimulacion: volverASimulacion
  };
})();
