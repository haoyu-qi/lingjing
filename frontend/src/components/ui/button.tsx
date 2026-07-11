import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "border border-cyan-400/30 bg-gradient-to-r from-slate-950 via-blue-950 to-indigo-950 text-white shadow-[0_10px_28px_rgba(15,60,150,0.22)] hover:border-cyan-300/60 hover:shadow-[0_12px_34px_rgba(6,182,212,0.24)]",
        destructive:
          "border border-rose-300/50 bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-[0_8px_20px_rgba(225,29,72,0.2)] hover:from-rose-500 hover:to-red-500",
        outline:
          "border border-blue-200 bg-white text-slate-700 shadow-sm hover:border-cyan-300 hover:bg-cyan-50/60 hover:text-blue-800",
        secondary:
          "border border-indigo-100 bg-indigo-50 text-indigo-800 shadow-sm hover:border-indigo-200 hover:bg-indigo-100",
        ghost: "text-slate-600 hover:bg-blue-50 hover:text-blue-800",
        link: "text-primary underline-offset-4 hover:underline",
        green: "bg-green-600 text-white hover:bg-green-600",
        blue: "border border-cyan-300/40 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_8px_22px_rgba(37,99,235,0.24)] hover:from-blue-500 hover:to-indigo-500",
        red: "bg-red-500 text-white hover:bg-red-600",
        gray: "border bg-gray-100 border-input shadow-sm hover:bg-gray-200 hover:text-accent-foreground",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
