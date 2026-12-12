/**
 * Ganancia aproximada en soles: venta estimada menos (precio + flete) × tipo de
 * cambio. La venta la calcula el cazador (est_sale_pen, DEAL HUNTER
 * domain/resale-estimate.ts); el puntaje sale de esta misma cuenta. Flete y
 * cambio son los de default-config.ts (publishMarkupFlatUsd,
 * publishUsdToPenRate): si se cambian allá, se cambian acá.
 */
const FREIGHT_USD = 40;
const USD_TO_PEN = 3.7;

/** null en una subasta: el precio es la puja del momento, no lo que se paga. */
export function estimateProfitPen(salePen: number | null, priceUsd: number | null, isAuction: boolean): number | null {
  if (salePen == null || priceUsd == null || isAuction) return null;
  return Math.round(salePen - (priceUsd + FREIGHT_USD) * USD_TO_PEN);
}

export const formatPen = (n: number) => `S/ ${n.toLocaleString("en-US")}`;
