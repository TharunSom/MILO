import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/utils";

export function Card({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-emerald-900/10 bg-white shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Badge({
  variant = "default",
  children,
  className,
}: {
  variant?: "default" | "success" | "warning" | "danger" | "muted";
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    default: "bg-emerald-50 text-emerald-800 border-emerald-200",
    success: "bg-emerald-100 text-emerald-900 border-emerald-300",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    danger: "bg-rose-50 text-rose-800 border-rose-200",
    muted: "bg-slate-100 text-slate-600 border-slate-200",
  }[variant];

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border",
        styles,
        className
      )}
    >
      {children}
    </span>
  );
}
