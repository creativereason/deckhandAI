import * as React from "react"
import { cn } from "@/lib/utils"
import { controlClass } from "@/components/ui/field"

// A file input's button and file name sit at the top of the box unless they are as tall as it.
const FILE_CLASS = "py-0 leading-10 file:mr-3 file:h-full file:border-0 file:bg-transparent file:font-medium";

function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(controlClass, "h-10", type === "file" && FILE_CLASS, className)} {...props} />
}

export { Input }
