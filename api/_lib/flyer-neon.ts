/**
 * Plantilla "Neón" (la de por defecto): sigue la maqueta que hizo la IA y que
 * le gustó al dueño — íconos grandes que brillan, tarjetas con borde neón,
 * fondo con haces de luz, piso en perspectiva y la franja con el llamado a la
 * acción — pero sin sus errores: nada de logos de Intel o Windows, nada que no
 * sea cierto de la unidad (batería, cargador y Office solo si se marcan).
 */
import {
  div,
  fitImg,
  gpuLogo,
  h,
  SIZE,
  splitThinkPad,
  thinkPadImg,
  type FlyerImage,
  type FlyerNode,
  type FlyerSpecs,
  type GpuLogos,
} from "./flyer-template.ts";

const N = {
  mint: "#3EF0B0",
  green: "#12B480",
  text: "#F2FBF7",
  soft: "#CFE3D9",
  muted: "#9FB5A8",
};

const svgUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** Íconos de trazo grueso con halo (filtro SVG): viewBox 48. */
const GLOW_ICONS: Record<string, string> = {
  cpu: '<rect x="12" y="12" width="24" height="24" rx="3.5"/><rect x="18" y="18" width="12" height="12" rx="2"/><path d="M18 5v6M24 5v6M30 5v6M18 37v6M24 37v6M30 37v6M5 18h6M5 24h6M5 30h6M37 18h6M37 24h6M37 30h6"/>',
  ram: '<rect x="4" y="13" width="40" height="17" rx="2.5"/><rect x="9" y="17.5" width="6" height="8" rx="1"/><rect x="18" y="17.5" width="6" height="8" rx="1"/><rect x="27" y="17.5" width="6" height="8" rx="1"/><rect x="36" y="17.5" width="4" height="8" rx="1"/><path d="M8 30v5M13 30v5M18 30v5M23 30v3M28 30v5M33 30v5M38 30v5"/>',
  storage: '<rect x="8" y="5" width="32" height="38" rx="4"/><path d="M14 14h20M14 20h20M14 26h12"/><circle cx="31" cy="34" r="2.6"/><path d="M14 34h8"/>',
  screen: '<rect x="6" y="8" width="36" height="24" rx="2.5"/><path d="M2.5 37.5h43l-3 3.5h-37z"/><path d="M20 35h8"/>',
  gpu: '<rect x="3" y="12" width="40" height="22" rx="3"/><circle cx="16" cy="23" r="6.5"/><circle cx="31" cy="23" r="6.5"/><path d="M16 16.5v13M9.5 23h13M31 16.5v13M24.5 23h13"/><path d="M8 34v5M14 34v4M20 34v4M43 17h2v12h-2"/>',
  battery: '<rect x="4" y="13" width="36" height="22" rx="3.5"/><path d="M40 19.5h4v9h-4"/><rect x="9" y="18" width="6" height="12" rx="1" fill="#3EF0B0"/><rect x="17.5" y="18" width="6" height="12" rx="1" fill="#3EF0B0"/><rect x="26" y="18" width="6" height="12" rx="1" fill="#3EF0B0"/>',
  shield: '<path d="M24 4 7 10.5v12c0 10.2 7.2 18.6 17 21.5 9.8-2.9 17-11.3 17-21.5v-12L24 4Z"/><path d="m15.5 24 6 6 11-12"/>',
  gear: '<path d="M24 5.5l3 .4.9 4.6 3.4 1.4 3.9-2.6 4.2 4.2-2.6 3.9 1.4 3.4 4.6.9v6l-4.6.9-1.4 3.4 2.6 3.9-4.2 4.2-3.9-2.6-3.4 1.4-.9 4.6h-6l-.9-4.6-3.4-1.4-3.9 2.6-4.2-4.2 2.6-3.9-1.4-3.4L5.5 27v-6l4.6-.9 1.4-3.4-2.6-3.9 4.2-4.2 3.9 2.6 3.4-1.4.9-4.6z"/><path d="m18.5 24 4 4 7.5-8"/>',
  apps: '<rect x="6" y="6" width="15" height="15" rx="3"/><rect x="27" y="6" width="15" height="15" rx="3"/><rect x="6" y="27" width="15" height="15" rx="3"/><rect x="27" y="27" width="15" height="15" rx="3"/>',
  box: '<path d="M24 4 42 13v22L24 44 6 35V13Z"/><path d="M6 13l18 9 18-9M24 22v22M15 8.5l18 9"/>',
  truck: '<path d="M3 12h25v20H3zM28 19h9l7 7v6H28"/><circle cx="11" cy="35" r="4.5"/><circle cx="36" cy="35" r="4.5"/><path d="M0 18h8M0 24h6"/>',
  hand: '<path d="M4 26l8-8 7 2 6-4 6 1 10 9"/><path d="M41 26l-9 9c-1.5 1.5-3.5 1.5-5 0l-1-1"/><path d="M12 18l-8 8 10 10c1.5 1.5 3.5 1.5 5 0"/><path d="M19 30l4 4M23 26l5 5M27 23l5 5"/>',
};

