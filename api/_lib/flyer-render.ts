import { ImageResponse } from "@vercel/og";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { flyerTemplate, SIZE, type FlyerImage, type FlyerSpecs, type GpuLogos } from "./flyer-template.ts";
import { neonBackgroundSvg, neonTemplate } from "./flyer-neon.ts";
import { vitrinaBackgroundSvg, vitrinaTemplate, type BrandLogos } from "./flyer-vitrina.ts";

const asset = (name: string) => readFile(new URL(`../_assets/${name}`, import.meta.url));

type Weight = 400 | 500 | 600 | 700;
type Font = { name: string; data: ArrayBuffer; weight: Weight; style: "normal" | "italic" };

let cached: Promise<{
  fonts: Font[];
  logo: FlyerImage;
  logoDark: FlyerImage;
  mark: FlyerImage;
  backdrop: FlyerImage;
  backdropLight: FlyerImage;
  backdropDark: FlyerImage;
  brandLogos: BrandLogos;
  thinkpad: FlyerImage;
  gpuLogos: GpuLogos;
}> | null = null;

function loadAssets() {
  cached ??= (async () => {
    const files: [string, Weight, "normal" | "italic"][] = [
      ["archivo-narrow-400.woff", 400, "normal"],
      ["archivo-narrow-500.woff", 500, "normal"],
      ["archivo-narrow-600.woff", 600, "normal"],
      ["archivo-narrow-700.woff", 700, "normal"],
      ["archivo-narrow-600-italic.woff", 600, "italic"],
      ["archivo-narrow-700-italic.woff", 700, "italic"],
    ];
    const fonts = await Promise.all(
      files.map(async ([file, weight, style]) => {
        const buf = await asset(file);
        const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
        return { name: "Archivo Narrow", data, weight, style };
      }),
    );
    const image = async (file: string) => {
      const bytes = new Uint8Array(await asset(file));
      return { src: toDataUrl(bytes, "image/png"), ...pngSize(bytes) };
    };
    const backdrop = await sharp(Buffer.from(neonBackgroundSvg())).jpeg({ quality: 92 }).toBuffer();
    const backdropLight = await sharp(Buffer.from(vitrinaBackgroundSvg())).jpeg({ quality: 92 }).toBuffer();
    const backdropDark = await sharp(Buffer.from(vitrinaBackgroundSvg(true))).jpeg({ quality: 92 }).toBuffer();
    return {
      fonts,
      logo: await image("logo-revolt.png"),
      // "RE" en oscuro, para fondos claros (plantilla Vitrina).
      logoDark: await image("logo-revolt-dark.png"),
      brandLogos: {
        lenovo: await image("logo-lenovo.png"),
        hpDark: await image("logo-hp-dark.png"),
        hpLight: await image("logo-hp-light.png"),
        lenovoLight: await image("logo-lenovo-light.png"),
        thinkpadDark: await image("logo-thinkpad-dark.png"),
        thinkpadLight: await image("logo-thinkpad-light.png"),
      },
      mark: await image("logo-mark.png"),
      thinkpad: await image("logo-thinkpad.png"),
      gpuLogos: { nvidia: await image("gpu-nvidia.png"), quadro: await image("gpu-nvidia-quadro.png") },
      backdrop: { src: toDataUrl(backdrop, "image/jpeg"), width: SIZE, height: SIZE },
      backdropLight: { src: toDataUrl(backdropLight, "image/jpeg"), width: SIZE, height: SIZE },
      backdropDark: { src: toDataUrl(backdropDark, "image/jpeg"), width: SIZE, height: SIZE },
    };
  })();
  return cached;
}

export function toDataUrl(bytes: Uint8Array, type: string) {
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Ancho y alto de un PNG, leídos del encabezado IHDR. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const sig = [0x89, 0x50, 0x4e, 0x47];
  if (!sig.every((b, i) => bytes[i] === b)) throw new Error("La imagen recortada no es un PNG");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Brillo, contraste y saturación sobre la laptop recortada (cada uno de -100
 * a 100). Para fotos "quemadas": bajar brillo y subir un poco el contraste.
 * Solo toca el color: la transparencia del recorte queda igual. De paso la
 * achica a lo que ocupa en el flyer (más liviano de armar).
 */
async function prepareCutout(png: Uint8Array, adjust: FlyerSpecs["adjust"]): Promise<FlyerImage> {
  const b = (adjust?.brightness ?? 0) / 100;
  const c = (adjust?.contrast ?? 0) / 100;
  const s = (adjust?.saturation ?? 0) / 100;
  let img = sharp(png).ensureAlpha().resize({ width: 1100, height: 1100, fit: "inside", withoutEnlargement: true });

  if (b || c || s) {
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    const bright = 1 + b * 0.6;
    const contrast = 1 + c;
    const sat = 1 + s;
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i] * bright;
      let g = data[i + 1] * bright;
      let bl = data[i + 2] * bright;
      r = (r - 128) * contrast + 128;
      g = (g - 128) * contrast + 128;
      bl = (bl - 128) * contrast + 128;
      const gray = 0.299 * r + 0.587 * g + 0.114 * bl;
      data[i] = clamp(gray + (r - gray) * sat);
      data[i + 1] = clamp(gray + (g - gray) * sat);
      data[i + 2] = clamp(gray + (bl - gray) * sat);
    }
    img = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  }

  const out = await img.png({ compressionLevel: 6 }).toBuffer({ resolveWithObject: true });
  return { src: toDataUrl(out.data, "image/png"), width: out.info.width, height: out.info.height };
}

