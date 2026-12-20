import { exportAll, importAll } from "./db";
import type { ExportBundle } from "./types";

/** Download a JSON backup of the whole library. */
export async function exportBackup(): Promise<string> {
  const bundle = await exportAll();
  const json = JSON.stringify(bundle, null, 2);
  const filename = `episodic-backup-${formatDate(bundle.exported_at)}.json`;
  const blob = new Blob([json], { type: "application/json" });
  const file = new File([blob], filename, { type: "application/json" });
  // iPhone home-screen apps can't download files; the share sheet can save to Files.
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (isStandaloneIOS() && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return "Backup ready";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "Cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return `Downloaded ${filename}`;
}

function isStandaloneIOS() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

export async function restoreBackup(json: string): Promise<void> {
  let bundle: ExportBundle;
  try {
    bundle = JSON.parse(json) as ExportBundle;
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  await importAll(bundle);
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
