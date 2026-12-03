/* Prototipo 4, plantillas de texto. Borrador v0.1.
   Los textos aprobados de la conversación (data/respuestas.json) llevan marcadores entre llaves, por ejemplo {cuota}.
   Este módulo calcula el valor de cada marcador con js/calculo.js, a partir de los datos de data/escenarios.json,
   y los reemplaza. Si algún marcador no tiene valor, falla con un error para que no llegue texto incompleto al participante. */
(function (raiz) {
  'use strict';

  function cifrasDe(C, perfil, operacion) {
    var r = C.calcular(perfil, operacion);
    return {
      ingreso: C.pesos(r.ingreso),
      gastosVariables: C.pesos(r.gastosVariables),
      monto: C.pesos(operacion.monto),
      cuotas: String(operacion.cuotas),
      // Una decimal, como en la Tabla 36 (32,0%), o dos si la tasa las tiene (31,85% de la CMF).
      tasaAnual: C.porcentaje(operacion.tasaAnualPorcentaje, Math.round(operacion.tasaAnualPorcentaje * 100) % 10 ? 2 : 1),
      tasaMensual: C.porcentaje(r.tasaMensualPorcentaje, 3),
      cuota: C.pesos(r.cuota),
      total: C.pesos(r.total),
      costo: C.pesos(r.costo),
      compromisosDePago: C.pesos(r.compromisosDePago),
      cuotasDeudas: C.pesos(r.cuotasDeudas),
      margenPrevio: C.pesos(r.margenPrevio),
      margen: C.pesos(r.margenConCuota),
      compromisosPrevios: C.pesos(r.compromisosPrevios),
      compromisosConCuota: C.pesos(r.compromisosConCuota),
      pesoPrevio: C.porcentaje(r.pesoPrevioPorcentaje, 1),
      pesoConCuota: C.porcentaje(r.pesoConCuotaPorcentaje, 1)
    };
  }

  function resolver(valor, cifras) {
    if (typeof valor === 'string') {
      return valor.replace(/\{(\w+)\}/g, function (m, k) {
        if (cifras[k] === undefined) throw new Error('Marcador sin valor: ' + m + ' en "' + valor.slice(0, 60) + '"');
        return cifras[k];
      });
    }
    if (Array.isArray(valor)) return valor.map(function (x) { return resolver(x, cifras); });
    if (valor && typeof valor === 'object') {
      var o = {};
      Object.keys(valor).forEach(function (k) { o[k] = resolver(valor[k], cifras); });
      return o;
    }
    return valor;
  }

  var api = { cifrasDe: cifrasDe, resolver: resolver };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.ElliaPlantillas = api;
})(typeof window !== 'undefined' ? window : this);