/** La silueta de la laptop en un color, desenfocada, con opacidad `op`. */
async function silhouette(png: Buffer, W: number, H: number, m: number, rgb: [number, number, number], op: number, sigma: number) {
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = Math.round(data[i + 3] * op);
  }
  return sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extend({ top: m, bottom: m, left: m, right: m, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .blur(sigma)
    .png()
    .toBuffer();
}

/**
 * En todas las plantillas, para que la laptop no se vea "recortada y pegada":
 * - alrededor: una sombra proyectada suave (separa la tapa del fondo) y, en
 *   los fondos oscuros, un resplandor verde tenue detrás, como si la luz de
 *   los haces la envolviera;
 * - debajo: sombra ancha, sombra de contacto y un reflejo que se apaga.
 * Devuelve una imagen con márgenes: `padX`/`padTop` y `base` dicen dónde está
 * la laptop dentro de ella (ver placeLaptop).
 */
async function stageLaptop(img: FlyerImage, dark: boolean): Promise<FlyerImage> {
  const raw = Buffer.from(img.src.slice(img.src.indexOf(",") + 1), "base64");
  // Sin bordes transparentes: la base de la laptop tiene que ser la última fila.
  const { data: tight, info } = await sharp(raw).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const m = Math.round(Math.max(W, H) * 0.08); // margen para que el desenfoque no se corte
  const pad = Math.round(H * 0.16);
  const CW = W + 2 * m;
  const CH = m + H + pad;

  const shadowOp = dark ? 1 : 0.8;
  const contactOp = 1;
  const shadows = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${CH}">
    <defs>
      <filter id="b1" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="${Math.round(H * 0.03)}"/></filter>
      <filter id="b2" x="-20%" y="-300%" width="140%" height="700%"><feGaussianBlur stdDeviation="${Math.max(2, Math.round(H * 0.008))}"/></filter>
    </defs>
    <ellipse cx="${CW / 2}" cy="${m + H - H * 0.005}" rx="${W * 0.52}" ry="${H * 0.06}" fill="#000" opacity="${shadowOp}" filter="url(#b1)"/>
    <ellipse cx="${CW / 2}" cy="${m + H - H * 0.003}" rx="${W * 0.47}" ry="${H * 0.016}" fill="#000" opacity="${contactOp}" filter="url(#b2)"/>
  </svg>`);

  // Reflejo: la laptop de cabeza, solo una franja, apagándose hacia abajo.
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${pad}">
    <defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="${dark ? 0.34 : 0.26}"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient></defs>
    <rect width="${W}" height="${pad}" fill="url(#f)"/>
  </svg>`);
  // flip primero y en otro paso: en un mismo pipeline sharp recorta antes de voltear.
  const flipped = await sharp(tight).flip().png().toBuffer();
  const reflection = await sharp(flipped)
    .extract({ left: 0, top: 0, width: W, height: pad })
    .composite([{ input: fade, blend: "dest-in" }])
    .blur(1.2)
    .png()
    .toBuffer();

  // Sombra proyectada: la silueta en negro, corrida un poco hacia abajo.
  const drop = await silhouette(tight, W, H, m, [0, 0, 0], dark ? 0.75 : 0.35, Math.max(3, W * 0.012));
  const layers: sharp.OverlayOptions[] = [];
  if (dark) {
    // Resplandor verde detrás: la luz del fondo "envuelve" el borde de la tapa.
    const glow = await silhouette(tight, W, H, m, [18, 180, 128], 0.45, Math.max(6, W * 0.03));
    layers.push({ input: glow, left: 0, top: 0 });
  }
  layers.push(
    { input: drop, left: 0, top: Math.round(H * 0.012) },
    { input: shadows, left: 0, top: 0 },
    { input: reflection, left: m, top: m + H },
    { input: tight, left: m, top: m },
  );

  const out = await sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers)
    .png({ compressionLevel: 6 })
    .toBuffer();
  return { src: toDataUrl(out, "image/png"), width: CW, height: CH, base: m + H, padX: m, padTop: m };
}

/** El flyer en PNG: plantilla + specs + la laptop ya recortada (PNG con transparencia). */
export async function renderFlyer(specs: FlyerSpecs, cutoutPng: Uint8Array): Promise<ImageResponse> {
  pngSize(cutoutPng);
  const [{ fonts, logo, logoDark, mark, backdrop, backdropLight, backdropDark, brandLogos, thinkpad, gpuLogos }, laptop] = await Promise.all([
    loadAssets(),
    prepareCutout(cutoutPng, specs.adjust).then((img) => stageLaptop(img, specs.template !== "vitrina")),
  ]);
  const tree =
    specs.template === "clasica"
      ? flyerTemplate(specs, laptop, logo, thinkpad, gpuLogos)
      : specs.template === "vitrina"
        ? vitrinaTemplate(specs, laptop, logoDark, backdropLight, mark, false, brandLogos)
        : specs.template === "vitrina-oscura"
          ? vitrinaTemplate(specs, laptop, logo, backdropDark, mark, true, brandLogos)
        : neonTemplate(specs, laptop, logo, mark, backdrop, thinkpad, gpuLogos);
  // deno-lint-ignore no-explicit-any
  return new ImageResponse(tree as any, { width: SIZE, height: SIZE, fonts });
}
