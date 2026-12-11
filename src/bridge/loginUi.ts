import { renderEzHogMarkSvg } from "../shared/brand";
import { stripLocalePrefix } from "../shared/routing";
import { type DesktopOAuthController, formatProviderLabel } from "./oauth";

const LOGIN_HOST_ID = "ezhog-desktop-login-ui-host";
const LOGIN_HIDE_STYLE_ID = "ezhog-desktop-login-hide-web";

interface ShowcaseSlide {
  title: string;
  copy: string;
  accent: string;
}

const SLIDES: ShowcaseSlide[] = [
  {
    title: "Templates",
    copy: "Popular templates to jumpstart your creative projects.",
    accent: "TEMPLATES",
  },
  {
    title: "AI Form & Quiz Builder",
    copy: "Generate forms, quizzes, and surveys in seconds with AI.",
    accent: "AI BUILDER",
  },
  {
    title: "Real-Time Responses",
    copy: "Get instant desktop alerts whenever someone submits your form.",
    accent: "LIVE ALERTS",
  },
  {
    title: "Synced Everywhere",
    copy: "Your web, mobile APK, and desktop workspaces stay 100% synced.",
    accent: "CLOUD SYNC",
  },
];

const LOGIN_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  }
  * { box-sizing: border-box; }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 2147482900;
    background: linear-gradient(155deg, #fffaf6 0%, #fcf6f1 55%, #f8ece3 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    overflow-y: auto;
  }
  .card {
    width: 100%;
    max-width: 430px;
    background: #ffffff;
    border: 1px solid #f0dfd1;
    border-radius: 26px;
    padding: 28px 28px 24px;
    box-shadow: 0 20px 55px rgba(37, 37, 56, 0.1);
    text-align: center;
    color: #1f2233;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 700;
    color: #ff7f23;
    background: #fff4eb;
    padding: 5px 12px;
    border-radius: 999px;
    margin-bottom: 12px;
  }
  .illustration {
    height: 112px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 4px auto 10px;
  }
  .slide-title {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    color: #1f2233;
  }
  .slide-copy {
    margin: 6px auto 12px;
    max-width: 300px;
    font-size: 13px;
    line-height: 1.45;
    color: #64697d;
  }
  .dots {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin-bottom: 20px;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    border: 0;
    padding: 0;
    background: #f5cbb0;
    cursor: pointer;
    transition: width 0.2s ease, background 0.2s ease;
  }
  .dot.active {
    width: 20px;
    background: #ff7f23;
  }
  .google-btn {
    width: 100%;
    height: 46px;
    border: 0;
    border-radius: 999px;
    background: #ff7f23;
    color: #ffffff;
    font-size: 14.5px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    cursor: pointer;
    box-shadow: 0 8px 20px rgba(255, 127, 35, 0.26);
    transition: background 0.15s ease, transform 0.12s ease;
  }
  .google-btn:hover { background: #e86b11; }
  .google-btn:active { transform: scale(0.99); }
  .google-badge {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    background: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sub-label {
    margin: 16px 0 10px;
    font-size: 12.5px;
    font-weight: 500;
    color: #5b6073;
  }
  .providers-row {
    display: flex;
    justify-content: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .provider-circle {
    width: 44px;
    height: 44px;
    border-radius: 999px;
    border: 1px solid #e5e7eb;
    background: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: border-color 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease;
  }
  .provider-circle:hover {
    border-color: #ff7f23;
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
  }
  .divider {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 16px 0;
    color: #94a3b8;
    font-size: 12px;
  }
  .divider::before,
  .divider::after {
    content: "";
    flex: 1;
    height: 1px;
    background: #e5e7eb;
  }
  .email-toggle-btn {
    width: 100%;
    height: 44px;
    border-radius: 999px;
    border: 1.5px solid #ff9950;
    background: #ffffff;
    color: #ff7f23;
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .email-toggle-btn:hover {
    background: #fff6ef;
  }
  .email-form {
    margin-top: 14px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .email-form.hidden {
    display: none;
  }
  .field label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: #374151;
    margin-bottom: 4px;
  }
  .field input {
    width: 100%;
    height: 40px;
    border-radius: 10px;
    border: 1px solid #d1d5db;
    padding: 0 12px;
    font-size: 13.5px;
    color: #111827;
    outline: none;
  }
  .field input:focus {
    border-color: #ff7f23;
    box-shadow: 0 0 0 3px rgba(255, 127, 35, 0.14);
  }
  .form-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: #4b5563;
  }
  .form-row label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }
  .link-btn {
    border: 0;
    background: transparent;
    padding: 0;
    color: #ff7f23;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .link-btn:hover { text-decoration: underline; }
  .error-box {
    background: #fef2f2;
    color: #b91c1c;
    border: 1px solid #fecaca;
    border-radius: 10px;
    padding: 8px 10px;
    font-size: 12px;
  }
  .error-box.hidden { display: none; }
  .submit-btn {
    width: 100%;
    height: 42px;
    border: 0;
    border-radius: 10px;
    background: #ff7f23;
    color: #ffffff;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .submit-btn:hover { background: #e86b11; }
  .submit-btn:disabled { opacity: 0.65; cursor: wait; }
  .foot-switch {
    margin: 16px 0 0;
    font-size: 13px;
    color: #4b5563;
  }
  .foot-switch button {
    border: 0;
    background: transparent;
    padding: 0;
    color: #ff7f23;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
  .foot-switch button:hover { text-decoration: underline; }
  .browser-wait {
    margin-top: 14px;
    padding: 14px;
    border-radius: 16px;
    border: 1px solid #ffd4b8;
    background: #fff7f1;
    text-align: left;
  }
  .browser-wait.hidden { display: none; }
  .browser-wait-title {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 700;
    color: #1f2233;
  }
  .browser-wait-steps {
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .browser-wait-step {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 12px;
    line-height: 1.4;
    color: #4b5563;
  }
  .browser-wait-step strong {
    color: #1f2233;
  }
  .browser-wait-num {
    flex: 0 0 18px;
    height: 18px;
    border-radius: 999px;
    background: #ff7f23;
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-top: 1px;
  }
  .browser-wait-btn {
    width: 100%;
    height: 38px;
    border: 0;
    border-radius: 999px;
    background: #1f2233;
    color: #ffffff;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, opacity 0.15s ease;
  }
  .browser-wait-btn:hover { background: #111827; }
  .browser-wait-btn:disabled {
    opacity: 0.72;
    cursor: progress;
  }
  .browser-wait-actions {
    margin-top: 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .browser-wait-link {
    border: 0;
    background: transparent;
    padding: 0;
    font-size: 11.5px;
    font-weight: 600;
    color: #6b7280;
    cursor: pointer;
  }
  .browser-wait-link:hover {
    color: #ff7f23;
    text-decoration: underline;
  }
`;

function setReactInputValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

export class DesktopLoginUiController {
  private oauth: DesktopOAuthController;
  private slideIndex = 0;
  private slideTimer: number | null = null;
  private emailExpanded = false;
  private errorObserver: MutationObserver | null = null;

  constructor(oauth: DesktopOAuthController) {
    this.oauth = oauth;
  }

  public sync(): void {
    const clean = stripLocalePrefix(window.location.pathname);
    if (clean === "/login") {
      this.mount();
    } else {
      this.unmount();
    }
  }

  private unmount(): void {
    if (this.slideTimer !== null) {
      window.clearInterval(this.slideTimer);
      this.slideTimer = null;
    }
    this.errorObserver?.disconnect();
    this.errorObserver = null;
    document.getElementById(LOGIN_HOST_ID)?.remove();
    document.getElementById(LOGIN_HIDE_STYLE_ID)?.remove();
  }

  private mount(): void {
    if (!document.getElementById(LOGIN_HIDE_STYLE_ID)) {
      const style = document.createElement("style");
      style.id = LOGIN_HIDE_STYLE_ID;
      style.textContent = `
        body > div:not(#${LOGIN_HOST_ID}):not(#ezhog-desktop-overlay-host):not(#ezhog-desktop-common-header-host) {
          opacity: 0 !important;
          pointer-events: none !important;
          height: 0 !important;
          overflow: hidden !important;
        }
      `;
      (document.head || document.documentElement).appendChild(style);
    }

    if (document.getElementById(LOGIN_HOST_ID)) {
      return;
    }

    const host = document.createElement("div");
    host.id = LOGIN_HOST_ID;
    (document.body || document.documentElement).appendChild(host);

    const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>${LOGIN_STYLES}</style>
      <div class="backdrop">
        <div class="card">
          <div class="brand-pill">
            ${renderEzHogMarkSvg(16, 12)}
            <span>EzHog Desktop</span>
          </div>

          <div class="illustration" aria-hidden="true">
            <svg width="160" height="106" viewBox="0 0 180 120" fill="none">
              <rect x="28" y="34" width="84" height="62" rx="10" fill="#B45309"/>
              <rect x="28" y="28" width="38" height="16" rx="6" fill="#C2410C"/>
              <rect x="34" y="42" width="78" height="54" rx="10" fill="#D97706"/>
              <text x="73" y="73" text-anchor="middle" fill="#FFF7ED" font-size="9" font-weight="700" font-family="sans-serif" id="ezd-slide-tag">TEMPLATES</text>
              <rect x="52" y="10" width="28" height="32" rx="4" fill="#FFFFFF" stroke="#FED7AA" stroke-width="1.5" transform="rotate(-8 52 10)"/>
              <rect x="86" y="12" width="28" height="32" rx="4" fill="#FFFFFF" stroke="#FED7AA" stroke-width="1.5" transform="rotate(8 86 12)"/>
              <circle cx="136" cy="48" r="14" fill="#FDBA74"/>
              <path d="M114 96C114 78 124 68 136 68C148 68 158 78 158 96H114Z" fill="#9A3412"/>
              <rect x="104" y="84" width="44" height="14" rx="4" fill="#CBD5E1"/>
            </svg>
          </div>

          <h1 class="slide-title" id="ezd-slide-title">Templates</h1>
          <p class="slide-copy" id="ezd-slide-copy">Popular templates to jumpstart your creative projects.</p>
          <div class="dots" id="ezd-dots"></div>

          <button type="button" class="google-btn" id="ezd-google-btn">
            <span class="google-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16">
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.7-2.4 3.5v2.9h3.8c2.2-2.1 3.6-5.1 3.6-8.5z"/>
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.8-2.9c-1.1.7-2.5 1.2-4.2 1.2-3.2 0-5.9-2.2-6.9-5.1H1.2v3c2 4 6.1 6.7 10.8 6.7z"/>
                <path fill="#FBBC05" d="M5.1 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3v-3H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l3.9-3z"/>
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l3.9 3c1-2.9 3.7-4.9 6.9-4.9z"/>
              </svg>
            </span>
            <span>Sign in with Google</span>
          </button>

          <p class="sub-label">Or sign in with a connected account</p>

          <div class="providers-row">
            <button type="button" class="provider-circle" data-provider="apple" title="Sign in with Apple" aria-label="Sign in with Apple">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#111827"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg>
            </button>
            <button type="button" class="provider-circle" data-provider="facebook" title="Sign in with Facebook" aria-label="Sign in with Facebook">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2"><path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.413c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>
            </button>
            <button type="button" class="provider-circle" data-provider="azure-ad" title="Sign in with Microsoft" aria-label="Sign in with Microsoft">
              <svg width="16" height="16" viewBox="0 0 21 21"><rect x="1" y="1" width="9" height="9" fill="#F25022"/><rect x="11" y="1" width="9" height="9" fill="#7FBA00"/><rect x="1" y="11" width="9" height="9" fill="#00A4EF"/><rect x="11" y="11" width="9" height="9" fill="#FFB900"/></svg>
            </button>
            <button type="button" class="provider-circle" data-provider="linkedin" title="Sign in with LinkedIn" aria-label="Sign in with LinkedIn">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="#0A66C2"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.119 20.452H3.555V9h3.564v11.452z"/></svg>
            </button>
            <button type="button" class="provider-circle" data-provider="yahoo" title="Sign in with Yahoo" aria-label="Sign in with Yahoo">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#6001D2"><text x="12" y="17" text-anchor="middle" font-size="14" font-weight="900" font-family="sans-serif">Y!</text></svg>
            </button>
          </div>

          <div class="divider"><span>or</span></div>

          <button type="button" class="email-toggle-btn" id="ezd-email-toggle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
            <span>Sign in using Email</span>
          </button>

          <form class="email-form hidden" id="ezd-email-form">
            <div class="field">
              <label for="ezd-email">Email</label>
              <input id="ezd-email" type="email" autocomplete="email" placeholder="you@company.com" required />
            </div>
            <div class="field">
              <label for="ezd-password">Password</label>
              <input id="ezd-password" type="password" autocomplete="current-password" placeholder="••••••••" required />
            </div>
            <div class="form-row">
              <label><input id="ezd-remember" type="checkbox" checked /> Keep me signed in</label>
              <button type="button" class="link-btn" id="ezd-forgot">Forgot password?</button>
            </div>
            <div class="error-box hidden" id="ezd-error" role="alert"></div>
            <button type="submit" class="submit-btn" id="ezd-submit">Continue to sign in</button>
          </form>

          <div class="browser-wait hidden" id="ezd-browser-wait">
            <p class="browser-wait-title" id="ezd-wait-title">Finish Sign-In in 2 Quick Steps</p>
            <ol class="browser-wait-steps">
              <li class="browser-wait-step">
                <span class="browser-wait-num">1</span>
                <span>Sign in with <strong id="ezd-wait-provider">your account</strong> in Chrome / your browser tab.</span>
              </li>
              <li class="browser-wait-step">
                <span class="browser-wait-num">2</span>
                <span>Allow <strong>&ldquo;Open EzHog?&rdquo;</strong> — or click below to open your workspace here.</span>
              </li>
            </ol>
            <button type="button" class="browser-wait-btn" id="ezd-complete-handoff">Complete Sign-In from Browser</button>
            <div class="browser-wait-actions">
              <button type="button" class="browser-wait-link" id="ezd-reopen-browser">Re-open browser tab</button>
              <button type="button" class="browser-wait-link" id="ezd-dismiss-wait">Hide</button>
            </div>
          </div>

          <p class="foot-switch">
            Don't have an account? <button type="button" id="ezd-signup">Sign up</button>
          </p>
        </div>
      </div>
    `;

    const titleEl = shadow.getElementById("ezd-slide-title") as HTMLElement;
    const copyEl = shadow.getElementById("ezd-slide-copy") as HTMLElement;
    const tagEl = shadow.getElementById("ezd-slide-tag") as unknown as SVGTextElement;
    const dotsWrap = shadow.getElementById("ezd-dots") as HTMLElement;

    const renderSlide = (idx: number) => {
      this.slideIndex = idx % SLIDES.length;
      const s = SLIDES[this.slideIndex];
      titleEl.textContent = s.title;
      copyEl.textContent = s.copy;
      if (tagEl) tagEl.textContent = s.accent;
      dotsWrap.innerHTML = "";
      SLIDES.forEach((_, i) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = i === this.slideIndex ? "dot active" : "dot";
        dot.setAttribute("aria-label", `Slide ${i + 1}`);
        dot.addEventListener("click", () => renderSlide(i));
        dotsWrap.appendChild(dot);
      });
    };
    renderSlide(0);
    this.slideTimer = window.setInterval(() => renderSlide(this.slideIndex + 1), 4500);

    // OAuth provider clicks -> system browser handoff + inline 2-step completion panel
    const browserWaitBox = shadow.getElementById("ezd-browser-wait");
    const browserWaitTitle = shadow.getElementById("ezd-wait-title");
    const browserWaitProvider = shadow.getElementById("ezd-wait-provider");
    const completeHandoffBtn = shadow.getElementById("ezd-complete-handoff") as HTMLButtonElement | null;
    let activeProvider = "google";

    const showBrowserWaitBox = (provider: string) => {
      activeProvider = provider;
      const label = formatProviderLabel(provider);
      if (browserWaitTitle) {
        browserWaitTitle.textContent = `Finish ${label} Sign-In in 2 Quick Steps`;
      }
      if (browserWaitProvider) {
        browserWaitProvider.textContent = label;
      }
      if (completeHandoffBtn) {
        completeHandoffBtn.disabled = false;
        completeHandoffBtn.textContent = "Complete Sign-In from Browser";
      }
      browserWaitBox?.classList.remove("hidden");
    };

    shadow.getElementById("ezd-google-btn")?.addEventListener("click", () => {
      showBrowserWaitBox("google");
      void this.oauth.startExternalBrowserSignIn("google");
    });
    shadow.querySelectorAll<HTMLButtonElement>("[data-provider]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.provider || "google";
        showBrowserWaitBox(p);
        void this.oauth.startExternalBrowserSignIn(p);
      });
    });
    completeHandoffBtn?.addEventListener("click", () => {
      completeHandoffBtn.disabled = true;
      completeHandoffBtn.textContent = "Checking browser session…";
      void this.oauth.completeBrowserSignInHandoff();
      window.setTimeout(() => {
        completeHandoffBtn.disabled = false;
        completeHandoffBtn.textContent = "Complete Sign-In from Browser";
      }, 2200);
    });
    shadow.getElementById("ezd-reopen-browser")?.addEventListener("click", () => {
      void this.oauth.startExternalBrowserSignIn(activeProvider);
    });
    shadow.getElementById("ezd-dismiss-wait")?.addEventListener("click", () => {
      browserWaitBox?.classList.add("hidden");
    });

    // Email toggle & submit wired to underlying live app.ezhog.com login form
    const emailForm = shadow.getElementById("ezd-email-form") as HTMLFormElement;
    const emailInput = shadow.getElementById("ezd-email") as HTMLInputElement;
    const passInput = shadow.getElementById("ezd-password") as HTMLInputElement;
    const rememberInput = shadow.getElementById("ezd-remember") as HTMLInputElement;
    const errorBox = shadow.getElementById("ezd-error") as HTMLElement;
    const submitBtn = shadow.getElementById("ezd-submit") as HTMLButtonElement;

    shadow.getElementById("ezd-email-toggle")?.addEventListener("click", () => {
      this.emailExpanded = !this.emailExpanded;
      emailForm.classList.toggle("hidden", !this.emailExpanded);
      if (this.emailExpanded) {
        window.setTimeout(() => emailInput.focus(), 20);
      }
    });

    shadow.getElementById("ezd-forgot")?.addEventListener("click", () => {
      window.location.assign(`${window.location.origin}/forgot-password`);
    });

    shadow.getElementById("ezd-signup")?.addEventListener("click", () => {
      window.location.assign(`${window.location.origin}/signup?next=%2Fworkspace`);
    });

    // Mirror any form error displayed by underlying Next.js login page or URL oauthError param
    const syncErrorFromUnderlying = () => {
      const underlyingErr = document.getElementById("login-form-error")?.textContent?.trim() || "";
      const urlOAuthErr = new URLSearchParams(window.location.search).get("oauthError")?.trim() || "";
      const msg = underlyingErr || (urlOAuthErr ? `Sign-in could not complete (${urlOAuthErr}). Please try again.` : "");
      if (msg) {
        errorBox.textContent = msg;
        errorBox.classList.remove("hidden");
        if (urlOAuthErr && !this.emailExpanded) {
          emailForm.classList.remove("hidden");
        }
        submitBtn.disabled = false;
        submitBtn.textContent = "Continue to sign in";
      }
    };
    syncErrorFromUnderlying();

    this.errorObserver = new MutationObserver(() => syncErrorFromUnderlying());
    this.errorObserver.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    emailForm.addEventListener("submit", (e) => {
      e.preventDefault();
      errorBox.classList.add("hidden");

      const realEmail = document.getElementById("login-email") as HTMLInputElement | null;
      const realPass = document.getElementById("login-password") as HTMLInputElement | null;
      const realRemember = document.getElementById("remember-login") as HTMLInputElement | null;
      const realForm = document.getElementById("auth-form") as HTMLFormElement | null;
      const realSubmit = realForm?.querySelector('button[type="submit"]') as HTMLButtonElement | null;

      if (!realEmail || !realPass || !realForm) {
        errorBox.textContent = "Login form is still loading. Please wait a second and try again.";
        errorBox.classList.remove("hidden");
        return;
      }

      setReactInputValue(realEmail, emailInput.value);
      setReactInputValue(realPass, passInput.value);
      if (realRemember && realRemember.checked !== rememberInput.checked) {
        realRemember.click();
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in…";

      window.setTimeout(() => {
        if (realSubmit) realSubmit.click();
        else realForm.requestSubmit();

        window.setTimeout(() => {
          syncErrorFromUnderlying();
          if (submitBtn.disabled) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Continue to sign in";
          }
        }, 3500);
      }, 30);
    });
  }
}
