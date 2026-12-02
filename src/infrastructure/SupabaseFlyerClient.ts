import type { CoverResult, Flyer, FlyerClient, FlyerSource, FlyerSpecs, StudioStatus } from "../domain/flyer";

interface FlyerRow {
  id: string;
  product_id: string | null;
  source_url: string;
  specs: Partial<FlyerSpecs>;
  status: Flyer["status"];
  cutout_url: string | null;
  cutout_plain_url: string | null;
  cutout_note: string | null;
  error: string | null;
  created_at: string;
  cover_url: string | null;
  cover_product_id: string | null;
  cover_specs: Partial<FlyerSpecs> | null;
}

/** El recortador late cada 20 s; si el último latido es más viejo que esto, está apagado. */
const STALE_MS = 60_000;

/**
 * Acciones de flyers en la Edge Function publish-deal (con x-publish-token,
 * igual que publicar) y el latido del recortador local (vista pública).
 */
export class SupabaseFlyerClient implements FlyerClient {
  constructor(
    private readonly supabaseUrl: string,
    private readonly anonKey: string,
    private readonly publishToken: string,
  ) {}

  async list(): Promise<Flyer[]> {
    const rows = (await this.call({ action: "flyer-list" })) as FlyerRow[];
    return rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      sourceUrl: r.source_url,
      specs: r.specs ?? {},
      status: r.status,
      cutoutUrl: r.cutout_url,
      cutoutPlainUrl: r.cutout_plain_url ?? null,
      cutoutNote: r.cutout_note,
      error: r.error,
      createdAt: r.created_at,
      coverUrl: r.cover_url,
      coverProductId: r.cover_product_id,
      coverSpecs: r.cover_specs,
    }));
  }

  async source(productId: string): Promise<FlyerSource> {
    return (await this.call({ action: "flyer-source", productId })) as FlyerSource;
  }

  async create(input: { sourceUrl: string; productId?: string; specs: Partial<FlyerSpecs> }): Promise<string> {
    return ((await this.call({ action: "flyer-create", ...input })) as { id: string }).id;
  }

  async save(id: string, specs: Partial<FlyerSpecs>): Promise<void> {
    await this.call({ action: "flyer-save", id, specs });
  }

  async retry(id: string): Promise<void> {
    await this.call({ action: "flyer-retry", id });
  }

  async remove(id: string): Promise<void> {
    await this.call({ action: "flyer-delete", id });
  }

  async upload(file: File): Promise<string> {
    const { uploadUrl, publicUrl } = (await this.call({ action: "flyer-upload", contentType: file.type })) as {
      uploadUrl: string;
      publicUrl: string;
    };
    const res = await fetch(uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
    if (!res.ok) throw new Error(`No se pudo subir la foto (${res.status}).`);
    return publicUrl;
  }

  async setCover(id: string, productId?: string): Promise<CoverResult> {
    return (await this.call({ action: "flyer-set-cover", id, ...(productId ? { productId } : {}) })) as CoverResult;
  }

  async removeCover(id: string): Promise<void> {
    await this.call({ action: "flyer-remove-cover", id });
  }

  async studioStatus(): Promise<StudioStatus> {
    const res = await fetch(`${this.supabaseUrl}/rest/v1/studio_status_public?select=*`, {
      headers: { apikey: this.anonKey, Authorization: `Bearer ${this.anonKey}` },
    });
    if (!res.ok) return { online: false, working: false };
    const [row] = (await res.json()) as { last_seen_at: string | null; state: string }[];
    const online = !!row?.last_seen_at && row.state !== "off" && Date.now() - new Date(row.last_seen_at).getTime() < STALE_MS;
    return { online, working: online && row.state === "working" };
  }

  private async call(body: Record<string, unknown>): Promise<unknown> {
    if (!this.publishToken) throw new Error("Falta VITE_PUBLISH_TOKEN en el build del frontend.");
    const res = await fetch(`${this.supabaseUrl}/functions/v1/publish-deal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-publish-token": this.publishToken },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: unknown; error?: string };
    if (!res.ok) throw new Error(json.error ?? `Error ${res.status}.`);
    return json.data;
  }
}
