/**
 * La versión de Facebook del texto de la tienda: sin el control de calidad. Es la misma regla que facebookDescription de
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

/**
 * Pone (o cambia, o saca si viene vacío) la línea "- Detalle: …" como última
 * de la lista de specs. Sin lista, va antes del cierre.
 */
export function withDetail(text: string, detail: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").filter((l) => !/^- Detalle:/i.test(l.trim()));
  const value = detail.trim().replace(/\s+/g, " ");
  if (!value) return lines.join("\n");
  let last = -1;
  lines.forEach((l, i) => {
    if (/^- /.test(l.trim())) last = i;
  });
  const at = last >= 0 ? last + 1 : Math.max(lines.length - 1, 0);
  lines.splice(at, 0, `- Detalle: ${value}`);
  return lines.join("\n");
}
