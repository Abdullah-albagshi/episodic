"use client";

import type { TFunction } from "i18next";
import { AlertCircle, CloudCheck, LogOut, RefreshCw, UserCircle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SignInForm } from "@/components/account/SignInForm";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth";
import { cloudEnabled } from "@/lib/supabase";
import { syncNow, useSyncStore } from "@/lib/sync";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Card } from "./Card";

function timeAgo(ts: number, t: TFunction) {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return t("account.justNow");
  if (mins < 60) return t("account.minutesAgo", { count: mins });
  return t("account.hoursAgo", { count: Math.floor(mins / 60) });
}

/** Account + cloud sync card for the Settings tab. */
export function AccountCard() {
  const { t } = useTranslation();
  const session = useSyncStore((s) => s.session);
  const status = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncError = useSyncStore((s) => s.error);
  const pending = useSyncStore((s) => s.pending);
  const [busy, setBusy] = useState(false);

  return (
    <Card title={t("account.title")}>
      {!cloudEnabled ? (
        <p className="text-sm leading-5 text-muted-foreground">{t("account.notConfigured")}</p>
      ) : session ? (
        <>
          <p className="mb-1 flex items-center gap-2">
            <UserCircle className="size-5" />
            <span className="flex-1 truncate">{session.user.email}</span>
          </p>
          <p className={cn("mb-3 flex items-center gap-2 text-sm", status === "error" ? "text-highlight" : "text-muted-foreground")}>
            {status === "error" ? (
              <AlertCircle className="size-4" />
            ) : status === "syncing" ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <CloudCheck className="size-4" />
            )}
            <span className="flex-1">
              {status === "syncing"
                ? t("account.syncing")
                : status === "error"
                  ? (syncError ?? t("account.syncFailed"))
                  : lastSyncedAt
                    ? t("account.syncedAgo", { when: timeAgo(lastSyncedAt, t) })
                    : t("account.notSyncedYet")}
              {pending > 0 && status !== "syncing" ? ` · ${t("account.pending", { count: pending })}` : ""}
            </span>
          </p>
          <div className="grid gap-2">
            <Button variant="secondary" className="h-11 rounded-xl" onClick={() => syncNow()} disabled={status === "syncing"}>
              <RefreshCw /> {t("account.syncNow")}
            </Button>
            <Button
              variant="secondary"
              className="h-11 rounded-xl"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await signOut();
                } catch (e) {
                  toast.error(t("account.signOutFailed"), e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LogOut /> {t("account.signOut")}
            </Button>
          </div>
          <p className="mt-3 text-xs leading-4 text-muted-foreground">{t("account.signedOutNote")}</p>
        </>
      ) : (
        <>
          <p className="mb-3 text-sm leading-5 text-muted-foreground">{t("account.hint")}</p>
          <SignInForm />
        </>
      )}
    </Card>
  );
}
