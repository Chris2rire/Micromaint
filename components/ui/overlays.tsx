"use client";

import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import * as M from "@radix-ui/react-dropdown-menu";
import * as T from "@radix-ui/react-tooltip";
import * as Tb from "@radix-ui/react-tabs";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "./button";

/* ---------------- Dialog ---------------- */

const dialogSizes = { sm: "max-w-[400px]", md: "max-w-[560px]", lg: "max-w-[720px]" } as const;

export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  size = "md",
  footer,
  busy,
  children,
}: {
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  trigger?: React.ReactNode;
  title: string;
  description?: string;
  size?: keyof typeof dialogSizes;
  footer?: React.ReactNode;
  busy?: boolean; // envoi en cours : fermeture bloquée
  children?: React.ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={(o) => !busy && onOpenChange?.(o)}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[var(--mm-z-modal)] bg-overlay/50 animate-[mm-fade-in_var(--mm-motion-base)]" />
        <D.Content
          onEscapeKeyDown={(e) => busy && e.preventDefault()}
          onPointerDownOutside={(e) => busy && e.preventDefault()}
          className={cn(
            "fixed left-1/2 top-1/2 z-[var(--mm-z-modal)] flex max-h-[90vh] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col",
            "rounded-lg bg-bg shadow-modal animate-[mm-pop-in_var(--mm-motion-base)_var(--mm-motion-ease)]",
            dialogSizes[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div>
              <D.Title className="text-lg font-semibold">{title}</D.Title>
              {description && <D.Description className="mt-1 text-base text-muted">{description}</D.Description>}
            </div>
            <D.Close asChild>
              <IconButton label="Fermer" icon={<X />} size="sm" disabled={busy} />
            </D.Close>
          </div>
          {children && <div className="overflow-y-auto px-5 py-4">{children}</div>}
          {footer && <div className="flex justify-end gap-2 border-t border-border bg-surface px-5 py-3 rounded-b-lg">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
export const DialogClose = D.Close;

/* ---------------- DropdownMenu ---------------- */

export function Menu({ trigger, children, align = "end" }: { trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end" }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content
          align={align}
          sideOffset={4}
          className="z-[var(--mm-z-dropdown)] min-w-48 rounded-md border border-border bg-bg p-1 shadow-pop animate-[mm-fade-in_var(--mm-motion-fast)]"
        >
          {children}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

export function MenuItem({
  icon,
  danger,
  disabled,
  onSelect,
  children,
}: {
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  children: React.ReactNode;
}) {
  return (
    <M.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-2 text-base outline-none max-lg:h-11 [&_svg]:size-4",
        "data-[highlighted]:bg-surface-sunken data-[disabled]:cursor-not-allowed data-[disabled]:text-disabled",
        danger ? "text-danger data-[highlighted]:bg-danger-soft" : "text-text",
      )}
    >
      {icon}
      {children}
    </M.Item>
  );
}
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-border" />;

/* ---------------- Tooltip ---------------- */

export const TooltipProvider = ({ children }: { children: React.ReactNode }) => (
  <T.Provider delayDuration={400}>{children}</T.Provider>
);

export function Tooltip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          sideOffset={6}
          className="z-[var(--mm-z-tooltip)] max-w-64 rounded-sm bg-sidebar px-2 py-1 text-sm text-sidebar-text shadow-pop animate-[mm-fade-in_var(--mm-motion-fast)]"
        >
          {content}
          <T.Arrow className="fill-sidebar" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

/* ---------------- Tabs ---------------- */

export function Tabs({
  tabs,
  defaultValue,
  value,
  onValueChange,
}: {
  tabs: { value: string; label: string; count?: number; disabled?: boolean; content: React.ReactNode }[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (v: string) => void;
}) {
  return (
    <Tb.Root defaultValue={defaultValue ?? tabs[0]?.value} value={value} onValueChange={onValueChange}>
      <Tb.List className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Sections">
        {tabs.map((t) => (
          <Tb.Trigger
            key={t.value}
            value={t.value}
            disabled={t.disabled}
            className={cn(
              "relative -mb-px flex h-10 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-base font-medium text-muted max-lg:h-11",
              "hover:text-text data-[state=active]:border-accent data-[state=active]:text-accent",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className="rounded-pill bg-surface-sunken px-1.5 text-xs font-medium text-muted tabular">{t.count}</span>
            )}
          </Tb.Trigger>
        ))}
      </Tb.List>
      {tabs.map((t) => (
        <Tb.Content key={t.value} value={t.value} className="pt-4 focus-visible:outline-offset-4">
          {t.content}
        </Tb.Content>
      ))}
    </Tb.Root>
  );
}
