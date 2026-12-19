<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type {
  FacebookStatus,
  PublicationStatus,
  PublishClient,
  PublisherStatus,
  Purchase,
  StoreLaptop,
} from "../domain/publish-types";
import FacebookJobEditor from "./FacebookJobEditor.vue";

const props = defineProps<{
  client: PublishClient;
  publications: PublicationStatus[];
  publisher: PublisherStatus;
  publisherLoaded: boolean;
  /** Compradas ("🛒 La compro" en Telegram o link agregado), para "Traer las de Telegram". */
  purchases: Purchase[];
}>();
const emit = defineEmits<{ close: []; changed: [] }>();

const LAUNCH_URL = "revolt-fb://start";
// Cuánto esperar a que el publicador empiece a latir antes de mostrar el plan B.
const LAUNCH_GRACE_MS = 25_000;

const count = (status: FacebookStatus) => props.publications.filter((p) => p.facebookStatus === status).length;

// --- Catálogo: todas las laptops que hay AHORA en revolt-laptops.com ----------
// Se lee de la tienda cada vez que se abre el panel (y con "↻ Actualizar"), así
// que lo que cambiaste en /admin se ve acá. La foto, el precio y las specs son
// lo que permite distinguir dos "Laptop Lenovo — 16GB RAM, 512GB SSD".
const catalog = ref<StoreLaptop[]>([]);
const catalogLoading = ref(true);
const catalogError = ref<string | null>(null);

async function loadCatalog() {
  catalogLoading.value = true;
  catalogError.value = null;
  try {
    catalog.value = await props.client.storeCatalog();
  } catch (err) {
    catalogError.value = err instanceof Error ? err.message : String(err);
  } finally {
    catalogLoading.value = false;
  }
}
onMounted(loadCatalog);

const publicationBySlug = computed(() => {
  const map = new Map<string, PublicationStatus>();
  for (const p of props.publications) if (p.storeSlug) map.set(p.storeSlug, p);
  return map;
});

// "none" = todavía no pasó por la cola de Facebook (incluye las que no tienen fila).
const statusOf = (laptop: StoreLaptop): FacebookStatus =>
  publicationBySlug.value.get(laptop.slug)?.facebookStatus ?? "none";

const STATUS_ORDER: Record<FacebookStatus, number> = { queued: 0, failed: 1, none: 2, skipped: 3, posted: 4 };
const STATUS_BADGE: Record<FacebookStatus, string> = {
  queued: "En cola",
  failed: "Falló",
  none: "Sin publicar en Facebook",
  skipped: "Salteada",
  posted: "Ya publicada",
};

const specsLine = (l: StoreLaptop) => [l.processor, l.ram, l.storage].filter(Boolean).join(" · ");
const priceText = (l: StoreLaptop) =>
  `${l.currency === "PEN" ? "S/" : l.currency} ${Math.round(l.price).toLocaleString("es-PE")}`;
const storeUrl = (l: StoreLaptop) => `https://revolt-laptops.com/laptops/${l.slug}`;
const canQueue = (l: StoreLaptop) => ["none", "skipped", "failed"].includes(statusOf(l));

const online = computed(() => props.publisher.state !== "offline");
const stateText = computed(() => {
  switch (props.publisher.state) {
    case "idle":
      return "En línea, esperando trabajo";
    case "working":
      return props.publisher.currentTitle ? `Publicando: ${props.publisher.currentTitle}` : "Publicando…";
    case "waiting_confirm":
      return "Esperando tu click en la ventana de Facebook (Publicar / Saltear)";
    default:
      return props.publisherLoaded ? "Apagado" : "Revisando…";
  }
});

// Iniciar: abre revolt-fb:// (lo registra `npm run install-launcher`). La página
// no puede saber si el enlace funcionó; lo único que sirve es ver si el
// publicador empieza a latir.
const launching = ref(false);
const launchTimedOut = ref(false);
let launchTimer: ReturnType<typeof setTimeout> | undefined;

function startPublisher() {
  launchTimedOut.value = false;
  launching.value = true;
  window.location.href = LAUNCH_URL;
  clearTimeout(launchTimer);
  launchTimer = setTimeout(() => {
    launching.value = false;
    launchTimedOut.value = true;
  }, LAUNCH_GRACE_MS);
}

watch(online, (isOn) => {
  if (!isOn) return;
  clearTimeout(launchTimer);
  launching.value = false;
  launchTimedOut.value = false;
});
onBeforeUnmount(() => clearTimeout(launchTimer));

