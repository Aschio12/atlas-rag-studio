import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

export const buttonStyles = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium " +
    "transition-colors select-none disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-ink shadow-card hover:bg-primary-hover",
        accent: "bg-accent font-semibold text-accent-ink shadow-card hover:bg-accent-hover",
        secondary: "bg-surface-3 text-text hover:bg-border",
        outline: "border border-border-strong bg-surface text-text hover:bg-surface-2",
        ghost: "text-muted hover:bg-surface-3 hover:text-text",
        danger: "bg-danger-soft text-danger hover:brightness-95",
        shell: "bg-shell-raised text-shell-text hover:bg-shell-active",
      },
      size: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonStyles> & {
    /** Render the child element (a link, say) with the button's look. */
    asChild?: boolean;
    /** Shows a spinner, disables the button and tells assistive technology it is busy. */
    loading?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild, loading, disabled, children, type, ...props },
  ref,
) {
  const classes = cn(buttonStyles({ variant, size }), className);
  if (asChild) {
    return (
      <Slot ref={ref} className={classes} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner className="size-4" label="" /> : null}
      {children}
    </button>
  );
});
