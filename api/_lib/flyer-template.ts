/**
 * Plantilla del flyer de una laptop (1080×1080, el cuadrado que muestra
 * Marketplace en la grilla). Es un árbol para Satori: sin JSX, con h().
 *
 * Corrige lo que traía la maqueta hecha con IA:
 * - Íconos de línea propios en vez de logos ajenos (Intel, Windows). Excepción
 *   pedida por la tienda: el logo de NVIDIA/Quadro en la gráfica dedicada.
 * - Una sola familia tipográfica, la de la tienda (Archivo Narrow).
 * - Solo se afirma lo que se sabe del equipo: batería, cargador y Office
 *   salen únicamente si se marcan; si un dato falta, su fila no aparece.
 * - Sin garantía ni horarios (no se ofrecen).
 */

export interface FlyerSpecs {
  /** "Lenovo ThinkPad" */
  brand: string;
  /** "E14 Gen 2" */
  model: string;
  /** Gancho arriba a la derecha ("Workstation Pro"); la última palabra va en verde. */
  hook?: string;
  /** Una línea corta: "Para trabajo, universidad y programación". */
  tagline?: string;
  /** "Intel Core i7" */
  cpu: string;
  /** "11.ª gen · i7-1165G7" */
  cpuDetail?: string;
  /** "16GB" */
  ram: string;
  ramDetail?: string;
  /** "512GB SSD" */
  storage: string;
  storageDetail?: string;
  /** '14" Full HD' */
  screen?: string;
  screenDetail?: string;
  /** "NVIDIA T500 4GB" (solo si tiene gráfica dedicada) */
  gpu?: string;
  gpuDetail?: string;
  /** Salud de la batería en %, medida. */
  battery?: number;
  charger?: boolean;
  office?: boolean;
  /** "S/ 1,299" */
  price?: string;
  /** Diseño: "neon" (por defecto), "clasica", "vitrina" (fondo claro) o "vitrina-oscura". */
  template?: "neon" | "clasica" | "vitrina" | "vitrina-oscura";
  /** Ajustes de la foto de la laptop, de -100 a 100 (0 = sin cambio). */
  adjust?: { brightness?: number; contrast?: number; saturation?: number };
}

export interface FlyerImage {
  src: string;
  width: number;
  height: number;
  /** Si la imagen trae sombra y reflejo debajo: fila donde está la base de la laptop. */
  base?: number;
  /** Margen transparente a los lados y arriba (para el resplandor y la sombra proyectada). */
  padX?: number;
  padTop?: number;
}

/**
 * Dónde va la laptop dentro de una caja: la laptop sola (sin márgenes ni
 * sombra) se encaja en la caja, centrada, con la base en el borde de abajo.
 * Lo que trae alrededor (resplandor, sombra, reflejo) desborda la caja.
 */
export function placeLaptop(img: FlyerImage, box: { left: number; top: number; width: number; height: number }) {
  const padX = img.padX ?? 0;
  const padTop = img.padTop ?? 0;
  const base = img.base ?? img.height;
  const coreW = img.width - 2 * padX;
  const coreH = base - padTop;
  const k = Math.min(box.width / coreW, box.height / coreH);
  return {
    width: Math.round(img.width * k),
    height: Math.round(img.height * k),
    left: box.left + Math.round((box.width - coreW * k) / 2 - padX * k),
    top: box.top + box.height - Math.round(base * k),
    /** Ancho de la laptop sola, ya escalada. */
    coreWidth: Math.round(coreW * k),
    coreLeft: box.left + Math.round((box.width - coreW * k) / 2),
  };
}

/** Logos de gráficas dedicadas (por ahora NVIDIA; las AMD siguen con el ícono). */
export interface GpuLogos {
  nvidia: FlyerImage;
  quadro: FlyerImage;
}

/** El logo que va con la gráfica: Quadro si lo dice (o es una RTX 3000-8000, que son Quadro), NVIDIA si es de NVIDIA. */
export function gpuLogo(gpu: string | undefined, logos?: GpuLogos): FlyerImage | undefined {
  if (!gpu || !logos || /radeon|\bamd\b|intel|\barc\b/i.test(gpu)) return undefined;
  if (/quadro|\brtx\s*[34568]000\b(?!\s*ada)/i.test(gpu)) return logos.quadro;
  if (/nvidia|geforce|\brtx\b|\bgtx\b|\bmx\s?\d{3}\b|\b[tpa]\d{3,4}\b/i.test(gpu)) return logos.nvidia;
  return undefined;
}

/** Una imagen escalada para que entre en maxW × maxH sin deformarse. */
export function fitImg(img: FlyerImage, maxW: number, maxH: number): FlyerNode {
  const k = Math.min(maxW / img.width, maxH / img.height);
  return h("img", { src: img.src, width: Math.round(img.width * k), height: Math.round(img.height * k) });
}

