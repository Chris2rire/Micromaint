"use client";

import * as React from "react";
import * as C from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CheckboxProps extends React.ComponentPropsWithoutRef<typeof C.Root> {
  label?: React.ReactNode;
}

/** Case de 16 px dans une zone cliquable de 44 px sur tablette. */
export function Checkbox({ label, className, id, ...props }: CheckboxProps) {
  const auto = React.useId();
  const cid = id ?? auto;
  const box = (
    <C.Root
      id={cid}
      className={cn(
        "peer flex size-4 shrink-0 items-center justify-center rounded-xs border border-border-input bg-bg",
        "data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-on-accent",
        "data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent data-[state=indeterminate]:text-on-accent",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <C.Indicator>
        {props.checked === "indeterminate" ? <Minus className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
      </C.Indicator>
    </C.Root>
  );
  if (!label) return box;
  return (
    <div className="flex min-h-9 items-center gap-2 max-lg:min-h-11">
      {box}
      <label htmlFor={cid} className="cursor-pointer text-base peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
        {label}
      </label>
    </div>
  );
}
