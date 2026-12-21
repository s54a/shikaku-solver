import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex w-full rounded-lg border-2 border-border bg-card px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground transition-colors duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
