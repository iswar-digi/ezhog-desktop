import { DESKTOP_ROUTES } from "../shared/env";
import { stripLocalePrefix } from "../shared/routing";
import { checkSessionIdentity, fetchBillingEntitlements } from "./api";

const PLAN_CARD_ID = "ezhog-desktop-plan-card";
const PLAN_STYLE_ID = "ezhog-desktop-plan-card-style";

const PLAN_CARD_CSS = `
  #${PLAN_CARD_ID} {
    margin-top: 12px;
    border-radius: 13px;
    border: 1px solid #f2dcd0;
    background: #fffdfb;
    padding: 12px 13px;
    font-family: inherit;
    box-shadow: 0 2px 8px rgba(37, 37, 56, 0.04);
  }
  #${PLAN_CARD_ID} .ezd-plan-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  #${PLAN_CARD_ID} .ezd-plan-label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #6b7280;
  }
  #${PLAN_CARD_ID} .ezd-plan-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    background: #fff1e6;
    color: #d95d0a;
    border: 1px solid #ffd4b8;
  }
  #${PLAN_CARD_ID} .ezd-plan-badge.paid {
    background: #ecfdf5;
    color: #047857;
    border-color: #a7f3d0;
  }
  #${PLAN_CARD_ID} .ezd-plan-desc {
    margin: 0 0 10px;
    font-size: 11.5px;
    line-height: 1.4;
    color: #4b5563;
  }
  #${PLAN_CARD_ID} .ezd-plan-btn {
    width: 100%;
    height: 32px;
    border: 0;
    border-radius: 9px;
    background: #ff7f23;
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease;
  }
  #${PLAN_CARD_ID} .ezd-plan-btn:hover {
    background: #e96a10;
  }
  #${PLAN_CARD_ID} .ezd-plan-btn.secondary {
    background: #fff1e6;
    color: #d95d0a;
  }
  #${PLAN_CARD_ID} .ezd-plan-btn.secondary:hover {
    background: #ffe4cf;
  }
`;

function formatPlanTitle(rawPlan?: string | null): string {
  const normalized = (rawPlan || "free").trim().toLowerCase();
  if (!normalized || normalized === "free") return "Free Plan";
  if (normalized === "basic") return "Basic Plan";
  if (normalized === "pro") return "Pro Plan";
  if (normalized === "business") return "Business Plan";
  if (normalized === "enterprise") return "Enterprise Plan";
  return `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)} Plan`;
}

function getPlanDescription(plan: string, provider?: string | null): string {
  const normalized = plan.toLowerCase();
  if (provider === "google_play") return "Active subscription via Google Play.";
  if (provider === "apple_iap") return "Active subscription via Apple App Store.";
  if (normalized === "enterprise") return "Highest tier unlocked with full quotas.";
  if (normalized === "free") return "Upgrade for higher response limits, AI credits, and custom domains.";
  return "Active workspace plan. Upgrade anytime for more responses and seats.";
}

export class DesktopPlanCardController {
  private onNavigate: (path: string) => void;
  private cachedPlan: string | null = null;
  private cachedProvider: string | null = null;
  private fetching = false;

  constructor(onNavigate: (path: string) => void) {
    this.onNavigate = onNavigate;
  }

  public sync(): void {
    const clean = stripLocalePrefix(window.location.pathname);
    if (clean !== "/workspace") {
      document.getElementById(PLAN_CARD_ID)?.remove();
      return;
    }

    this.ensureStyles();
    this.ensureMounted();
    if (this.cachedPlan === null && !this.fetching) {
      void this.loadPlan();
    }
  }

  public async refresh(): Promise<void> {
    this.cachedPlan = null;
    await this.loadPlan();
  }

  private ensureStyles(): void {
    if (document.getElementById(PLAN_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = PLAN_STYLE_ID;
    style.textContent = PLAN_CARD_CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  private async loadPlan(): Promise<void> {
    if (this.fetching) return;
    this.fetching = true;
    try {
      const [identity, ent] = await Promise.all([
        checkSessionIdentity(),
        fetchBillingEntitlements(),
      ]);
      this.cachedPlan = (ent?.plan || identity.plan || "free").toLowerCase();
      this.cachedProvider = ent?.billingProvider || identity.billingProvider || null;
      this.renderCardContents();
    } finally {
      this.fetching = false;
    }
  }

  private findUsageCardAnchor(): HTMLElement | null {
    const aside = document.querySelector("aside");
    if (!aside) return null;

    // Locate the "Increase monthly limit" or "View plans" CTA inside the sidebar usage box
    const linksOrButtons = Array.from(aside.querySelectorAll("a, button"));
    const target = linksOrButtons.find((el) => {
      if (el.closest(`#${PLAN_CARD_ID}`)) return false;
      const text = (el.textContent || "").toLowerCase();
      return text.includes("increase monthly limit") || text.includes("view plans");
    });

    const cardBox = target?.closest("div");
    if (cardBox && aside.contains(cardBox)) {
      return cardBox;
    }
    return null;
  }

  private ensureMounted(): void {
    if (document.getElementById(PLAN_CARD_ID)) return;
    const anchor = this.findUsageCardAnchor();
    if (!anchor || !anchor.parentElement) return;

    const card = document.createElement("div");
    card.id = PLAN_CARD_ID;
    anchor.insertAdjacentElement("afterend", card);
    this.renderCardContents();
  }

  private openUpgradeFlow(isTopTier: boolean): void {
    if (isTopTier) {
      this.onNavigate(DESKTOP_ROUTES.settings);
      return;
    }

    // Prefer opening the in-workspace PricingModal button ("View plans") so user never loses workspace context
    const headerButtons = Array.from(document.querySelectorAll("header button, #ezhog-desktop-common-header-host button"));
    const viewPlansBtn = headerButtons.find((btn) =>
      (btn.textContent || "").toLowerCase().includes("view plans"),
    ) as HTMLButtonElement | undefined;

    if (viewPlansBtn) {
      viewPlansBtn.click();
      return;
    }

    this.onNavigate(DESKTOP_ROUTES.pricing);
  }

  private renderCardContents(): void {
    const card = document.getElementById(PLAN_CARD_ID);
    if (!card) return;

    const plan = (this.cachedPlan || "free").toLowerCase();
    const isPaid = plan !== "free";
    const isTopTier = plan === "enterprise";
    const planTitle = formatPlanTitle(plan);
    const descText = getPlanDescription(plan, this.cachedProvider);
    const ctaText = isTopTier ? "Manage Plan" : isPaid ? "Upgrade Plan" : "Upgrade Plan";

    card.innerHTML = "";

    const top = document.createElement("div");
    top.className = "ezd-plan-top";

    const label = document.createElement("span");
    label.className = "ezd-plan-label";
    label.textContent = "Current Plan";

    const badge = document.createElement("span");
    badge.className = isPaid ? "ezd-plan-badge paid" : "ezd-plan-badge";
    badge.textContent = planTitle;

    top.appendChild(label);
    top.appendChild(badge);
    card.appendChild(top);

    const desc = document.createElement("p");
    desc.className = "ezd-plan-desc";
    desc.textContent = descText;
    card.appendChild(desc);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = isTopTier ? "ezd-plan-btn secondary" : "ezd-plan-btn";
    btn.textContent = ctaText;
    btn.addEventListener("click", () => this.openUpgradeFlow(isTopTier));
    card.appendChild(btn);
  }
}
