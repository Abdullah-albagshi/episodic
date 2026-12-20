"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScreenTitle } from "@/components/PageHeader";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { HistoryTab } from "@/components/you/HistoryTab";
import { SettingsTab } from "@/components/you/SettingsTab";
import { StatsTab } from "@/components/you/StatsTab";

type YouTab = "stats" | "history" | "settings";

export default function YouScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<YouTab>("stats");
  const [visited, setVisited] = useState<Set<YouTab>>(() => new Set(["stats"]));
  const [historyDays, setHistoryDays] = useState(30);
  const tabs = [
    { key: "stats" as const, label: t("you.tabStats") },
    { key: "history" as const, label: t("you.tabHistory") },
    { key: "settings" as const, label: t("you.tabSettings") },
  ];

  return (
    <div>
      <ScreenTitle title={t("you.title")} subtitle={t("you.subtitle")} />
      <SegmentedTabs
        tabs={tabs}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setVisited((v) => (v.has(next) ? v : new Set(v).add(next)));
        }} className="sticky top-0 z-20 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-md" />
      {/* Visited tabs stay mounted (hidden), so switching back is instant and keeps their place. */}
      <div hidden={tab !== "stats"}>
        <StatsTab />
      </div>
      <div hidden={tab !== "history"}>
        {visited.has("history") && <HistoryTab limitDays={historyDays} onMore={() => setHistoryDays((d) => d + 30)} />}
      </div>
      <div hidden={tab !== "settings"}>{visited.has("settings") && <SettingsTab />}</div>
    </div>
  );
}
