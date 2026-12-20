"use client";

import { Check, Moon, Pencil, Plus, Sun } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/haptics";
import { useAppStore } from "@/lib/store";
import { AUTO_DARK, AUTO_LIGHT, isCustomId, THEMES, themeById, type ThemeId, type ThemePref } from "@/lib/themes";
import { cn } from "@/lib/utils";
import { Card } from "./Card";
import { ThemeEditor, type ThemeDraft } from "./ThemeEditor";

/** Theme picker: Auto, the built-in themes, themes made on this device, and "New theme". */
export function ThemeCard() {
  const { t } = useTranslation();
  const theme = useAppStore((s) => s.theme);
  const resolved = useAppStore((s) => s.resolved);
  const customThemes = useAppStore((s) => s.customThemes);
  const setTheme = useAppStore((s) => s.setTheme);
  const [draft, setDraft] = useState<ThemeDraft | null>(null);
  const current = isCustomId(theme) ? customThemes.find((c) => c.id === theme) : undefined;

  function pick(pref: ThemePref) {
    if (pref === theme) return;
    haptic("selection");
    setTheme(pref);
  }

  function editCurrent() {
    if (current) setDraft({ custom: current });
    else setDraft({ from: theme === "auto" ? resolved : (theme as ThemeId) });
  }

  return (
    <Card title={t("you.theme")}>
      <p className="mb-3 text-sm leading-5 text-muted-foreground">{t("you.themeHint")}</p>
      <div role="radiogroup" aria-label={t("you.theme")} className="grid grid-cols-3 gap-2">
        <Choice selected={theme === "auto"} onClick={() => pick("auto")} label={t("you.themes.auto")}>
          <span className="flex h-10 w-full overflow-hidden rounded-lg border border-foreground/10">
            <span className="flex flex-1 items-center justify-center" style={{ background: themeById(AUTO_LIGHT).swatch[0] }}>
              <Sun className="size-4" style={{ color: themeById(AUTO_LIGHT).swatch[1] }} />
            </span>
            <span className="flex flex-1 items-center justify-center" style={{ background: themeById(AUTO_DARK).swatch[0] }}>
              <Moon className="size-4" style={{ color: themeById(AUTO_DARK).swatch[1] }} />
            </span>
          </span>
        </Choice>
        {THEMES.map((th) => (
          <Choice key={th.id} selected={th.id === theme} onClick={() => pick(th.id)} label={t(`you.themes.${th.id}`)}>
            <Swatch colors={th.swatch} />
          </Choice>
        ))}
        {customThemes.map((ct) => (
          <Choice key={ct.id} selected={ct.id === theme} onClick={() => pick(ct.id as ThemePref)} label={ct.name}>
            <Swatch colors={[ct.colors.background, ct.colors.primary, ct.colors.highlight]} />
          </Choice>
        ))}
        <button
          type="button"
          onClick={() => setDraft({ from: resolved })}
          className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-foreground/20 p-2.5 text-sm text-muted-foreground transition-colors active:bg-secondary"
        >
          <span className="flex h-10 w-full items-center justify-center">
            <Plus className="size-5" />
          </span>
          {t("you.customTheme.new")}
        </button>
      </div>
      <Button type="button" variant="secondary" className="mt-3 h-11 w-full rounded-xl" onClick={editCurrent}>
        <Pencil />
        <span className="truncate">
          {current
            ? t("you.customTheme.editNamed", { name: current.name })
            : t("you.customTheme.customize", { name: t(`you.themes.${theme === "auto" ? resolved : theme}`) })}
        </span>
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">{t("you.customTheme.thisDevice")}</p>
      {draft && <ThemeEditor draft={draft} onClose={() => setDraft(null)} />}
    </Card>
  );
}

function Choice({ selected, onClick, label, children }: { selected: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "relative flex min-w-0 flex-col items-center gap-2 rounded-2xl border p-2.5 text-sm transition-colors active:scale-[0.98]",
        selected ? "border-primary ring-2 ring-primary/40" : "border-foreground/10 active:bg-secondary",
      )}
    >
      {children}
      <span dir="auto" className="w-full truncate text-center">
        {label}
      </span>
      {selected && (
        <Check className="absolute end-1.5 top-1.5 size-4 rounded-full bg-primary p-0.5 text-primary-foreground" />
      )}
    </button>
  );
}

function Swatch({ colors: [bg, main, highlight] }: { colors: readonly [string, string, string] | readonly string[] }) {
  return (
    <span className="flex h-10 w-full items-center justify-center gap-1 rounded-lg border border-foreground/10" style={{ background: bg }}>
      <span className="size-4 rounded-full" style={{ background: main }} />
      <span className="size-4 rounded-full" style={{ background: highlight }} />
    </span>
  );
}
