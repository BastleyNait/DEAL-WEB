/**
 * Flyers de laptops: foto recortada en tu PC (DEAL-STUDIO) + plantilla y
 * specs en la nube (/api/flyer). Este módulo arma las specs iniciales a partir
 * de lo que dice la tienda y la URL de la imagen final.
 */

/** Lo mismo que espera api/_lib/flyer-template.ts. */
export interface FlyerSpecs {
  brand: string;
  model: string;
  /** Gancho de arriba a la derecha ("Workstation Pro"); la última palabra va en verde. */
  hook?: string;
  tagline?: string;
  cpu: string;
  cpuDetail?: string;
  ram: string;
  ramDetail?: string;
  storage: string;
  storageDetail?: string;
  screen?: string;
  screenDetail?: string;
  gpu?: string;
  gpuDetail?: string;
  battery?: number;
  charger?: boolean;
  office?: boolean;
  price?: string;
  /** Diseño: "neon" (por defecto, el estilo de la maqueta), "clasica", "vitrina" (fondo claro) o "vitrina-oscura". */
  template?: FlyerTemplate;
  /** Ajustes de la foto de la laptop, de -100 a 100. */
  adjust?: FlyerAdjust;
  /** true: la pantalla queda como en la foto, sin el fondo de REVOLT. */
  plainScreen?: boolean;
}

export type FlyerTemplate = "neon" | "clasica" | "vitrina" | "vitrina-oscura";

export interface FlyerAdjust {
  brightness?: number;
  contrast?: number;
  saturation?: number;
}

export type FlyerStatus = "queued" | "cutting" | "ready" | "failed";

export interface Flyer {
  id: string;
  productId: string | null;
  sourceUrl: string;
  specs: Partial<FlyerSpecs>;
  status: FlyerStatus;
  /** El recorte con el fondo de REVOLT puesto en la pantalla (si se encontró la pantalla). */
  cutoutUrl: string | null;
  /** El recorte tal cual; null si no se encontró la pantalla (cutoutUrl es el único). */
  cutoutPlainUrl: string | null;
  cutoutNote: string | null;
  error: string | null;
  createdAt: string;
  /** URL de la portada subida a la tienda (si este flyer es la portada de una laptop). */
  coverUrl: string | null;
  coverProductId: string | null;
  /** Las specs con las que se armó esa portada. */
  coverSpecs: Partial<FlyerSpecs> | null;
}

export interface CoverResult {
  coverUrl: string;
  slug: string;
  /** La laptop ya estaba publicada en Facebook: ese aviso no cambia solo. */
  facebookPosted: boolean;
}

/** Una laptop de la tienda con lo necesario para su flyer. */
export interface FlyerSource {
  productId: string;
  name: string;
  brand: string | null;
  processor: string | null;
  ram: string | null;
  storage: string | null;
  display: string | null;
  batteryHealth: number | null;
  gpu: string | null;
  price: number;
  currency: string;
  images: string[];
  descriptionText: string;
}

export interface StudioStatus {
  online: boolean;
  working: boolean;
}

