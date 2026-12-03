<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { FacebookJob, FacebookStatus, PublishClient } from "../domain/publish-types";

/**
 * Editor de un aviso de la cola de Facebook: título, precio, texto, fotos
 * (orden y quitar) y estado. Lo guardado queda como "editado a mano": el
 * publicador lo postea tal cual, sin releer la tienda.
 */
const props = defineProps<{ client: PublishClient; itemId: string }>();
const emit = defineEmits<{ close: []; changed: [message: string] }>();

const MAX_TITLE = 99;
const STATUS_LABEL: Record<FacebookStatus, string> = {
  none: "Sin publicar en Facebook",
  queued: "En cola",
  failed: "Falló",
  skipped: "Salteada",
  posted: "Ya publicada",
};

const job = ref<FacebookJob | null>(null);
const loading = ref(true);
const saving = ref(false);
const error = ref<string | null>(null);

const title = ref("");
const price = ref("");
const description = ref("");
const photos = ref<string[]>([]);
const status = ref<FacebookStatus>("none");

onMounted(async () => {
  try {
    const j = await props.client.getFacebookJob(props.itemId);
    job.value = j;
    title.value = j.title;
    price.value = j.pricePen == null ? "" : String(Math.round(j.pricePen));
    description.value = j.description;
    photos.value = [...j.imageUrls];
    status.value = j.status;
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
});

const dirty = computed(() => {
  const j = job.value;
  if (!j) return false;
  return (
    title.value !== j.title ||
    price.value !== (j.pricePen == null ? "" : String(Math.round(j.pricePen))) ||
    description.value !== j.description ||
    status.value !== j.status ||
    photos.value.join("\n") !== j.imageUrls.join("\n")
  );
});

function move(i: number, delta: number) {
  const j = i + delta;
  if (j < 0 || j >= photos.value.length) return;
  const next = [...photos.value];
  [next[i], next[j]] = [next[j]!, next[i]!];
  photos.value = next;
}
function removePhoto(i: number) {
  photos.value = photos.value.filter((_, k) => k !== i);
}

async function act(fn: () => Promise<void>, message: string, close = true) {
  saving.value = true;
  error.value = null;
  try {
    await fn();
    emit("changed", message);
    if (close) emit("close");
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    saving.value = false;
  }
}

function save() {
  const j = job.value;
  if (!j) return;
  if (!title.value.trim()) {
    error.value = "El título no puede quedar vacío.";
    return;
  }
  if (photos.value.length === 0) {
    error.value = "Tiene que quedar al menos una foto.";
    return;
  }
  const pricePen = Number(price.value.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(pricePen) || pricePen <= 0) {
    error.value = "Pon un precio válido en soles.";
    return;
  }
  void act(
    () =>
      props.client.saveFacebookJob(j.itemId, {
        title: title.value,
        description: description.value,
        pricePen,
        imageUrls: photos.value,
        ...(status.value !== j.status ? { status: status.value } : {}),
      }),
    "Aviso guardado.",
  );
}

const reset = () =>
  act(() => props.client.resetFacebookJob(props.itemId), "Vuelve a tomar los datos de la tienda al publicar.");
const unqueue = () => act(() => props.client.unqueueFacebookJob(props.itemId), "Salió de la cola.");
function remove() {
  if (!window.confirm("¿Borrar este aviso de la cola? La laptop en la tienda no se toca; puedes volver a encolarla.")) return;
  void act(() => props.client.deleteFacebookJob(props.itemId), "Aviso borrado.");
}
</script>

<template>
  <div class="editor">
    <p v-if="loading" class="hint">Cargando el aviso…</p>
    <template v-else-if="job">
      <p v-if="job.error && job.status === 'failed'" class="notice error">
        <strong>Último error:</strong> {{ job.error.split("Captura:")[0]!.split(/\r?\n/)[0]!.slice(0, 300) }}
      </p>
      <p v-if="job.custom" class="hint">
        Editado a mano: se publica así, sin releer la tienda.
        <button type="button" class="link" :disabled="saving" @click="reset">Volver a lo de la tienda</button>
      </p>
      <p v-else class="hint">
        Antes de publicar se toman de la tienda título, texto, precio y fotos. Si lo guardas acá, queda como lo dejes.
      </p>

      <label class="field">
        <span>Título <small>{{ title.length }}/{{ MAX_TITLE }}</small></span>
        <input v-model="title" type="text" :maxlength="MAX_TITLE" />
      </label>
      <div class="row">
        <label class="field">
          <span>Precio (S/)</span>
          <input v-model="price" type="text" inputmode="numeric" />
        </label>
        <label class="field">
          <span>Estado</span>
          <select v-model="status">
            <option v-for="(label, key) in STATUS_LABEL" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
      </div>
      <label class="field">
        <span>Descripción</span>
        <textarea v-model="description" rows="8"></textarea>
      </label>

      <div class="field">
        <span>Fotos ({{ photos.length }}) · la primera es la portada</span>
        <ul class="photos">
          <li v-for="(url, i) in photos" :key="url + i">
            <img :src="url" alt="" loading="lazy" decoding="async" />
            <div class="photo-actions">
              <button type="button" class="mini" :disabled="i === 0" title="Mover a la izquierda" @click="move(i, -1)">←</button>
              <button type="button" class="mini" :disabled="i === photos.length - 1" title="Mover a la derecha" @click="move(i, 1)">→</button>
              <button type="button" class="mini danger" title="Quitar foto" @click="removePhoto(i)">✕</button>
            </div>
          </li>
        </ul>
      </div>

      <p v-if="job.postedLocations.length" class="hint">Ya publicada en: {{ job.postedLocations.join(", ") }}</p>
    </template>
    <p v-if="error" class="notice error">{{ error }}</p>

    <div class="actions">
      <button type="button" class="primary" :disabled="saving || !dirty" @click="save">
        {{ saving ? "Guardando…" : "Guardar" }}
      </button>
      <button
        v-if="job && ['queued', 'failed', 'skipped'].includes(job.status)"
        type="button"
        class="ghost"
        :disabled="saving"
        @click="unqueue"
      >
        Quitar de la cola
      </button>
      <button type="button" class="ghost danger" :disabled="saving || !job" @click="remove">Borrar</button>
      <button type="button" class="ghost" :disabled="saving" @click="emit('close')">Cerrar</button>
    </div>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  margin: 0 12px 12px;
  background: var(--surface-sunk);
  border: 1px solid var(--rule);
  border-radius: 8px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  flex: 1;
  min-width: 0;
}
.field small {
  color: var(--ink-3);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
input,
select,
textarea {
  font: inherit;
  font-size: 13px;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--rule-strong);
  border-radius: 6px;
  padding: 6px 8px;
  width: 100%;
  box-sizing: border-box;
}
textarea {
  resize: vertical;
  line-height: 1.4;
}
.photos {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.photos li {
  width: 96px;
}
.photos img {
  display: block;
  width: 96px;
  height: 72px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--rule);
  background: var(--surface);
}
.photo-actions {
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.notice.error {
  margin: 0;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 12.5px;
  background: var(--urgent-soft, rgba(220, 60, 60, 0.1));
  color: var(--urgent);
  border: 1px solid var(--urgent);
  overflow-wrap: anywhere;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.primary {
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--surface);
  background: var(--link);
  border: 1px solid var(--link);
  border-radius: 7px;
  padding: 6px 14px;
  cursor: pointer;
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
  font-size: 12px;
  padding: 2px 8px;
}
.primary:disabled,
.ghost:disabled,
.mini:disabled,
.link:disabled {
  opacity: 0.45;
  cursor: default;
}
.danger {
  color: var(--urgent);
}
.link {
  font: inherit;
  font-size: 12px;
  color: var(--link);
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  text-decoration: underline;
}
</style>
