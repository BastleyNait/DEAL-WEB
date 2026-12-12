// Qué cuenta como estación de trabajo: mismo criterio que el bot.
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
 * ESPECIAL GPU (gpu_special) entran aparte, como siempre.
 */
export function isWorkstationPick(title: string, gpu: string | null, price: number | null, cpuMatch: string | null): boolean {
  if (!WORKSTATION_TITLE_RE.test(title)) return false;
  if (/^Intel (?:i5|Core Ultra 5)\b/.test(cpuMatch ?? "")) return false;
  const vram = vramOfLabel(gpu);
  if (vram == null) return false;
  return vram >= 4 || (vram >= 2 && price != null && price < 200);
}
