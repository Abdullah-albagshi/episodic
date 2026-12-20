"use client";

import { Check, Download, ExternalLink, PlusCircle, Save, Share, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { confirmAction } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AppLocale } from "@/lib/i18n";
import { useInstallPrompt } from "@/lib/pwa";
import { formatLongDate } from "@/lib/dates";
import { useClearAll, useExportBackup, useRestoreBackup } from "@/lib/queries";
import { hasBuiltInTmdbKey, useAppStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { AccountCard } from "./AccountCard";
import { Card } from "./Card";
import { ThemeCard } from "./ThemeCard";

export function SettingsTab() {
  const { t } = useTranslation();
  const apiKey = useAppStore((s) => s.apiKey);
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const fileInput = useRef<HTMLInputElement>(null);

  const exportBackup = useExportBackup();
  const restoreBackup = useRestoreBackup();
  const clearAll = useClearAll();
  const { mode: installMode, install } = useInstallPrompt();

  async function onRestoreFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    restoreBackup.mutate(text, {
      onSuccess: () => toast.success(t("you.backupRestored")),
      onError: (e) => toast.error(t("you.restoreFailed"), e),
    });
  }

  async function onClear() {
    const ok = await confirmAction({
      title: t("you.clearAll"),
      message: t("you.clearAllConfirm"),
      confirmLabel: t("you.delete"),
      cancelLabel: t("common.cancel"),
      destructive: true,
    });
    if (!ok) return;
    clearAll.mutate(undefined, {
      onSuccess: () => toast.success(t("you.dataCleared")),
      onError: (e) => toast.error(t("you.clearFailed"), e),
    });
  }

  return (
    <div className="grid gap-4 p-4 pt-2">
      <AccountCard />

      <Card title={t("you.language")}>
        <p className="mb-3 text-sm leading-5 text-muted-foreground">{t("you.languageHint")}</p>
        <div className="flex gap-2">
          {(["en", "ar"] as AppLocale[]).map((code) => {
            const active = locale === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => !active && void setLocale(code)}
                className={cn(
                  "h-11 flex-1 rounded-xl font-semibold transition-colors active:scale-[0.98]",
                  active ? "bg-primary text-primary-foreground" : "bg-secondary",
                )}
              >
                {code === "en" ? t("you.english") : t("you.arabic")}
              </button>
            );
          })}
        </div>
      </Card>

      <ThemeCard />

      {installMode !== "unavailable" && (
        <Card title={t("you.installTitle")}>
          {installMode === "installed" ? (
            <p className="text-sm leading-5 text-muted-foreground">{t("you.installDone")}</p>
          ) : (
            <>
              <p className="mb-3 text-sm leading-5 text-muted-foreground">{t("you.installHint")}</p>
              {installMode === "prompt" ? (
                <Button className="h-11 w-full rounded-xl" onClick={() => install().catch((e) => toast.error(t("you.installTitle"), e))}>
                  <PlusCircle /> {t("you.installButton")}
                </Button>
              ) : (
                <p className="flex items-center gap-2 text-sm leading-5">
                  <Share className="size-[18px] shrink-0 text-primary" />
                  {t("you.installIosHint")}
                </p>
              )}
            </>
          )}
        </Card>
      )}

      <TmdbKeyCard key={apiKey ?? ""} />

      <Card title={t("you.importTitle")}>
        <p className="mb-3 text-sm leading-5 text-muted-foreground">{t("you.importHint")}</p>
        <Button asChild variant="secondary" className="h-11 w-full rounded-xl">
          <Link href="/import">
            <Upload /> {t("you.importButton")}
          </Link>
        </Button>
      </Card>

      <Card title={t("you.backupTitle")}>
        <p className="mb-3 text-sm leading-5 text-muted-foreground">{t("you.backupHint")}</p>
        <div className="grid gap-2">
          <Button
            variant="secondary"
            className="h-11 rounded-xl"
            disabled={exportBackup.isPending}
            onClick={() =>
              exportBackup.mutate(undefined, {
                onSuccess: (msg) => toast.success(msg),
                onError: (e) => toast.error(t("you.exportFailed"), e),
              })
            }
          >
            <Download /> {exportBackup.isPending ? t("you.exporting") : t("you.exportBackup")}
          </Button>
          <Button variant="secondary" className="h-11 rounded-xl" disabled={restoreBackup.isPending} onClick={() => fileInput.current?.click()}>
            <Upload /> {restoreBackup.isPending ? t("you.restoring") : t("you.restoreBackup")}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              void onRestoreFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </Card>

      <Card title={t("you.dangerTitle")}>
        <Button variant="destructive" className="h-11 w-full rounded-xl" onClick={onClear} disabled={clearAll.isPending}>
          <Trash2 /> {t("you.clearAll")}
        </Button>
      </Card>

      <AppVersion />
    </div>
  );
}

/** "Episodic · Version 2.0.0 (a1b2c3d)" and the build day, so it's clear which deploy a phone runs. */
function AppVersion() {
  const { t } = useTranslation();
  const commit = process.env.NEXT_PUBLIC_APP_COMMIT;
  const builtAt = process.env.NEXT_PUBLIC_BUILT_AT;
  return (
    <p className="mb-2 text-center text-xs text-muted-foreground">
      Episodic · {t("update.version", { version: process.env.NEXT_PUBLIC_APP_VERSION })}
      {commit && <span dir="ltr"> ({commit})</span>}
      {builtAt && (
        <>
          <br />
          {t("update.built", { date: formatLongDate(Date.parse(builtAt)) })}
        </>
      )}
    </p>
  );
}

/** Remounted (via key) whenever the saved key changes, e.g. after a cloud sync. */
function TmdbKeyCard() {
  const { t } = useTranslation();
  const apiKey = useAppStore((s) => s.apiKey);
  const setApiKey = useAppStore((s) => s.setApiKey);
  const [key, setKey] = useState(apiKey ?? "");
  const [saved, setSaved] = useState(false);

  async function onSaveKey() {
    await setApiKey(key);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
      <Card title={t("you.tmdbTitle")}>
        <p className="mb-3 text-sm leading-5 text-muted-foreground">{hasBuiltInTmdbKey ? t("you.tmdbHintBuiltIn") : t("you.tmdbHint")}</p>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void onSaveKey();
          }}
        >
          <Input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={hasBuiltInTmdbKey ? t("you.tmdbPlaceholderOptional") : t("you.tmdbPlaceholder")}
            type="password"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            className="h-12 rounded-xl bg-secondary"
          />
          <Button type="submit" className="h-11 rounded-xl">
            {saved ? <Check /> : <Save />} {saved ? t("you.saved") : t("you.saveKey")}
          </Button>
        </form>
        {!hasBuiltInTmdbKey && (
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-primary">
            <ExternalLink className="size-3.5" /> {t("you.getKey")}
          </a>
        )}
      </Card>
  );
}
