<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { PublishClient, StoreLaptop } from "../domain/publish-types";
import {
  coverIsStale,
  cutoutFor,
  fileNameFor,
  type FlyerAdjust,
  type FlyerTemplate,
  flyerImageUrl,
  missingFields,
  specsFromStore,
  type Flyer,
  type FlyerClient,
  type FlyerSource,
  type FlyerSpecs,
  type StudioStatus,
} from "../domain/flyer";

const props = defineProps<{
  client: FlyerClient;
  publishClient: PublishClient;
  /** App oculta el panel en vez de desarmarlo (así no se pierde lo que estabas haciendo). */
  open?: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

// ---- Estado del recortador (tu PC) y lista de flyers -------------------------
const studio = ref<StudioStatus>({ online: false, working: false });
const studioLoaded = ref(false);
const flyers = ref<Flyer[]>([]);
const listError = ref<string | null>(null);

async function refreshStudio() {
  studio.value = await props.client.studioStatus().catch(() => ({ online: false, working: false }));
  studioLoaded.value = true;
}
async function reloadList() {
  try {
    flyers.value = await props.client.list();
    listError.value = null;
  } catch (err) {
    listError.value = err instanceof Error ? err.message : String(err);
  }
}

const pending = computed(() => flyers.value.some((f) => f.status === "queued" || f.status === "cutting"));
let poll: ReturnType<typeof setInterval> | undefined;
onMounted(async () => {
  await Promise.all([refreshStudio(), reloadList()]);
  if (flyers.value.length === 0) startNew();
  poll = setInterval(() => {
    if (props.open === false) return; // oculto: no consultar
    refreshStudio();
    if (pending.value) reloadList();
  }, 4000);
});
onBeforeUnmount(() => clearInterval(poll));

const STATUS_TEXT: Record<Flyer["status"], string> = {
  queued: "En cola",
  cutting: "Recortando…",
  ready: "Listo",
  failed: "Falló",
};

// ---- Modo: crear uno nuevo o editar uno existente -----------------------------
const mode = ref<"new" | "edit">("edit");
const selectedId = ref<string | null>(null);
const selected = computed(() => flyers.value.find((f) => f.id === selectedId.value) ?? null);

const draft = ref<Partial<FlyerSpecs>>({});
const dirty = ref(false);

function select(f: Flyer) {
  mode.value = "edit";
  selectedId.value = f.id;
  draft.value = { ...f.specs };
  dirty.value = false;
  message.value = null;
  errorMessage.value = null;
}

// ---- Nuevo flyer: laptop de la tienda (o foto propia) → foto → specs ---------
const catalog = ref<StoreLaptop[]>([]);
const catalogLoading = ref(false);
const source = ref<FlyerSource | null>(null);
const sourceLoading = ref(false);
const photoUrl = ref<string | null>(null);
const uploading = ref(false);

async function startNew() {
  mode.value = "new";
  selectedId.value = null;
  source.value = null;
  photoUrl.value = null;
  // Por defecto el equipo viene con cargador (se puede desmarcar).
  draft.value = { charger: true };
  message.value = null;
  errorMessage.value = null;
  await loadCatalog();
}

// ---- Lista de "Nuevo flyer": búsqueda, filtros y orden ------------------------
type CatalogFilter = "sin-flyer" | "todas" | "con-flyer" | "publicadas" | "borradores";
type CatalogSort = "sin-flyer" | "nombre" | "precio-desc" | "precio-asc";
const CATALOG_FILTERS: { id: CatalogFilter; label: string }[] = [
  { id: "sin-flyer", label: "Sin flyer" },
  { id: "con-flyer", label: "Con flyer" },
  { id: "publicadas", label: "En la tienda" },
  { id: "borradores", label: "Borradores" },
  { id: "todas", label: "Todas" },
];
const catalogQuery = ref("");
const catalogFilter = ref<CatalogFilter>("sin-flyer");
const catalogSort = ref<CatalogSort>("sin-flyer");
const catalogBrand = ref("");

/** Laptops de la tienda que ya tienen un flyer (hecho para ella o puesto en sus fotos). */
const withFlyer = computed(() => {
  const ids = new Set<string>();
  for (const f of flyers.value) {
    if (f.productId) ids.add(f.productId);
    if (f.coverProductId) ids.add(f.coverProductId);
  }
  return ids;
});
const catalogBrands = computed(() =>
  [...new Set(catalog.value.map((l) => l.brand?.trim()).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b)),
);
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function catalogCount(filter: CatalogFilter): number {
  return catalog.value.filter((l) => matchesFilter(l, filter)).length;
}
function matchesFilter(l: StoreLaptop, filter: CatalogFilter): boolean {
  if (filter === "sin-flyer") return !withFlyer.value.has(l.productId);
  if (filter === "con-flyer") return withFlyer.value.has(l.productId);
  if (filter === "publicadas") return l.isActive;
  if (filter === "borradores") return !l.isActive;
  return true;
}
const visibleCatalog = computed(() => {
  const words = norm(catalogQuery.value).split(/\s+/).filter(Boolean);
  const list = catalog.value.filter((l) => {
    if (!matchesFilter(l, catalogFilter.value)) return false;
    if (catalogBrand.value && l.brand?.trim() !== catalogBrand.value) return false;
    const text = norm([l.name, l.brand, l.processor, l.ram, l.storage].filter(Boolean).join(" "));
    return words.every((w) => text.includes(w));
  });
  const byName = (a: StoreLaptop, b: StoreLaptop) => a.name.localeCompare(b.name);
  const sorters: Record<CatalogSort, (a: StoreLaptop, b: StoreLaptop) => number> = {
    // Lo que falta hacer primero: sin flyer, después en la tienda antes que borradores.
    "sin-flyer": (a, b) =>
      Number(withFlyer.value.has(a.productId)) - Number(withFlyer.value.has(b.productId)) ||
      Number(b.isActive) - Number(a.isActive) ||
      byName(a, b),
    nombre: byName,
    "precio-desc": (a, b) => b.price - a.price || byName(a, b),
    "precio-asc": (a, b) => a.price - b.price || byName(a, b),
  };
  return [...list].sort(sorters[catalogSort.value]);
});
function clearCatalogFilters() {
  catalogQuery.value = "";
  catalogFilter.value = "todas";
  catalogBrand.value = "";
}
function storePrice(l: StoreLaptop): string {
  const symbol = l.currency === "PEN" ? "S/" : l.currency === "USD" ? "$" : l.currency;
  return `${symbol} ${Math.round(l.price).toLocaleString("en-US")}`;
}

async function loadCatalog() {
  if (catalog.value.length === 0 && !catalogLoading.value) {
    catalogLoading.value = true;
    try {
      catalog.value = (await props.publishClient.storeCatalog()).sort(
        (a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name),
      );
    } catch (err) {
      errorMessage.value = `No se pudo leer la tienda: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      catalogLoading.value = false;
    }
  }
}

async function pickLaptop(l: StoreLaptop) {
  sourceLoading.value = true;
  errorMessage.value = null;
  try {
    source.value = await props.client.source(l.productId);
    photoUrl.value = source.value.images[0] ?? null;
    draft.value = specsFromStore(source.value);
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
  } finally {
    sourceLoading.value = false;
  }
}

async function onUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploading.value = true;
  errorMessage.value = null;
  try {
    photoUrl.value = await props.client.upload(file);
    if (!source.value) draft.value = { ...draft.value };
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
  } finally {
    uploading.value = false;
    (event.target as HTMLInputElement).value = "";
  }
}

const busy = ref(false);
const message = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

async function create() {
  if (!photoUrl.value) return;
  busy.value = true;
  errorMessage.value = null;
  try {
    const id = await props.client.create({
      sourceUrl: photoUrl.value,
      productId: source.value?.productId,
      specs: draft.value,
    });
    await reloadList();
    const created = flyers.value.find((f) => f.id === id);
    if (created) select(created);
    message.value = studio.value.online
      ? "Listo: tu PC lo está recortando (10 a 45 segundos)."
      : "Quedó en cola. Prende el recortador en tu PC para que lo recorte.";
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

// ---- Editor de specs ------------------------------------------------------------
type Field = { key: keyof FlyerSpecs; label: string; placeholder: string; wide?: boolean };
const FIELD_GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: "Equipo",
    fields: [
      { key: "brand", label: "Marca / línea *", placeholder: "Lenovo ThinkPad" },
      { key: "model", label: "Modelo *", placeholder: "E14 Gen 2" },
      { key: "hook", label: "Gancho (arriba a la derecha)", placeholder: "Workstation Pro" },
      { key: "tagline", label: "Frase corta", placeholder: "Para trabajo, universidad y programación", wide: true },
    ],
  },
  {
    title: "Specs",
    fields: [
      { key: "cpu", label: "Procesador *", placeholder: "Intel Core i7" },
      { key: "cpuDetail", label: "Detalle", placeholder: "11.ª gen · i7-1165G7" },
      { key: "ram", label: "RAM *", placeholder: "16GB" },
      { key: "ramDetail", label: "Detalle", placeholder: "DDR4" },
      { key: "storage", label: "Almacenamiento *", placeholder: "512GB SSD" },
      { key: "storageDetail", label: "Detalle", placeholder: "NVMe" },
      { key: "screen", label: "Pantalla", placeholder: '14" Full HD' },
      { key: "screenDetail", label: "Detalle", placeholder: "IPS · Táctil" },
      { key: "gpu", label: "Gráfica dedicada", placeholder: "NVIDIA Quadro P620" },
      { key: "gpuDetail", label: "Detalle", placeholder: "4GB de video" },
    ],
  },
];

function setField(key: keyof FlyerSpecs, value: string) {
  (draft.value as Record<string, unknown>)[key] = value;
  dirty.value = true;
}
function setBattery(value: string) {
  draft.value.battery = value === "" ? undefined : Number(value);
  dirty.value = true;
}
function setFlag(key: "charger" | "office", value: boolean) {
  draft.value[key] = value;
  dirty.value = true;
}
/** Marcada por defecto; al desmarcarla va el recorte tal cual. */
function setRevoltScreen(on: boolean) {
  draft.value.plainScreen = on ? undefined : true;
  dirty.value = true;
}
const TEMPLATES: { id: FlyerTemplate; label: string }[] = [
  { id: "neon", label: "Neón" },
  { id: "clasica", label: "Clásica" },
  { id: "vitrina", label: "Vitrina" },
  { id: "vitrina-oscura", label: "Vitrina oscura" },
];
function setTemplate(t: FlyerTemplate) {
  draft.value.template = t;
  dirty.value = true;
}

// Ajustes de la foto (fotos "quemadas": bajar brillo, subir contraste).
const ADJUSTS: { key: keyof FlyerAdjust; label: string }[] = [
  { key: "brightness", label: "Brillo" },
  { key: "contrast", label: "Contraste" },
  { key: "saturation", label: "Saturación" },
];
function setAdjust(key: keyof FlyerAdjust, value: number) {
  draft.value.adjust = { ...draft.value.adjust, [key]: value };
  dirty.value = true;
}
function resetAdjust() {
  draft.value.adjust = {};
  dirty.value = true;
}
/** Punto de partida para una foto sobreexpuesta. */
function fixBurned() {
  draft.value.adjust = { brightness: -18, contrast: 22, saturation: 10 };
  dirty.value = true;
}

// ---- Flyer como primera foto en la tienda (en Facebook va al final) ----------
const coverBusy = ref(false);
const coverProductId = ref("");
const coverStale = computed(() => (selected.value ? coverIsStale(selected.value, draft.value) : false));
const coverProductName = computed(() => {
  const id = selected.value?.coverProductId ?? selected.value?.productId;
  return catalog.value.find((l) => l.productId === id)?.name ?? null;
});
watch(selected, (f) => {
  if (f && !f.productId && !f.coverProductId) loadCatalog();
});

async function setCover() {
  if (!selected.value) return;
  coverBusy.value = true;
  errorMessage.value = null;
  message.value = null;
  try {
    // El flyer se arma con lo guardado: primero se guardan los cambios.
    if (dirty.value) {
      await props.client.save(selected.value.id, draft.value);
      dirty.value = false;
    }
    const result = await props.client.setCover(selected.value.id, coverProductId.value || undefined);
    await reloadList();
    message.value =
      `Listo: es la primera foto de la laptop en revolt-laptops.com/laptops/${result.slug} (en Facebook va al final). ` +
      (result.facebookPosted
        ? "Ya estaba publicada en Facebook: ese aviso no cambia solo; las próximas publicaciones sí salen con el flyer al final."
        : "Facebook la va a usar cuando la publique.");
  } catch (err) {
    errorMessage.value = `No se pudo agregar el flyer a las fotos: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    coverBusy.value = false;
  }
}

// ---- Rehacer todos los flyers que están en la tienda ----------------------------
// Para cuando cambia el recortador (p. ej. el escritorio en la pantalla): cada
// flyer que está en la tienda se vuelve a recortar y, apenas queda listo, se
// vuelve a armar y reemplaza su foto en la tienda (como "Actualizar en la
// tienda"). Corre mientras el panel esté abierto; si se cierra, lo que quedó a
// medias se puede terminar con "Actualizar en la tienda" en cada uno.
const inStore = computed(() => flyers.value.filter((f) => !!f.coverProductId));
const bulk = ref<{ total: number; waiting: string[]; done: number; failed: string[]; running: boolean } | null>(null);
let bulkUploading = false;
/** Plantilla que van a tener todos (la misma de antes de cada uno si es "keep"). */
const bulkTemplate = ref<FlyerTemplate | "keep">("vitrina-oscura");
/** Volver a recortar (para la pantalla nueva) o solo rearmar con el recorte que ya tienen. */
const bulkRecut = ref(true);

async function redoStoreFlyers() {
  const list = inStore.value;
  if (!list.length || bulk.value?.running) return;
  const tpl = TEMPLATES.find((t) => t.id === bulkTemplate.value)?.label;
  const ok = confirm(
    `Se van a rehacer los ${list.length} flyers que están en la tienda` +
      (tpl ? ` con la plantilla ${tpl}` : "") +
      (bulkRecut.value ? ", recortando de nuevo la foto (necesita el recortador prendido)" : "") +
      ", y se va a reemplazar su foto en la tienda (las publicaciones de Facebook ya hechas no cambian). ¿Seguir?",
  );
  if (!ok) return;
  const b = (bulk.value = { total: list.length, waiting: [] as string[], done: 0, failed: [] as string[], running: true as boolean });
  for (const f of list) {
    try {
      if (bulkTemplate.value !== "keep" && f.specs.template !== bulkTemplate.value) {
        // flyer-save reemplaza las specs enteras: van todas, con la plantilla nueva.
        await props.client.save(f.id, { ...f.specs, template: bulkTemplate.value });
      }
      if (bulkRecut.value) {
        await props.client.retry(f.id);
        b.waiting.push(f.id);
      } else {
        await props.client.setCover(f.id, f.coverProductId ?? undefined);
        b.done++;
      }
    } catch {
      b.failed.push(titleOf(f));
    }
  }
  await reloadList();
  if (!b.waiting.length) b.running = false;
  bulkStep();
}

/** Lo que ya se recortó, se sube a la tienda, de a uno. */
async function bulkStep() {
  const b = bulk.value;
  if (!b?.running || bulkUploading) return;
  bulkUploading = true;
  try {
    for (;;) {
      const ready = flyers.value.find((f) => b.waiting.includes(f.id) && (f.status === "ready" || f.status === "failed"));
      if (!ready) break;
      b.waiting = b.waiting.filter((id) => id !== ready.id);
      if (ready.status === "failed") {
        b.failed.push(titleOf(ready));
        continue;
      }
      try {
        await props.client.setCover(ready.id, ready.coverProductId ?? undefined);
        b.done++;
      } catch {
        b.failed.push(titleOf(ready));
      }
    }
    if (!b.waiting.length) {
      b.running = false;
      await reloadList();
    }
  } finally {
    bulkUploading = false;
  }
}
watch(flyers, () => bulkStep());

async function removeCover() {
  if (!selected.value) return;
  coverBusy.value = true;
  errorMessage.value = null;
  try {
    await props.client.removeCover(selected.value.id);
    await reloadList();
    message.value = "Flyer quitado: la laptop vuelve a sus fotos de antes.";
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
  } finally {
    coverBusy.value = false;
  }
}

// El navegador no puede correr comandos en tu PC: se baja un .cmd que, con
// doble clic, ejecuta public/recortador/instalar.ps1 (clona o actualiza
// DEAL-STUDIO, instala dependencias y prende el recortador).
const installMessage = ref("");
const installCommand = `powershell -NoProfile -ExecutionPolicy Bypass -Command "irm ${window.location.origin}/recortador/instalar.ps1 | iex"`;

function downloadInstaller() {
  const cmd = `@echo off\r\ntitle Recortador REVOLT\r\n${installCommand}\r\npause\r\n`;
  const url = URL.createObjectURL(new Blob([cmd], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "recortador-revolt.cmd";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  installMessage.value =
    "Abre recortador-revolt.cmd (doble clic). Si Windows avisa, pon \"Más información\" → \"Ejecutar de todas formas\". La primera vez tarda varios minutos.";
}

async function copyInstallCommand() {
  try {
    await navigator.clipboard.writeText(installCommand);
    installMessage.value = "Comando copiado: pégalo en PowerShell y presiona Enter.";
  } catch {
    installMessage.value = installCommand;
  }
}

const missing = computed(() => missingFields(draft.value));

// Vista previa: la arma la nube; se espera a que dejes de escribir.
const previewUrl = ref<string | null>(null);
const previewLoading = ref(false);
let previewTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  [draft, () => selected.value?.cutoutUrl, mode],
  () => {
    clearTimeout(previewTimer);
    const cutout = mode.value === "edit" && selected.value ? cutoutFor(selected.value, draft.value) : null;
    if (!cutout || missing.value.length) {
      previewUrl.value = null;
      return;
    }
    previewTimer = setTimeout(() => {
      const next = flyerImageUrl(draft.value, cutout);
      if (next !== previewUrl.value) {
        previewLoading.value = true;
        previewUrl.value = next;
      }
    }, 600);
  },
  { deep: true, immediate: true },
);
onBeforeUnmount(() => clearTimeout(previewTimer));

async function save() {
  if (!selected.value) return;
  busy.value = true;
  errorMessage.value = null;
  try {
    await props.client.save(selected.value.id, draft.value);
    dirty.value = false;
    await reloadList();
    message.value = "Specs guardadas.";
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

async function download() {
  if (!previewUrl.value) return;
  busy.value = true;
  errorMessage.value = null;
  try {
    const res = await fetch(previewUrl.value);
    if (!res.ok) throw new Error(await res.text());
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileNameFor(draft.value);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (dirty.value) await save();
  } catch (err) {
    errorMessage.value = `No se pudo descargar: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    busy.value = false;
  }
}

async function retry() {
  if (!selected.value) return;
  await props.client.retry(selected.value.id).catch((err) => (errorMessage.value = String(err)));
  await reloadList();
}

async function remove() {
  if (!selected.value || !confirm("¿Borrar este flyer? La foto original en la tienda no se toca.")) return;
  await props.client.remove(selected.value.id).catch((err) => (errorMessage.value = String(err)));
  await reloadList();
  startNew();
}

// El aviso "tu PC lo está recortando" sobra cuando el recorte ya llegó.
watch(
  () => selected.value?.status,
  (status, before) => {
    if (status === "ready" && before && before !== "ready") message.value = null;
  },
);

const thumbOf = (f: Flyer) => f.cutoutUrl ?? f.sourceUrl;
const titleOf = (f: Flyer) => [f.specs.brand, f.specs.model].filter(Boolean).join(" ") || "Sin nombre";
</script>

<template>
  <!-- Clic afuera NO cierra: se perdía lo que estabas haciendo. Se cierra con ✕. -->
  <div class="backdrop">
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Flyers de laptops">
      <header class="head">
        <div class="head-main">
          <h2>Flyers</h2>
          <p class="sub label">la foto se recorta en tu PC · la plantilla se arma en la nube</p>
        </div>
        <span class="studio" :class="{ on: studio.online }">
          <span class="dot" :class="{ working: studio.working }" aria-hidden="true"></span>
          {{
            !studioLoaded
              ? "Revisando el recortador…"
              : studio.online
                ? studio.working
                  ? "Recortador trabajando"
                  : "Recortador encendido"
                : "Recortador apagado"
          }}
        </span>
        <button type="button" class="mini" title="Baja el instalador: clona o actualiza DEAL-STUDIO, instala y lo prende" @click="downloadInstaller">
          ⬇ Instalar recortador
        </button>
        <button type="button" class="close" aria-label="Cerrar" @click="emit('close')">✕</button>
      </header>

      <div class="body">
        <aside class="side">
          <button type="button" class="primary block" @click="startNew">+ Nuevo flyer</button>
          <div v-if="inStore.length" class="redo-opts">
            <select v-model="bulkTemplate" :disabled="bulk?.running" aria-label="Plantilla para rehacer los de la tienda">
              <option v-for="t in TEMPLATES" :key="t.id" :value="t.id">{{ t.label }}</option>
              <option value="keep">La que ya tiene cada uno</option>
            </select>
            <label><input v-model="bulkRecut" type="checkbox" :disabled="bulk?.running" /> recortar de nuevo</label>
          </div>
          <button
            v-if="inStore.length"
            type="button"
            class="mini block redo"
            :disabled="bulk?.running"
            title="Vuelve a recortar todos los flyers que están en la tienda y reemplaza su foto ahí"
            @click="redoStoreFlyers"
          >
            ↻ Rehacer los de la tienda ({{ inStore.length }})
          </button>
          <p v-if="bulk" class="hint redo-status" :class="{ ok: !bulk.running && !bulk.failed.length }">
            {{
              bulk.running
                ? `Rehaciendo: ${bulk.done} de ${bulk.total} ya actualizados en la tienda` +
                  (studio.online ? "…" : " · prende el recortador para que avance")
                : `Listo: ${bulk.done} de ${bulk.total} actualizados en la tienda.`
            }}
            <template v-if="bulk.failed.length"> Fallaron: {{ bulk.failed.join(", ") }}.</template>
          </p>
          <p v-if="listError" class="notice error">{{ listError }}</p>
          <ul class="flyers">
            <li v-for="f in flyers" :key="f.id">
              <button type="button" class="flyer" :class="{ active: f.id === selectedId }" @click="select(f)">
                <img :src="thumbOf(f)" alt="" loading="lazy" decoding="async" :class="{ cut: !!f.cutoutUrl }" />
                <span class="flyer-text">
                  <span class="flyer-title">{{ titleOf(f) }}</span>
                  <span class="chip" :class="f.status">{{ STATUS_TEXT[f.status] }}</span>
                </span>
              </button>
            </li>
          </ul>
        </aside>

        <section class="main">
          <p v-if="installMessage" class="hint ok install-msg">{{ installMessage }}</p>
          <div v-if="!studio.online && studioLoaded" class="notice">
            <p>
              El recortador corre en tu PC. Baja el instalador y ábrelo: si el repo <code>DEAL-STUDIO</code> no está lo
              clona, instala lo que falte y lo prende (si ya está, lo actualiza y lo prende). Puedes crear flyers
              igual: quedan en cola hasta que lo prendas.
            </p>
            <div class="install-row">
              <button type="button" class="primary" @click="downloadInstaller">⬇ Instalar / prender recortador</button>
              <button type="button" class="mini" @click="copyInstallCommand">Copiar comando de PowerShell</button>
            </div>
          </div>

          <!-- ===== Nuevo ===== -->
          <template v-if="mode === 'new'">
            <template v-if="!photoUrl">
              <h3 class="label">1 · Elige la laptop de la tienda</h3>
              <label class="upload">
                <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="uploading" @change="onUpload" />
                {{ uploading ? "Subiendo…" : "o sube una foto propia" }}
              </label>
              <p v-if="catalogLoading" class="empty">Leyendo las laptops de revolt-laptops.com…</p>
              <p v-if="sourceLoading" class="empty">Leyendo la laptop…</p>
              <template v-if="!sourceLoading && catalog.length">
                <div class="catalog-tools">
                  <input
                    v-model="catalogQuery"
                    type="search"
                    class="catalog-search"
                    placeholder="Buscar: modelo, i7, 16GB, T14…"
                    aria-label="Buscar laptop"
                  />
                  <select v-model="catalogBrand" aria-label="Marca">
                    <option value="">Todas las marcas</option>
                    <option v-for="b in catalogBrands" :key="b" :value="b">{{ b }}</option>
                  </select>
                  <select v-model="catalogSort" aria-label="Ordenar">
                    <option value="sin-flyer">Pendientes primero</option>
                    <option value="nombre">Nombre (A-Z)</option>
                    <option value="precio-desc">Precio: mayor a menor</option>
                    <option value="precio-asc">Precio: menor a mayor</option>
                  </select>
                </div>
                <div class="segmented catalog-filters" role="radiogroup" aria-label="Filtrar laptops">
                  <button
                    v-for="f in CATALOG_FILTERS"
                    :key="f.id"
                    type="button"
                    role="radio"
                    :aria-checked="catalogFilter === f.id"
                    :class="{ active: catalogFilter === f.id }"
                    @click="catalogFilter = f.id"
                  >
                    {{ f.label }} <span class="mono count">{{ catalogCount(f.id) }}</span>
                  </button>
                </div>
              </template>
              <ul v-if="!sourceLoading && visibleCatalog.length" class="catalog">
                <li v-for="l in visibleCatalog" :key="l.productId">
                  <button type="button" class="laptop" @click="pickLaptop(l)">
                    <img v-if="l.image" :src="l.image" alt="" loading="lazy" decoding="async" />
                    <span v-else class="laptop-noimg" aria-hidden="true">sin foto</span>
                    <span class="laptop-text">
                      <span class="laptop-name">{{ l.name }}</span>
                      <span class="laptop-specs mono">{{ [l.processor, l.ram, l.storage].filter(Boolean).join(" · ") }}</span>
                      <span class="laptop-meta mono">
                        {{ storePrice(l) }} · {{ l.photos }} foto{{ l.photos === 1 ? "" : "s" }}
                        <template v-if="l.inTransit"> · en camino</template>
                      </span>
                    </span>
                    <span class="laptop-chips">
                      <span v-if="withFlyer.has(l.productId)" class="chip ok">Con flyer</span>
                      <span v-if="!l.isActive" class="chip">Borrador</span>
                    </span>
                  </button>
                </li>
              </ul>
              <p v-else-if="!sourceLoading && !catalogLoading && catalog.length" class="empty">
                Ninguna laptop con esos filtros.
                <button type="button" class="link-btn" @click="clearCatalogFilters">Ver todas</button>
              </p>
            </template>

            <template v-else>
              <div class="pick-head">
                <h3 class="label">2 · Elige la foto a recortar</h3>
                <button type="button" class="ghost" @click="startNew">← Otra laptop</button>
              </div>
              <div v-if="source" class="photos">
                <button
                  v-for="url in source.images"
                  :key="url"
                  type="button"
                  class="photo"
                  :class="{ active: url === photoUrl }"
                  @click="photoUrl = url"
                >
                  <img :src="url" alt="" loading="lazy" decoding="async" />
                </button>
                <label class="photo add">
                  <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="uploading" @change="onUpload" />
                  {{ uploading ? "…" : "+ Subir" }}
                </label>
              </div>
              <img v-else :src="photoUrl" alt="" class="single" />
              <p class="hint">
                Sale mejor con la laptop entera, de frente, sin manos ni objetos al lado.
              </p>
            </template>
          </template>

          <!-- ===== Editar ===== -->
          <div v-if="mode === 'edit' && selected" class="preview-wrap">
            <div class="preview">
              <img
                v-if="previewUrl"
                :key="previewUrl"
                :src="previewUrl"
                alt="Vista previa del flyer"
                @load="previewLoading = false"
                @error="previewLoading = false"
              />
              <div v-else class="preview-empty">
                <img :src="selected.sourceUrl" alt="" />
                <p v-if="selected.status === 'queued'">
                  En cola{{ studio.online ? ": empieza en segundos" : ": prende el recortador en tu PC" }}.
                </p>
                <p v-else-if="selected.status === 'cutting'">Tu PC está recortando la laptop…</p>
                <p v-else-if="selected.status === 'failed'" class="bad">Falló el recorte: {{ selected.error }}</p>
                <p v-else-if="missing.length">Faltan datos: {{ missing.join(", ") }}.</p>
              </div>
              <span v-if="previewLoading && previewUrl" class="loading-tag">armando…</span>
            </div>
            <p v-if="selected.cutoutNote" class="notice warn">
              Ojo con el recorte: {{ selected.cutoutNote }}. Si se ve mal, crea otro flyer con otra foto.
            </p>
            <div class="actions">
              <button type="button" class="primary" :disabled="!previewUrl || busy" @click="download">⬇ Descargar PNG</button>
              <a v-if="previewUrl" :href="previewUrl" target="_blank" rel="noopener" class="ghost link">Abrir</a>
              <button type="button" class="ghost" :disabled="!dirty || busy" @click="save">Guardar specs</button>
              <button
                type="button"
                class="ghost"
                :disabled="selected.status === 'cutting' || selected.status === 'queued'"
                @click="retry"
              >
                Recortar de nuevo
              </button>
              <button type="button" class="ghost danger" @click="remove">Borrar</button>
            </div>

            <section class="cover" :class="{ on: !!selected.coverUrl }">
              <template v-if="selected.coverUrl">
                <p>
                  <strong>✓ Es la primera foto en la tienda</strong>
                  <span v-if="coverProductName"> · {{ coverProductName }}</span>
                </p>
                <p v-if="coverStale || dirty" class="stale">Cambiaste el flyer: en la tienda todavía está la versión anterior.</p>
                <div class="actions">
                  <button
                    type="button"
                    :class="coverStale || dirty ? 'primary' : 'ghost'"
                    :disabled="coverBusy || !previewUrl"
                    title="Vuelve a armar el flyer y lo pone como primera foto en la tienda"
                    @click="setCover"
                  >
                    {{ coverBusy ? "Subiendo…" : coverStale || dirty ? "Actualizar en la tienda" : "Volver a subir a la tienda" }}
                  </button>
                  <button type="button" class="ghost" :disabled="coverBusy" @click="removeCover">Quitar de la tienda</button>
                </div>
              </template>
              <template v-else>
                <p>
                  <strong>Flyer primero</strong> · queda como primera foto en la tienda. En Facebook va al final, y la portada es la foto real de la que sale el flyer, con la insignia del cargador.
                </p>
                <label v-if="!selected.productId" class="cover-pick">
                  <span>¿De qué laptop de la tienda?</span>
                  <select v-model="coverProductId">
                    <option value="" disabled>{{ catalogLoading ? "Leyendo la tienda…" : "Elige la laptop" }}</option>
                    <option v-for="l in catalog" :key="l.productId" :value="l.productId">{{ l.name }}</option>
                  </select>
                </label>
                <div class="actions">
                  <button
                    type="button"
                    class="primary"
                    :disabled="coverBusy || !previewUrl || (!selected.productId && !coverProductId)"
                    @click="setCover"
                  >
                    {{ coverBusy ? "Subiendo a la tienda…" : "Agregar a las fotos" }}
                  </button>
                </div>
              </template>
            </section>
          </div>

          <p v-if="message" class="hint ok">{{ message }}</p>
          <p v-if="errorMessage" class="notice error">{{ errorMessage }}</p>

          <!-- ===== Specs (en los dos modos) ===== -->
          <form
            v-if="(mode === 'new' && photoUrl) || (mode === 'edit' && selected)"
            class="specs"
            @submit.prevent="mode === 'new' ? create() : save()"
          >
            <fieldset class="looks">
              <legend class="label">Diseño</legend>
              <div class="segmented" role="radiogroup" aria-label="Diseño del flyer">
                <button
                  v-for="t in TEMPLATES"
                  :key="t.id"
                  type="button"
                  role="radio"
                  :aria-checked="(draft.template ?? 'neon') === t.id"
                  :class="{ active: (draft.template ?? 'neon') === t.id }"
                  @click="setTemplate(t.id)"
                >
                  {{ t.label }}
                </button>
              </div>
            </fieldset>
            <fieldset class="looks">
              <legend class="label">Ajustes de la foto</legend>
              <label v-for="a in ADJUSTS" :key="a.key" class="slider">
                <span>{{ a.label }} <b class="mono">{{ draft.adjust?.[a.key] ?? 0 }}</b></span>
                <input
                  type="range"
                  min="-60"
                  max="60"
                  step="2"
                  :value="draft.adjust?.[a.key] ?? 0"
                  @input="setAdjust(a.key, Number(($event.target as HTMLInputElement).value))"
                />
              </label>
              <div class="actions">
                <button type="button" class="mini" @click="fixBurned">Foto quemada</button>
                <button type="button" class="mini" @click="resetAdjust">Restablecer</button>
              </div>
            </fieldset>
            <fieldset v-for="g in FIELD_GROUPS" :key="g.title">
              <legend class="label">{{ g.title }}</legend>
              <label v-for="f in g.fields" :key="f.key" :class="{ wide: f.wide }">
                <span>{{ f.label }}</span>
                <input
                  type="text"
                  :value="(draft[f.key] as string | undefined) ?? ''"
                  :placeholder="f.placeholder"
                  maxlength="70"
                  @input="setField(f.key, ($event.target as HTMLInputElement).value)"
                />
              </label>
            </fieldset>
            <fieldset>
              <legend class="label">Solo si es verdad para esta unidad</legend>
              <label>
                <span>Batería (% de salud medida)</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  :value="draft.battery ?? ''"
                  placeholder="91"
                  @input="setBattery(($event.target as HTMLInputElement).value)"
                />
              </label>
              <label class="check">
                <input
                  type="checkbox"
                  :checked="!!draft.charger"
                  @change="setFlag('charger', ($event.target as HTMLInputElement).checked)"
                />
                Incluye cargador
              </label>
              <label class="check">
                <input
                  type="checkbox"
                  :checked="!!draft.office"
                  @change="setFlag('office', ($event.target as HTMLInputElement).checked)"
                />
                Office instalado
              </label>
              <label v-if="mode === 'edit' && selected?.status === 'ready'" class="check">
                <input
                  type="checkbox"
                  :checked="!draft.plainScreen"
                  :disabled="!selected?.cutoutPlainUrl"
                  @change="setRevoltScreen(($event.target as HTMLInputElement).checked)"
                />
                Fondo REVOLT en la pantalla
                <small v-if="!selected?.cutoutPlainUrl" class="hint">(no se encontró la pantalla en esta foto)</small>
              </label>
            </fieldset>
            <div v-if="mode === 'new'" class="actions">
              <button type="submit" class="primary" :disabled="busy || !photoUrl">
                {{ busy ? "Creando…" : "Crear flyer" }}
              </button>
              <span v-if="missing.length" class="hint">Faltan: {{ missing.join(", ") }} (puedes completarlo después)</span>
            </div>
          </form>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(8, 11, 15, 0.62);
  backdrop-filter: blur(2px);
}
.dialog {
  display: flex;
  flex-direction: column;
  width: min(1180px, 100%);
  height: min(92vh, 900px);
  background: var(--surface);
  border: 1px solid var(--rule-strong);
  border-radius: 12px;
  overflow: hidden;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--rule);
}
.head-main {
  flex: 1;
  min-width: 0;
}
.head-main h2 {
  margin: 0 0 3px;
  font-size: 16px;
  font-weight: 600;
}
.sub {
  margin: 0;
}
.label {
  display: block;
  font-family: "IBM Plex Mono", monospace;
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ink-3);
}
.mono {
  font-family: "IBM Plex Mono", monospace;
}
.close {
  font: inherit;
  font-size: 15px;
  line-height: 1;
  color: var(--ink-3);
  background: transparent;
  border: 1px solid var(--rule);
  border-radius: 6px;
  padding: 6px 9px;
  cursor: pointer;
}
.studio {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--ink-3);
}
.studio.on {
  color: var(--ink);
}
.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--ink-3);
}
.studio.on .dot {
  background: var(--good);
}
.dot.working {
  background: var(--warn) !important;
}

.body {
  flex: 1;
  display: grid;
  grid-template-columns: 250px 1fr;
  min-height: 0;
}
.side {
  border-right: 1px solid var(--rule);
  padding: 14px;
  overflow-y: auto;
}
.main {
  padding: 16px 18px 24px;
  overflow-y: auto;
}
@media (max-width: 760px) {
  .body {
    grid-template-columns: 1fr;
  }
  .side {
    border-right: 0;
    border-bottom: 1px solid var(--rule);
    max-height: 190px;
  }
}

.flyers {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.flyer {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;
}
.flyer:hover {
  background: var(--surface-sunk);
}
.flyer.active {
  border-color: var(--link);
  background: var(--surface-sunk);
}
.flyer img {
  flex: none;
  width: 58px;
  height: 44px;
  object-fit: cover;
  border-radius: 5px;
  background: var(--surface-sunk);
}
.flyer img.cut {
  object-fit: contain;
  background: #06130e;
}
.flyer-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.flyer-title {
  font-size: 12.5px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip {
  align-self: flex-start;
  font-size: 10.5px;
  padding: 0 7px;
  border-radius: 99px;
  border: 1px solid var(--rule-strong);
  color: var(--ink-2);
}
.chip.ready {
  color: var(--good);
  border-color: var(--good);
}
.chip.cutting,
.chip.queued {
  color: var(--link);
  border-color: var(--link);
}
.chip.failed {
  color: var(--urgent);
  border-color: var(--urgent);
}

.catalog {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  border: 1px solid var(--rule);
  border-radius: 8px;
}
.catalog li + li {
  border-top: 1px solid var(--rule);
}
.laptop {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 8px 12px;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: transparent;
  border: 0;
  cursor: pointer;
}
.laptop:hover {
  background: var(--surface-sunk);
}
.laptop img {
  flex: none;
  width: 72px;
  height: 54px;
  object-fit: cover;
  border-radius: 6px;
}
.laptop-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.laptop-name {
  font-size: 13px;
  font-weight: 600;
}
.laptop-specs {
  font-size: 11.5px;
  color: var(--ink-2);
}
.laptop-meta {
  font-size: 11px;
  color: var(--ink-3, var(--ink-2));
}
.laptop-noimg {
  flex: none;
  display: grid;
  place-items: center;
  width: 72px;
  height: 54px;
  font-size: 10px;
  color: var(--ink-2);
  border: 1px dashed var(--rule);
  border-radius: 6px;
}
.laptop-chips {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}
.chip.ok {
  color: var(--link);
  border-color: var(--link);
}
.catalog-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.catalog-search {
  flex: 1 1 220px;
  min-width: 0;
}
.catalog-tools input,
.catalog-tools select {
  font: inherit;
  font-size: 13px;
  padding: 6px 10px;
  color: var(--ink);
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
  border-radius: 6px;
}
.catalog-filters {
  display: flex;
  flex-wrap: wrap;
  margin-top: 8px;
}
.catalog-filters button {
  padding: 6px 12px;
}
.catalog-filters .count {
  margin-left: 4px;
  font-size: 11px;
  opacity: 0.7;
}
.link-btn {
  font: inherit;
  color: var(--link);
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  text-decoration: underline;
}

.upload {
  display: inline-block;
  margin: 8px 0 4px;
  font-size: 12.5px;
  color: var(--link);
  cursor: pointer;
}
.upload input,
.photo.add input {
  display: none;
}

.pick-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.photo {
  aspect-ratio: 4 / 3;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 8px;
  overflow: hidden;
  background: var(--surface-sunk);
  cursor: pointer;
}
.photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.photo.active {
  border-color: var(--link);
}
.photo.add {
  display: grid;
  place-items: center;
  font-size: 13px;
  color: var(--link);
  border: 1px dashed var(--rule-strong);
}
.single {
  max-width: 320px;
  border-radius: 8px;
  margin-top: 8px;
}

.preview-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.preview {
  position: relative;
  width: min(100%, 540px);
  aspect-ratio: 1;
  border-radius: 10px;
  overflow: hidden;
  background: #020604;
  border: 1px solid var(--rule);
}
.preview > img {
  width: 100%;
  height: 100%;
  display: block;
}
.preview-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  height: 100%;
  padding: 24px;
  color: #c9d8cf;
  font-size: 13.5px;
  text-align: center;
}
.preview-empty img {
  max-width: 70%;
  max-height: 60%;
  border-radius: 8px;
  opacity: 0.55;
}
.preview-empty .bad {
  color: #ff8f8f;
}
.loading-tag {
  position: absolute;
  top: 10px;
  right: 10px;
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 99px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
}

.specs {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 16px;
  max-width: 760px;
}
fieldset {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 12px;
  margin: 0;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 6px;
}
.specs label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--ink-2);
}
.specs label.wide {
  grid-column: 1 / -1;
}
.specs label.check {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink);
}
.specs input[type="text"],
.specs input[type="number"] {
  font: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--surface-sunk);
  border: 1px solid var(--rule-strong);
  border-radius: 6px;
  padding: 6px 9px;
  min-width: 0;
}
.specs input:focus {
  outline: 2px solid var(--link);
  outline-offset: 0;
}
.inline {
  display: flex;
  gap: 6px;
}
.inline input {
  flex: 1;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.hint.ok {
  color: var(--good);
}
.empty {
  font-size: 13px;
  color: var(--ink-2);
}
.install-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.install-msg {
  margin: 0 0 10px;
  user-select: all;
}
.notice {
  margin: 0 0 12px;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 12.5px;
  color: var(--ink-2);
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
}
.notice p {
  margin: 0;
}
.notice.warn {
  color: var(--warn);
  border-color: var(--warn);
  margin: 0;
}
.notice.error {
  color: var(--urgent);
  border-color: var(--urgent);
  margin-top: 10px;
}
code {
  font-family: "IBM Plex Mono", monospace;
  font-size: 12px;
  background: var(--surface);
  border-radius: 4px;
  padding: 1px 5px;
}

.cover {
  max-width: 540px;
  padding: 12px 14px;
  border: 1px dashed var(--rule-strong);
  border-radius: 8px;
  font-size: 13px;
}
.cover.on {
  border-style: solid;
  border-color: var(--good);
}
.cover p {
  margin: 0 0 8px;
}
.cover .stale {
  color: var(--warn);
}
.cover-pick {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--ink-2);
}
.cover-pick select {
  font: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--surface-sunk);
  border: 1px solid var(--rule-strong);
  border-radius: 6px;
  padding: 6px 8px;
}
.segmented {
  display: inline-flex;
  grid-column: 1 / -1;
  justify-self: start;
  border: 1px solid var(--rule-strong);
  border-radius: 8px;
  overflow: hidden;
}
.segmented button {
  font: inherit;
  font-size: 13px;
  padding: 6px 16px;
  color: var(--ink-2);
  background: var(--surface);
  border: 0;
  cursor: pointer;
}
.segmented button + button {
  border-left: 1px solid var(--rule-strong);
}
.segmented button.active {
  color: var(--surface);
  background: var(--link);
}
.specs label.slider {
  gap: 4px;
}
.slider b {
  font-weight: 500;
  color: var(--ink);
}
.slider input[type="range"] {
  width: 100%;
  accent-color: var(--link);
}
.looks .actions {
  grid-column: 1 / -1;
}

.primary {
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--surface);
  background: var(--link);
  border: 1px solid var(--link);
  border-radius: 7px;
  padding: 7px 14px;
  cursor: pointer;
}
.primary.block {
  width: 100%;
}
.ghost,
.mini {
  font: inherit;
  font-size: 12.5px;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--rule-strong);
  border-radius: 7px;
  padding: 6px 12px;
  cursor: pointer;
  text-decoration: none;
}
.mini {
  flex: none;
  font-size: 12px;
  padding: 3px 9px;
}
.ghost:hover:not(:disabled),
.mini:hover:not(:disabled) {
  border-color: var(--link);
  color: var(--link);
}
.ghost.danger:hover:not(:disabled) {
  border-color: var(--urgent);
  color: var(--urgent);
}
.primary:disabled,
.ghost:disabled,
.mini:disabled {
  opacity: 0.45;
  cursor: default;
}
.redo-opts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.6rem;
  align-items: center;
  margin-top: 0.6rem;
  font-size: 0.8rem;
}
.redo-opts select {
  flex: 1 1 100%;
}
.redo {
  margin-top: 0.4rem;
  width: 100%;
}
.redo-status {
  margin: 0.4rem 0 0;
  font-size: 0.8rem;
}
</style>
