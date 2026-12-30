"use client"
import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

/** Turns one thing on or off at once. Use Checkbox when the choice waits for a Save button. */
function Switch({ className, label, ...props }: SwitchPrimitive.Root.Props & { label: string }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      aria-label={label}
      className={cn("inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border border-input bg-card p-1 transition-colors duration-(--duration-fast) data-checked:justify-end data-checked:border-primary data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50", className)}
      {...props}
    >
      <SwitchPrimitive.Thumb className="size-4 rounded-full bg-input data-checked:bg-primary-foreground" />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
