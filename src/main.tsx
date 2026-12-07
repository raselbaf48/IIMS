import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {getNativeBridge} from './utils/download';

// ---------------------------------------------------------------------------
// Update overlays (full-screen, Update-Now only — same system as OfficeMate).
// Self-contained DOM so they work even before/without React rendering.
// ---------------------------------------------------------------------------

function showUpdateOverlay(opts: {
  id: string;
  title: string;
  sub: string;
  buttonLabel: string;
  onUpdate: () => void;
  dismissAfterMs?: number;
}) {
  if (document.getElementById(opts.id)) return;
  const overlay = document.createElement('div');
  overlay.id = opts.id;
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:99999',
    'background:#070b14',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:24px',
    "font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",
    'color:#E2E8F0',
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'width:min(92vw, 400px)',
    'background:#0B1322',
    'border:1px solid rgba(16,185,129,0.45)',
    'border-radius:18px',
    'box-shadow:0 24px 60px rgba(0,0,0,0.7)',
    'padding:28px 24px',
    'text-align:center',
  ].join(';');

  const title = document.createElement('div');
  title.textContent = opts.title;
  title.style.cssText = 'font-weight:700;font-size:22px;color:#FFFFFF';
  const sub = document.createElement('div');
  sub.textContent = opts.sub;
  sub.style.cssText = 'font-size:14px;color:#94A3B8;margin-top:8px;line-height:1.45';
  card.appendChild(title);
  card.appendChild(sub);

  const updateBtn = document.createElement('button');
  updateBtn.textContent = 'Update Now';
  updateBtn.style.cssText = [
    'background:#10B981',
    'color:#04150D',
    'border:none',
    'border-radius:12px',
    'padding:13px 18px',
    'font-weight:700',
    'font-size:16px',
    'cursor:pointer',
    'width:100%',
    'margin-top:20px',
  ].join(';');
  updateBtn.addEventListener('click', () => {
    updateBtn.textContent = opts.buttonLabel;
    updateBtn.disabled = true;
    try {
      opts.onUpdate();
    } catch {
      // The native side / reload handles the outcome either way.
    }
    if (opts.dismissAfterMs) {
      window.setTimeout(() => overlay.remove(), opts.dismissAfterMs);
    }
  });
  card.appendChild(updateBtn);

  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

// ---------------------------------------------------------------------------
// Native app (APK) update check: inside the Android app, compare the
// installed version with the latest published on the website
// (/app-version.json). "Update Now" hands the APK address to the native
// bridge, which downloads it with the system DownloadManager (progress in
// the notification bar) and opens the installer when done. The Play Store
// build reports channel "play" and is skipped — Play updates it itself.
// ---------------------------------------------------------------------------

function checkNativeAppUpdate() {
  const bridge = getNativeBridge();
  if (
    !bridge ||
    typeof bridge.getVersionCode !== 'function' ||
    typeof bridge.downloadUpdate !== 'function'
  ) {
    return;
  }
  try {
    if (bridge.getDistributionChannel?.() === 'play') return;
  } catch {
    // Older shells have no channel method — they are direct installs.
  }
  let installed = 0;
  try {
    installed = bridge.getVersionCode() || 0;
  } catch {
    return;
  }
  if (!installed) return;
  void fetch(`/app-version.json?t=${Date.now()}`, {cache: 'no-store'})
    .then((r) => (r.ok ? r.json() : null))
    .then(
      (
        info: {
          versionCode?: number;
          versionName?: string;
          apkUrl?: string;
        } | null,
      ) => {
        if (
          info &&
          typeof info.versionCode === 'number' &&
          info.versionCode > installed &&
          typeof info.apkUrl === 'string'
        ) {
          const apkUrl = info.apkUrl;
          showUpdateOverlay({
            id: 'iims-app-version-overlay',
            title: 'New app version available',
            sub: `IIMS ${info.versionName ?? ''} is ready. Update now — the download will show in your notification bar, then the installer will open.`,
            buttonLabel: 'Downloading…',
            dismissAfterMs: 1500,
            onUpdate: () => bridge.downloadUpdate?.(apkUrl),
          });
        }
      },
    )
    .catch(() => {});
}

checkNativeAppUpdate();

createRoot(document.getElementById('root')!).render(<App />);

// ---------------------------------------------------------------------------
// PWA service worker (generated at build time). When a new deployment's SW
// installs and waits behind the current one, show the full-screen update
// prompt; "Update Now" tells it to skip waiting and reloads onto the new
// build. A first install (no existing controller) never prompts.
// ---------------------------------------------------------------------------

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  const promptForWaitingWorker = (registration: ServiceWorkerRegistration) => {
    const waiting = registration.waiting;
    if (!waiting || !navigator.serviceWorker.controller) return;
    showUpdateOverlay({
      id: 'iims-update-banner',
      title: 'New version available',
      sub: 'IIMS has been updated. Update now to use the latest version.',
      buttonLabel: 'Updating…',
      onUpdate: () => waiting.postMessage({type: 'SKIP_WAITING'}),
    });
  };

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        // Check for a new deployment right away, so the prompt appears as
        // soon as the app opens.
        void registration.update().catch(() => {});
        promptForWaitingWorker(registration);
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              promptForWaitingWorker(registration);
            }
          });
        });
        // Re-check when the app comes back to the foreground, and keep a
        // periodic check for long-open sessions.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => {});
          }
        });
        window.setInterval(() => {
          void registration.update().catch(() => {});
        }, 60 * 1000);
      })
      .catch(() => {});
  });
}
