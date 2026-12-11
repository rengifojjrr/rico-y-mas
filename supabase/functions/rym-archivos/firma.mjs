/* =========================================================================
   Rico y Más — Qué es de verdad un archivo, por sus primeros bytes
   -------------------------------------------------------------------------
   El tipo que declara el navegador (y que Storage guarda como mimetype) lo
   escribe quien sube: no prueba nada. Esta función mira la firma de los
   primeros 16 bytes y dice cuál de los tipos que admite Rico y Más es, o
   'desconocido'. rym_archivo_confirmar solo acepta el archivo si la firma
   coincide con el tipo declarado (y ese tipo está permitido para su
   propósito): una página web, un SVG o un script con nombre de foto o de
   PDF se descartan y se borran.

   La usan la función de borde rym-archivos (Deno) y su gemela de la
   pasarela local (Node): el mismo código en los dos lados.
   ========================================================================= */

export const BYTES_FIRMA = 16;

function empieza(b, firma, desde = 0) {
  if (b.length < desde + firma.length) return false;
  for (let i = 0; i < firma.length; i++) if (b[desde + i] !== firma[i]) return false;
  return true;
}
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));

export function tipoReal(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (empieza(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (empieza(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (empieza(b, ascii('RIFF')) && empieza(b, ascii('WEBP'), 8)) return 'image/webp';
  if (empieza(b, ascii('%PDF-'))) return 'application/pdf';
  if (empieza(b, ascii('ftyp'), 4)) return 'video/mp4';
  return 'desconocido';
}