type Child = FlyerNode | string | number | null | undefined | false;
export interface FlyerNode {
  type: string;
  props: Record<string, unknown>;
}

export function h(type: string, props: Record<string, unknown>, ...children: Child[]): FlyerNode {
  const kids = children.filter((c) => c != null && c !== false) as (FlyerNode | string | number)[];
  return { type, props: { ...props, children: kids.length === 1 ? kids[0] : kids } };
}

export const div = (style: Record<string, unknown>, ...children: Child[]) =>
  h("div", { style: { display: "flex", ...style } }, ...children);

export const SIZE = 1080;

export const C = {
  bg: "#020604",
  green: "#12B480",
  mint: "#34D399",
  text: "#E8F2EC",
  muted: "#9FB5A8",
  line: "rgba(52,211,153,0.28)",
};

/** Íconos de línea (viewBox 24), trazo en menta. */
export const ICON_PATHS: Record<string, string> = {
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  ram: '<rect x="2" y="7" width="20" height="9" rx="1.5"/><path d="M6 10v3M10 10v3M14 10v3M18 10v3M4 16v3M20 16v3M9 16v2M15 16v2"/>',
  storage: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 15h6"/><circle cx="17" cy="15" r="1.2"/><path d="M3 11h18"/>',
  screen: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  gpu: '<rect x="2" y="6" width="20" height="11" rx="2"/><circle cx="8.5" cy="11.5" r="3"/><circle cx="16" cy="11.5" r="3"/><path d="M5 17v3M9 17v2"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 10.5v3"/><path d="M5.5 10v4M9 10v4M12.5 10v4"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m8.5 12 2.4 2.4 4.6-4.8"/>',
  truck: '<path d="M2 6h11v10H2zM13 9h4.5l3.5 3.5V16h-8"/><circle cx="6" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plug: '<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0V8ZM12 17v4"/>',
  office: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
};

export function icon(name: keyof typeof ICON_PATHS, size: number, color = C.mint, stroke = 1.7) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;
  return h("img", { src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, width: size, height: size });
}

/** Fondo: líneas de luz en diagonal, como el fondo de marca de la tienda. */
function lightLines() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" fill="none">
    <path d="M-40 1010 C 300 930, 700 860, 1120 700" stroke="rgba(52,211,153,0.22)" stroke-width="1.5"/>
    <path d="M-40 1060 C 380 980, 760 930, 1120 830" stroke="rgba(52,211,153,0.14)" stroke-width="1.2"/>
    <path d="M620 -40 C 760 120, 900 210, 1120 250" stroke="rgba(52,211,153,0.10)" stroke-width="1.2"/>
  </svg>`;
  return h("img", {
    src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    width: SIZE,
    height: SIZE,
    style: { position: "absolute", left: 0, top: 0 },
  });
}

/** Halo verde difuso detrás de la laptop (SVG: Satori no difumina bien los radial-gradient). */
function halo() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
    <defs><radialGradient id="g" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#12B480" stop-opacity="0.45"/>
      <stop offset="0.5" stop-color="#12B480" stop-opacity="0.14"/>
      <stop offset="1" stop-color="#12B480" stop-opacity="0"/>
    </radialGradient></defs>
    <ellipse cx="330" cy="660" rx="470" ry="330" fill="url(#g)"/>
  </svg>`;
  return h("img", {
    src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    width: SIZE,
    height: SIZE,
    style: { position: "absolute", left: 0, top: 0 },
  });
}

interface Row {
  icon: keyof typeof ICON_PATHS;
  label: string;
  value: string;
  detail?: string;
  /** Logo en vez del ícono (la marca de la gráfica). */
  logo?: FlyerImage;
}

/** Tamaño del valor según su largo: "NVIDIA Quadro RTX 4000" no puede salirse de la tarjeta. */
function valueSize(value: string, dense: boolean) {
  const n = value.length;
  if (n > 20) return dense ? 23 : 26;
  if (n > 15) return dense ? 27 : 30;
  return dense ? 31 : 36;
}

/**
 * Una tarjeta de spec. Con 5 o más filas va compacta: 6 tarjetas completas
 * (con detalle) no entran en la columna al tamaño normal.
 */
