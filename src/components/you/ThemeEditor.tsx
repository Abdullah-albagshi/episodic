"use client";

import { AlertTriangle, Check, Trash2, Wand2 } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Sheet } from "@/components/Sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import { COLOR_KEYS, contrastChecks, deriveThemeVars, fixContrast, normalizeHex, type ThemeColors } from "@/lib/theme-colors";
import { buildCustomTheme, builtInColors, THEMES, type CustomTheme, type ThemeId } from "@/lib/themes";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** What the editor opens with: an existing custom theme, or a copy of a built-in one. */
export type ThemeDraft = { custom: CustomTheme } | { from: ThemeId };

export function ThemeEditor({ draft, onClose }: { draft: ThemeDraft; onClose: () => void }) {
  const { t } = useTranslation();
  const saveCustomTheme = useAppStore((s) => s.saveCustomTheme);
  const deleteCustomTheme = useAppStore((s) => s.deleteCustomTheme);
  const existing = "custom" in draft ? draft.custom : null;

  const [base, setBase] = useState<ThemeId>(existing?.base ?? ("from" in draft ? draft.from : "midnight"));
  const [colors, setColors] = useState<ThemeColors>(() => existing?.colors ?? builtInColors(base));
  const [name, setName] = useState(
    existing?.name ?? t("you.customTheme.copyName", { name: t(`you.themes.${base}`) }),
  );
  // Text typed in the hex boxes, kept apart so a half-typed value doesn't jump around.
  const [hexText, setHexText] = useState<Partial<Record<keyof ThemeColors, string>>>({});

  const checks = useMemo(() => contrastChecks(colors), [colors]);
  const allOk = checks.every((c) => c.ok);
  const previewStyle = useMemo(
    () => Object.fromEntries(Object.entries(deriveThemeVars(colors)).map(([k, v]) => [`--${k}`, v])) as CSSProperties,
    [colors],
  );

  function setColor(key: keyof ThemeColors, value: string) {
    const hex = normalizeHex(value);
    setHexText((h) => ({ ...h, [key]: value }));
    if (hex) setColors((c) => ({ ...c, [key]: hex }));
  }

  function startFrom(id: ThemeId) {
    setBase(id);
    setColors(builtInColors(id));
    setHexText({});
  }

  function fix() {
    setColors(fixContrast(colors));
    setHexText({});
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const final = allOk ? colors : fixContrast(colors);
    saveCustomTheme(buildCustomTheme({ id: existing?.id, name, base, colors: final }));
    toast.success(allOk ? t("you.customTheme.saved") : t("you.customTheme.savedFixed"));
    onClose();
  }

  function remove() {
    if (!existing) return;
    const wasCurrent = useAppStore.getState().theme === existing.id;
    deleteCustomTheme(existing.id);
    toast.undo(t("you.customTheme.deleted", { name: existing.name }), () => {
      const showing = useAppStore.getState().theme;
      saveCustomTheme(existing);
      if (!wasCurrent) useAppStore.getState().setTheme(showing);
    });
    onClose();
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={existing ? t("you.customTheme.edit") : t("you.customTheme.new")}
    >
      <form onSubmit={save} className="grid gap-4">
        <label className="grid gap-1.5 text-sm font-medium">
          {t("you.customTheme.name")}
          <Input
            required
            maxLength={30}
            placeholder={t("you.customTheme.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl"
          />
        </label>

        <div className="grid gap-1.5">
          <span className="text-sm font-medium">{t("you.customTheme.startFrom")}</span>
          <div className="flex flex-wrap gap-1.5">
            {THEMES.map((th) => (
              <Button
                key={th.id}
                type="button"
                size="sm"
                variant={base === th.id ? "default" : "secondary"}
                onClick={() => startFrom(th.id)}
                className="rounded-full"
              >
                <span className="size-3 rounded-full border border-foreground/20" style={{ background: th.swatch[1] }} />
                {t(`you.themes.${th.id}`)}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("you.customTheme.startFromHint")}</p>
        </div>

        <div className="grid gap-2">
          {COLOR_KEYS.map((key) => (
            <div key={key} className="flex items-center gap-3">
              <input
                type="color"
                aria-label={t(`you.customTheme.colors.${key}`)}
                value={colors[key]}
                onChange={(e) => setColor(key, e.target.value)}
                className="size-10 shrink-0 cursor-pointer rounded-lg border bg-transparent p-0.5"
              />
              <label htmlFor={`theme-${key}`} className="min-w-0 flex-1 text-sm">
                <span className="block font-medium">{t(`you.customTheme.colors.${key}`)}</span>
                <span className="block text-xs text-muted-foreground">{t(`you.customTheme.hints.${key}`)}</span>
              </label>
              <Input
                id={`theme-${key}`}
                dir="ltr"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="#000000"
                className="h-10 w-28 shrink-0 rounded-lg font-mono"
                value={hexText[key] ?? colors[key]}
                onChange={(e) => setColor(key, e.target.value)}
                onBlur={() => setHexText((h) => ({ ...h, [key]: undefined }))}
              />
            </div>
          ))}
        </div>

        {/* Preview, painted with the theme's own variables. */}
        <div style={previewStyle} className="grid gap-2 rounded-2xl border bg-background p-3 text-foreground">
          <div className="grid gap-1 rounded-xl border bg-card p-3 text-card-foreground">
            <span className="flex items-center gap-2 font-semibold">
              {t("you.customTheme.previewTitle")}
              <span className="rounded-full bg-highlight px-1.5 text-[11px] leading-[18px] font-bold text-highlight-foreground">
                {t("you.customTheme.previewTag")}
              </span>
            </span>
            <span className="text-sm text-muted-foreground">{t("you.customTheme.previewFaded")}</span>
            <span className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <span className="block h-full w-2/3 rounded-full bg-primary" />
            </span>
            <div className="mt-2 flex items-center gap-3">
              <span className="rounded-xl bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">
                {t("common.save")}
              </span>
              <span className="text-sm font-medium text-tab-active">{t("you.customTheme.previewLink")}</span>
            </div>
          </div>
          <div className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
            {t("you.customTheme.previewMuted")}
          </div>
        </div>

        <div className="grid gap-1.5 text-sm">
          <span className="font-medium">{t("you.customTheme.readability")}</span>
          <ul className="grid gap-1">
            {checks.map((c) => (
              <li key={c.key} className={cn("flex items-center gap-2", c.ok ? "text-muted-foreground" : "text-destructive")}>
                {c.ok ? <Check className="size-4 text-success" /> : <AlertTriangle className="size-4" />}
                <span className="flex-1">{t(`you.customTheme.checks.${c.key}`)}</span>
                <span dir="ltr" className="tabular-nums">
                  {c.ratio.toFixed(1)} : 1
                </span>
              </li>
            ))}
          </ul>
          {!allOk && (
            <Button type="button" size="sm" variant="secondary" onClick={fix} className="justify-self-start">
              <Wand2 /> {t("you.customTheme.fix")}
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          {existing && (
            <Button type="button" variant="ghost" className="h-11 text-destructive" onClick={remove}>
              <Trash2 /> {t("common.delete")}
            </Button>
          )}
          <Button type="button" variant="secondary" className="h-11 flex-1 rounded-xl" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" className="h-11 flex-1 rounded-xl" disabled={!name.trim()}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
