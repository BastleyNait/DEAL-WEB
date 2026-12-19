/**
 * La versión de Facebook del texto de la tienda: sin la nota de descuento ni
 * el control de calidad. Es la misma regla que facebookDescription de
 * DEAL-HUNTER (supabase/functions/_shared/domain/sale-copy.ts): acá se aplica
 * en vivo mientras se edita el texto en el modal Publicar.
 */
const STORE_ONLY_LINE = /^(?:Si compras con descuento|Control de calidad REVOLT)/i;

export function facebookFromStore(storeText: string): string {
  return storeText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !STORE_ONLY_LINE.test(line.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
