"use client";

import { create } from "zustand";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  /** Extra choices shown between Cancel and the main action. */
  extra?: { label: string; value: string }[];
  resolve: (value: string | null) => void;
}

const useConfirmStore = create<{ request: ConfirmRequest | null }>(() => ({ request: null }));

/**
 * In-app replacement for window.confirm (which blocks the page and looks out of place in an
 * installed app). Resolves "confirm", an extra choice's value, or null when cancelled.
 */
export function ask(req: Omit<ConfirmRequest, "resolve">): Promise<string | null> {
  return new Promise((resolve) => {
    useConfirmStore.setState({ request: { ...req, resolve } });
  });
}

export async function confirmAction(req: Omit<ConfirmRequest, "resolve" | "extra">): Promise<boolean> {
  return (await ask(req)) === "confirm";
}

export function ConfirmHost() {
  const request = useConfirmStore((s) => s.request);
  const close = (value: string | null) => {
    request?.resolve(value);
    useConfirmStore.setState({ request: null });
  };
  return (
    <Dialog open={request != null} onOpenChange={(open) => !open && close(null)}>
      {request && (
        <DialogContent showCloseButton={false} className="max-w-sm rounded-3xl border-foreground/5 bg-popover">
          <DialogHeader>
            <DialogTitle>{request.title}</DialogTitle>
            <DialogDescription>{request.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button
              variant={request.destructive ? "destructive" : "default"}
              className="h-11 rounded-xl"
              onClick={() => close("confirm")}
            >
              {request.confirmLabel}
            </Button>
            {request.extra?.map((x) => (
              <Button key={x.value} variant="secondary" className="h-11 rounded-xl" onClick={() => close(x.value)}>
                {x.label}
              </Button>
            ))}
            <Button variant="ghost" className="h-11 rounded-xl" onClick={() => close(null)}>
              {request.cancelLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
