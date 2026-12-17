"use client";

import * as React from "react";
import * as T from "@radix-ui/react-toast";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; kind: ToastKind; title: string; description?: string; action?: { label: string; onClick: () => void } };

const Ctx = React.createContext<(t: Omit<ToastItem, "id">) => void>(() => {});
export const useToast = () => React.useContext(Ctx);

const icons = { success: CheckCircle2, error: AlertCircle, info: Info };
const tone = { success: "text-success", error: "text-danger", info: "text-info" };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const push = React.useCallback((t: Omit<ToastItem, "id">) => {
    setItems((cur) => [...cur.slice(-2), { ...t, id: Date.now() + Math.random() }]); // 3 au maximum
  }, []);
  return (
    <Ctx.Provider value={push}>
      <T.Provider swipeDirection="right" label="Notifications">
        {children}
        {items.map((t) => {
          const Icon = icons[t.kind];
          return (
            <T.Root
              key={t.id}
              type={t.kind === "error" ? "foreground" : "background"}
              duration={t.kind === "error" ? Infinity : 5000}
              onOpenChange={(o) => !o && setItems((cur) => cur.filter((x) => x.id !== t.id))}
              className="flex w-[360px] max-w-[calc(100vw-32px)] items-start gap-3 rounded-md border border-border bg-bg p-3 shadow-pop animate-[mm-fade-in_var(--mm-motion-base)]"
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", tone[t.kind])} aria-hidden />
              <div className="flex-1">
                <T.Title className="text-base font-semibold">{t.title}</T.Title>
                {t.description && <T.Description className="text-sm text-muted">{t.description}</T.Description>}
                {t.action && (
                  <T.Action altText={t.action.label} asChild>
                    <button onClick={t.action.onClick} className="mt-1 text-sm font-semibold text-accent hover:underline">
                      {t.action.label}
                    </button>
                  </T.Action>
                )}
              </div>
              <T.Close aria-label="Fermer" className="rounded-sm p-0.5 text-muted hover:bg-surface-sunken">
                <X className="size-4" />
              </T.Close>
            </T.Root>
          );
        })}
        <T.Viewport className="fixed bottom-4 right-4 z-[var(--mm-z-toast)] flex flex-col gap-2 outline-none max-md:bottom-auto max-md:top-4" />
      </T.Provider>
    </Ctx.Provider>
  );
}
