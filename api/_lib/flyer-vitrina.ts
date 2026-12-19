/**
 * Plantilla "Vitrina" (clara) y "Vitrina oscura": fondo claro u oscuro, todo junto y sin tarjetas. Arriba la marca
 * y el modelo en grande, la laptop al centro, las specs en una sola fila
 * separadas por líneas finas, dos etiquetas, el precio y el pie con la web y
 * el WhatsApp entre dos líneas. Sigue el estilo de los flyers de vitrina que
 * le gustaron al dueño, con los colores de REVOLT.
 *
 * Igual que las otras: solo se afirma lo que se sabe del equipo (cargador y
 * Office solo si se marcan; si un dato falta, no sale).
 */
import { div, h, SIZE, type FlyerImage, type FlyerNode, type FlyerSpecs } from "./flyer-template.ts";

/** Tiene que coincidir con WARRANTY_MONTHS de REVOLT-LAP (src/lib/config/site.ts). */
const WARRANTY_MONTHS = 6;
const STORE_DOMAIN = "revolt-laptops.com";
const WHATSAPP = "987 505 764";

type Theme = { ink: string; soft: string; green: string; deep: string; rule: string; pillBg: string; pillShadow: string; base: string; markOpacity: number };

/** Clara (por defecto) y oscura: la misma distribución, cambian solo los colores. */
const THEMES: Record<"light" | "dark", Theme> = {
  light: {
    ink: "#0B1511", soft: "#3A4A43", green: "#12B480", deep: "#0A8F64", rule: "rgba(11,21,17,0.22)",
    pillBg: "rgba(255,255,255,0.85)", pillShadow: "0 3px 10px rgba(11,21,17,0.12)", base: "#F3F7F5", markOpacity: 0.05,
  },
  dark: {
    ink: "#F4F6F5", soft: "#B9C2BE", green: "#3EF0B0", deep: "#3EF0B0", rule: "rgba(242,251,247,0.28)",
    pillBg: "rgba(0,0,0,0.7)", pillShadow: "0 0 12px rgba(18,180,128,0.25)", base: "#050606", markOpacity: 0.05,
  },
};
// Se fija al empezar cada flyer (el armado es sincrónico, no se pisa entre pedidos).
let V: Theme = THEMES.light;

const svgUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** Íconos de línea oscuros (viewBox 48), como los del flyer de referencia. */
const ICONS: Record<string, string> = {
  cpu: '<rect x="12" y="12" width="24" height="24" rx="3"/><rect x="18.5" y="18.5" width="11" height="11" rx="1.5" fill="currentColor"/><path d="M18 5v6M24 5v6M30 5v6M18 37v6M24 37v6M30 37v6M5 18h6M5 24h6M5 30h6M37 18h6M37 24h6M37 30h6"/>',
  gpu: '<rect x="3" y="12" width="40" height="22" rx="3"/><circle cx="16" cy="23" r="6.5"/><circle cx="31" cy="23" r="6.5"/><path d="M16 18v10M11 23h10M31 18v10M26 23h10"/><path d="M8 34v5M14 34v4M20 34v4"/>',
  ram: '<rect x="4" y="13" width="40" height="17" rx="2"/><rect x="9" y="17.5" width="6" height="8" rx="1"/><rect x="18" y="17.5" width="6" height="8" rx="1"/><rect x="27" y="17.5" width="6" height="8" rx="1"/><rect x="36" y="17.5" width="4" height="8" rx="1"/><path d="M8 30v5M13 30v5M18 30v5M28 30v5M33 30v5M38 30v5"/>',
  storage: '<rect x="5" y="9" width="38" height="30" rx="4"/><path d="M11 9v-3M17 9v-3M23 9v-3M29 9v-3M35 9v-3"/><rect x="11" y="16" width="16" height="16" rx="2" fill="currentColor"/><path d="M32 17h6M32 23h6M32 29h6"/>',
  screen: '<rect x="6" y="8" width="36" height="24" rx="2.5"/><path d="M2.5 37.5h43l-3 3.5h-37z"/>',
  cart: '<path d="M4 8h6l5 22h22l5-15H13"/><circle cx="18" cy="38" r="3" fill="currentColor"/><circle cx="34" cy="38" r="3" fill="currentColor"/>',
  whatsapp: '<path d="M24 5a19 19 0 0 0-16.3 28.8L5 43l9.5-2.6A19 19 0 1 0 24 5Z"/><path d="M17.5 15.5c.7-.7 1.8-.8 2.4 0l2.1 3.6c.4.7.2 1.5-.4 2l-1.4 1.2c1.4 2.8 3.5 4.9 6.3 6.3l1.2-1.4c.5-.6 1.3-.8 2-.4l3.6 2.1c.8.6.7 1.7 0 2.4l-1.6 1.6c-1.4 1.4-3.6 1.6-5.3.6-4.6-2.6-8.3-6.3-10.9-10.9-1-1.7-.8-3.9.6-5.3Z" fill="currentColor" stroke="none"/>',
};