export interface FlyerClient {
  list(): Promise<Flyer[]>;
  source(productId: string): Promise<FlyerSource>;
  create(input: { sourceUrl: string; productId?: string; specs: Partial<FlyerSpecs> }): Promise<string>;
  save(id: string, specs: Partial<FlyerSpecs>): Promise<void>;
  retry(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Sube una foto propia al bucket y devuelve su URL pública. */
  upload(file: File): Promise<string>;
  studioStatus(): Promise<StudioStatus>;
  /** Arma el flyer en la nube y lo deja como primera foto de la laptop en la tienda. */
  setCover(id: string, productId?: string): Promise<CoverResult>;
  removeCover(id: string): Promise<void>;
}

/** Los campos sin los que la plantilla no arma el flyer. */
export const REQUIRED: (keyof FlyerSpecs)[] = ["brand", "model", "cpu", "ram", "storage"];

export function missingFields(specs: Partial<FlyerSpecs>): (keyof FlyerSpecs)[] {
  return REQUIRED.filter((k) => !String(specs[k] ?? "").trim());
}

const FLYER_API = (import.meta.env?.VITE_FLYER_API as string | undefined) ?? "/api/flyer";

/** URL de la imagen final (la arma la nube). La misma URL siempre da la misma imagen. */
export function flyerImageUrl(specs: Partial<FlyerSpecs>, cutoutUrl: string): string {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(specs)) {
    if (v === "" || v == null || v === false) continue;
    if (k === "adjust") {
      const adjust = Object.fromEntries(Object.entries(v as FlyerAdjust).filter(([, n]) => Number(n)));
      if (Object.keys(adjust).length) clean.adjust = adjust;
      continue;
    }
    clean[k] = typeof v === "string" ? v.trim() : v;
  }
  const json = JSON.stringify({ s: clean, c: cutoutUrl });
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${FLYER_API}?d=${b64}`;
}

/** El recorte que va en el flyer según la casilla "Fondo REVOLT en la pantalla". */
export function cutoutFor(f: Flyer, specs: Partial<FlyerSpecs>): string | null {
  return specs.plainScreen && f.cutoutPlainUrl ? f.cutoutPlainUrl : f.cutoutUrl;
}

/** true si la portada se armó con otras specs (o ajustes) que las de ahora. */
export function coverIsStale(f: Flyer, specs: Partial<FlyerSpecs>): boolean {
  if (!f.coverUrl || !f.coverSpecs) return false;
  const norm = (x: Partial<FlyerSpecs>) => new URL(flyerImageUrl(x, "x"), "http://x").searchParams.get("d");
  return norm(f.coverSpecs) !== norm(specs);
}

export function fileNameFor(specs: Partial<FlyerSpecs>): string {
  const base = `revolt-${specs.brand ?? ""}-${specs.model ?? "laptop"}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base}.png`;
}

// ---- Specs iniciales desde la tienda -----------------------------------------

/** Líneas de modelo que se reconocen en el nombre o la descripción. */
const MODEL_PATTERNS: { re: RegExp; brand: string; model: (m: RegExpMatchArray) => string }[] = [
  {
    re: /\bthink\s*pad\s+([a-z]{1,2}\d{1,3}[a-z]?(?:\s*(?:gen|g)\s*\d{1,2}[a-z]?)?(?:\s+yoga)?)/i,
    brand: "Lenovo ThinkPad",
    model: (m) => tidyGen(m[1]),
  },
  { re: /\bthink\s*pad\s+(yoga\s+[a-z0-9]+(?:\s*(?:gen|g)\s*\d)?)/i, brand: "Lenovo ThinkPad", model: (m) => tidyGen(m[1]) },
  { re: /\bthink\s*book\s+(1[3-6]\s*g\d{1,2}(?:\s+[a-z]{3})?)/i, brand: "Lenovo ThinkBook", model: (m) => m[1].toUpperCase().replace(/\s+/g, " ") },
  { re: /\blatitude\s+(\d{4}(?:\s*2[\s-]in[\s-]1)?)/i, brand: "Dell Latitude", model: (m) => m[1] },
  { re: /\bprecision\s+(\d{4})/i, brand: "Dell Precision", model: (m) => m[1] },
  { re: /\belitebook\s+((?:x360\s+)?\d{3,4}\s*g\d{1,2})/i, brand: "HP EliteBook", model: (m) => m[1].toUpperCase().replace("X360", "x360") },
  {
    re: /\bzbook\s+((?:firefly|power|studio|fury|create)\s+)?(1[457]u?\s*)?g(\d{1,2})/i,
    brand: "HP ZBook",
    model: (m) => `${cap(m[1]?.trim() ?? "")} ${m[2]?.trim() ?? ""} G${m[3]}`.replace(/\s+/g, " ").trim(),
  },
  { re: /\bprobook\s+(\d{3}\s*g\d{1,2})/i, brand: "HP ProBook", model: (m) => m[1].toUpperCase() },
  { re: /\b(?:dynabook|portégé|portege|tecra)\s+([a-z]\d{2,3}[\w-]*)/i, brand: "Dynabook", model: (m) => m[1].toUpperCase() },
  { re: /\bsurface\s+(laptop\s+\d|pro\s+\d+|book\s+\d)/i, brand: "Microsoft Surface", model: (m) => cap(m[1]) },
];

function cap(s: string) {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** "l14 GEN 2" → "L14 Gen 2" */
function tidyGen(s: string) {
  return s
    .replace(/\s*(?:gen|g)\s*(\d{1,2}[a-z]?)$/i, " Gen $1")
    .replace(/^([a-z]{1,2}\d)/i, (m) => m.toUpperCase())
    .replace(/\byoga\b/i, "Yoga")
    .trim();
}

function findModel(text: string, fallbackBrand: string | null): { brand: string; model: string } {
  for (const p of MODEL_PATTERNS) {
    const m = text.match(p.re);
    if (m) return { brand: p.brand, model: p.model(m) };
  }
  return { brand: fallbackBrand ?? "", model: "" };
}

function cpuOf(processor: string | null, text: string): { cpu: string; cpuDetail?: string } {
  const p = processor ?? "";
  // i7-1165G7, i7-10750H, i9-12900HX: el sufijo puede terminar en número.
  const number = text.match(/\b(i[3579])[\s-]?(\d{4,5}[a-z][a-z0-9]{0,2}|\d{4,5})\b/i);
  const ryzen = `${p} ${text}`.match(/\bryzen\s*([3579])\s*(pro\s*)?(\d{4}[a-z]{0,2})?/i);
  if (/ryzen/i.test(p) || (!/intel/i.test(p) && ryzen)) {
    return {
      cpu: `AMD Ryzen ${ryzen?.[1] ?? ""}${ryzen?.[2] ? " PRO" : ""}`.trim(),
      cpuDetail: ryzen?.[3] ? ryzen[3].toUpperCase() : undefined,
    };
  }
  const family = p.match(/\bi([3579])\b/i)?.[1] ?? number?.[1]?.slice(1);
  const gen = p.match(/(\d{1,2})\s*(?:\.ª|ª|th|va|ma|na|ra|da)?\s*(?:gen|generaci)/i)?.[1];
  const model = number ? `${number[1].toLowerCase()}-${number[2].toUpperCase()}` : null;
  const detail = [gen ? `${gen}.ª gen` : null, model].filter(Boolean).join(" · ");
  return {
    cpu: family ? `Intel Core i${family}` : p.replace(/\s*\(.*\)\s*/, "").trim(),
    cpuDetail: detail || undefined,
  };
}

function screenOf(display: string | null, text: string): { screen?: string; screenDetail?: string } {
  const size = (display ?? "").match(/(\d{2}(?:[.,]\d)?)/)?.[1] ?? text.match(/\b(1[1-7](?:[.,]\d)?)\s*(?:"|''|”|pulg|in\b)/i)?.[1];
  if (!size) return {};
  const fhd = /full\s*hd|fhd|1920\s*x\s*1080|1080p/i.test(text);
  const touch = /t[aá]ctil|touch/i.test(text);
  const ips = /\bips\b/i.test(text);
  return {
    screen: `${size.replace(",", ".")}"${fhd ? " Full HD" : ""}`,
    screenDetail: [ips ? "IPS" : null, touch ? "Táctil" : null].filter(Boolean).join(" · ") || undefined,
  };
}

