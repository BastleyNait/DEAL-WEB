/**
 * El texto de una publicación, del lado del dashboard: la línea "Detalle" que
 * se agrega desde el modal y la versión para Facebook Marketplace.
 *
 * Los plazos tienen que coincidir con WARRANTY_MONTHS y DISCOUNT_WARRANTY_DAYS
 * del backend (deal-hunter, supabase/functions/_shared/domain/listing-title.ts),
 * que es donde se arma la descripción.
 */
export const WARRANTY_MONTHS = 6;
export const DISCOUNT_WARRANTY_DAYS = 30;

export const STORE_BASE_URL = "https://revolt-laptops.com";

const DETAIL_PREFIX = "- Detalle:";
const DISCOUNT_RE = /descuento|cup[oó]n/i;

/**
 * Pone (o cambia, o saca si viene vacío) la línea "- Detalle: …" como última
 * línea de la lista de specs. Sin lista, va antes de "Envíos…" o al final.
 */
export function applyDetail(description: string, detail: string): string {
  const lines = description.split("\n").filter((line) => !line.trim().startsWith(DETAIL_PREFIX));
  const text = detail.replace(/\s+/g, " ").trim();
  if (!text) return lines.join("\n");

  const line = `${DETAIL_PREFIX} ${text}`;
  let lastItem = -1;
  lines.forEach((l, i) => {
    if (l.trim().startsWith("- ")) lastItem = i;
  });
  if (lastItem >= 0) {
    lines.splice(lastItem + 1, 0, line);
  } else {
    const shipping = lines.findIndex((l) => /^env[ií]os/i.test(l.trim()));
    if (shipping >= 0) lines.splice(shipping, 0, line, "");
    else lines.push("", line);
  }
  return lines.join("\n");
}

/**
 * El texto para Facebook: el mismo de la tienda sin la línea de la garantía
 * con descuento (en Facebook solo van los 6 meses) y con "Más fotos:" al final.
 * Es lo mismo que hace el backend al sincronizar el aviso (facebookDescription
 * + withStoreLink), para poder copiarlo desde el modal.
 */
export function facebookText(description: string, storeUrl: string | null): string {
  const body = description
    .split("\n")
    .filter((line) => !(/garant[ií]a/i.test(line) && DISCOUNT_RE.test(line)) && !line.startsWith("Más fotos:"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!storeUrl) return body;
  const sep = /env[ií]os/i.test(body.split("\n").pop() ?? "") ? "\n" : "\n\n";
  return `${body}${sep}Más fotos: ${storeUrl}`;
}