function glowIcon(name: string, size: number, stroke = 2.6) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 56 56" width="${size}" height="${size}">
    <defs><filter id="g" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="1.6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter></defs>
    <g filter="url(#g)" fill="none" stroke="${N.mint}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${GLOW_ICONS[name]}</g>
  </svg>`;
  return h("img", { src: svgUrl(svg), width: size, height: size });
}

/** Donde apoya la laptop (línea del piso). */
export const NEON_FLOOR_Y = 830;

/**
 * Fondo: base verde petróleo, haces de luz en diagonal, piso en perspectiva y
 * destellos. Es SVG con desenfoques: lo pasa a PNG sharp (librsvg) antes de
 * armar el flyer, porque el motor de Satori ignora los filtros y quedaba plano.
 */
export function neonBackgroundSvg(floorY = NEON_FLOOR_Y) {
  const grid: string[] = [];
  // Líneas del piso que fugan hacia el centro de la laptop.
  for (let i = -10; i <= 10; i++) {
    const x = 330 + i * 150;
    grid.push(`<path d="M330 ${floorY} L${x} ${SIZE + 40}" stroke="#3EF0B0" stroke-opacity="${0.12 - Math.abs(i) * 0.008}" stroke-width="1"/>`);
  }
  for (let k = 1; k <= 5; k++) {
    const y = floorY + Math.pow(k / 5, 1.8) * (SIZE - floorY + 40);
    grid.push(`<path d="M0 ${y.toFixed(1)} H${SIZE}" stroke="#3EF0B0" stroke-opacity="${(0.03 + k * 0.012).toFixed(3)}" stroke-width="1"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="base" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#03211A"/>
      <stop offset="0.45" stop-color="#042A21"/>
      <stop offset="1" stop-color="#010806"/>
    </linearGradient>
    <radialGradient id="glowL" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#12B480" stop-opacity="0.55"/>
      <stop offset="0.45" stop-color="#12B480" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#12B480" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowR" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#2FE3A6" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#2FE3A6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#3EF0B0" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#3EF0B0" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#3EF0B0" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="line" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7FFFD4" stop-opacity="0"/>
      <stop offset="0.55" stop-color="#7FFFD4" stop-opacity="0.85"/>
      <stop offset="1" stop-color="#7FFFD4" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="floorFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#010806" stop-opacity="0"/>
      <stop offset="1" stop-color="#010806" stop-opacity="0.9"/>
    </linearGradient>
    <filter id="blur18"><feGaussianBlur stdDeviation="18"/></filter>
    <filter id="blur4"><feGaussianBlur stdDeviation="4"/></filter>
    <filter id="blur2"><feGaussianBlur stdDeviation="1.6"/></filter>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#base)"/>
  <ellipse cx="330" cy="640" rx="560" ry="420" fill="url(#glowL)"/>
  <ellipse cx="980" cy="120" rx="420" ry="320" fill="url(#glowR)"/>

  <!-- Haces de luz en diagonal -->
  <g filter="url(#blur18)">
    <polygon points="-200,520 1300,170 1300,250 -200,640" fill="url(#beam)"/>
    <polygon points="-200,880 1300,560 1300,610 -200,950" fill="url(#beam)" opacity="0.8"/>
  </g>
  <g filter="url(#blur4)" opacity="0.7">
    <polygon points="-100,300 760,-40 840,-40 -100,380" fill="url(#beam)"/>
  </g>
  <!-- Trazos finos con brillo -->
  <g filter="url(#blur2)">
    <path d="M-40 760 C 300 690, 720 600, 1120 470" stroke="url(#line)" stroke-width="2.2" fill="none"/>
    <path d="M-40 960 C 340 900, 760 830, 1120 720" stroke="url(#line)" stroke-width="1.6" fill="none" opacity="0.7"/>
  </g>
  <path d="M-40 760 C 300 690, 720 600, 1120 470" stroke="url(#line)" stroke-width="1" fill="none"/>
  <path d="M560 -20 C 700 120, 880 210, 1120 240" stroke="#3EF0B0" stroke-opacity="0.16" stroke-width="1.2" fill="none"/>

  <!-- Detalles técnicos en las esquinas -->
  <g stroke="#3EF0B0" stroke-opacity="0.35" stroke-width="1.5" fill="none">
    <path d="M1040 300 v-40 l-22 -22 h-60"/>
    <path d="M40 300 v-36 l18 -18"/>
  </g>
  <g fill="#3EF0B0">
    <circle cx="958" cy="238" r="3" fill-opacity="0.6"/>
    <circle cx="58" cy="246" r="3" fill-opacity="0.6"/>
  </g>

  <!-- Piso -->
  ${grid.join("\n  ")}
  <rect x="0" y="${floorY}" width="${SIZE}" height="${SIZE - floorY}" fill="url(#floorFade)"/>
  <path d="M0 ${floorY} H${SIZE}" stroke="url(#line)" stroke-width="2" filter="url(#blur2)"/>
  <ellipse cx="330" cy="${floorY}" rx="330" ry="26" fill="#3EF0B0" fill-opacity="0.22" filter="url(#blur18)"/>

  <!-- Destellos -->
  <g fill="#7FFFD4" filter="url(#blur2)">
    <circle cx="610" cy="330" r="2.5" fill-opacity="0.7"/>
    <circle cx="90" cy="610" r="2" fill-opacity="0.5"/>
    <circle cx="560" cy="760" r="2" fill-opacity="0.6"/>
    <circle cx="1010" cy="420" r="2.2" fill-opacity="0.5"/>
  </g>
