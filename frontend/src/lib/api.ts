import type { CommercialTerms } from "@/types/commercial";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  role: "buyer" | "supplier" | "admin";
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  claimed_conversations: number;
  user: UserProfile;
}

const TOKEN_STORAGE_KEY = "batimatch_access_token";

export function getStoredAccessToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredAccessToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

let refreshPromise: Promise<string | null> | null = null;

function tokenExpiresSoon(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now() + 30_000;
  } catch {
    return true;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const task = (async () => {
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        setStoredAccessToken(null);
        return null;
      }
      const refreshed: AuthResponse = await res.json();
      setStoredAccessToken(refreshed.access_token);
      return refreshed.access_token;
    } catch {
      return null;
    }
  })();
  refreshPromise = task;
  try {
    return await task;
  } finally {
    if (refreshPromise === task) refreshPromise = null;
  }
}

export async function fetchWithAuthRetry(
  path: string,
  options: RequestInit = {},
  skipAuthRetry = false,
): Promise<Response> {
  const isAuthEntry = /^\/api\/auth\/(login|register|neon|refresh)(?:\/|$)/.test(path);
  let token = getStoredAccessToken();
  if (token && !isAuthEntry && tokenExpiresSoon(token)) {
    token = await refreshAccessToken();
  }

  const send = (accessToken: string | null) => {
    const headers = new Headers(options.headers);
    if (accessToken && !isAuthEntry) headers.set("Authorization", `Bearer ${accessToken}`);
    return fetch(path, { ...options, headers, credentials: "include" });
  };
  let res = await send(token);
  if (res.status === 401 && !skipAuthRetry && !isAuthEntry) {
    const latest = getStoredAccessToken();
    const refreshed = latest && latest !== token ? latest : await refreshAccessToken();
    if (refreshed) res = await send(refreshed);
  }
  return res;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) return data.detail[0].msg;
  } catch {
    // ignore JSON parse failure
  }
  return `Erreur serveur (${res.status})`;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuthRetry?: boolean; responseType?: "blob" } = {},
): Promise<T> {
  const { skipAuthRetry, headers, responseType, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (!(rest.body instanceof FormData) && !reqHeaders.has("Content-Type")) {
    reqHeaders.set("Content-Type", "application/json");
  }
  const res = await fetchWithAuthRetry(path, {
    ...rest,
    headers: reqHeaders,
  }, skipAuthRetry);

  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res));
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (responseType === "blob" ? res.blob() : res.json()) as Promise<T>;
}

export interface CategoryPublic {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string | null;
  description_fr: string | null;
  sort_order: number;
  product_count: number;
  image_url: string;
}

export interface ProductSummaryPublic {
  id: string;
  name: string;
  slug: string;
  category_slug: string;
  category_name: string;
  unit: string;
  min_order_qty: string;
  price_confirmed: boolean;
  price_negotiable?: boolean;
  unit_price: string | null;
  currency: string;
  availability_status: "in_stock" | "on_order" | "out_of_stock" | "unconfirmed";
  specifications: Record<string, string | number | boolean>;
  image_url: string | null;
}

export interface SupplierSummaryPublic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  supplier_type: string;
  city: string;
  region: string;
  logo_url: string | null;
  verification_status: string;
  is_verified: boolean;
  delivery_cities: string[];
  categories: string[];
  product_previews: ProductSummaryPublic[];
}

export interface PaginatedSuppliersResponse {
  items: SupplierSummaryPublic[];
  total: number;
  page: number;
  page_size: number;
}

export interface DeliveryZonePublic {
  id: string;
  city: string;
  region: string;
  delivery_available: boolean;
  estimated_delay_days: number | null;
  min_order_note: string | null;
}

export interface SupplierDetailPublic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  supplier_type: string;
  city: string;
  region: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  building_image_url: string | null;
  building_map: SupplierProfileMap | null;
  verification_status: string;
  is_verified: boolean;
  payment_terms: string | null;
  business_hours: string | null;
  commercial_terms?: CommercialTerms | null;
  delivery_zones: DeliveryZonePublic[];
  categories: CategoryPublic[];
  products: ProductSummaryPublic[];
  comments: SupplierCommentPublic[];
}

export interface SupplierCommentPublic {
  id: string;
  supplier_id: string;
  user_id: string;
  user_name: string;
  content: string;
  rating: number | null;
  created_at: string;
}

export interface SupplierCommentCreate {
  content: string;
  rating: number | null;
}

export interface SupplierProfileMap {
  latitude: number;
  longitude: number;
  location_label: string;
  location_precision: "exact" | "approximate";
  model_url: string;
  model_bearing_deg: number;
}

export interface MaterialItemPublic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  specifications: Record<string, string | number | boolean>;
  unit: string;
  min_order_qty: string;
  price_confirmed: boolean;
  price_negotiable?: boolean;
  unit_price: string | null;
  currency: string;
  availability_status: "in_stock" | "on_order" | "out_of_stock" | "unconfirmed";
  image_url: string | null;
  price_updated_at: string | null;
  category_slug: string;
  category_name: string;
  supplier_id: string;
  supplier_name: string;
  supplier_slug: string;
  supplier_city: string;
  supplier_verified: boolean;
}

export interface PaginatedMaterialsResponse {
  items: MaterialItemPublic[];
  total: number;
  page: number;
  page_size: number;
}

export interface PublicMetaResponse {
  cities: string[];
  regions: string[];
  supplier_types: string[];
}

export async function startSupplierQuoteConversation(
  supplierName: string,
  supplierCity: string,
  promptPrefix = "Je souhaite demander un devis à",
): Promise<string> {
  const res = await apiFetch<{ conversation_id: string }>("/api/public/conversations", {
    method: "POST",
    body: JSON.stringify({
      initial_message: `${promptPrefix} ${supplierName} (${supplierCity}).`,
    }),
  });
  return res.conversation_id;
}

export async function listSupplierComments(slug: string): Promise<SupplierCommentPublic[]> {
  return apiFetch<SupplierCommentPublic[]>(`/api/public/suppliers/${slug}/comments`);
}

export async function createSupplierComment(
  slug: string,
  payload: SupplierCommentCreate,
): Promise<SupplierCommentPublic> {
  return apiFetch<SupplierCommentPublic>(`/api/public/suppliers/${slug}/comments`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
