/**
 * Ganancia aproximada en soles: venta estimada menos (precio + envío) × tipo de
 * cambio. La venta la calcula el cazador (est_sale_pen, DEAL HUNTER
 * domain/resale-estimate.ts); el puntaje sale de esta misma cuenta. Envío y
 * cambio son los de default-config.ts (shippingUsd,
 * publishUsdToPenRate): si se cambian allá, se cambian acá.
 */
const SHIPPING_USD = 40;
export const USD_TO_PEN = 3.7;

/** Cómo sale la ganancia, para los textos de ayuda. */
export const PROFIT_HINT = `Ganancia: venta menos precio, envío de $${SHIPPING_USD} y dólar a S/ ${USD_TO_PEN.toFixed(2)}`;

/** null en una subasta: el precio es la puja del momento, no lo que se paga. */
export function estimateProfitPen(salePen: number | null, priceUsd: number | null, isAuction: boolean): number | null {
  if (salePen == null || priceUsd == null || isAuction) return null;
  return Math.round(salePen - (priceUsd + SHIPPING_USD) * USD_TO_PEN);
}

/**
 * Con 50 puntos o menos no se sabe bien qué es (un cargador que nombra la CPU:
 * el cazador le pone ese tope) o tiene varias fallas: su ganancia no es de fiar.
 */
const MIN_TRUSTED_SCORE = 50;

/** De mayor a menor ganancia; lo que no es de fiar va después y lo que no tiene dato, al final. */
export function compareByProfit(
  a: { profitPen: number | null; score: number | null },
  b: { profitPen: number | null; score: number | null },
): number {
  const rank = (d: typeof a) => (d.profitPen == null ? 2 : (d.score ?? 0) <= MIN_TRUSTED_SCORE ? 1 : 0);
  return rank(a) - rank(b) || (b.profitPen ?? 0) - (a.profitPen ?? 0) || (b.score ?? 0) - (a.score ?? 0);
}

export const formatPen = (n: number) => `S/ ${n.toLocaleString("en-US")}`;
