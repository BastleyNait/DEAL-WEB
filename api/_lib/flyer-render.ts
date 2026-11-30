import { ImageResponse } from "@vercel/og";
import { readFile } from "node:fs/promises";
import { flyerTemplate, SIZE, type FlyerImage, type FlyerSpecs } from "./flyer-template.ts";

const asset = (name: string) => readFile(new URL(`../_assets/${name}`, import.meta.url));

let cached: Promise<{ fonts: { name: string; data: ArrayBuffer; weight: 400 | 500 | 600 | 700 }[]; logo: FlyerImage }> | null = null;

function loadAssets() {
  cached ??= (async () => {
    const weights = [400, 500, 600, 700] as const;
    const fonts = await Promise.all(
      weights.map(async (weight) => {
        const buf = await asset(`archivo-narrow-${weight}.woff`);
        return { name: "Archivo Narrow", data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, weight };
      }),
    );
    const logoBytes = new Uint8Array(await asset("logo-revolt.png"));
    return { fonts, logo: { src: toDataUrl(logoBytes, "image/png"), ...pngSize(logoBytes) } };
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

/** El flyer en PNG: plantilla + specs + la laptop ya recortada (PNG con transparencia). */
export async function renderFlyer(specs: FlyerSpecs, cutoutPng: Uint8Array): Promise<ImageResponse> {
  const { fonts, logo } = await loadAssets();
  const laptop = { src: toDataUrl(cutoutPng, "image/png"), ...pngSize(cutoutPng) };
  // deno-lint-ignore no-explicit-any
  return new ImageResponse(flyerTemplate(specs, laptop, logo) as any, { width: SIZE, height: SIZE, fonts });
}
