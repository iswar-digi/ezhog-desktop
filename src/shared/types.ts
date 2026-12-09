import type { DesktopOAuthMode } from "./env";

export interface DesktopPreferences {
  notificationsEnabled: boolean;
  notificationsPaused: boolean;
  keepInTrayOnClose: boolean;
  oauthMode: DesktopOAuthMode;
}

export const DEFAULT_DESKTOP_PREFERENCES: DesktopPreferences = {
  notificationsEnabled: true,
  notificationsPaused: false,
  keepInTrayOnClose: true,
  oauthMode: "auto",
};

export interface DesktopRuntimeInfo {
  version: string;
  platform: string;
  channel: "direct" | "microsoft-store" | "mac-app-store";
  updaterEnabled: boolean;
  appOrigin: string;
  marketingOrigin: string;
  apiOrigin: string;
}

export interface DesktopFormSummary {
  id: string;
  publicId: string;
  title: string;
  status: string;
  responseCount: number;
  shareUrl: string;
  updatedAt?: string;
}

export interface BillingEntitlementSummary {
  plan: string;
  billingProvider: "stripe" | "google_play" | "apple_iap" | "appsumo" | null;
  subscriptionStatus?: string | null;
  hasActiveGooglePlay?: boolean;
  hasActiveAppleIap?: boolean;
}

export interface UpdateAvailability {
  version: string;
  currentVersion: string;
  body?: string | null;
  date?: string | null;
}

export interface DesktopSavedFileResult {
  saved: boolean;
  path?: string;
  fileName?: string;
  cancelled?: boolean;
}
