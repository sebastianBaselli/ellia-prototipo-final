/* Prototipo final (v2), envío del aviso con Pushcut. Parte del prototipo 4.
   Etapa 6: la notificación es urgente (isTimeSensitive) solo en el nivel 3, como define el capítulo 9. En los niveles 1 y 2 es normal.
   Programa la notificación del escenario 2 con el retraso de Pushcut (requiere Automation Server Extended).
   La clave (API-Key) se recibe como argumento desde el panel, se usa en esta llamada y no se guarda en ningún lugar:
   ni en el código, ni en localStorage, ni en la dirección. Los textos de la notificación (A01) y su nivel urgente
   se definen en la app de Pushcut con el nombre indicado; aquí solo se envían el retraso, la urgencia y el destino al tocar. */
(function (raiz) {
  'use strict';
  var BASE = 'https://api.pushcut.io/v1/notifications/';

  // Convierte segundos en el texto de retraso de Pushcut ("30s", "1m 30s"). Pushcut acepta de 5 segundos en adelante.
  function formatoRetraso(segundos) {
    var s = Math.round(Number(segundos));
    if (!isFinite(s) || s < 5) throw new Error('El retraso debe ser de 5 segundos o más.');
    var m = Math.floor(s / 60), r = s % 60, t = [];
    if (m) t.push(m + 'm');
    if (r) t.push(r + 's');
    return t.join(' ');
  }

  function armarPeticion(o) {
    if (!o || !o.clave) throw new Error('Falta la clave de Pushcut.');
    if (!o.nombre) throw new Error('Falta el nombre de la notificación.');
    var cuerpo = { delay: formatoRetraso(o.retrasoSegundos), isTimeSensitive: o.urgente !== false };
    if (o.urlDestino) cuerpo.defaultAction = { url: o.urlDestino };
    return {
      url: BASE + encodeURIComponent(o.nombre),
      opciones: {
        method: 'POST',
        headers: { 'API-Key': o.clave, 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo)
      },
      cuerpo: cuerpo
    };
  }

  // Devuelve una promesa con { ok, mensaje }. Nunca incluye la clave en el mensaje.
  function programar(o, fetchFn) {
    var p;
    try { p = armarPeticion(o); } catch (e) { return Promise.resolve({ ok: false, mensaje: e.message }); }
    var f = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) return Promise.resolve({ ok: false, mensaje: 'Este navegador no puede enviar la solicitud.' });
    return f(p.url, p.opciones).then(function (r) {
      return r.text().then(function (t) {
        if (r.status === 200 || r.status === 202) return { ok: true, mensaje: 'Aviso ' + (p.cuerpo.isTimeSensitive ? 'urgente' : 'normal') + ' programado con ' + p.cuerpo.delay + ' de retraso.' };
        var detalle = t || '';
        try { var j = JSON.parse(t); if (j && j.error) detalle = j.error; } catch (e) {}
        if (r.status === 401) detalle = 'La clave no fue aceptada.';
        else if (r.status === 404) detalle = 'No existe una notificación con ese nombre en Pushcut.';
        return { ok: false, mensaje: 'Pushcut respondió ' + r.status + (detalle ? ': ' + detalle : '.') };
      });
    }, function () {
      return { ok: false, mensaje: 'No se pudo conectar con Pushcut. Puede ser la conexión o que el navegador bloqueó la solicitud (CORS).' };
    });
  }

  var api = { formatoRetraso: formatoRetraso, armarPeticion: armarPeticion, programar: programar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.ElliaPushcut = api;
})(typeof window !== 'undefined' ? window : this);