function specRow(row: Row, dense: boolean) {
  const box = dense ? 52 : 62;
  return div(
    {
      alignItems: "center",
      gap: dense ? 14 : 18,
      padding: dense ? "8px 16px 8px 10px" : "12px 20px 12px 12px",
      borderRadius: dense ? 18 : 22,
      backgroundImage: "linear-gradient(135deg, rgba(255,255,255,0.075), rgba(255,255,255,0.02))",
      border: `1.5px solid ${C.line}`,
    },
    div(
      {
        width: box,
        height: box,
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: dense ? 14 : 17,
        backgroundColor: row.logo ? "transparent" : "rgba(18,180,128,0.14)",
      },
      row.logo ? fitImg(row.logo, box, box) : icon(row.icon, dense ? 29 : 34),
    ),
    div(
      { flexDirection: "column", flexGrow: 1, minWidth: 0 },
      div(
        { fontSize: dense ? 15 : 18, fontWeight: 600, letterSpacing: 2.5, color: C.muted, textTransform: "uppercase" },
        row.label,
      ),
      div({ fontSize: valueSize(row.value, dense), fontWeight: 700, color: C.text, lineHeight: 1.05 }, row.value),
      row.detail ? div({ fontSize: dense ? 17 : 20, color: C.muted, marginTop: dense ? 1 : 2 }, row.detail) : null,
    ),
  );
}

function trustItem(iconName: keyof typeof ICON_PATHS, title: string, sub: string) {
  return div(
    { alignItems: "center", gap: 12 },
    icon(iconName, 36, C.mint, 1.6),
    div(
      { flexDirection: "column" },
      div({ fontSize: 21, fontWeight: 700, color: C.text, lineHeight: 1.1 }, title),
      div({ fontSize: 18, color: C.muted, lineHeight: 1.2 }, sub),
    ),
  );
}

function pill(text: string, iconName?: keyof typeof ICON_PATHS) {
  return div(
    {
      alignItems: "center",
      gap: 8,
      padding: "8px 16px",
      borderRadius: 999,
      border: `1.5px solid ${C.line}`,
      backgroundColor: "rgba(18,180,128,0.10)",
      fontSize: 20,
      fontWeight: 600,
      color: C.text,
    },
    iconName ? icon(iconName, 22) : null,
    text,
  );
}

export function modelSize(model: string) {
  const n = model.length;
  if (n <= 9) return 100;
  if (n <= 12) return 86;
  if (n <= 16) return 72;
  return 60;
}

/** Caja donde cabe la laptop, a la izquierda, bajo el título. */
const LAPTOP_BOX = { left: 28, top: 380, width: 600, height: 480 };

// Apoyada sobre el "piso": pegada al borde de abajo de la caja.
const fit = (img: FlyerImage) => placeLaptop(img, LAPTOP_BOX);

/**
 * "Lenovo ThinkPad" -> { before: "Lenovo", after: "" }: dónde va el logo de
 * ThinkPad en vez de la palabra. null si el texto no la tiene.
 */
export function splitThinkPad(text: string): { before: string; after: string } | null {
  const m = /^(.*?)\s*\bthink\s*pad\b\s*(.*)$/i.exec(text);
  return m ? { before: m[1].trim(), after: m[2].trim() } : null;
}

/** El logo de ThinkPad a la altura de las mayúsculas de un texto de `fontSize`. */
export function thinkPadImg(logo: FlyerImage, fontSize: number, extra: Record<string, unknown> = {}): FlyerNode {
  const height = Math.round(fontSize * 0.72);
  return h("img", { src: logo.src, height, width: Math.round((logo.width / logo.height) * height), style: extra });
}

