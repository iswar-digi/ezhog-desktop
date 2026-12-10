import { isMacAppStoreBuild } from "../shared/env";
import { fetchBillingEntitlements } from "./api";
import { desktopRpc } from "./tauri";
import type { DesktopOverlayUI } from "./ui";

const MAC_APP_STORE_STYLE_ID = "ezhog-mas-billing-guard";

export class DesktopBillingController {
  private ui: DesktopOverlayUI;
  private awaitingExternalCheckout = false;
  private lastKnownPlan: string | null = null;
  private onPlanUpdated?: () => void;

  constructor(ui: DesktopOverlayUI, onPlanUpdated?: () => void) {
    this.ui = ui;
    this.onPlanUpdated = onPlanUpdated;
  }

  public install(): void {
    // Compile-time Mac App Store switch: hides external Stripe checkout links when VITE_MAC_APP_STORE=true
    if (isMacAppStoreBuild()) {
      this.applyMacAppStoreBillingGuard();
    }

    // When the user returns to EzHog Desktop after completing Stripe Checkout / Customer Portal in their browser,
    // automatically refresh billing entitlements so Pro/Business quotas unlock immediately.
    window.addEventListener("focus", () => {
      if (this.awaitingExternalCheckout) {
        void this.refreshEntitlements({ fromExternalCheckout: true });
      }
    });

    // Periodically check active cross-platform billing status (Google Play / Apple App Store)
    // to ensure double-billing protection is honored cleanly on billing pages.
    void this.checkCrossPlatformStatus();
  }

  public onExternalBillingOpened(url: string): void {
    this.awaitingExternalCheckout = true;
    const isPortal = url.includes("billing.stripe.com");
    const title = isPortal
      ? "Stripe Billing Portal opened in your browser"
      : "Stripe Checkout opened in your browser";
    const sub = isPortal
      ? "Manage your invoices and payment methods in your browser, then return here."
      : "Complete your upgrade in your browser — Pro/Business quotas unlock automatically when you return.";

    this.ui.showBanner("stripe-external", title, sub, [
      {
        label: "Refresh Plan Now",
        onClick: () => void this.refreshEntitlements({ fromExternalCheckout: true, manual: true }),
      },
      {
        label: "Dismiss",
        onClick: () => {
          this.awaitingExternalCheckout = false;
          this.ui.dismissBanner("stripe-external");
        },
      },
    ]);
  }

  public async handleBillingRefreshDeepLink(): Promise<void> {
    await desktopRpc.focusMainWindow();
    this.awaitingExternalCheckout = false;
    this.ui.dismissBanner("stripe-external");
    await this.refreshEntitlements({ fromExternalCheckout: true, manual: true });
  }

  public async refreshEntitlements(
    opts: { fromExternalCheckout?: boolean; manual?: boolean } = {},
  ): Promise<void> {
    const summary = await fetchBillingEntitlements();
    if (!summary) {
      if (opts.manual) {
        this.ui.showToast("Could not refresh billing", "Please check your connection and try again.");
      }
      return;
    }

    const planChanged = this.lastKnownPlan !== null && this.lastKnownPlan !== summary.plan;
    this.lastKnownPlan = summary.plan;

    if (opts.fromExternalCheckout) {
      this.awaitingExternalCheckout = false;
      this.ui.dismissBanner("stripe-external");
      if (planChanged) {
        this.onPlanUpdated?.();
        this.ui.showToast(
          "Plan upgraded",
          `Active plan: ${summary.plan.toUpperCase()}. Refreshing workspace quotas…`,
        );
        window.setTimeout(() => window.location.reload(), 900);
      } else if (opts.manual) {
        this.onPlanUpdated?.();
        this.ui.showToast(
          "Plan status checked",
          `Current plan: ${summary.plan.toUpperCase()}.`,
        );
      }
      // If user closed the external checkout tab without completing payment, keep them
      // right on the payment/pricing screen instead of reloading back to /workspace.
      return;
    }

    if (planChanged) {
      this.ui.showToast("Plan updated", `Active plan is now ${summary.plan.toUpperCase()}.`);
    }
  }

  private async checkCrossPlatformStatus(): Promise<void> {
    const summary = await fetchBillingEntitlements();
    if (!summary) return;
    this.lastKnownPlan = summary.plan;

    if (summary.hasActiveGooglePlay || summary.billingProvider === "google_play") {
      this.showManagedSubscriptionBadge(summary.plan, "Google Play");
    } else if (summary.hasActiveAppleIap || summary.billingProvider === "apple_iap") {
      this.showManagedSubscriptionBadge(summary.plan, "Apple App Store");
    }
  }

  private showManagedSubscriptionBadge(plan: string, providerLabel: string): void {
    const path = window.location.pathname.toLowerCase();
    if (!path.includes("pricing") && !path.includes("account-management") && !path.includes("billing")) {
      return;
    }
    const planLabel = plan.charAt(0).toUpperCase() + plan.slice(1);
    this.ui.showBanner(
      "external-store-billing",
      `Active ${planLabel} Plan — Managed via ${providerLabel}`,
      `All ${planLabel} features and response quotas are unlocked on Desktop. Manage base-plan renewal in ${providerLabel}.`,
      [
        {
          label: "OK",
          onClick: () => this.ui.dismissBanner("external-store-billing"),
        },
      ],
    );
  }

  private applyMacAppStoreBillingGuard(): void {
    const inject = () => {
      if (document.getElementById(MAC_APP_STORE_STYLE_ID)) return;
      const style = document.createElement("style");
      style.id = MAC_APP_STORE_STYLE_ID;
      style.textContent = `
        a[href*="checkout.stripe.com"],
        [data-stripe-checkout-cta="true"] {
          display: none !important;
        }
      `;
      (document.head || document.documentElement).appendChild(style);
    };
    if (document.head) inject();
    else document.addEventListener("DOMContentLoaded", inject, { once: true });
  }
}