</svg>`;
  return svg;
}

/** Franja verde inclinada del llamado a la acción. */
function ctaShape(width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs><linearGradient id="c" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#12B480"/><stop offset="1" stop-color="#3EF0B0"/>
    </linearGradient></defs>
    <polygon points="44,0 ${width},0 ${width},${height} 0,${height}" fill="url(#c)"/>
  </svg>`;
  return h("img", { src: svgUrl(svg), width, height, style: { position: "absolute", left: 0, top: 0 } });
}

interface Row {
  icon: string;
  label: string;
  value: string;
  detail?: string;
  accent?: boolean;
  /** Logo en vez del ícono (la marca de la gráfica). */
  logo?: FlyerImage;
}

/** Tres tamaños según cuántas filas hay: hasta 4, 5 o 6. */
function sizing(rows: number) {
  if (rows <= 4) return { pad: 12, iconCell: 96, icon: 58, label: 22, value: 38, detail: 19, gap: 14 };
  if (rows === 5) return { pad: 9, iconCell: 86, icon: 50, label: 19, value: 32, detail: 17, gap: 10 };
  return { pad: 6, iconCell: 78, icon: 44, label: 17, value: 28, detail: 15.5, gap: 8 };
}

function card(row: Row, z: ReturnType<typeof sizing>) {
  const long = row.value.length;
  const valueSize = long > 20 ? z.value * 0.72 : long > 15 ? z.value * 0.84 : z.value;
  return div(
    {
      alignItems: "center",
      padding: `${z.pad}px 18px ${z.pad}px 0`,
      borderRadius: 22,
      border: "2px solid rgba(62,240,176,0.85)",
      backgroundImage: "linear-gradient(135deg, rgba(10,52,40,0.88), rgba(2,16,12,0.9))",
      boxShadow: "0 0 18px rgba(18,180,128,0.45), 0 0 2px rgba(62,240,176,0.9)",
    },
    div(
      { width: z.iconCell, flexShrink: 0, justifyContent: "center", alignItems: "center" },
      row.logo ? fitImg(row.logo, z.iconCell - 14, Math.round(z.icon * 1.4)) : glowIcon(row.icon, z.icon),
    ),
    div({ width: 1.5, alignSelf: "stretch", margin: "4px 16px 4px 0", backgroundColor: "rgba(62,240,176,0.35)" }),
    div(
      { flexDirection: "column", flexGrow: 1, minWidth: 0 },
      div({ fontSize: z.label, fontWeight: 500, color: N.soft, lineHeight: 1.1 }, row.label),
      div(
        { fontSize: valueSize, fontWeight: 700, color: row.accent ? N.mint : N.text, lineHeight: 1.05, letterSpacing: -0.3 },
        row.value,
      ),
      row.detail
        ? div({ fontSize: z.detail, fontStyle: "italic", color: N.muted, lineHeight: 1.2, marginTop: 1 }, row.detail)
        : null,
    ),
  );
}

