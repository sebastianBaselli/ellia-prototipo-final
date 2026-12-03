/* Prototipo final (v2), configuración de la conversación libre (etapa 5, ajuste 1).
   urlConversacion: dirección del Worker de Cloudflare que conecta con el modelo de lenguaje. La clave del modelo vive solo en Cloudflare, nunca aquí.
   Si se deja vacía, o si el Worker no responde dentro de esperaMaximaMs, Ellia muestra la respuesta 5.1. */
window.ELLIA_CONFIG = {
  urlConversacion: 'https://ellia-conversacion.sebaselli10.workers.dev/',
  esperaMaximaMs: 20000
};
