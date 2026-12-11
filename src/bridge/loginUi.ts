import { renderEzHogMarkSvg } from "../shared/brand";
import { stripLocalePrefix } from "../shared/routing";
import { clearClientAuthMutationCookies, type DesktopOAuthController } from "./oauth";
import { desktopRpc } from "./tauri";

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
  .signin-btn {
    width: 100%;
    height: 48px;
    border: 0;
    border-radius: 999px;
    background: #ff7f23;
    color: #ffffff;
    font-size: 15px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    cursor: pointer;
    box-shadow: 0 8px 20px rgba(255, 127, 35, 0.26);
    transition: background 0.15s ease, transform 0.12s ease;
  }
  .signin-btn:hover { background: #e86b11; }
  .signin-btn:active { transform: scale(0.99); }
  .signin-note {
    margin: 12px 0 0;
    font-size: 12px;
    line-height: 1.45;
    color: #64697d;
  }
  .error-box {
    margin-top: 12px;
    background: #fef2f2;
    color: #b91c1c;
    border: 1px solid #fecaca;
    border-radius: 10px;
    padding: 8px 10px;
    font-size: 12px;
    text-align: left;
  }
  .error-box.hidden { display: none; }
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

export class DesktopLoginUiController {
  private oauth: DesktopOAuthController;
  private slideIndex = 0;
  private slideTimer: number | null = null;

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

          <button type="button" class="signin-btn" id="ezd-signin-btn">
            <span>Sign in</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12h14"/>
              <path d="m12 5 7 7-7 7"/>
            </svg>
          </button>

          <p class="signin-note">
            Sign in with Google, Email, or any connected account in your browser — you&rsquo;ll be redirected right back here.
          </p>

          <div class="error-box hidden" id="ezd-error" role="alert"></div>

          <div class="browser-wait hidden" id="ezd-browser-wait">
            <p class="browser-wait-title">Finish Sign-In in 2 Quick Steps</p>
            <ol class="browser-wait-steps">
              <li class="browser-wait-step">
                <span class="browser-wait-num">1</span>
                <span>Sign in on <strong>app.ezhog.com</strong> in the browser tab that just opened.</span>
              </li>
              <li class="browser-wait-step">
                <span class="browser-wait-num">2</span>
                <span>Allow <strong>&ldquo;Open EzHog?&rdquo;</strong> — or click below to return to your workspace.</span>
              </li>
            </ol>
            <button type="button" class="browser-wait-btn" id="ezd-complete-handoff">Complete Sign-In from Browser</button>
            <div class="browser-wait-actions">
              <button type="button" class="browser-wait-link" id="ezd-reopen-browser">Re-open browser tab</button>
              <button type="button" class="browser-wait-link" id="ezd-dismiss-wait">Hide</button>
            </div>
          </div>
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

    // Single Sign-In button -> opens live web login page in Chrome with auto-handoff back to desktop app
    const browserWaitBox = shadow.getElementById("ezd-browser-wait");
    const completeHandoffBtn = shadow.getElementById("ezd-complete-handoff") as HTMLButtonElement | null;
    const errorBox = shadow.getElementById("ezd-error") as HTMLElement;

    const showBrowserWaitBox = () => {
      if (completeHandoffBtn) {
        completeHandoffBtn.disabled = false;
        completeHandoffBtn.textContent = "Complete Sign-In from Browser";
      }
      browserWaitBox?.classList.remove("hidden");
    };

    shadow.getElementById("ezd-signin-btn")?.addEventListener("click", () => {
      errorBox.classList.add("hidden");
      clearClientAuthMutationCookies();
      void desktopRpc.clearStaleAuthCookies(window.location.origin);
      showBrowserWaitBox();
      void this.oauth.startExternalBrowserSignIn("web");
    });

    completeHandoffBtn?.addEventListener("click", () => {
      clearClientAuthMutationCookies();
      void desktopRpc.clearStaleAuthCookies(window.location.origin);
      completeHandoffBtn.disabled = true;
      completeHandoffBtn.textContent = "Checking browser session…";
      void this.oauth.completeBrowserSignInHandoff();
      window.setTimeout(() => {
        completeHandoffBtn.disabled = false;
        completeHandoffBtn.textContent = "Complete Sign-In from Browser";
      }, 2200);
    });

    shadow.getElementById("ezd-reopen-browser")?.addEventListener("click", () => {
      void this.oauth.startExternalBrowserSignIn("web");
    });

    shadow.getElementById("ezd-dismiss-wait")?.addEventListener("click", () => {
      browserWaitBox?.classList.add("hidden");
    });

    // Mirror any ?oauthError= query param or handoff error event returned from external browser handoff
    const showError = (msg: string) => {
      if (!msg) return;
      errorBox.textContent = msg;
      errorBox.classList.remove("hidden");
    };
    const urlOAuthErr = new URLSearchParams(window.location.search).get("oauthError")?.trim() || "";
    if (urlOAuthErr) {
      showError(`Sign-in could not complete (${urlOAuthErr}). Please try again.`);
    }
    window.addEventListener("ezhog:oauth-error", (ev) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail) showError(detail);
    });
  }
}
