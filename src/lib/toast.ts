"use client";

import { toast as sonner } from "sonner";
import { haptic } from "./haptics";
import i18n from "./i18n";
import { errorMessage } from "./utils";

export const toast = {
  success: (message: string, description?: string) => {
    haptic("success");
    sonner.success(message, { description });
  },
  error: (title: string, err?: unknown) => {
    haptic("error");
    sonner.error(title, { description: err === undefined ? undefined : errorMessage(err) });
  },
  info: (message: string, description?: string) => {
    sonner(message, { description });
  },
  /** "Removed · Undo": the undo runs when tapped within 6 seconds. */
  undo: (message: string, onUndo: () => void, description?: string) => {
    haptic("light");
    sonner(message, {
      description,
      action: { label: i18n.t("toast.undo"), onClick: onUndo },
      duration: 6000,
    });
  },
};
