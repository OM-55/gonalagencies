import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-token-md text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-brand-primary text-brand-primary-fg hover:opacity-92 active:opacity-85",
        accent:
          "bg-brand-accent text-brand-accent-fg hover:opacity-92 active:opacity-85",
        secondary:
          "bg-brand-secondary text-brand-secondary-fg hover:opacity-92 active:opacity-85",
        outline:
          "border border-line bg-surface text-ink-primary hover:bg-subtle",
        ghost: "text-ink-primary hover:bg-subtle",
        destructive:
          "bg-status-danger text-white hover:opacity-90",
      },
      size: {
        sm: "min-h-[38px] px-3 text-sm",
        default: "min-h-[44px] px-4 py-2.5 text-sm",
        lg: "min-h-[48px] px-6 py-3 text-base",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
