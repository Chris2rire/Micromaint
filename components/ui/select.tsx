"use client";

import * as React from "react";
import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { controlBase, useField } from "./field";

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  placeholder?: string;
  options: { value: string; label: string; disabled?: boolean }[];
  disabled?: boolean;
  className?: string;
}

/** Liste courte (< 15 options). Au-delà, utiliser un Combobox avec recherche. */
export function Select({ options, placeholder = "Choisir…", className, ...props }: SelectProps) {
  const f = useField();
  return (
    <S.Root {...props}>
      <S.Trigger
        id={f?.id}
        aria-describedby={f?.describedBy}
        aria-invalid={f?.invalid || undefined}
        className={cn(
          controlBase,
          "flex h-9 items-center justify-between gap-2 text-left max-lg:h-11 data-[placeholder]:text-disabled",
          className,
        )}
      >
        <S.Value placeholder={placeholder} />
        <S.Icon>
          <ChevronDown className="size-4 text-muted" aria-hidden />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          position="popper"
          sideOffset={4}
          className="z-[var(--mm-z-dropdown)] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-border bg-bg shadow-pop animate-[mm-fade-in_var(--mm-motion-fast)]"
        >
          <S.Viewport className="p-1">
            {options.length === 0 && <div className="px-2 py-1.5 text-sm text-muted">Aucune option</div>}
            {options.map((o) => (
              <S.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className="relative flex h-9 cursor-pointer select-none items-center rounded-sm pl-8 pr-2 text-base outline-none data-[disabled]:cursor-not-allowed data-[disabled]:text-disabled data-[highlighted]:bg-accent-soft data-[highlighted]:text-text max-lg:h-11"
              >
                <S.ItemIndicator className="absolute left-2 inline-flex">
                  <Check className="size-4 text-accent" aria-hidden />
                </S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
