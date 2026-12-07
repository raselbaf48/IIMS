/**
 * File download routing for IIMS.
 *
 * Inside the IIMS Android app the WebView cannot save blob: downloads at
 * all, so files are handed to the native bridge
 * (`window.IIMSDownloader.saveBase64File`), which writes them to the
 * device's Downloads folder and posts a notification. Everywhere else
 * (browser, installed PWA, Windows app) a normal anchor download is used.
 * All exports must go through triggerFileDownload — a direct
 * anchor/blob download silently fails inside the Android app.
 */

export interface NativeDownloaderBridge {
  saveBase64File: (base64: string, filename: string, mimeType: string) => void;
  getVersionCode?: () => number;
  getVersionName?: () => string;
  getDistributionChannel?: () => string;
  downloadUpdate?: (apkUrl: string) => void;
}

export function getNativeBridge(): NativeDownloaderBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { IIMSDownloader?: NativeDownloaderBridge };
  return typeof w.IIMSDownloader?.saveBase64File === 'function'
    ? w.IIMSDownloader
    : null;
}

/** True inside the IIMS Android (Capacitor) app shell. */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (getNativeBridge()) return true;
  const w = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  try {
    return w.Capacitor?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

/** True inside the IIMS Windows (Wails/WebView2) desktop app. */
export function isWailsApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'wails' in window ||
    'go' in window ||
    !!(window as unknown as { chrome?: { webview?: unknown } }).chrome
      ?.webview
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error('Could not read the file'));
    reader.readAsDataURL(blob);
  });
}

function anchorDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const nativeDownloader = getNativeBridge();
  if (nativeDownloader) {
    void blobToBase64(blob)
      .then((base64) =>
        nativeDownloader.saveBase64File(
          base64,
          filename,
          blob.type || 'application/octet-stream',
        ),
      )
      .catch(() => anchorDownload(blob, filename));
    return;
  }
  anchorDownload(blob, filename);
}