/** Gráfica dedicada dicha en el texto ("gráficos dedicados NVIDIA Quadro P620 de 4GB"). */
const GPU_RE =
  /\b((?:NVIDIA\s+)?(?:Quadro\s+|GeForce\s+)?(?:RTX\s*A?\d{3,4}(?:\s*Ti)?|GTX\s*\d{3,4}(?:\s*Ti)?|MX\s*\d{3}|Quadro\s+[TPMK]\d{3,4}|[TPA]\d{3,4}(?=\s+(?:de\s+)?\d{1,2}\s?GB))|AMD\s+Radeon\s+(?:Pro\s+)?[A-Z]?\d{3,4}[A-Z]?)(?:\s+(?:de\s+)?(\d{1,2})\s?GB)?/i;

function gpuFromText(text: string): string | null {
  const m = text.match(GPU_RE);
  if (!m) return null;
  const name = /^(?:quadro|geforce|rtx|gtx|mx|[tpa]\d)/i.test(m[1]) ? `NVIDIA ${m[1]}` : m[1];
  return m[2] ? `${name} ${m[2]}GB` : name;
}

/**
 * RTX 3000/4000/5000/6000/8000 son Quadro: las GeForce terminan en 50-90. La
 * tienda puede traerlas como "GeForce RTX 3000" o "RTX 3000" a secas. Las
 * "Ada" son profesionales pero ya no llevan la marca Quadro.
 */
export function fixGpuName(gpu: string): string {
  return gpu
    .replace(/\b(?:nvidia\s+)?(?:geforce\s+)?rtx\s*(\d{3,4})\s+ada\b/i, "NVIDIA RTX $1 Ada")
    .replace(/\b(?:nvidia\s+)?(?:(?:geforce|quadro)\s+)?rtx\s*([34568]000)\b(?!\s*ada)/i, "NVIDIA Quadro RTX $1");
}

/** Gráficas profesionales (Quadro, RTX A, T/P de NVIDIA, Radeon Pro): las de una workstation. */
function isProGpu(gpu: string | null): boolean {
  return !!gpu && /quadro|rtx\s*a\d|\bada\b|\b[tp]\d{3,4}\b|radeon\s+pro/i.test(gpu);
}

// ---- Series de ThinkPad: gancho y enfoque comercial -----------------------

export interface ThinkPadSeries {
  series: string;
  /** Título gancho del flyer. */
  hook: string;
  /** Frase corta bajo el título. */
  focus: string;
  idealClient: string;
  highlights: string[];
}

