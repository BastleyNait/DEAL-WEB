/**
 * Renderiza un flyer en local para probar la plantilla sin desplegar:
 *   node --experimental-transform-types scripts/render-flyer.ts recorte.png specs.json salida.png
 */
import { readFile, writeFile } from "node:fs/promises";
import { renderFlyer } from "../api/_lib/flyer-render.ts";

const [cutout, specsPath, out] = process.argv.slice(2);
const specs = JSON.parse(await readFile(specsPath, "utf8"));
const t = Date.now();
const res = await renderFlyer(specs, new Uint8Array(await readFile(cutout)));
await writeFile(out, Buffer.from(await res.arrayBuffer()));
console.log(`${out} en ${Date.now() - t} ms`);