// "Auto-publicar": se muestra al toque lo elegido, sin esperar los 10 s del
// próximo latido; si el pedido falla vuelve a lo que diga el servidor.
const autoOverride = ref<boolean | null>(null);
const autoPublish = computed(() => autoOverride.value ?? props.publisher.autoPublish);
const autoSaving = ref(false);
watch(
  () => props.publisher.autoPublish,
  (v) => {
    if (autoOverride.value === v) autoOverride.value = null;
  },
);
async function toggleAutoPublish() {
  const next = !autoPublish.value;
  autoOverride.value = next;
  autoSaving.value = true;
  errorMessage.value = null;
  try {
    await props.client.setAutoPublish(next);
  } catch (err) {
    autoOverride.value = null;
    errorMessage.value = `No se pudo cambiar Auto-publicar: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    autoSaving.value = false;
  }
}

// "Varias ciudades": igual que Auto-publicar, se muestra al toque lo elegido.
const multiOverride = ref<boolean | null>(null);
const multiLocation = computed(() => multiOverride.value ?? props.publisher.multiLocation);
const multiSaving = ref(false);
watch(
  () => props.publisher.multiLocation,
  (v) => {
    if (multiOverride.value === v) multiOverride.value = null;
  },
);
async function toggleMultiLocation() {
  const next = !multiLocation.value;
  multiOverride.value = next;
  multiSaving.value = true;
  errorMessage.value = null;
  try {
    await props.client.setMultiLocation(next);
  } catch (err) {
    multiOverride.value = null;
    errorMessage.value = `No se pudo cambiar Varias ciudades: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    multiSaving.value = false;
  }
}

const busy = ref(false);
const message = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