/** La guía comercial del dueño, por serie (de la más específica a la más general). */
export const THINKPAD_SERIES: (ThinkPadSeries & { re: RegExp })[] = [
  {
    re: /^x1\b/i,
    series: "X1",
    hook: "Gama Premium",
    focus: "Máxima distinción, ligereza extrema y acabados top",
    idealClient: "Gerentes, directivos, usuarios exigentes",
    highlights: ["Materiales de alta ingeniería", "Peso pluma", "Pantalla y diseño superior"],
  },
  {
    re: /^p\d/i,
    series: "P",
    hook: "Workstation Pro",
    focus: "Potencia bruta para proyectos exigentes",
    idealClient: "Ingenieros, arquitectos, diseñadores, editores",
    highlights: ["Gráficos dedicados de alto nivel", "Rendimiento extremo", "Certificada para CAD, 3D y render"],
  },
  {
    re: /^t\d/i,
    series: "T",
    hook: "Estándar Corporativo",
    focus: "La favorita de las empresas por su resistencia",
    idealClient: "Ejecutivos, analistas, trabajo intensivo",
    highlights: ["Construcción ultra resistente", "Batería de larga duración", "Seguridad de nivel empresarial"],
  },
  {
    re: /^x\d/i,
    series: "X",
    hook: "Movilidad Total",
    focus: "Compacta, ligera y lista para cualquier lugar",
    idealClient: "Consultores, viajeros, trabajo en movimiento",
    highlights: ["Súper liviana y fácil de llevar", "Formato compacto", "Gran autonomía fuera de oficina"],
  },
  {
    re: /^l\d/i,
    series: "L",
    hook: "Productividad Smart",
    focus: "Equilibrio perfecto entre potencia y versatilidad",
    idealClient: "Profesionales, oficinas, trabajo híbrido",
    highlights: ["Gran capacidad de ampliación (RAM/SSD)", "Fluidez constante", "Resistente al uso diario"],
  },
  {
    re: /^e\d/i,
    series: "E",
    hook: "Esencial Business",
    focus: "Rendimiento confiable para el día a día",
    idealClient: "Estudiantes, emprendedores, home office",
    highlights: ["Teclado legendario ThinkPad", "Rápida para multitarea", "Diseño moderno y ágil"],
  },
];

/** La serie de un ThinkPad por su modelo ("P15s Gen 2" → P, "X1 Yoga" → X1). */
export function thinkPadSeries(brand: string, model: string): ThinkPadSeries | null {
  if (!/think\s*pad/i.test(brand) && !/think\s*pad/i.test(model)) return null;
  const m = model.replace(/^\s*think\s*pad\s*/i, "").trim();
  const hit = THINKPAD_SERIES.find((x) => x.re.test(m));
  if (!hit) return null;
  const { re: _re, ...series } = hit;
  return series;
}

export function specsFromStore(src: FlyerSource): Partial<FlyerSpecs> {
  const text = `${src.name}\n${src.descriptionText}`;
  const { brand, model } = findModel(text, src.brand);
  const ddr = text.match(/\bddr\s?([345])\b/i);
  const storage = src.storage ?? "";
  // La gráfica integrada (Intel UHD/Iris, Radeon Graphics) no va como "dedicada".
  const storeGpu = src.gpu && !/\b(uhd|iris|hd graphics|integrad)|^amd radeon graphics$|^radeon graphics$/i.test(src.gpu.trim()) ? src.gpu : null;
  const rawGpu = storeGpu ?? gpuFromText(src.descriptionText);
  const gpu = rawGpu && fixGpuName(rawGpu);
  const gpuVram = gpu?.match(/(\d{1,2})\s?GB/i)?.[1];
  const series = thinkPadSeries(brand, model);
  return {
    brand,
    model,
    hook: series?.hook,
    tagline: series
      ? series.focus
      : isProGpu(gpu)
      ? "Workstation para diseño, AutoCAD y render"
      : gpu
        ? "Con gráfica dedicada para diseño y edición"
        : "Para trabajo, universidad y programación",
    ...cpuOf(src.processor, text),
    ram: (src.ram ?? "").replace(/\s*ram\s*$/i, ""),
    ramDetail: ddr ? `DDR${ddr[1]}` : undefined,
    storage: storage && !/ssd|hdd|nvme/i.test(storage) ? `${storage} SSD` : storage,
    storageDetail: /nvme/i.test(text) ? "NVMe" : undefined,
    ...screenOf(src.display, text),
    gpu: gpu ? gpu.replace(/\s*\d{1,2}\s?GB\b/i, "").trim() : undefined,
    gpuDetail: gpuVram ? `${gpuVram}GB de video` : undefined,
    battery: src.batteryHealth ?? undefined,
    // Las laptops de la tienda se venden con su cargador: viene marcado.
    charger: true,
  };
}

export function priceText(src: Pick<FlyerSource, "price" | "currency">): string {
  const symbol = src.currency === "PEN" ? "S/" : src.currency === "USD" ? "$" : src.currency;
  return `${symbol} ${Math.round(src.price).toLocaleString("en-US")}`;
}
