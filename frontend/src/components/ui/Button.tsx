import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F97316]/25 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-[#F97316] text-white shadow-[0_1px_2px_rgba(249,115,22,0.25)] hover:bg-[#EA6A0C]",
        secondary: "bg-[#0C0600] text-white hover:bg-[#1C1008]",
        outline:
          "border border-[rgba(12,6,0,0.22)] bg-white text-ink hover:border-[#EB7215]/70 hover:bg-tint",
        ghost: "text-ink/80 hover:bg-tint hover:text-ink",
        danger: "bg-error text-white hover:bg-error/90",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4 text-[13px]",
        lg: "h-[41px] px-6 text-sm",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <motion.button
      ref={ref}
      whileHover={props.disabled ? undefined : { y: -1 }}
      whileTap={props.disabled ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...(props as HTMLMotionProps<"button">)}
    />
  ),
);
Button.displayName = "Button";