async function run(job: () => Promise<string>) {
  busy.value = true;
  errorMessage.value = null;
  message.value = null;
  try {
    message.value = await job();
    emit("changed");
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

async function queueIds(itemIds: string[] | undefined, what: string): Promise<string> {
  const moved = await props.client.queueFacebook(itemIds);
  return moved > 0 ? `${moved} ${what} pasaron a la cola.` : "No había nada para encolar.";
}

// Una laptop de la tienda: si ya tiene fila en publications se encola por id; si
// la cargaste directo en /admin, el backend le crea la fila primero.
async function queueLaptop(laptop: StoreLaptop) {
  const pub = publicationBySlug.value.get(laptop.slug);
  if (pub) await queueIds([pub.itemId], "publicación");
  else await props.client.queueStoreProduct(laptop.productId);
}

const retryFailed = () => run(() => queueIds(undefined, "fallidas"));
const queueOne = (laptop: StoreLaptop) =>
  run(async () => {
    await queueLaptop(laptop);
    return `“${laptop.name}” pasó a la cola.`;
  });
const queueOrphan = (itemId: string) => run(() => queueIds([itemId], "publicación"));

// Editor del aviso (uno abierto a la vez).
const editing = ref<string | null>(null);
const toggleEdit = (itemId: string) => (editing.value = editing.value === itemId ? null : itemId);
function onEdited(msg: string) {
  message.value = msg;
  errorMessage.value = null;
  emit("changed");
}
const shortError = (e: string | null) => (e ? e.split("Captura:")[0]!.split(/\r?\n/)[0]!.slice(0, 160) : "");

// Columna izquierda: lo que hoy se vende en la tienda. Primero las que están
// en stock, después las de preventa ("En camino"); las agotadas y los
// borradores no se muestran.
const isListed = (l: StoreLaptop) => l.isActive && (l.stock > 0 || l.inTransit);
const byName = (a: StoreLaptop, b: StoreLaptop) => a.name.localeCompare(b.name);
const inStock = computed(() => catalog.value.filter((l) => isListed(l) && !l.inTransit).sort(byName));
const preorder = computed(() => catalog.value.filter((l) => isListed(l) && l.inTransit).sort(byName));
const listedCount = computed(() => inStock.value.length + preorder.value.length);

const laptopBySlug = computed(() => new Map(catalog.value.map((l) => [l.slug, l])));
const laptopOf = (p: PublicationStatus) => (p.storeSlug ? laptopBySlug.value.get(p.storeSlug) : undefined);

// Columna derecha: la cola de publicación (en cola primero, después las que fallaron).
const queue = computed(() =>
  props.publications
    .filter((p) => p.facebookStatus === "queued" || p.facebookStatus === "failed")
    .sort((a, b) => STATUS_ORDER[a.facebookStatus] - STATUS_ORDER[b.facebookStatus] || (a.title ?? "").localeCompare(b.title ?? "")),
);

const removeFromQueue = (p: PublicationStatus) =>
  run(async () => {
    await props.client.unqueueFacebookJob(p.itemId);
    return `“${p.title ?? p.itemId}” salió de la cola.`;
  });
const clearFailed = () => {
  const failed = queue.value.filter((p) => p.facebookStatus === "failed");
  if (!failed.length || !window.confirm(`¿Quitar de la cola las ${failed.length} que fallaron? Las laptops de la tienda no se tocan.`)) return;
  void run(async () => {
    for (const p of failed) await props.client.unqueueFacebookJob(p.itemId);
    return `${failed.length} fallidas salieron de la cola.`;
  });
};

// "Traer las de Telegram": lo que se compró hace poco ("🛒 La compro" en el
// bot o link agregado). Se muestran aunque en la tienda todavía estén ocultas
// o sin stock (recién compradas, en camino): lo único que hace falta es que ya
// tengan su ficha en la tienda. Más de 30 días atrás ya no se traen solas.
const RECENT_DAYS = 30;
const publicationById = computed(() => new Map(props.publications.map((p) => [p.itemId, p])));
type BoughtState = "bring" | "queued" | "posted" | "no-store";
const bought = computed(() => {
  const since = Date.now() - RECENT_DAYS * 86_400_000;
  return props.purchases
    .filter((p) => new Date(p.boughtAt).getTime() >= since)
    .sort((a, b) => b.boughtAt.localeCompare(a.boughtAt))
    .map((p) => {
      const pub = publicationById.value.get(p.itemId);
      const fb = pub?.facebookStatus ?? "none";
      const state: BoughtState = !pub?.storeSlug && !p.storeSlug
        ? "no-store"
        : fb === "queued" || fb === "failed"
          ? "queued"
          : fb === "posted"
            ? "posted"
            : "bring";
      return { purchase: p, state };
    });
});
const telegramToBring = computed(() => bought.value.filter((b) => b.state === "bring").map((b) => b.purchase));
const BOUGHT_LABEL: Record<BoughtState, string> = {
  bring: "Por traer",
  queued: "En la cola",
  posted: "Ya en Facebook",
  "no-store": "Falta subirla a la tienda (+ Publicar)",
};
const queueTelegram = () =>
  run(async () => {
    const ids = telegramToBring.value.map((p) => p.itemId);
    if (!ids.length) return "No había compradas para traer.";
    return queueIds(ids, "compradas");
  });
const bringOne = (p: Purchase) => run(() => queueIds([p.itemId], "comprada"));
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short" });

// Solo las que se ven en la tienda: un borrador o una agotada no se encola.
const pendingLaptops = computed(() => [...inStock.value, ...preorder.value].filter((l) => ["none", "skipped"].includes(statusOf(l))));
const queueAllPending = () =>
  run(async () => {
    const batch = [...pendingLaptops.value];
    for (const laptop of batch) await queueLaptop(laptop);
    return `${batch.length} laptops pasaron a la cola.`;
  });
</script>

<template>
  <!-- Clic afuera NO cierra: se perdía lo que estabas haciendo. Se cierra con ✕. -->
  <div class="backdrop">
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Publicar en Facebook">
      <header class="head">
        <div class="head-main">
          <h2>Facebook Marketplace</h2>
          <p class="sub label">las publica el programa de tu PC, con tu sesión de Facebook</p>
        </div>
        <button type="button" class="close" aria-label="Cerrar" @click="emit('close')">✕</button>
      </header>

      <div class="content">
        <section class="status" :class="{ on: online }">
          <span class="dot" :class="publisher.state" aria-hidden="true"></span>
          <p class="state-text">{{ stateText }}</p>
          <button v-if="!online" type="button" class="primary" :disabled="launching" @click="startPublisher">
            {{ launching ? "Encendiendo…" : "▶ Iniciar publicador" }}
          </button>
        </section>

        <label class="auto" :class="{ on: autoPublish }">
          <button
            type="button"
            role="switch"
            class="switch"
            :aria-checked="autoPublish"
            :disabled="autoSaving"
            @click="toggleAutoPublish"
          >
            <span class="knob" aria-hidden="true"></span>
          </button>
          <span class="auto-text">
            <strong>Auto-publicar</strong>
            <span>{{
              autoPublish
                ? "Publica solo, sin esperar tu click en Facebook."
                : "Se detiene antes de publicar cada aviso hasta que toques Publicar."
            }}</span>
          </span>
        </label>

        <label class="auto" :class="{ on: multiLocation }">
          <button
            type="button"
            role="switch"
            class="switch"
            :aria-checked="multiLocation"
            :disabled="multiSaving"
            @click="toggleMultiLocation"
          >
            <span class="knob" aria-hidden="true"></span>
          </button>
          <span class="auto-text">
            <strong>Varias ciudades</strong>
            <span>{{
              multiLocation
                ? "Arequipa primero y después las demás ciudades, cada una con el aviso un poco cambiado para que Facebook no lo bloquee como repetido."
                : "Publica solo en Arequipa."
            }}</span>
          </span>
        </label>

        <p v-if="launching" class="hint">
          Se está abriendo en tu PC. Si el navegador pregunta si abrir “Publicador de Facebook”, aceptá y marcá
          “Permitir siempre”.
        </p>
        <div v-if="launchTimedOut && !online" class="notice">
          <p>No arrancó. Tenés dos formas de encenderlo:</p>
          <ul>
            <li>Doble click en <code>Iniciar-Publicador.bat</code>, en la carpeta DEAL PUBLISHER.</li>
            <li>
              Para que este botón funcione, corré una sola vez <code>npm run install-launcher</code> en esa carpeta.
            </li>
          </ul>
        </div>
        <p v-if="publisher.state === 'waiting_confirm' && !autoPublish" class="hint strong">
          Andá a la ventana de Facebook: abajo a la derecha está el panel con Publicar / Saltear.
        </p>

        <div class="actions">
          <button type="button" class="ghost" :disabled="busy || count('failed') === 0" @click="retryFailed">
            Reintentar fallidas ({{ count("failed") }})
          </button>
          <button type="button" class="ghost" :disabled="busy || pendingLaptops.length === 0" @click="queueAllPending">
            Encolar las {{ pendingLaptops.length }} que faltan
          </button>
          <button type="button" class="ghost" :disabled="catalogLoading" @click="loadCatalog">
            {{ catalogLoading ? "Leyendo la tienda…" : "↻ Actualizar" }}
          </button>
        </div>
        <p v-if="message" class="hint ok">{{ message }}</p>
        <p v-if="errorMessage" class="notice error">{{ errorMessage }}</p>

        <p v-if="catalogError" class="notice error">No se pudo leer la tienda: {{ catalogError }}</p>
        <p v-else-if="catalogLoading && catalog.length === 0" class="empty">
          Leyendo las laptops de revolt-laptops.com…
        </p>

        <div class="columns">
          <!-- Izquierda: la tienda -->
          <section class="col">
            <h3 class="label">En la tienda · {{ listedCount }}</h3>
            <template v-for="group in [{ title: 'En stock', list: inStock }, { title: 'Preventa', list: preorder }]" :key="group.title">
              <p v-if="group.list.length" class="sublabel">{{ group.title }} · {{ group.list.length }}</p>
              <ul v-if="group.list.length">
                <li v-for="l in group.list" :key="l.productId" class="laptop">
                  <a :href="storeUrl(l)" target="_blank" rel="noopener" class="thumb" title="Abrir en la tienda">
                    <img v-if="l.image" :src="l.image" :alt="l.name" loading="lazy" decoding="async" />
                    <span v-else class="no-photo">sin foto</span>
                  </a>
                  <div class="info">
                    <p class="name">{{ l.name }}</p>
                    <p v-if="specsLine(l)" class="specs mono">{{ specsLine(l) }}</p>
                    <p class="meta">
                      <strong class="price mono">{{ priceText(l) }}</strong>
                      <span class="chip fb" :class="statusOf(l)">{{ STATUS_BADGE[statusOf(l)] }}</span>
                    </p>
                  </div>
                  <div class="row-actions">
                    <button v-if="canQueue(l)" type="button" class="mini" :disabled="busy" @click="queueOne(l)">
                      {{ statusOf(l) === "failed" ? "Reintentar" : "Encolar" }}
                    </button>
                  </div>
                </li>
              </ul>
            </template>
            <p v-if="!catalogLoading && listedCount === 0 && !catalogError" class="empty">No hay laptops en stock ni en preventa.</p>
          </section>

          <!-- Derecha: la cola de publicación -->
          <section class="col">
            <div class="col-head">
              <h3 class="label">Cola de publicación · {{ queue.length }}</h3>
              <button
                type="button"
                class="mini"
                :disabled="busy || telegramToBring.length === 0"
                title="Encola las compradas en los últimos 30 días que ya tienen ficha en la tienda"
                @click="queueTelegram"
              >
                Traer las de Telegram ({{ telegramToBring.length }})
              </button>
              <button
                v-if="count('failed') > 0"
                type="button"
                class="mini danger"
                :disabled="busy"
                @click="clearFailed"
              >
                Quitar fallidas ({{ count("failed") }})
              </button>
            </div>
            <p v-if="queue.length === 0" class="empty">La cola está vacía. Encola laptops desde la columna de la izquierda.</p>
            <ul v-else>
              <template v-for="p in queue" :key="p.itemId">
                <li class="laptop">
                  <span class="thumb">
                    <img v-if="laptopOf(p)?.image" :src="laptopOf(p)!.image!" :alt="p.title ?? ''" loading="lazy" decoding="async" />
                    <span v-else class="no-photo">{{ laptopOf(p) ? "sin foto" : "no está en la tienda" }}</span>
                  </span>
                  <div class="info">
                    <p class="name">{{ laptopOf(p)?.name ?? p.title ?? p.itemId }}</p>
                    <p class="meta">
                      <strong v-if="laptopOf(p)" class="price mono">{{ priceText(laptopOf(p)!) }}</strong>
                      <span class="chip fb" :class="p.facebookStatus">{{ STATUS_BADGE[p.facebookStatus] }}</span>
                      <span v-if="p.facebookCustom" class="chip">Editado</span>
                    </p>
                    <p v-if="p.facebookStatus === 'failed' && p.facebookError" class="err-text">{{ shortError(p.facebookError) }}</p>
                  </div>
                  <div class="row-actions">
                    <button v-if="p.facebookStatus === 'failed'" type="button" class="mini" :disabled="busy" @click="queueOrphan(p.itemId)">
                      Reintentar
                    </button>
                    <button type="button" class="mini" :class="{ active: editing === p.itemId }" @click="toggleEdit(p.itemId)">
                      {{ editing === p.itemId ? "Cerrar" : "Editar" }}
                    </button>
                    <button type="button" class="mini danger" :disabled="busy" title="Sacar de la cola (no borra la laptop de la tienda)" @click="removeFromQueue(p)">
                      Quitar
                    </button>
                  </div>
                </li>
                <li v-if="editing === p.itemId" class="edit-row">
                  <FacebookJobEditor :client="client" :item-id="p.itemId" @close="editing = null" @changed="onEdited" />
                </li>
              </template>
            </ul>

            <template v-if="bought.length">
              <h4 class="sublabel">Compradas (últimos {{ RECENT_DAYS }} días) · {{ bought.length }}</h4>
              <ul>
                <li v-for="b in bought" :key="b.purchase.legacyId" class="laptop">
                  <span class="thumb">
                    <img v-if="b.purchase.imageUrl" :src="b.purchase.imageUrl" :alt="b.purchase.title ?? ''" loading="lazy" decoding="async" />
                    <span v-else class="no-photo">sin foto</span>
                  </span>
                  <div class="info">
                    <p class="name">{{ b.purchase.title ?? b.purchase.legacyId }}</p>
                    <p class="meta">
                      <span class="chip">{{ shortDate(b.purchase.boughtAt) }}</span>
                      <span class="chip">{{ b.purchase.source === "telegram" ? "Telegram" : "Link" }}</span>
                      <span class="chip fb" :class="{ queued: b.state === 'queued', posted: b.state === 'posted' }">{{ BOUGHT_LABEL[b.state] }}</span>
                    </p>
                  </div>
                  <div class="row-actions">
                    <button v-if="b.state === 'bring'" type="button" class="mini" :disabled="busy" @click="bringOne(b.purchase)">Traer</button>
                  </div>
                </li>
              </ul>
            </template>
          </section>
        </div>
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
  max-height: min(90vh, 900px);
  background: var(--surface);
  border: 1px solid var(--rule-strong);
  border-radius: 12px;
  overflow: hidden;
}

.head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 18px 14px;
  border-bottom: 1px solid var(--rule);
}
.head-main {
  flex: 1;
}
.head-main h2 {
  margin: 0 0 3px;
  font-size: 16px;
  font-weight: 600;
}
.sub {
  margin: 0;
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
.close:hover {
  color: var(--ink);
  border-color: var(--rule-strong);
}

.content {
  padding: 18px;
  overflow-y: auto;
}

.label {
  display: block;
  font-family: "IBM Plex Mono", monospace;
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ink-3);
}

