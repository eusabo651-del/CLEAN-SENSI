export type LicenseRecord = {
  id?: string; key: string; username?: string; used: boolean; device: string; expire: number; type: string;
  createdAt: number; activatedAt: number; expiresAt: number; status: "active" | "revoked" | "blocked"; onlineAt: number; history: unknown;
};

const API_URL = "https://purpouwebdevdiscldcl.discloud.dev/licencas";
export const MAX_TOTAL_LICENSES = 1000;
export const MAX_LICENSES_PER_IMPORT = 100;
export const MAX_LICENSES_PER_DELETE = 1000;

export class LicenseApiError extends Error {
  constructor(message: string, readonly httpStatus: number, readonly code: string, readonly upstreamStatus?: number) { super(message); this.name = "LicenseApiError"; }
}

function number(value: unknown) { return value == null || value === "" ? 0 : Number(value) || 0; }
function normalize(value: any, requireId = false): LicenseRecord {
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.key !== "string" || !value.key.trim()) throw new LicenseApiError("A API Purpou retornou uma licença inválida.", 502, "LICENSE_API_INVALID_RECORD");
  const id = value.id == null ? undefined : String(value.id);
  if (requireId && !id) throw new LicenseApiError("A API Purpou retornou uma licença sem ID.", 502, "LICENSE_API_INVALID_RECORD");
  let history = value.history ?? [];
  if (typeof history === "string") { try { history = JSON.parse(history); } catch { history = []; } }
  return { ...(id ? { id } : {}), key: value.key, username: value.username == null ? undefined : String(value.username), used: value.used === true || value.used === 1 || value.used === "1" || value.used === "true", device: value.device == null ? "" : String(value.device), expire: number(value.expire), type: String(value.type ?? "perm"), createdAt: number(value.createdAt), activatedAt: number(value.activatedAt), expiresAt: number(value.expiresAt), status: value.status === "revoked" || value.status === "blocked" ? value.status : "active", onlineAt: number(value.onlineAt), history };
}

async function request(path = "", init: RequestInit = {}): Promise<any> {
  let response: Response;
  try { response = await globalThis.fetch(`${API_URL}${path}`, { ...init, headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) }, cache: "no-store" }); }
  catch { throw new LicenseApiError("Não foi possível conectar à API Purpou.", 503, "LICENSE_API_NETWORK_ERROR"); }
  if (!response.ok) {
    if (response.status === 404) throw new LicenseApiError("Licença ou rota não encontrada na API Purpou.", 404, "LICENSE_API_NOT_FOUND", response.status);
    if (response.status === 409) throw new LicenseApiError("O limite ou conflito foi informado pela API Purpou.", 409, "LICENSE_API_CONFLICT", response.status);
    if (response.status === 429) throw new LicenseApiError("A API Purpou atingiu o limite de requisições.", 429, "LICENSE_API_RATE_LIMITED", response.status);
    throw new LicenseApiError(`A API Purpou respondeu com HTTP ${response.status}.`, 502, "LICENSE_API_HTTP_ERROR", response.status);
  }
  let body: any;
  try { body = await response.json(); } catch { throw new LicenseApiError("A API Purpou retornou JSON inválido.", 502, "LICENSE_API_INVALID_RESPONSE", response.status); }
  return body;
}

export async function listLicenses(): Promise<LicenseRecord[]> {
  const rows = await request();
  if (!Array.isArray(rows)) throw new LicenseApiError("A API Purpou não retornou uma lista.", 502, "LICENSE_API_INVALID_RESPONSE");
  return rows.map(row => normalize(row, true));
}
export async function getLicenseById(id: string) { try { return normalize(await request(`/${encodeURIComponent(id)}`), true); } catch (e) { if (e instanceof LicenseApiError && e.upstreamStatus === 404) return undefined; throw e; } }
export async function findLicenseByKey(key: string) { return (await listLicenses()).find(row => row.key.trim() === key.trim()); }

export async function importLicenses(records: LicenseRecord | LicenseRecord[]): Promise<LicenseRecord[]> {
  const payload = Array.isArray(records) ? records : [records];
  if (!payload.length || payload.length > MAX_LICENSES_PER_IMPORT) throw new LicenseApiError("A importação aceita de 1 a 100 licenças.", 400, "LICENSE_IMPORT_BATCH_SIZE");
  const normalized = payload.map(row => normalize(row));
  const existing = await listLicenses();
  const keys = new Set(existing.map(row => row.key));
  if (existing.length + normalized.filter(row => !keys.has(row.key)).length > MAX_TOTAL_LICENSES) throw new LicenseApiError("O limite de 1.000 keys foi atingido.", 409, "LICENSE_TOTAL_LIMIT");
  const result = await request("/../api/import", { method: "POST", body: JSON.stringify(Array.isArray(records) ? normalized : normalized[0]) });
  if (!result?.success || !Array.isArray(result.items)) throw new LicenseApiError("A API Purpou não confirmou a gravação.", 502, "LICENSE_API_WRITE_UNCONFIRMED");
  return result.items.map((row: any) => normalize(row, true));
}

export async function createLicense(input: { username: string; type: string; expire: number; now?: number }): Promise<LicenseRecord> {
  const rows = await listLicenses();
  if (rows.length >= MAX_TOTAL_LICENSES) throw new LicenseApiError("O limite de 1.000 keys foi atingido.", 409, "LICENSE_TOTAL_LIMIT");
  const suffix = globalThis.crypto?.randomUUID?.().replaceAll("-", "").slice(0, 12).toUpperCase() || `${Date.now()}`;
  const [saved] = await importLicenses({ key: `CLEAN-SENSI-${input.type}-${suffix}`, username: input.username, used: false, device: "", expire: input.expire, type: input.type, createdAt: input.now ?? Math.floor(Date.now() / 1000), activatedAt: 0, expiresAt: 0, status: "active", onlineAt: 0, history: [] });
  return saved;
}
export async function updateLicenseById(id: string, patch: Partial<LicenseRecord>): Promise<LicenseRecord> { return normalize(await request(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }), true); }
export async function deleteLicenseById(id: string) { try { await request(`/${encodeURIComponent(id)}`, { method: "DELETE" }); return { success: true as const }; } catch (e) { if (e instanceof LicenseApiError && e.upstreamStatus === 404) return { success: true as const, alreadyMissing: true as const }; throw e; } }
export async function deleteLicensesByIds(ids: string[]) { const unique = Array.from(new Set(ids.filter(Boolean))); if (unique.length > MAX_LICENSES_PER_DELETE) throw new LicenseApiError("A exclusão aceita até 1.000 licenças.", 400, "LICENSE_DELETE_BATCH_SIZE"); try { const result = await request("/../api/delete-batch", { method: "POST", body: JSON.stringify({ ids: unique }) }); return { success: true as const, count: Number(result.count ?? unique.length) }; } catch (e) { if (e instanceof LicenseApiError && e.upstreamStatus === 404) { for (const id of unique) await deleteLicenseById(id); return { success: true as const, count: unique.length }; } throw e; } }
