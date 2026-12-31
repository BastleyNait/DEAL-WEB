<script setup lang="ts">
import type { Deal } from "../domain/types";
import { isTopSpecial } from "../domain/types";
import { dealLabels } from "../domain/dealLabels";
import { computed } from "vue";
import { brandInitials } from "../domain/listing-specs";
import { useDealPresentation } from "../composables/useDealPresentation";
import { formatPen, PROFIT_HINT } from "../domain/profit";

const props = defineProps<{ deal: Deal; budget: number; now: number; seen: boolean; dismissed: boolean; published: boolean }>();
const emit = defineEmits<{ open: [Deal]; toggleSeen: [string]; toggleDismissed: [string] }>();

// Mismos nombres y jerarquía que Telegram (domain/dealLabels.ts). La CPU prioritaria
// va con su estrella en el chip de la CPU y la subasta en el formato.
const chipLabels = computed(() =>
  dealLabels(props.deal).all.filter((l) => l.id !== "priority" && l.id !== "auction"),
);

const { specs, flags, overBudget, scoreTone, countdown, seller, seenAgo, checkedAgo, bids } = useDealPresentation(
  () => props.deal,
  () => props.budget,
  () => props.now,
);
</script>

<template>
  <div class="wrap" :class="{ seen }">
    <button
      type="button"
      class="row"
      :class="{ 'is-special': isTopSpecial(deal), 'is-great': deal.isGreatDeal, 'needs-review': flags.length > 0 }"
      @click="emit('open', deal)"
    >
      <span class="stripe" aria-hidden="true"></span>

      <div class="thumb">
        <img v-if="deal.imageUrl" :src="deal.imageUrl" loading="lazy" alt="" />
        <span v-else class="thumb-fallback mono">{{ brandInitials(deal.title) }}</span>
      </div>

      <div class="main">
        <h3 class="title">{{ deal.title }}</h3>
        <div class="specs">
          <span
            v-for="l in chipLabels"
            :key="l.id"
            class="spec"
            :class="`spec-${l.id}`"
            :title="l.id === 'gpu' && !deal.isGpuDesign ? 'Gráfica dedicada' : l.title"
          >
            {{ l.emoji }} {{ l.id === "gpu" ? deal.gpu : l.id === "gpuSpecial" && deal.gpu ? `${l.short} · ${deal.gpu}` : l.short }}
          </span>
          <span
            v-if="deal.specialLabel && deal.specialDemoted"
            class="spec spec-special spec-special-low"
            title="Convertible, pero Dell: suelen llegar maltratadas"
          >
            🔄 {{ deal.specialLabel }}
          </span>
          <span v-if="deal.cpuMatch" class="spec" :class="{ 'spec-priority': deal.isPriority }">
            {{ deal.isPriority ? "★ " : "" }}{{ deal.cpuMatch }}
          </span>
          <span v-for="spec in specs" :key="spec" class="spec">{{ spec }}</span>
          <span v-if="deal.condition" class="spec spec-condition">{{ deal.condition }}</span>
          <span v-if="published" class="spec spec-published">🏬 en tienda</span>
        </div>
        <p v-if="flags.length > 0" class="flags">{{ flags.join(" · ") }}</p>
      </div>

      <div class="price-block">
        <div class="price mono">
          <span class="currency">$</span>{{ Math.round(deal.price ?? 0) }}
        </div>
        <span v-if="deal.salePen != null" class="price-note" title="Precio de venta aproximado">se vende a {{ formatPen(deal.salePen) }}</span>
        <span v-if="deal.profitPen != null" class="price-note profit" :title="PROFIT_HINT">gana {{ formatPen(deal.profitPen) }}</span>
        <span v-if="deal.isAuction" class="price-note">puja actual{{ bids ? ` · ${bids}` : "" }}</span>
        <span v-else-if="deal.hasBestOffer" class="price-note negotiable">acepta oferta</span>
        <span v-if="overBudget" class="price-note over">{{ deal.isAuction ? "ya pasó tu tope" : "sobre tope · negociar" }}</span>
        <span class="price-note checked">{{ checkedAgo ? `verificado hace ${checkedAgo}` : "sin verificar" }}</span>
      </div>

      <div class="score" :data-tone="scoreTone">
        <span class="score-value mono">{{ deal.score ?? "—" }}</span>
        <span class="label">pts</span>
      </div>

      <div class="meta">
        <span v-if="countdown" class="countdown mono" :data-level="countdown.level">
          {{ countdown.over ? "cerrada" : `⏳ ${countdown.text}` }}
        </span>
        <span v-if="seller" class="seller mono" :title="deal.sellerUsername ?? ''">{{ seller }}</span>
        <span class="label">vista hace {{ seenAgo }}</span>
      </div>
    </button>

    <!-- Fuera de la fila para que no dispare también la apertura del detalle. -->
    <div class="actions">
      <button
        type="button"
        class="seen-toggle"
        :aria-pressed="seen"
        :title="seen ? 'Marcar como no vista' : 'Marcar como vista'"
        @click="emit('toggleSeen', deal.itemId)"
      >
        {{ seen ? "visto" : "marcar" }}
      </button>
      <button
        type="button"
        class="seen-toggle dismiss"
        :title="dismissed ? 'Volver a mostrar esta oferta' : 'Descartar: no aparece más'"
        :aria-label="dismissed ? 'Restaurar' : 'Descartar'"
        @click="emit('toggleDismissed', deal.itemId)"
      >
        {{ dismissed ? "↩ restaurar" : "✕" }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.wrap {
  position: relative;
}
/* Lo ya revisado se apaga en vez de desaparecer: sigue estando si lo buscás. */
.wrap.seen .row {
  opacity: 0.45;
}
.wrap.seen:hover .row {
  opacity: 0.75;
}

.row {
  position: relative;
  display: grid;
  grid-template-columns: 4px 68px minmax(0, 1fr) 132px 52px 150px;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 12px 74px 12px 0;
  font: inherit;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 8px;
  box-shadow: var(--shadow-row);
  color: inherit;
  cursor: pointer;
  transition: border-color 0.12s ease, transform 0.12s ease, opacity 0.12s ease;
}
.row:hover {
  border-color: var(--rule-strong);
  transform: translateY(-1px);
}

/* La franja codifica el estado en la forma, no solo en el texto. */
.stripe {
  align-self: stretch;
  border-radius: 8px 0 0 8px;
  background: transparent;
}
.row.is-great .stripe {
  background: var(--good);
}
.row.needs-review .stripe {
  background: var(--warn);
}
/* Después de las otras dos a propósito: una especial se marca como especial
   aunque también sea ofertaza o tenga algo para revisar. */
.row.is-special .stripe {
  background: var(--special);
}

.actions {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  gap: 5px;
}
.seen-toggle {
  font-family: "IBM Plex Mono", monospace;
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-3);
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 5px;
  padding: 3px 7px;
  cursor: pointer;
}
.seen-toggle:hover {
  color: var(--link);
  border-color: var(--link);
}
.seen-toggle[aria-pressed="true"] {
  color: var(--ink-2);
  border-color: var(--rule-strong);
}
.seen-toggle.dismiss:hover {
  color: var(--urgent, #c0392b);
  border-color: var(--urgent, #c0392b);
}

.thumb {
  width: 68px;
  height: 52px;
  position: relative;
  overflow: hidden;
  border-radius: 5px;
  background: var(--surface-sunk);
  display: grid;
  place-items: center;
}
.thumb img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.thumb-fallback {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-3);
}

.main {
  min-width: 0;
}
.title {
  margin: 0 0 5px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--ink);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
}
.specs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.spec {
  font-family: "IBM Plex Mono", monospace;
  font-size: 11px;
  color: var(--ink-2);
  background: var(--surface-sunk);
  border-radius: 4px;
  padding: 1px 6px;
}
.spec-condition {
  background: transparent;
  border: 1px solid var(--rule);
}
/* La prioridad es la CPU, así que se resalta el chip de la CPU en vez de
   agregar otra insignia que compita con las que ya están. */
