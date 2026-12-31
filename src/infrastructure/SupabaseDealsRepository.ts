import type { Deal, DealDetail, DealsRepository, ExchangeRate, ListingAspect } from "../domain/types";
import { estimateProfitPen, FALLBACK_USD_TO_PEN } from "../domain/profit";
import { isWorkstationPick } from "../domain/workstation";

// Tope de filas por respuesta de la API REST de Supabase (max_rows).
const PAGE_SIZE = 1000;

interface DetailRow {
  item_id: string;
  seller_description: string | null;
  seller_description_html: string | null;
  aspects: ListingAspect[] | null;
  additional_images: string[] | null;
}

interface DealRow {
  item_id: string;
  title: string;
  price: number | null;
  currency: string;
  condition: string | null;
  cpu_match: string | null;
  score: number | null;
  is_great_deal: boolean;
  is_priority: boolean;
  has_description: boolean;
  has_battery_info: boolean;
  battery_grade: string | null;
  is_auction: boolean;
  has_best_offer: boolean;
  end_date: string | null;
  seller_username: string | null;
  seller_feedback_score: number | null;
  seller_feedback_percentage: number | null;
  url: string;
  image_url: string | null;
  first_seen_at: string;
  bid_count: number | null;
  price_checked_at: string | null;
  special_label: string | null;
  special_demoted: boolean | null;
  is_urgent: boolean | null;
  gpu: string | null;
  gpu_design: boolean | null;
  gpu_special: boolean | null;
  cosmetic_note: string | null;
  est_sale_pen: number | null;
}

/** Vista client_request_deals_public: lo que cumple el pedido de un cliente. */
type ClientDealRow = Pick<
  DealRow,
  | "item_id" | "title" | "price" | "currency" | "condition" | "cpu_match" | "gpu" | "est_sale_pen" | "has_description"
  | "has_battery_info" | "battery_grade" | "has_best_offer" | "seller_username" | "seller_feedback_score"
  | "seller_feedback_percentage" | "url" | "image_url" | "cosmetic_note" | "first_seen_at" | "price_checked_at"
> & { request_id: string };

const CLIENT_NAMES: Record<string, string> = { andre: "Andre" };
/** Impuesto de Florida: en equipos de $700 pesa, y el aviso de Telegram ya lo descuenta. */
const CLIENT_TAX = 1.07;

function toClientDeal(row: ClientDealRow, usdToPen: number): Deal {
  const deal = toDeal(
    {
      ...row,
      score: null,
      is_great_deal: false,
      is_priority: false,
      is_auction: false,
      end_date: null,
      bid_count: null,
      special_label: null,
      special_demoted: false,
      is_urgent: false,
      gpu_design: true,
      gpu_special: false,
    },
    usdToPen,
  );
  return {
    ...deal,
    profitPen: estimateProfitPen(row.est_sale_pen, row.price == null ? null : row.price * CLIENT_TAX, false, usdToPen),
    isWorkstation: true,
    clientName: CLIENT_NAMES[row.request_id] ?? "cliente",
  };
}

function toDeal(row: DealRow, usdToPen: number): Deal {
  const isWorkstation = (row.gpu_special ?? false) || isWorkstationPick(row.title, row.gpu, row.price, row.cpu_match);
  return {
    itemId: row.item_id,
    title: row.title,
    price: row.price,
    currency: row.currency,
    condition: row.condition,
    cpuMatch: row.cpu_match,
    score: row.score,
    salePen: row.est_sale_pen ?? null,
    profitPen: estimateProfitPen(row.est_sale_pen ?? null, row.price, row.is_auction, usdToPen),
    isGreatDeal: row.is_great_deal,
    isPriority: row.is_priority,
    hasDescription: row.has_description,
    hasBatteryInfo: row.has_battery_info,
    batteryGrade: row.battery_grade,
    isAuction: row.is_auction,
    hasBestOffer: row.has_best_offer,
    endDate: row.end_date,
    sellerUsername: row.seller_username,
    sellerFeedbackScore: row.seller_feedback_score,
    sellerFeedbackPercentage: row.seller_feedback_percentage,
    url: row.url,
    imageUrl: row.image_url,
    firstSeenAt: row.first_seen_at,
    bidCount: row.bid_count,
    priceCheckedAt: row.price_checked_at,
    specialLabel: row.special_label ?? null,
    specialDemoted: row.special_demoted ?? false,
    isUrgent: row.is_urgent ?? false,
    gpu: row.gpu ?? null,
    isGpuDesign: row.gpu_design ?? false,
    isGpuSpecial: row.gpu_special ?? false,
    isWorkstation,
    cosmeticNote: row.cosmetic_note ?? null,
    clientName: null,
  };
}

