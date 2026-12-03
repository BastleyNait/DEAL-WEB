import type {
  FacebookJob,
  FacebookJobChanges,
  FacebookStatus,
  PublishClient,
  PublishResult,
  ResolvedListing,
  StoreLaptop,
} from "../domain/publish-types";

/**
 * Llama a la Edge Function publish-deal (no a una vista REST: publicar tiene
 * efectos — baja fotos, escribe en la tienda — así que necesita un endpoint,
 * no una tabla). Se autentica con un token propio (x-publish-token), separado
 * del anon key de Supabase: ese key solo da lectura a las vistas públicas, y
 * publicar es una acción, no una lectura.
 */
export class SupabasePublishClient implements PublishClient {
  constructor(
    private readonly supabaseUrl: string,
    private readonly publishToken: string,
  ) {}

  async resolve(url: string): Promise<ResolvedListing> {
    const json = await this.call({ action: "resolve", url });
    return json.data as ResolvedListing;
  }

  async publish(input: {
    itemId: string;
    title: string;
    description: string;
    priceUsd: number;
    imageUrls: string[];
    queueForFacebook: boolean;
  }): Promise<PublishResult> {
    const json = await this.call({ action: "publish", ...input });
    return json.data as PublishResult;
  }

  async setAutoPublish(enabled: boolean): Promise<void> {
    await this.call({ action: "facebook-auto", enabled });
  }

  async setMultiLocation(enabled: boolean): Promise<void> {
    await this.call({ action: "facebook-multi", enabled });
  }

  async queueFacebook(itemIds?: string[]): Promise<number> {
    const json = await this.call({ action: "facebook-queue", ...(itemIds ? { itemIds } : {}) });
    return (json.data as { queued: number }).queued;
  }

  async addPurchase(url: string): Promise<void> {
    await this.call({ action: "purchase-add", url });
  }

  async dismissPurchase(legacyId: string): Promise<void> {
    await this.call({ action: "purchase-dismiss", legacyId });
  }

  async purchaseDraft(legacyId: string, refresh = false): Promise<ResolvedListing> {
    const json = await this.call({ action: "purchase-draft", legacyId, refresh });
    return json.data as ResolvedListing;
  }

  async storeCatalog(): Promise<StoreLaptop[]> {
    const json = await this.call({ action: "store-catalog" });
    return json.data as StoreLaptop[];
  }

  async queueStoreProduct(productId: string): Promise<void> {
    await this.call({ action: "facebook-queue-store", productId });
  }

  async getFacebookJob(itemId: string): Promise<FacebookJob> {
    const json = await this.call({ action: "facebook-job-get", itemId });
    const r = json.data as Record<string, unknown>;
    return {
      itemId: String(r.item_id),
      title: String(r.title ?? ""),
      description: String(r.description ?? ""),
      pricePen: r.price_pen == null ? null : Number(r.price_pen),
      imageUrls: (r.image_urls as string[] | null) ?? [],
      status: r.facebook_status as FacebookStatus,
      error: (r.facebook_error as string | null) ?? null,
      postedLocations: (r.facebook_posted_locations as string[] | null) ?? [],
      custom: r.facebook_custom === true,
      storeSlug: (r.store_slug as string | null) ?? null,
    };
  }

  async saveFacebookJob(itemId: string, changes: FacebookJobChanges): Promise<void> {
    await this.call({ action: "facebook-job-save", itemId, ...changes });
  }

  async resetFacebookJob(itemId: string): Promise<void> {
    await this.call({ action: "facebook-job-reset", itemId });
  }

  async unqueueFacebookJob(itemId: string): Promise<void> {
    await this.call({ action: "facebook-job-unqueue", itemId });
  }

  async deleteFacebookJob(itemId: string): Promise<void> {
    await this.call({ action: "facebook-job-delete", itemId });
  }

  private async call(body: Record<string, unknown>): Promise<{ data: unknown }> {
    if (!this.publishToken) {
      throw new Error("Falta VITE_PUBLISH_TOKEN en el build del frontend — no se puede publicar.");
    }
    const res = await fetch(`${this.supabaseUrl}/functions/v1/publish-deal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-publish-token": this.publishToken },
      body: JSON.stringify(body),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((json as { error?: string }).error ?? `Error ${res.status} publicando.`);
    }
    return json as { data: unknown };
  }
}
