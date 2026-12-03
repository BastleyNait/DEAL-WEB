/**
 * Puntaje de estación de trabajo (ESPECIAL GPU): relativo a la clase de la
 * gráfica y al precio. El puntaje general casi no mira ninguna de las dos (el
 * precio pesa 10% y todo lo que pasa de $200 ya saca 0 ahí), así que una T550
 * a $495 sacaba 100 y una P15v con P620 a menos de $200 —la mejor compra
 * hasta ahora— sacaba menos.
 *
 *   75%  precio contra la banda de su clase (100 en "buen precio" o menos, 0 en "caro" o más)
 *   25%  puntaje general (CPU, RAM, disco, estado)
 *
 * La clase de la gráfica pesa a través de la banda: una de entrada (P620) a
 * su buen precio vale tanto como una alta (RTX A2000) al suyo. La referencia
 * es una compra real: P15v con P620 4GB a $199, de las que más ganancia
 * dejaron, tiene que dar ~95-100 (da 98). Antes daba 76 y la clase sumaba
 * apenas 4 puntos a la P620.
 *
 * Bandas sacadas de los precios de compra directa vistos en eBay (nov 2026):
 * entrada, mediana $240 y p10 $160; media, mediana $390.
 *
 * COPIA de DEAL HUNTER/supabase/functions/_shared/domain/workstation-score.ts
 * (lo usa el bot de estaciones): si se cambia allá, se cambia acá.
 */
export type GpuClass = 1 | 2 | 3 | 4;

const CLASS_RES: [GpuClass, RegExp][] = [
  [4, /rtx a[3-5]\d{3}|quadro rtx [45]000|rtx (?:2070|2080|3070|3080|40[6-9]0)|p[45]200/i],
  [3, /rtx a2000|quadro rtx 3000|t2000|p3200|rtx (?:2060|3060|4050)|gtx 10[78]0/i],
  [2, /t1000|t1200|p1000|p2000|rtx a1000|\ba500|gtx 1660|rtx (?:3050|2050)|gtx 1060|gtx 1650 ti/i],
];

/** Clase de la gráfica por su nombre guardado. "Según el modelo" (no se sabe cuál) va como entrada. */
export function gpuClass(label: string | null): GpuClass {
  if (!label) return 1;
  for (const [c, re] of CLASS_RES) if (re.test(label)) return c;
  return 1;
}

/** [buen precio, caro] por clase. */
const PRICE_BANDS: Record<GpuClass, [number, number]> = {
  1: [200, 300],
  2: [250, 450],
  3: [300, 500],
  4: [380, 600],
};

/**
 * En una subasta el precio es la puja actual, no el final: haría parecer todo
 * una ganga. Ahí la parte de precio va neutra (la mitad) hasta que cierre.
 */
export function workstationScore(
  price: number | null,
  gpuLabel: string | null,
  baseScore: number | null,
  isAuction = false,
): number {
  const cls = gpuClass(gpuLabel);
  const [good, bad] = PRICE_BANDS[cls];
  const priceValue = isAuction ? 0.5 : price == null ? 0 : Math.max(0, Math.min(1, (bad - price) / (bad - good)));
  const score = 75 * priceValue + 0.25 * (baseScore ?? 0);
  return Math.round(Math.max(0, Math.min(100, score)));
}

// --- Qué cuenta como estación de trabajo (mismo criterio que el bot) ---
// COPIA de DEAL HUNTER: WORKSTATION_TITLE_PATTERN (workstation-models.ts),
// vramOfLabel / TYPICAL_VRAM_GB (dedicated-gpu.ts) y el filtro de
// notifyWorkstations (hunt-service.ts). Si se cambia allá, se cambia acá.
const WORKSTATION_TITLE_RE =
  /\bthink\s*pad\s*p\d|\bp1[4-7][sv]?\s*(?:gen|g)\s*\d|\bp1\s*gen\s*\d|\b(?:lenovo|thinkpad)\b.*\bp[57][23]\b|\bzbook\b|\bprecision\b/i;

const TYPICAL_VRAM_GB: Record<string, number> = {
  P520: 2, P620: 4, P1000: 4, P2000: 4, T500: 4, T550: 4, T600: 4, T1000: 4, T1200: 4, T2000: 4,
  A500: 4, A1000: 4, A2000: 4, "GTX 1650": 4, "GTX 1650 TI": 4, "GTX 1660 TI": 6, "RTX 2050": 4, "RTX 3050": 4,
  "RTX 3060": 6, "RTX 3070": 8, "RTX 3080": 8, "GTX 1050 TI": 4, "GTX 1060": 6, "GTX 1070": 8,
  "GTX 1660": 6, "RTX 2060": 6, "RTX 3000": 6, "RTX 4000": 8, "RTX 5000": 16, A3000: 6, A4000: 8, A5000: 16, P3200: 6, P4200: 8, P5200: 16, "RTX 2070": 8, "RTX 2080": 8, "RTX 4050": 6, "RTX 4060": 8, "RTX 4070": 8, MX250: 2, MX330: 2, MX350: 2, MX450: 2, MX550: 2, "WX 3200": 4,
};

export function vramOfLabel(label: string | null): number | null {
  if (!label) return null;
  const said = label.match(/(\d{1,2})\s?GB\b/i);
  if (said) return Number(said[1]);
  const key = label.replace(/^NVIDIA (?:Quadro |RTX |GeForce )?|^AMD Radeon (?:Pro )?/i, "").toUpperCase().trim();
  return TYPICAL_VRAM_GB[key] ?? null;
}

/**
 * ThinkPad P / ZBook / Precision con gráfica dedicada de 4GB o más (2GB solo
 * bajo $200) y sin i5 ni Core Ultra 5: lo que avisa el bot de estaciones. Las
 * ESPECIAL GPU (gpu_special) entran aparte, como siempre. Sin esto una ZBook
 * Firefly G7 con P520 4GB a $150 llegaba al bot con 94 y en el dashboard
 * quedaba en la mesa común con 77.
 */
export function isWorkstationPick(title: string, gpu: string | null, price: number | null, cpuMatch: string | null): boolean {
  if (!WORKSTATION_TITLE_RE.test(title)) return false;
  if (/^Intel (?:i5|Core Ultra 5)\b/.test(cpuMatch ?? "")) return false;
  const vram = vramOfLabel(gpu);
  if (vram == null) return false;
  return vram >= 4 || (vram >= 2 && price != null && price < 200);
}