function feature(icon: string, top: string, bottom: string) {
  return div(
    { alignItems: "center", gap: 14 },
    glowIcon(icon, 60, 2.4),
    div(
      { flexDirection: "column" },
      div({ fontSize: 25, fontStyle: "italic", fontWeight: 600, color: N.text, lineHeight: 1.05 }, top),
      div({ fontSize: 27, fontStyle: "italic", fontWeight: 700, color: N.mint, lineHeight: 1.05 }, bottom),
    ),
  );
}

function stripItem(icon: string, top: string, bottom: string, small = false) {
  return div(
    { alignItems: "center", gap: 12 },
    glowIcon(icon, 46, 2.4),
    div(
      { flexDirection: "column" },
      div({ fontSize: small ? 20 : 21, fontStyle: "italic", fontWeight: 600, color: N.text, lineHeight: 1.1 }, top),
      div({ fontSize: small ? 15.5 : 21, fontStyle: small ? "italic" : "normal", fontWeight: small ? 400 : 700, color: small ? N.soft : N.text, lineHeight: 1.15 }, bottom),
    ),
  );
}

const divider = (height: number) => div({ width: 1.5, height, backgroundColor: "rgba(62,240,176,0.35)" });

function titleSize(text: string) {
  const n = text.length;
  if (n <= 18) return 80;
  if (n <= 24) return 70;
  if (n <= 30) return 60;
  return 52;
}

/**
 * Marca en blanco y modelo en verde; si dice ThinkPad, va el logo oficial en
 * vez de la palabra (en la marca o al inicio del modelo).
 */
function titleParts(specs: FlyerSpecs, size: number, thinkpad?: FlyerImage): FlyerNode[] {
  const word = (text: string, color: string) =>
    div({ fontSize: size, fontWeight: 700, fontStyle: "italic", color, letterSpacing: -1 }, text);
  const logo = (img: FlyerImage) => thinkPadImg(img, size * 1.1, { marginBottom: Math.round(size * 0.05) });
  const inBrand = thinkpad ? splitThinkPad(specs.brand) : null;
  if (thinkpad && inBrand) {
    return [
      inBrand.before ? word(inBrand.before, N.text) : null,
      logo(thinkpad),
      inBrand.after ? word(inBrand.after, N.text) : null,
      word(specs.model, N.mint),
    ].filter(Boolean) as FlyerNode[];
  }
  const inModel = thinkpad ? splitThinkPad(specs.model) : null;
  if (thinkpad && inModel && !inModel.before) {
    return [word(specs.brand, N.text), logo(thinkpad), ...(inModel.after ? [word(inModel.after, N.mint)] : [])];
  }
  return [word(specs.brand, N.text), word(specs.model, N.mint)];
}


// ---- La gráfica dedicada va destacada: logo grande y la VRAM en grande ----
/** Verde de NVIDIA: solo cuando la gráfica es NVIDIA (lleva su logo). */
const NV = "#76B900";
function vramOf(specs: FlyerSpecs): string | null {
  const m = `${specs.gpuDetail ?? ""} ${specs.gpu ?? ""}`.match(/(\d{1,2})\s?GB/i);
  return m ? `${m[1]}GB` : null;
}
/** Ancho de la columna de specs: las tarjetas no pueden pasarse de acá. */
const SPECS_W = 412;