function icon(name: keyof typeof ICONS, size: number, color?: string, stroke = 2.8) {
  color ??= V.ink;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}" color="${color}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return h("img", { src: svgUrl(svg), width: size, height: size });
}

/**
 * Fondo de vitrina: blanco y gris perla, haces de luz verde en diagonal a los
 * costados y un piso brillante. Es SVG con desenfoques: lo pasa a JPG sharp
 * (librsvg) en flyer-render.ts, porque Satori ignora los filtros.
 */
export function vitrinaBackgroundSvg(dark = false) {
  const c = dark
    ? // Predomina el negro: el verde queda solo en los haces finos, las etiquetas y el logo.
      { top: "#0C0D0D", mid: "#070808", bottom: "#000000", center: "#2A2E2D", centerOp: 0.35, panel: "#121414", panelEdge: "#1B1E1E",
        beamOp: 0.28, floorA: "#050606", floorB: "#000000", floorLine: "#FFFFFF", floorLineOp: 0.06, shadow: "#000000", shadowOp: 0.7 }
    : { top: "#FFFFFF", mid: "#EEF3F1", bottom: "#DCE5E1", center: "#FFFFFF", centerOp: 0.85, panel: "#FFFFFF", panelEdge: "#E4ECE8",
        beamOp: 0.55, floorA: "#FFFFFF", floorB: "#E3EAE7", floorLine: "#FFFFFF", floorLineOp: 0.8, shadow: "#0B1511", shadowOp: 0.1 };
  const beam = (points: string, opacity: number) => `<polygon points="${points}" fill="url(#beam)" opacity="${opacity}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="base" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.top}"/>
      <stop offset="0.55" stop-color="${c.mid}"/>
      <stop offset="1" stop-color="${c.bottom}"/>
    </linearGradient>
    <radialGradient id="center" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${c.center}" stop-opacity="1"/>
      <stop offset="1" stop-color="${c.center}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#12B480" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#12B480" stop-opacity="${c.beamOp}"/>
      <stop offset="1" stop-color="#12B480" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.floorA}" stop-opacity="0"/>
      <stop offset="0.35" stop-color="${c.floorA}" stop-opacity="0.75"/>
      <stop offset="1" stop-color="${c.floorB}" stop-opacity="0.9"/>
    </linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="glow"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#base)"/>

  <!-- Paneles en perspectiva, como una sala de exhibición -->
  <g fill="${c.panel}" opacity="0.9">
    <polygon points="0,140 300,330 300,720 0,860"/>
    <polygon points="1080,140 780,330 780,720 1080,860"/>
  </g>
  <g fill="${c.panelEdge}" opacity="0.7">
    <polygon points="0,140 300,330 300,350 0,175"/>
    <polygon points="1080,140 780,330 780,350 1080,175"/>
  </g>

  <!-- Haces de luz verde a los costados -->
  <g filter="url(#soft)">
    ${beam("-80,60 40,60 330,820 210,820", 0.55)}
    ${beam("1040,60 1160,60 870,820 750,820", 0.55)}
    ${beam("-120,360 -40,360 120,900 40,900", 0.4)}
    ${beam("1120,360 1200,360 1040,900 960,900", 0.4)}
  </g>
  <g filter="url(#glow)" stroke="#12B480" stroke-width="3" opacity="${dark ? 0.5 : 0.8}">
    <path d="M-20 70 L275 820"/>
    <path d="M1100 70 L805 820"/>
  </g>
  <g stroke="#7FF0C8" stroke-width="${dark ? 1 : 1.4}" opacity="${dark ? 0.7 : 0.9}">
    <path d="M-20 70 L275 820"/>
    <path d="M1100 70 L805 820"/>
  </g>

  <ellipse cx="540" cy="520" rx="460" ry="360" fill="url(#center)" opacity="${c.centerOp}"/>

  <!-- Piso brillante con reflejo -->
  <rect x="0" y="700" width="${SIZE}" height="${SIZE - 700}" fill="url(#floor)"/>
  <g stroke="${c.floorLine}" stroke-opacity="${c.floorLineOp}" stroke-width="2">
    <path d="M540 700 L-200 ${SIZE}"/><path d="M540 700 L120 ${SIZE}"/><path d="M540 700 L960 ${SIZE}"/><path d="M540 700 L1280 ${SIZE}"/>
  </g>
</svg>`;
}