export function flyerTemplate(
  specs: FlyerSpecs,
  laptop: FlyerImage,
  logo: FlyerImage,
  thinkpad?: FlyerImage,
  gpuLogos?: GpuLogos,
): FlyerNode {
  const rowData = [
    { icon: "cpu", label: "Procesador", value: specs.cpu, detail: specs.cpuDetail },
    { icon: "ram", label: "Memoria RAM", value: specs.ram, detail: specs.ramDetail },
    { icon: "storage", label: "Almacenamiento", value: specs.storage, detail: specs.storageDetail },
    specs.screen ? { icon: "screen", label: "Pantalla", value: specs.screen, detail: specs.screenDetail } : null,
    specs.gpu
      ? { icon: "gpu", label: "Gráfica dedicada", value: specs.gpu, detail: specs.gpuDetail, logo: gpuLogo(specs.gpu, gpuLogos) }
      : null,
    specs.battery != null
      ? { icon: "battery", label: "Batería", value: `${Math.round(specs.battery)}%`, detail: "de su capacidad original" }
      : null,
  ].filter(Boolean) as Row[];
  const dense = rowData.length >= 5;
  const rows = rowData.map((r) => specRow(r, dense));
  const extras = [
    specs.charger ? pill("Incluye cargador", "plug") : null,
    specs.office ? pill("Office instalado", "office") : null,
  ].filter(Boolean) as FlyerNode[];
  const pos = fit(laptop);
  const floorY = LAPTOP_BOX.top + LAPTOP_BOX.height;
  const logoH = 52;

  return div(
    {
      position: "relative",
      width: SIZE,
      height: SIZE,
      backgroundColor: C.bg,
      backgroundImage: [
        "radial-gradient(60% 50% at 100% 0%, rgba(18,180,128,0.16), rgba(18,180,128,0) 70%)",
        "radial-gradient(80% 40% at 50% 100%, rgba(18,180,128,0.20), rgba(18,180,128,0) 70%)",
      ].join(", "),
      fontFamily: "Archivo Narrow",
      color: C.text,
    },
    // Halo verde detrás de la laptop.
    halo(),
    lightLines(),

    // Piso: una línea de luz y la sombra de contacto bajo la laptop.
    div({
      position: "absolute",
      left: 0,
      top: floorY,
      width: SIZE,
      height: 2,
      backgroundImage: "linear-gradient(90deg, rgba(52,211,153,0), rgba(52,211,153,0.45) 30%, rgba(52,211,153,0) 75%)",
    }),
    div({
      position: "absolute",
      left: pos.coreLeft + pos.coreWidth * 0.06,
      top: floorY - 26,
      width: pos.coreWidth * 0.88,
      height: 52,
      borderRadius: "50%",
      backgroundImage: "radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,0.85), rgba(0,0,0,0) 100%)",
    }),
    h("img", {
      src: laptop.src,
      width: pos.width,
      height: pos.height,
      style: { position: "absolute", left: pos.left, top: pos.top },
    }),

    // Cabecera: logo y precio (o el sello de la tienda).
    div(
      { position: "absolute", left: 60, right: 60, top: 50, alignItems: "center", justifyContent: "space-between" },
      h("img", { src: logo.src, height: logoH, width: Math.round((logo.width / logo.height) * logoH) }),
      specs.price
        ? div(
            {
              alignItems: "baseline",
              gap: 10,
              padding: "10px 26px",
              borderRadius: 999,
              backgroundColor: C.green,
              color: "#02140D",
            },
            div({ fontSize: 22, fontWeight: 600 }, "Precio"),
            div({ fontSize: 40, fontWeight: 700, lineHeight: 1 }, specs.price),
          )
        : pill(specs.hook ?? "Reacondicionada · Probada", "check"),
    ),

    // Título.
    div(
      { position: "absolute", left: 60, top: 140, width: 960, flexDirection: "column" },
      (() => {
        const tp = thinkpad ? splitThinkPad(specs.brand) : null;
        if (!tp || !thinkpad) {
          return div({ fontSize: 30, fontWeight: 600, letterSpacing: 6, color: C.mint, textTransform: "uppercase" }, specs.brand);
        }
        return div(
          { alignItems: "flex-end", gap: 14, fontSize: 30, fontWeight: 600, letterSpacing: 6, color: C.mint, textTransform: "uppercase" },
          tp.before ? div({}, tp.before) : null,
          thinkPadImg(thinkpad, 40, { marginBottom: 5 }),
          tp.after ? div({}, tp.after) : null,
        );
      })(),
      div(
        { fontSize: modelSize(specs.model), fontWeight: 700, lineHeight: 0.95, letterSpacing: -1.5, marginTop: 4 },
        specs.model,
      ),
      specs.tagline
        ? div({ fontSize: specs.tagline.length > 46 ? 23 : 27, color: C.muted, marginTop: 12, maxWidth: 560, lineHeight: 1.2 }, specs.tagline)
        : null,
    ),

    // Specs a la derecha, centradas en su franja.
    div(
      {
        position: "absolute",
        right: 52,
        top: 296,
        width: 392,
        height: 650,
        flexDirection: "column",
        justifyContent: "center",
        gap: dense ? 9 : 12,
      },
      ...rows,
    ),

    // Extras medidos o incluidos, bajo la laptop.
    extras.length
      ? div({ position: "absolute", left: 60, top: floorY + 22, gap: 10 }, ...extras)
      : null,

    // Franja de confianza.
    div(
      {
        position: "absolute",
        left: 0,
        bottom: 0,
        width: SIZE,
        height: 112,
        padding: "0 52px",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "rgba(1,4,3,0.88)",
        borderTop: `1.5px solid ${C.line}`,
      },
      trustItem("shield", "Probada y certificada", "Todo funcional"),
      trustItem("truck", "Envíos a todo el Perú", "Pago en soles o dólares"),
      trustItem("pin", "Entrega en Arequipa", "En persona"),
      div({ fontSize: 22, fontWeight: 700, color: C.mint, letterSpacing: 1 }, "revolt-laptops.com"),
    ),
  );
}