/**
 * Lee la vista `deals_public` del backend (deal-hunter-backend) directo por REST.
 * El anon key es seguro de exponer acá: esa vista es de solo lectura y solo
 * expone ofertas ya calificadas, sin columnas sensibles.
 */
export class SupabaseDealsRepository implements DealsRepository {
  constructor(
    private readonly supabaseUrl: string,
    private readonly anonKey: string,
  ) {}

  /**
   * De a páginas: la API REST de Supabase corta cada respuesta en 1.000
   * filas sin avisar, y deals_public ya pasó ese número (1.714 al momento de
   * este cambio). Con una sola consulta, el dashboard descartaba en silencio
   * todo lo de menor puntaje — incluidas ofertas especiales, que se muestran
   * aunque tengan puntaje bajo. El item_id al final del orden hace que el
   * corte entre páginas sea estable (sin repetidos ni huecos).
   */
  async listDeals(): Promise<{ deals: Deal[]; usdToPen: ExchangeRate }> {
    const pendingRate = this.getUsdToPen();
    const pendingClient = this.listClientDeals();
    const rows: DealRow[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const url =
        `${this.supabaseUrl}/rest/v1/deals_public?select=*` +
        `&order=score.desc.nullslast,first_seen_at.desc,item_id.asc&limit=${PAGE_SIZE}&offset=${offset}`;
      const res = await fetch(url, {
        headers: {
          apikey: this.anonKey,
          Authorization: `Bearer ${this.anonKey}`,
        },
      });

      if (!res.ok) {
        throw new Error(`No se pudo leer deals_public (${res.status}): ${await res.text()}`);
      }

      const page = (await res.json()) as DealRow[];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    const usdToPen = await pendingRate;
    const client = (await pendingClient).map((row) => toClientDeal(row, usdToPen.rate));
    // Si la misma publicación ya estaba en el listado, queda una sola: la del pedido.
    const clientIds = new Set(client.map((d) => d.itemId));
    const deals = rows.filter((row) => !clientIds.has(row.item_id)).map((row) => toDeal(row, usdToPen.rate));
    return { deals: [...client, ...deals], usdToPen };
  }

  /** Nunca falla: sin los pedidos, el resto del dashboard se ve igual. */
  private async listClientDeals(): Promise<ClientDealRow[]> {
    try {
      const res = await fetch(`${this.supabaseUrl}/rest/v1/client_request_deals_public?select=*&order=first_seen_at.desc`, {
        headers: { apikey: this.anonKey, Authorization: `Bearer ${this.anonKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      return (await res.json()) as ClientDealRow[];
    } catch (err) {
      console.error("No se pudieron leer los pedidos de clientes:", err);
      return [];
    }
  }

  /** Nunca falla: sin el dólar del día, las ofertas se ven igual con el de respaldo. */
  private async getUsdToPen(): Promise<ExchangeRate> {
    try {
      const res = await fetch(`${this.supabaseUrl}/rest/v1/fx_rates?pair=eq.USDPEN&select=rate,source,checked_at`, {
        headers: { apikey: this.anonKey, Authorization: `Bearer ${this.anonKey}` },
      });
      const [row] = res.ok ? ((await res.json()) as { rate: number; source: string; checked_at: string }[]) : [];
      if (row) return { rate: Number(row.rate), source: row.source, checkedAt: row.checked_at };
    } catch {
      // Sigue con el de respaldo.
    }
    return { rate: FALLBACK_USD_TO_PEN, source: null, checkedAt: null };
  }

  async getDetail(itemId: string): Promise<DealDetail> {
    // Los pedidos de clientes guardan su detalle aparte.
    const row = (await this.readDetail("deal_details_public", itemId)) ?? (await this.readDetail("client_request_details_public", itemId));
    return {
      itemId,
      sellerDescription: row?.seller_description ?? null,
      sellerDescriptionHtml: row?.seller_description_html ?? null,
      aspects: row?.aspects ?? [],
      additionalImages: row?.additional_images ?? [],
    };
  }

  private async readDetail(view: string, itemId: string): Promise<DetailRow | undefined> {
    const url = `${this.supabaseUrl}/rest/v1/${view}?item_id=eq.${encodeURIComponent(itemId)}&select=*`;
    const res = await fetch(url, {
      headers: {
        apikey: this.anonKey,
        Authorization: `Bearer ${this.anonKey}`,
      },
    });

    if (!res.ok) {
      throw new Error(`No se pudo leer el detalle (${res.status}): ${await res.text()}`);
    }

    return ((await res.json()) as DetailRow[])[0];
  }
}
