import type { Deal } from "./types";

/**
 * Nombres de las ofertas en el dashboard. Es la misma jerarquía que usa el
 * backend para Telegram (DEAL HUNTER: supabase/functions/_shared/domain/
 * deal-labels.ts): si se cambia un nombre o el orden, se cambia en los dos.
 *
 *   💰 OFERTA URGENTE > ⏰ SUBASTA > 🎮 ESPECIAL GPU > 🎮 GPU DEDICADA > 🔄 2 EN 1 > 🚨 OFERTAZA
 *
 * El encabezado (headline) es la etiqueta de más jerarquía; el resto son chips.
 * "CPU prioritaria" nunca encabeza: es un chip.
 */
export type DealLabelId = "client" | "urgent" | "auction" | "gpuSpecial" | "gpu" | "special" | "great" | "priority";

export interface DealLabel {
  id: DealLabelId;
  emoji: string;
  /** Nombre completo ("OFERTA URGENTE"), para el detalle. */
  name: string;
  /** Nombre corto para filas y tarjetas ("URGENTE"). */
  short: string;
  title: string;
}

const LABELS: Record<DealLabelId, DealLabel> = {
  client: {
    id: "client",
    emoji: "🎯",
    name: "PEDIDO DE CLIENTE",
    short: "PEDIDO",
    title: "Cumple lo que pidió el cliente. La ganancia es con el precio cotizado, 7% de impuesto y envío",
  },
  urgent: {
    id: "urgent",
    emoji: "💰",
    name: "OFERTA URGENTE",
    short: "URGENTE",
    title: "16GB+ de RAM, SSD de 512GB+, CPU buscada y hasta $220",
  },
  auction: { id: "auction", emoji: "⏰", name: "SUBASTA", short: "SUBASTA", title: "Subasta: el precio es el actual, no el final" },
  gpuSpecial: {
    id: "gpuSpecial",
    emoji: "🎮",
    name: "ESPECIAL GPU",
    short: "ESPECIAL GPU",
    title: "Gráfica de diseño (Quadro P620 o mejor): entra hasta $400 aunque pase el tope general. Solo en el dashboard: no se avisa por el bot principal",
  },
  gpu: {
    id: "gpu",
    emoji: "🎮",
    name: "GPU DEDICADA",
    short: "GPU",
    title: "Gráfica dedicada: AutoCAD, render y video. La de diseño es la que más margen deja",
  },
  special: { id: "special", emoji: "🔄", name: "OFERTA 2 EN 1", short: "2 EN 1", title: "Convertible: se usa como laptop y como tablet" },
  great: { id: "great", emoji: "🚨", name: "OFERTAZA", short: "OFERTAZA", title: "Puntaje de 88 o más (unos S/ 850 de ganancia), o 16GB+ a $130 o menos con puntaje de 70 o más" },
  priority: { id: "priority", emoji: "⭐", name: "PRIORITARIA", short: "Prioritaria", title: "i7 de 10.ª, 11.ª o 12.ª, i5 de 12.ª o ThinkPad serie X: lo que más sale" },
};

const HEADLINE_ORDER: DealLabelId[] = ["client", "urgent", "auction", "gpuSpecial", "gpu", "special", "great"];
const CHIP_ORDER: DealLabelId[] = ["client", "urgent", "gpuSpecial", "gpu", "special", "great", "priority", "auction"];

/** Todas las etiquetas que le tocan a la oferta, ya en el orden de jerarquía. */
export function dealLabels(deal: Deal): { headline: DealLabel | null; all: DealLabel[] } {
  const applied = new Set<DealLabelId>();
  if (deal.clientName) applied.add("client");
  if (deal.isUrgent) applied.add("urgent");
  if (deal.isAuction) applied.add("auction");
  if (deal.isGpuSpecial) applied.add("gpuSpecial");
  else if (deal.gpu) applied.add("gpu");
  // Una 2 en 1 de baja prioridad (Dell) no cuenta como oferta 2 en 1.
  if (deal.specialLabel && !deal.specialDemoted) applied.add("special");
  if (deal.isGreatDeal && !deal.isAuction) applied.add("great");
  if (deal.isPriority) applied.add("priority");

  const headlineId = HEADLINE_ORDER.find((id) => applied.has(id) && (id !== "gpu" || deal.isGpuDesign)) ?? null;
  return {
    headline: headlineId ? LABELS[headlineId] : null,
    all: CHIP_ORDER.filter((id) => applied.has(id)).map((id) =>
      id === "client" ? { ...LABELS.client, name: `PARA ${deal.clientName!.toUpperCase()}`, short: `PARA ${deal.clientName!.toUpperCase()}` } : LABELS[id],
    ),
  };
}
