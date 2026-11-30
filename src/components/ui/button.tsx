import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-base font-medium tracking-[-0.005em] whitespace-nowrap select-none outline-none transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Pieno: riflesso sottile in alto e ombra minima
        default:
          "border-black/25 bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(59_55_56/0.25)] hover:bg-[#4a4546]",
        outline:
          "border-input bg-white text-foreground shadow-[0_1px_2px_rgb(59_55_56/0.07)] hover:border-fumo/60 hover:bg-crema aria-expanded:bg-crema",
        secondary:
          "border-salvia/70 bg-secondary text-secondary-foreground hover:bg-[#d8dbd2] aria-expanded:bg-[#d8dbd2]",
        ghost: "text-foreground hover:bg-black/[0.045] aria-expanded:bg-black/[0.045]",
        destructive:
          "border-black/15 bg-destructive text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(163_64_47/0.3)] hover:bg-[#b24836] focus-visible:ring-destructive/30",
        link: "text-primary underline-offset-4 hover:underline",
      },
      // Misure pensate per il banco: bersagli grandi, usabili in fretta col trackpad
      size: {
        default: "h-9 gap-1.5 px-3.5",
        xs: "h-7 gap-1 rounded-sm px-2 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1.5 px-3 text-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4",
        xl: "h-12 gap-2 px-6 text-md font-semibold [&_svg:not([class*='size-'])]:size-5",
        icon: "size-9",
        "icon-xs": "size-7 rounded-sm [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-10 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