/**
 * El nombre de la gráfica en el ancho que le queda: en una línea si entra; si
 * no, en dos parejas ("Quadro" / "RTX 3000"), achicando solo si hace falta.
 * Satori no achica el texto solo: si no entra, empuja la VRAM fuera de la tarjeta.
 */
function fitName(name: string, width: number, size: number): { lines: string[]; size: number } {
  const CHAR = 0.5; // ancho promedio por letra de Archivo Narrow 700, con margen
  const words = name.trim().split(/\s+/);
  let lines = [words.join(" ")];
  if (lines[0]!.length * CHAR * size > width && words.length > 1) {
    const longest = (l: string[]) => Math.max(...l.map((x) => x.length));
    lines = words.slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])
      .reduce((best, l) => (longest(l) < longest(best) ? l : best));
  }
  const max = Math.max(...lines.map((l) => l.length));
  return { lines, size: Math.min(size, width / (max * CHAR)) };
}

function gpuCard(row: Row, z: ReturnType<typeof sizing>, vram: string | null) {
  const cell = z.iconCell + 22;
  const vramSize = z.value * 1.55;
  const vramW = vram ? Math.ceil(vram.length * vramSize * 0.56) + 26 : 0;
  // Lo que queda para el nombre: sin bordes, logo, separador ni VRAM.
  const nameW = SPECS_W - 6 - cell - 14 - vramW - 8;
  // Con logo NVIDIA, su verde; si no (AMD, Intel), el verde de la tienda.
  const c = row.logo ? { main: NV, rgb: "118,185,0", bg: "rgba(40,64,6,0.92), rgba(6,18,4,0.94)" }
    : { main: N.mint, rgb: "62,240,176", bg: "rgba(10,52,40,0.92), rgba(2,16,12,0.94)" };
  const name = fitName(row.logo ? row.value.replace(/^NVIDIA\s+/i, "") : row.value, nameW, z.value * 0.85);
  return div(
    {
      alignItems: "center",
      padding: `${z.pad + 2}px 0 ${z.pad + 2}px 0`,
      borderRadius: 22,
      border: `3px solid ${c.main}`,
      backgroundImage: `linear-gradient(135deg, ${c.bg})`,
      boxShadow: `0 0 26px rgba(${c.rgb},0.65), 0 0 3px ${c.main}`,
    },
    div({ width: cell, flexShrink: 0, justifyContent: "center", alignItems: "center" },
      row.logo ? fitImg(row.logo, cell - 16, Math.round(z.icon * 1.75)) : glowIcon(row.icon, z.icon)),
    div({ width: 1.5, alignSelf: "stretch", margin: "4px 12px 4px 0", flexShrink: 0, backgroundColor: `rgba(${c.rgb},0.45)` }),
    div(
      { flexDirection: "column", width: nameW, flexShrink: 0 },
      div({ fontSize: Math.min(z.label, nameW / (row.label.length * 0.41)), whiteSpace: "nowrap", fontWeight: 500, color: N.soft, lineHeight: 1.1 }, row.label),
      ...name.lines.map((l) => div({ fontSize: name.size, fontWeight: 700, color: N.text, lineHeight: 1.05, whiteSpace: "nowrap" }, l)),
    ),
    vram
      ? div(
          { flexDirection: "column", width: vramW, flexShrink: 0, alignItems: "center", justifyContent: "center", alignSelf: "stretch", marginLeft: "auto",
            borderLeft: `1.5px solid rgba(${c.rgb},0.45)` },
          div({ fontSize: vramSize, fontWeight: 700, fontStyle: "italic", color: c.main, lineHeight: 0.95, letterSpacing: -1 }, vram),
          div({ fontSize: z.label, fontWeight: 700, color: N.text, letterSpacing: 3, lineHeight: 1.1 }, "VRAM"),
        )
      : null,
  );
}
/**
 * Gancho de la cabecera: "Workstation Pro" → "Workstation" en blanco y "Pro"
 * en verde. Sin gancho, el de siempre: "Rendimiento de Alta Gama".
 */
