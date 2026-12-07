import React from "react";
import { cn } from "@/lib/utils";

interface SpecialBadgeProps {
  label: string;
  className?: string;
}

// Special-screening mark (e.g. "Repremiera RESET"). An outlined tag so it
// reads as a mark of the screening, not as another line of venue metadata.
const SpecialBadge: React.FC<SpecialBadgeProps> = ({ label, className }) => (
  <span
    className={cn(
      "inline-flex w-fit items-center border border-white/40 px-2 py-1 text-[10px] uppercase leading-none tracking-[0.2em] text-white",
      className
    )}
  >
    {label}
  </span>
);

export default SpecialBadge;
