import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import type { Deal, DealFormat, DealSection, DealsRepository, DealSortBy, DealView, ExchangeRate } from "../domain/types";
import { dealFormat, isThinkPad, needsReview } from "../domain/types";
import { compareByProfit } from "../domain/profit";

const AUTO_REFRESH_MS = 60_000;

/**
 * Toda la lógica de "traer ofertas, filtrar, ordenar, autorefrescar" vive acá,
 * separada de los componentes de UI. Recibe el repositorio por parámetro
 * (Dependency Inversion) en vez de importar Supabase directo, así se puede
 * testear con un repositorio fake.
 */
export function useDeals(
  repository: DealsRepository,
  isSeen: (itemId: string) => boolean,
  isDismissed: (itemId: string) => boolean = () => false,
) {
  const deals = ref<Deal[]>([]);
  const usdToPen = ref<ExchangeRate | null>(null);
  const loading = ref(true);
  const error = ref<string | null>(null);
  const lastUpdated = ref<Date | null>(null);

  // Arranca en "sin ver": lo primero que querés es lo que todavía no miraste.
  const view = ref<DealView>("unseen");
  // Las ESPECIAL GPU (estaciones de trabajo, hasta $400) viven en su propio
  // apartado: no se mezclan con la mesa de compra de siempre.
  const section = ref<DealSection>("deals");
  const inSection = (d: Deal) => (section.value === "workstations" ? d.isWorkstation : !d.isWorkstation);
  // Arranca en compra directa: las subastas quedan en segundo plano porque su
  // precio final es desconocido.
  const format = ref<DealFormat>("buyNow");
  const sortBy = ref<DealSortBy>("score");
  const query = ref("");

  // Al pasar a subastas, lo que importa es qué cierra antes — ordenar por
  // puntaje dejaría arriba cosas que terminan en una semana. Solo se cambia si
  // el orden estaba en el valor por defecto: una elección explícita se respeta.
  // Por ganancia tampoco sirve ahí (la puja no es el precio final): se guarda
  // para cuando se vuelve a compra directa.
  let buyNowSort: DealSortBy = "score";
  watch(format, (next, previous) => {
    if (next === "auction" && (sortBy.value === "score" || sortBy.value === "profit")) {
      buyNowSort = sortBy.value;
      sortBy.value = "ending";
    } else if (previous === "auction" && next === "buyNow" && sortBy.value === "ending") sortBy.value = buyNowSort;
  });

  let intervalId: ReturnType<typeof setInterval> | undefined;

  async function load() {
    try {
      const loaded = await repository.listDeals();
      deals.value = loaded.deals;
      usdToPen.value = loaded.usdToPen;
      error.value = null;
      lastUpdated.value = new Date();
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
    } finally {
      loading.value = false;
    }
  }

  const visibleDeals = computed(() => {
    // "Descartadas" junta las de los dos apartados, para poder restaurar cualquiera.
    let list = section.value === "deals" && view.value === "dismissed" ? deals.value : deals.value.filter(inSection);

    // Una subasta que ya cerró no se puede pujar: no es una oferta, es historia.
    if (format.value === "auction") {
      list = list.filter((d) => !d.endDate || new Date(d.endDate).getTime() > Date.now());
    }

    // Lo descartado no aparece en ninguna vista, salvo en "Descartadas" (para restaurarlo).
    const activeView = section.value === "workstations" ? "all" : view.value;
    list = activeView === "dismissed" ? list.filter((d) => isDismissed(d.itemId)) : list.filter((d) => !isDismissed(d.itemId));
    if (view.value === "unseen" && activeView === "unseen") list = list.filter((d) => !isSeen(d.itemId));
    if (activeView === "thinkpad") list = list.filter(isThinkPad);
    if (activeView === "special") list = list.filter((d) => d.specialLabel);
    if (activeView === "great") list = list.filter((d) => d.isGreatDeal);
    if (activeView === "review") list = list.filter(needsReview);
    list = list.filter((d) => dealFormat(d) === format.value);

    const term = query.value.trim().toLowerCase();
    if (term) {
      list = list.filter(
        (d) => d.title.toLowerCase().includes(term) || (d.cpuMatch ?? "").toLowerCase().includes(term),
      );
    }

    return [...list].sort((a, b) => {
      // Lo que pidió un cliente va arriba, con cualquier orden.
      if (Boolean(a.clientName) !== Boolean(b.clientName)) return a.clientName ? -1 : 1;
      if (sortBy.value === "profit") return compareByProfit(a, b);
      if (sortBy.value === "price") return (a.price ?? Infinity) - (b.price ?? Infinity);
      if (sortBy.value === "date") return new Date(b.firstSeenAt).getTime() - new Date(a.firstSeenAt).getTime();
      if (sortBy.value === "ending") {
        // Las subastas por cerrar primero; lo que no tiene cierre va al final.
        const aEnd = a.endDate ? new Date(a.endDate).getTime() : Infinity;
        const bEnd = b.endDate ? new Date(b.endDate).getTime() : Infinity;
        return aEnd - bEnd;
      }
      // Puntaje: de mayor a menor, sin agrupar. Antes las urgentes, las 2 en 1
      // y las CPUs prioritarias iban primero y dentro de cada grupo por
      // puntaje, así que una de 64 podía quedar arriba de una de 80 y el orden
      // "por puntaje" no lo era. Esas marcas se ven en cada fila y las 2 en 1
      // tienen su propia pestaña.
      return (b.score ?? 0) - (a.score ?? 0);
    });
  });

  const counts = computed(() => {
    const isOpen = (d: Deal) => dealFormat(d) === "buyNow" || !d.endDate || new Date(d.endDate).getTime() > Date.now();
    const live = deals.value.filter((d) => isOpen(d) && !isDismissed(d.itemId));
    const sections = {
      deals: live.filter((d) => !d.isWorkstation).length,
      workstations: live.filter((d) => d.isWorkstation).length,
    };
    const sectionDeals = deals.value.filter(inSection);
    const buyNow = sectionDeals.filter((d) => dealFormat(d) === "buyNow");
    // Mismo criterio que la lista: las cerradas no cuentan, si no el conmutador
    // promete subastas que después no aparecen.
    const auction = sectionDeals.filter(
      (d) => dealFormat(d) === "auction" && (!d.endDate || new Date(d.endDate).getTime() > Date.now()),
    );
    // Los contadores de vista cuentan dentro del formato activo: decir
    // "Sin ver 234" cuando en pantalla hay 160 sería mentir.
    const scopedAll = format.value === "auction" ? auction : buyNow;
    const scoped = scopedAll.filter((d) => !isDismissed(d.itemId));

    return {
      all: scoped.length,
      unseen: scoped.filter((d) => !isSeen(d.itemId)).length,
      thinkpad: scoped.filter(isThinkPad).length,
      // Las descartadas de los dos apartados (la pestaña las junta).
      dismissed: deals.value.filter((d) => isDismissed(d.itemId)).length,
      sections,
      special: scoped.filter((d) => d.specialLabel).length,
      great: scoped.filter((d) => d.isGreatDeal).length,
      review: scoped.filter(needsReview).length,
      buyNow: buyNow.length,
      auction: auction.length,
      cheapest: scoped.reduce<number | null>(
        (min, d) => (d.price != null && (min === null || d.price < min) ? d.price : min),
        null,
      ),
    };
  });

  onMounted(() => {
    load();
    intervalId = setInterval(load, AUTO_REFRESH_MS);
  });

  onUnmounted(() => {
    if (intervalId) clearInterval(intervalId);
  });

  return { deals, usdToPen, loading, error, lastUpdated, view, section, format, sortBy, query, visibleDeals, counts, reload: load };
}