function hookLine(hook?: string): FlyerNode {
  const words = (hook ?? "").trim().split(/\s+/).filter(Boolean);
  const [lead, last] = words.length >= 2 ? [words.slice(0, -1).join(" "), words[words.length - 1]!] : words.length === 1 ? ["", words[0]!] : ["Rendimiento de", "Alta Gama"];
  const size = (lead.length + last.length) > 22 ? 0.85 : 1;
  return div(
    { alignItems: "baseline", gap: 10 },
    lead ? div({ fontSize: Math.round(40 * size), fontStyle: "italic", fontWeight: 600, color: N.text }, lead) : null,
    div({ fontSize: Math.round(44 * size), fontStyle: "italic", fontWeight: 700, color: N.mint }, last),
  );
}

const LAPTOP_BOX = { left: 24, top: 360, width: 610, height: NEON_FLOOR_Y - 360 };

export function neonTemplate(
  specs: FlyerSpecs,
  laptop: FlyerImage,
  logo: FlyerImage,
  mark: FlyerImage,
  backdrop: FlyerImage,
  thinkpad?: FlyerImage,
  gpuLogos?: GpuLogos,
): FlyerNode {
  const rows: Row[] = [
    { icon: "cpu", label: "Procesador", value: specs.cpu, detail: specs.cpuDetail },
    { icon: "ram", label: "Memoria RAM", value: specs.ram, detail: specs.ramDetail, accent: true },
    { icon: "storage", label: "Almacenamiento", value: specs.storage, detail: specs.storageDetail, accent: true },
    ...(specs.screen ? [{ icon: "screen", label: "Pantalla", value: specs.screen, detail: specs.screenDetail }] : []),
    ...(specs.gpu
      ? [{ icon: "gpu", label: "Gráfica dedicada", value: specs.gpu, detail: specs.gpuDetail, logo: gpuLogo(specs.gpu, gpuLogos) }]
      : []),
    ...(specs.battery != null
      ? [{ icon: "battery", label: "Batería", value: `${Math.round(specs.battery)}%`, detail: "de su capacidad original", accent: true }]
      : []),
  ];
  const z = sizing(rows.length);

  // Con sombra y reflejo debajo: se encaja por la laptop sola y lo demás cuelga bajo el piso.
  const baseH = laptop.base ?? laptop.height;
  const scale = Math.min(LAPTOP_BOX.width / laptop.width, LAPTOP_BOX.height / baseH);
  const lw = Math.round(laptop.width * scale);
  const lh = Math.round(laptop.height * scale);
  const floorY = LAPTOP_BOX.top + LAPTOP_BOX.height;
  const lx = LAPTOP_BOX.left + Math.round((LAPTOP_BOX.width - lw) / 2);
  const ly = floorY - Math.round(baseH * scale);

  const title = `${specs.brand} ${specs.model}`;
  const tSize = titleSize(title);

  const features = [
    feature("shield", "Equipo 100%", "Funcional"),
    feature("gear", "Control de Calidad", "REVOLT"),
    specs.office ? feature("apps", "Office instalado", "Word · Excel") : null,
  ].filter(Boolean) as FlyerNode[];

  const strip = [
    specs.charger ? stripItem("box", "Incluye", "Cargador") : null,
    stripItem("truck", "Envíos a todo el Perú", "(Entrega presencial en Arequipa)", true),
    stripItem("hand", "Compra con", "confianza"),
  ].filter(Boolean) as FlyerNode[];
  const stripWithDividers: FlyerNode[] = [];
  strip.forEach((n, i) => {
    if (i) stripWithDividers.push(divider(56));
    stripWithDividers.push(n);
  });
  const featuresWithDividers: FlyerNode[] = [];
  features.forEach((n, i) => {
    if (i) featuresWithDividers.push(divider(66));
    featuresWithDividers.push(n);
  });

  const markH = 560;
  const markW = Math.round((mark.width / mark.height) * markH);
  const logoH = 64;

  return div(
    { position: "relative", width: SIZE, height: SIZE, backgroundColor: "#020a07", fontFamily: "Archivo Narrow", color: N.text },
    h("img", { src: backdrop.src, width: SIZE, height: SIZE, style: { position: "absolute", left: 0, top: 0 } }),
    // La "R" del logo, enorme y apenas visible detrás de la laptop.
    h("img", {
      src: mark.src,
      width: markW,
      height: markH,
      style: { position: "absolute", left: -150, top: 250, opacity: 0.07 },
    }),

    // Cabecera: logo | frase o precio.
    div(
      { position: "absolute", left: 56, right: 56, top: 40, height: 96, alignItems: "center", justifyContent: "space-between" },
      h("img", { src: logo.src, height: logoH, width: Math.round((logo.width / logo.height) * logoH) }),
      div({ width: 1.5, height: 70, backgroundColor: "rgba(232,242,236,0.35)" }),
      specs.price
        ? div(
            {
              alignItems: "baseline",
              gap: 12,
              padding: "10px 28px",
              borderRadius: 999,
              border: "2px solid rgba(62,240,176,0.9)",
              backgroundImage: "linear-gradient(90deg, rgba(18,180,128,0.35), rgba(62,240,176,0.15))",
              boxShadow: "0 0 22px rgba(18,180,128,0.5)",
            },
            div({ fontSize: 24, fontStyle: "italic", fontWeight: 600, color: N.soft }, "Precio"),
            div({ fontSize: 46, fontStyle: "italic", fontWeight: 700, color: N.text, lineHeight: 1 }, specs.price),
          )
        : hookLine(specs.hook),
    ),

    // Título centrado: marca en blanco, modelo en verde.
    div(
      { position: "absolute", left: 40, right: 40, top: 150, flexDirection: "column", alignItems: "center" },
      div(
        { flexWrap: "wrap", justifyContent: "center", alignItems: "flex-end", columnGap: tSize * 0.22, lineHeight: 1 },
        ...titleParts(specs, tSize, thinkpad),
      ),
      specs.tagline
        ? div(
            { fontSize: specs.tagline.length > 50 ? 25 : 30, fontStyle: "italic", color: N.soft, marginTop: 10, textAlign: "center" },
            specs.tagline,
          )
        : null,
    ),

    // Laptop.
    h("img", { src: laptop.src, width: lw, height: lh, style: { position: "absolute", left: lx, top: ly } }),

    // Specs.
    div(
      {
        position: "absolute",
        right: 40,
        top: 318,
        width: SPECS_W,
        height: 532,
        flexDirection: "column",
        justifyContent: "center",
        gap: z.gap,
      },
      ...rows.map((r) =>
        r.icon === "gpu" ? gpuCard(r, z, vramOf(specs)) : card(r, z)),
    ),

    // Lo que asegura la tienda.
    div(
      { position: "absolute", left: 40, right: 40, top: 868, height: 92, alignItems: "center", justifyContent: "space-around" },
      ...featuresWithDividers,
    ),

    // Franja de abajo con el llamado a la acción.
    div(
      {
        position: "absolute",
        left: 0,
        bottom: 0,
        width: SIZE,
        height: 108,
        alignItems: "center",
        backgroundImage: "linear-gradient(180deg, rgba(1,14,10,0.92), rgba(0,6,4,0.98))",
        borderTop: "2px solid rgba(62,240,176,0.6)",
        boxShadow: "0 -6px 24px rgba(18,180,128,0.25)",
      },
      div({ flexGrow: 1, height: 108, padding: "0 20px 0 30px", alignItems: "center", justifyContent: "space-between" }, ...stripWithDividers),
      div(
        { position: "relative", width: 318, height: 108, flexShrink: 0, alignItems: "center", paddingLeft: 52 },
        ctaShape(318, 108),
        div({ fontSize: 40, fontWeight: 700, color: "#02140D", marginRight: 8, lineHeight: 1 }, "»"),
        div(
          { flexDirection: "column" },
          div({ fontSize: 23, fontStyle: "italic", fontWeight: 700, color: "#02140D", lineHeight: 1.05 }, "¡Lleva tu productividad"),
          div({ fontSize: 23, fontStyle: "italic", fontWeight: 700, color: "#02140D", lineHeight: 1.05 }, "al siguiente nivel!"),
        ),
      ),
    ),
  );
}