.spec-priority {
  color: var(--link);
  background: var(--link-soft);
  font-weight: 500;
}
/* Dell: sigue siendo 2 en 1, pero apagada — no compite con las otras. */
.spec-special-low {
  color: var(--ink-3);
  background: var(--surface-sunk);
  font-weight: 400;
}
.spec-special {
  color: var(--special);
  background: var(--special-soft);
  font-weight: 600;
}
.spec-great {
  color: var(--good);
  font-weight: 700;
}

.spec-gpu {
  color: var(--link);
  background: var(--surface-sunk);
  font-weight: 600;
}

.spec-client {
  color: var(--surface);
  background: var(--good);
  font-weight: 700;
}

.spec-gpuSpecial {
  color: var(--link);
  background: var(--surface-sunk);
  border: 1px solid var(--link);
  font-weight: 700;
}

.spec-urgent {
  color: var(--good);
  background: var(--good-soft);
  font-weight: 700;
}
.spec-published {
  color: var(--good);
  background: transparent;
  border: 1px solid var(--good);
}
.flags {
  margin: 6px 0 0;
  font-size: 11.5px;
  color: var(--warn);
}

.price-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.price {
  font-size: 21px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--ink);
  white-space: nowrap;
}
.currency {
  font-size: 13px;
  color: var(--ink-3);
  margin-right: 1px;
}
.price-note {
  font-size: 10.5px;
  color: var(--ink-3);
}
.price-note.profit {
  color: var(--ink);
  font-weight: 600;
}
.price-note.negotiable {
  color: var(--link);
}
.price-note.over {
  color: var(--warn);
}
.price-note.checked {
  font-size: 10px;
}

.score {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.1;
}
.score-value {
  font-size: 19px;
  font-weight: 600;
}
.score[data-tone="high"] .score-value {
  color: var(--good);
}
.score[data-tone="mid"] .score-value {
  color: var(--ink);
}
.score[data-tone="low"] .score-value {
  color: var(--ink-3);
}

.meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  text-align: right;
}
/* El cierre es el dato que decide en una subasta, así que se lee antes que la
   reputación del vendedor o cuándo se detectó. */
.countdown {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}
.countdown[data-level="soon"] {
  color: var(--warn);
}
.countdown[data-level="urgent"],
.countdown[data-level="critical"] {
  color: var(--urgent);
}
.countdown[data-level="unknown"] {
  color: var(--ink-3);
  font-weight: 400;
}
.countdown[data-level="over"] {
  color: var(--ink-3);
  font-weight: 400;
  text-decoration: line-through;
}
.seller {
  font-size: 11px;
  color: var(--ink-3);
  white-space: nowrap;
}

@media (max-width: 860px) {
  .row {
    grid-template-columns: 4px 56px minmax(0, 1fr) auto;
    row-gap: 10px;
    padding-bottom: 14px;
  }
  .score,
  .meta {
    grid-column: 3 / -1;
    flex-direction: row;
    align-items: baseline;
    justify-content: flex-start;
    gap: 8px;
  }
  .price-block {
    align-items: flex-end;
  }
}
</style>
