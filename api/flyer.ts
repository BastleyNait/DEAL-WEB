import { renderFlyer } from "./_lib/flyer-render.ts";
import type { FlyerSpecs } from "./_lib/flyer-template.ts";

/**
 * GET /api/flyer?d=<base64url de {"s": specs, "c": url del recorte}>
 *
 * Arma el flyer en la nube: plantilla + specs + la laptop ya recortada por el
 * recortador local (DEAL-STUDIO). Sin base de datos: todo lo que define la
 * imagen va en `d`, así el dashboard la previsualiza con un <img> mientras
 * editas, y la misma URL siempre da la misma imagen (se cachea en la CDN).
 */

// Solo recortes de nuestro bucket: que nadie use esto para bajar URLs ajenas.
const CUTOUT_PREFIX = "https://cuicltcfcgojxsugzatf.supabase.co/storage/v1/object/public/flyers/";

const TEXT_FIELDS = [
  "brand",
  "model",
  "hook",
  "tagline",
  "cpu",
  "cpuDetail",
  "ram",
  "ramDetail",
  "storage",
  "storageDetail",
  "screen",
  "screenDetail",
  "gpu",
  "gpuDetail",
] as const;
// Los flyers ya no llevan precio (pedido del dueño): si viene, se ignora.

function clean(raw: unknown): FlyerSpecs | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of TEXT_FIELDS) {
    const v = input[key];
    if (typeof v === "string" && v.trim()) out[key] = v.trim().slice(0, key === "tagline" ? 70 : key === "hook" ? 28 : 40);
  }
  const battery = Number(input.battery);
  if (input.battery != null && input.battery !== "" && Number.isFinite(battery) && battery > 0 && battery <= 100) {
    out.battery = battery;
  }
  out.charger = input.charger === true;
  out.office = input.office === true;
  out.template = ["clasica", "vitrina", "vitrina-oscura"].includes(input.template as string)
    ? (input.template as FlyerSpecs["template"])
    : "neon";
  if (input.adjust && typeof input.adjust === "object") {
    const adjust: Record<string, number> = {};
    for (const key of ["brightness", "contrast", "saturation"]) {
      const v = Number((input.adjust as Record<string, unknown>)[key]);
      if (Number.isFinite(v) && v !== 0) adjust[key] = Math.max(-100, Math.min(100, Math.round(v)));
    }
    if (Object.keys(adjust).length) out.adjust = adjust;
  }
  if (!out.brand || !out.model || !out.cpu || !out.ram || !out.storage) return null;
  return out as unknown as FlyerSpecs;
}

function decode(d: string): unknown {
  const b64 = d.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
}

const fail = (status: number, message: string) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(request: Request): Promise<Response> {
  const d = new URL(request.url).searchParams.get("d");
  if (!d || d.length > 6000) return fail(400, "Falta d (o es demasiado largo).");

  let payload: { s?: unknown; c?: unknown };
  try {
    payload = decode(d) as typeof payload;
  } catch {
    return fail(400, "d no es un JSON en base64url.");
  }
  const specs = clean(payload.s);
  if (!specs) return fail(400, "Faltan specs: marca, modelo, procesador, RAM y almacenamiento.");
  const cutoutUrl = typeof payload.c === "string" ? payload.c : "";
  if (!cutoutUrl.startsWith(CUTOUT_PREFIX) || cutoutUrl.includes("..")) return fail(400, "El recorte tiene que ser del bucket flyers.");

  const cutout = await fetch(cutoutUrl);
  if (!cutout.ok) return fail(404, "No se encontró el recorte.");

  try {
    const image = await renderFlyer(specs, new Uint8Array(await cutout.arrayBuffer()));
    const png = await image.arrayBuffer();
    return new Response(png, {
      headers: {
        "Content-Type": "image/png",
        // La URL define la imagen entera: se puede cachear para siempre.
        "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
      },
    });
  } catch (err) {
    console.error(err);
    return fail(500, err instanceof Error ? err.message : String(err));
  }
}
