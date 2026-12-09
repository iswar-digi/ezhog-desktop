import { EZHOG_APP_ORIGIN } from "../shared/env";
import { buildShareUrl } from "../shared/routing";
import type { BillingEntitlementSummary, DesktopFormSummary } from "../shared/types";

interface RawQuizBuilderItem {
  id?: string;
  _id?: string;
  publicId?: string;
  title?: string;
  status?: string;
  responseCount?: number;
  updatedAt?: string;
}

export interface SessionIdentity {
  authenticated: boolean;
  userId?: string;
  email?: string;
  name?: string;
  plan?: string;
  billingProvider?: "stripe" | "google_play" | "apple_iap" | "appsumo" | null;
}

function getOrigin(): string {
  if (typeof window !== "undefined" && window.location.origin.startsWith("http")) {
    return window.location.origin;
  }
  return EZHOG_APP_ORIGIN;
}

export async function checkSessionIdentity(): Promise<SessionIdentity> {
  try {
    const res = await fetch(`${getOrigin()}/api/auth/check-session?view=identity`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return { authenticated: false };
    const data = (await res.json()) as {
      authenticated?: boolean;
      user?: {
        id?: string;
        _id?: string;
        email?: string;
        name?: string;
        plan?: string;
        billingPlan?: string | null;
        billingProvider?: "stripe" | "google_play" | "apple_iap" | "appsumo" | null;
      };
    };
    if (!data?.user && !data?.authenticated) {
      return { authenticated: false };
    }
    return {
      authenticated: Boolean(data.user || data.authenticated),
      userId: data.user?.id || data.user?._id,
      email: data.user?.email,
      name: data.user?.name,
      plan: data.user?.billingPlan || data.user?.plan || "free",
      billingProvider: data.user?.billingProvider ?? null,
    };
  } catch {
    return { authenticated: false };
  }
}

export async function fetchWorkspaceForms(
  options: { search?: string; status?: "published" | "draft" | "unpublished"; limit?: number } = {},
): Promise<DesktopFormSummary[]> {
  const params = new URLSearchParams();
  params.set("limit", String(options.limit ?? 50));
  if (options.search?.trim()) params.set("search", options.search.trim());
  if (options.status) params.set("status", options.status);

  const origin = getOrigin();
  const res = await fetch(`${origin}/api/quiz-builder/items?${params.toString()}`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch workspace forms (${res.status})`);
  }

  const payload = (await res.json()) as { items?: RawQuizBuilderItem[] };
  const items = Array.isArray(payload.items) ? payload.items : [];

  return items
    .filter((item) => Boolean(item.id || item._id))
    .map((item) => {
      const id = String(item.id || item._id);
      const publicId = String(item.publicId || id);
      return {
        id,
        publicId,
        title: String(item.title || "Untitled Form"),
        status: String(item.status || "Draft"),
        responseCount: Math.max(0, Number(item.responseCount) || 0),
        shareUrl: buildShareUrl(publicId, origin),
        updatedAt: item.updatedAt,
      };
    });
}

export async function fetchFormById(itemId: string): Promise<DesktopFormSummary | null> {
  const origin = getOrigin();
  try {
    const res = await fetch(`${origin}/api/quiz-builder/items/${encodeURIComponent(itemId)}`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { item?: RawQuizBuilderItem };
    const item = payload.item;
    if (!item) return null;
    const id = String(item.id || item._id || itemId);
    const publicId = String(item.publicId || id);
    return {
      id,
      publicId,
      title: String(item.title || "Untitled Form"),
      status: String(item.status || "Draft"),
      responseCount: Math.max(0, Number(item.responseCount) || 0),
      shareUrl: buildShareUrl(publicId, origin),
      updatedAt: item.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function fetchLatestShareableForm(): Promise<DesktopFormSummary | null> {
  try {
    const published = await fetchWorkspaceForms({ status: "published", limit: 1 });
    if (published.length > 0) return published[0];
    const anyForms = await fetchWorkspaceForms({ limit: 1 });
    return anyForms[0] ?? null;
  } catch {
    return null;
  }
}

export async function fetchBillingEntitlements(): Promise<BillingEntitlementSummary | null> {
  const origin = getOrigin();
  try {
    const [statusRes, entRes] = await Promise.all([
      fetch(`${origin}/api/stripe/billing-status`, { credentials: "include", cache: "no-store" }),
      fetch(`${origin}/api/workspace-features/entitlements`, {
        credentials: "include",
        cache: "no-store",
      }),
    ]);

    const statusData = statusRes.ok
      ? ((await statusRes.json()) as {
          billingProvider?: "stripe" | "google_play" | "apple_iap" | "appsumo" | null;
          hasActiveGooglePlaySubscription?: boolean;
          hasActiveAppleIapSubscription?: boolean;
          user?: { plan?: string; billingPlan?: string | null; subscriptionStatus?: string | null };
        })
      : null;

    const entData = entRes.ok
      ? ((await entRes.json()) as { entitlements?: { plan?: string } })
      : null;

    if (!statusData && !entData) return null;

    return {
      plan:
        statusData?.user?.billingPlan ||
        entData?.entitlements?.plan ||
        statusData?.user?.plan ||
        "free",
      billingProvider: statusData?.billingProvider ?? null,
      subscriptionStatus: statusData?.user?.subscriptionStatus ?? null,
      hasActiveGooglePlay: Boolean(statusData?.hasActiveGooglePlaySubscription),
      hasActiveAppleIap: Boolean(statusData?.hasActiveAppleIapSubscription),
    };
  } catch {
    return null;
  }
}

export async function fetchFormCsvExport(itemId: string): Promise<{ bytes: Uint8Array; fileName: string }> {
  const origin = getOrigin();
  const res = await fetch(
    `${origin}/api/quiz-builder/items/${encodeURIComponent(itemId)}/results/export`,
    { credentials: "include", cache: "no-store" },
  );
  if (!res.ok) {
    throw new Error(`CSV export failed (${res.status})`);
  }
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || `ezhog-form-${itemId}-responses.csv`;
  const buf = await res.arrayBuffer();
  return { bytes: new Uint8Array(buf), fileName };
}

export async function fetchFormJsonExport(itemId: string): Promise<{ bytes: Uint8Array; fileName: string }> {
  const origin = getOrigin();
  const res = await fetch(
    `${origin}/api/quiz-builder/items/${encodeURIComponent(itemId)}/results?section=all&limit=100`,
    { credentials: "include", cache: "no-store" },
  );
  if (!res.ok) {
    throw new Error(`JSON export failed (${res.status})`);
  }
  const data = await res.json();
  const text = JSON.stringify(data, null, 2);
  const bytes = new TextEncoder().encode(text);
  return { bytes, fileName: `ezhog-form-${itemId}-responses.json` };
}