/** Tamaño para que un texto en Archivo Narrow 700 entre en `width` (≈0.5em por carácter en mayúsculas). */
const fit = (text: string, width: number, max: number, em = 0.5) => Math.min(max, Math.floor(width / Math.max(1, text.length * em)));

interface SpecItem {
  icon: keyof typeof ICONS;
  /** Línea chica. */
  small: string;
  /** Línea grande. */
  big: string;
  /** La línea grande va arriba ("16GB" / "RAM") o abajo ("Intel Core i7" / "i7-1165G7"). */
  bigFirst?: boolean;
}

/** "11.ª gen · i7-1165G7" → "i7-1165G7"; sin modelo, la generación. */
function cpuModel(detail?: string): string | null {
  if (!detail) return null;
  const parts = detail.split("·").map((s) => s.trim()).filter(Boolean);
  return parts.find((p) => /\d{4}/.test(p)) ?? parts[0] ?? null;
}

function specItems(specs: FlyerSpecs): SpecItem[] {
  const items: SpecItem[] = [];
  const model = cpuModel(specs.cpuDetail);
  items.push(model ? { icon: "cpu", small: specs.cpu, big: model } : { icon: "cpu", small: "Procesador", big: specs.cpu });

  if (specs.gpu) {
    const m = /^(nvidia|amd|intel)\s+(.+)$/i.exec(specs.gpu);
    items.push({ icon: "gpu", small: m ? m[1]!.toUpperCase() : "Gráfica", big: m ? m[2]! : specs.gpu });
  } else if (specs.screen) {
    const m = /^([\d.]+\s*(?:"|”|pulg\w*))\s*(.*)$/i.exec(specs.screen);
    items.push(
      m && m[2]
        ? { icon: "screen", big: m[1]!.replace(/\s+/g, ""), small: [m[2], specs.screenDetail].filter(Boolean).join(" · "), bigFirst: true }
        : { icon: "screen", small: specs.screenDetail ?? "Pantalla", big: specs.screen },
    );
  }

  items.push({ icon: "ram", big: specs.ram.replace(/\s*ram\b/i, ""), small: "RAM", bigFirst: true });
  const st = /^([\d.]+\s*(?:gb|tb))\s*(.*)$/i.exec(specs.storage);
  items.push(
    st ? { icon: "storage", big: st[1]!.replace(/\s+/g, "").toUpperCase(), small: st[2] || "SSD", bigFirst: true }
      : { icon: "storage", small: "Disco", big: specs.storage },
  );
  return items;
}

function specCell(item: SpecItem, width: number) {
  const iconSize = 56;
  const textW = width - iconSize - 14;
  const bigSize = fit(item.big, textW, item.bigFirst ? 44 : 36, 0.54);
  const smallSize = fit(item.small, textW, 24, 0.45);
  const big = div({ fontSize: bigSize, fontWeight: 700, color: V.ink, lineHeight: 1, whiteSpace: "nowrap" }, item.big);
  const small = div({ fontSize: smallSize, fontWeight: 500, color: V.soft, lineHeight: 1.1, whiteSpace: "nowrap" }, item.small);
  return div(
    { width, alignItems: "center", justifyContent: "center", gap: 14 },
    icon(item.icon, iconSize),
    div({ flexDirection: "column", gap: 4 }, ...(item.bigFirst ? [big, small] : [small, big])),
  );
}

const vRule = (height: number) => div({ width: 2, height, backgroundColor: V.rule, flexShrink: 0 });

function pill(text: string) {
  return div(
    {
      padding: "9px 30px",
      borderRadius: 14,
      border: `3px solid ${V.green}`,
      backgroundColor: V.pillBg,
      boxShadow: V.pillShadow,
      fontSize: 25,
      fontWeight: 700,
      letterSpacing: 4,
      color: V.ink,
    },
    text,
  );
}

/** "S/ 1,299" → "S/" chico y el número grande, como en la referencia. */
function priceNode(price: string) {
  const m = /^(S\/\.?|\$|US\$)\s*(.+)$/i.exec(price.trim());
  const currency = m ? m[1]! : "";
  const amount = m ? m[2]! : price.trim();
  return div(
    { alignItems: "flex-end", gap: 10, color: V.ink, lineHeight: 0.9 },
    currency ? div({ fontSize: 50, fontWeight: 700, paddingBottom: 6 }, currency) : null,
    div({ fontSize: fit(amount, 640, 104, 0.5), fontWeight: 700, letterSpacing: -2 }, amount),
  );
}

/** Logos de fabricante para la línea de marca (HP en negro para fondo claro y en blanco para oscuro). */
export interface BrandLogos {
  lenovo: FlyerImage;
  hpDark: FlyerImage;
  hpLight: FlyerImage;
  lenovoLight: FlyerImage;
  thinkpadDark: FlyerImage;
  thinkpadLight: FlyerImage;
}

/**
 * La línea de marca: "LENOVO THINKPAD" → [logo Lenovo] THINKPAD; "HP ZBOOK" →
 * [logo HP] ZBOOK. Otras marcas, en texto.
 */
function brandLine(brand: string, size: number, logos: BrandLogos | undefined, dark: boolean): FlyerNode {
  const m = /^(lenovo|hp)\b\s*(.*)$/i.exec(brand.trim());
  const text = (t: string) => div({ fontSize: size, fontWeight: 700, letterSpacing: 1, lineHeight: 1, color: V.ink }, t.toUpperCase());
  if (!m || !logos) return text(brand);
  const img = (src: FlyerImage, height: number) =>
    h("img", { src: src.src, height, width: Math.round((src.width / src.height) * height) });
  const isHp = m[1]!.toLowerCase() === "hp";
  // Lenovo: el recuadro a la altura de las mayúsculas, sin que pese más que el texto. HP es vertical: un poco más alto.
  const first = isHp ? img(dark ? logos.hpLight : logos.hpDark, Math.round(size * 1.25)) : img(dark ? logos.lenovoLight : logos.lenovo, Math.round(size * 0.95));
  const rest = m[2]?.trim() ?? "";
  const tp = /^thinkpad\b\s*(.*)$/i.exec(rest);
  const tail = tp
    ? [img(dark ? logos.thinkpadLight : logos.thinkpadDark, Math.round(size * 1.05)), tp[1] ? text(tp[1]) : null]
    : [rest ? text(rest) : null];
  return div({ alignItems: "center", gap: Math.round(size * 0.3) }, first, ...tail);
}

export function vitrinaTemplate(
  specs: FlyerSpecs,
  laptop: FlyerImage,
  logo: FlyerImage,
  backdrop: FlyerImage,
  mark: FlyerImage,
  dark = false,
  brandLogos?: BrandLogos,
): FlyerNode {
  V = dark ? THEMES.dark : THEMES.light;
  const hasPrice = !!specs.price;
  // Sin precio, la laptop gana el espacio del precio.
  const L = hasPrice
    ? { laptopTop: 244, laptopBottom: 728, specs: 752, pills: 860, price: 922, footer: 1040 }
    : { laptopTop: 248, laptopBottom: 790, specs: 818, pills: 930, price: 0, footer: 1024 };

  const brand = specs.brand.toUpperCase();
  const model = specs.model.toUpperCase();
  const titleW = 700;
  const brandSize = fit(brand, titleW, 64, 0.52);
  const modelSize = fit(model, titleW, 100, 0.52);

  const boxW = 900;
  const boxH = L.laptopBottom - L.laptopTop;
  // Si trae sombra y reflejo, se encaja por la laptop sola y lo de abajo cuelga bajo la base.
  const baseH = laptop.base ?? laptop.height;
  const k = Math.min(boxW / laptop.width, boxH / baseH);
  const lw = Math.round(laptop.width * k);
  const lh = Math.round(laptop.height * k);
  const lBase = Math.round(baseH * k);

  const items = specItems(specs);
  const cellW = Math.floor((SIZE - 60 - (items.length - 1) * 2) / items.length);
  const row: FlyerNode[] = [];
  items.forEach((it, i) => {
    if (i) row.push(vRule(74));
    row.push(specCell(it, cellW));
  });

  const pills = [
    specs.charger ? "INCLUYE CARGADOR" : null,
    `${WARRANTY_MONTHS} MESES DE GARANTÍA`,
    !specs.charger && specs.office ? "OFFICE INSTALADO" : null,
  ].filter(Boolean) as string[];

  const logoW = 300;
  const logoH = Math.round((logo.height / logo.width) * logoW);
  const markH = 520;
  const markW = Math.round((mark.width / mark.height) * markH);
  const hLine = div({ flexGrow: 1, height: 2, backgroundColor: V.rule });

  return div(
    { position: "relative", width: SIZE, height: SIZE, backgroundColor: V.base, fontFamily: "Archivo Narrow", color: V.ink },
    h("img", { src: backdrop.src, width: SIZE, height: SIZE, style: { position: "absolute", left: 0, top: 0 } }),
    // La "R" del logo, grande y apenas visible a la derecha (como el emblema de la referencia).
    h("img", { src: mark.src, width: markW, height: markH, style: { position: "absolute", right: -70, top: 230, opacity: V.markOpacity } }),

    // Marca y modelo, arriba a la izquierda.
    div(
      { position: "absolute", left: 56, top: 52, width: titleW, flexDirection: "column" },
      brandLine(specs.brand, brandSize, brandLogos, dark),
      div({ fontSize: modelSize, fontWeight: 700, fontStyle: "italic", letterSpacing: -1, lineHeight: 0.95, color: V.ink, marginTop: 4 }, model),
    ),

    // Logo de la tienda, arriba a la derecha.
    h("img", { src: logo.src, width: logoW, height: logoH, style: { position: "absolute", right: 48, top: 64 } }),

    // Laptop al centro, apoyada en el piso.
    h("img", {
      src: laptop.src,
      width: lw,
      height: lh,
      style: { position: "absolute", left: Math.round((SIZE - lw) / 2), top: L.laptopBottom - lBase },
    }),

    // Specs en una fila, separadas por líneas finas.
    div({ position: "absolute", left: 30, right: 30, top: L.specs, height: 90, alignItems: "center" }, ...row),

    // Etiquetas.
    div({ position: "absolute", left: 0, right: 0, top: L.pills, justifyContent: "center", gap: 24 }, ...pills.map(pill)),

    // Precio.
    hasPrice ? div({ position: "absolute", left: 0, right: 0, top: L.price, justifyContent: "center" }, priceNode(specs.price!)) : null,

    // Pie: web y WhatsApp entre dos líneas.
    div(
      { position: "absolute", left: 56, right: 56, top: L.footer, alignItems: "center", gap: 22 },
      hLine,
      icon("cart", 36),
      div({ fontSize: 30, fontWeight: 700, color: V.ink }, STORE_DOMAIN),
      div({ width: 8, height: 8, borderRadius: 8, backgroundColor: V.ink }),
      icon("whatsapp", 36, V.deep, 2.6),
      div({ fontSize: 30, fontWeight: 600, color: V.ink }, WHATSAPP),
      hLine,
    ),
  );
}