.auto {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  cursor: pointer;
}
.auto-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}
.auto-text span {
  color: var(--ink-3);
  font-size: 12.5px;
}
.switch {
  flex: none;
  position: relative;
  width: 40px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--rule);
  cursor: pointer;
  transition: background-color 160ms ease;
}
.switch:disabled {
  opacity: 0.6;
  cursor: progress;
}
.knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  transition: transform 160ms ease;
}
.auto.on .switch {
  background: #0c7a4d;
}
.auto.on .knob {
  transform: translateX(18px);
}
.switch:focus-visible {
  outline: 2px solid #86a5ff;
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .switch,
  .knob {
    transition: none;
  }
}

.status {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
  border-radius: 8px;
}
.state-text {
  flex: 1;
  margin: 0;
  font-size: 13.5px;
}
.dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--ink-3);
}
.dot.idle,
.dot.working {
  background: var(--good);
}
.dot.waiting_confirm {
  background: var(--warn);
}

.hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.hint.strong {
  color: var(--warn);
  font-weight: 600;
}
.hint.ok {
  color: var(--good);
}

.notice {
  margin-top: 10px;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 12.5px;
  color: var(--ink-2);
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
}
.notice p {
  margin: 0 0 4px;
}
.notice ul {
  margin: 0;
  padding-left: 18px;
}
.notice.error {
  background: var(--urgent-soft, rgba(220, 60, 60, 0.1));
  color: var(--urgent);
  border-color: var(--urgent);
}
code {
  font-family: "IBM Plex Mono", monospace;
  font-size: 12px;
  background: var(--surface);
  border-radius: 4px;
  padding: 1px 5px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.empty {
  margin: 20px 0 0;
  font-size: 13px;
  color: var(--ink-2);
}

.group {
  margin-top: 18px;
}
.group h3 {
  margin: 0 0 6px;
  font-weight: 500;
}
.group ul {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--rule);
  border-radius: 8px;
}
.item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  font-size: 13px;
}
.item + .item {
  border-top: 1px solid var(--rule);
}
.item-title {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.laptop {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
}
.laptop + .laptop,
.edit-row + .laptop,
.err-line + .laptop {
  border-top: 1px solid var(--rule);
}
.row-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: none;
}
.err-line {
  padding: 0 12px 10px 108px;
  font-size: 12px;
  color: var(--urgent);
  overflow-wrap: anywhere;
}
.edit-row {
  list-style: none;
}
.mini.active {
  border-color: var(--link);
  color: var(--link);
}
.laptop.draft {
  background: var(--surface-sunk);
}
.thumb {
  flex: none;
  display: block;
  width: 84px;
  height: 64px;
  border-radius: 6px;
  overflow: hidden;
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
}
.thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.no-photo {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: 11px;
  color: var(--ink-3);
}
.info {
  flex: 1;
  min-width: 0;
}
.name {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.specs {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--ink-2);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
  margin: 5px 0 0;
  font-size: 12px;
}
.price {
  font-size: 13px;
}
.mono {
  font-family: "IBM Plex Mono", monospace;
}
.photos {
  color: var(--ink-3);
}
.chip {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 99px;
  border: 1px solid var(--rule-strong);
  color: var(--ink-2);
}
.chip.warn {
  color: var(--warn);
  border-color: var(--warn);
}
.chip.fb.queued {
  color: var(--link);
  border-color: var(--link);
}
.chip.fb.posted {
  color: var(--good);
  border-color: var(--good);
}
.chip.fb.failed {
  color: var(--urgent);
  border-color: var(--urgent);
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
.primary:disabled,
.ghost:disabled,
.mini:disabled {
  opacity: 0.45;
  cursor: default;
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

.columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  align-items: start;
  margin-top: 14px;
}
@media (max-width: 860px) {
  .columns {
    grid-template-columns: 1fr;
  }
}
.col {
  min-width: 0;
  border: 1px solid var(--rule);
  border-radius: 10px;
  padding: 12px;
}
.col ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.col-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.col-head .label {
  margin-right: auto;
}
.sublabel {
  margin: 12px 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-3);
}
.err-text {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--bad, #f07850);
}
.mini.danger {
  color: var(--bad, #f07850);
}
</style>
