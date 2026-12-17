import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold select-none " +
    "transition-colors duration-[var(--mm-motion-fast)] active:translate-y-px " +
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 " +
    "aria-busy:cursor-progress [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-on-accent hover:bg-accent-hover disabled:hover:bg-accent",
        secondary: "border border-border-strong bg-bg text-text hover:bg-surface disabled:hover:bg-bg",
        ghost: "text-text hover:bg-surface-sunken disabled:hover:bg-transparent",
        danger: "bg-danger text-on-danger hover:bg-danger-hover disabled:hover:bg-danger",
        link: "h-auto px-0 text-accent underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-2.5 text-sm",
        md: "h-9 px-3 text-base max-lg:h-11",
        lg: "h-11 px-4 text-md",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, disabled, children, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="animate-[mm-spin_1s_linear_infinite]" aria-hidden />
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

const iconSizes = { sm: "size-8", md: "size-9 max-lg:size-11", lg: "size-11" } as const;

export interface IconButtonProps extends Omit<ButtonProps, "children" | "size"> {
  label: string; // obligatoire : lu par les lecteurs d'écran
  icon: React.ReactNode;
  size?: keyof typeof iconSizes;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, icon, size = "md", variant = "ghost", className, ...props }, ref) => (
    <Button
      ref={ref}
      variant={variant}
      aria-label={label}
      title={label}
      className={cn("px-0", iconSizes[size], className)}
      {...props}
    >
      {icon}
    </Button>
  ),
);
IconButton.displayName = "IconButton";
