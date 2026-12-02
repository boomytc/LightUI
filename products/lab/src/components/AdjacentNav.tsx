import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "./Link";

type AdjacentItem = {
  href: string;
  title: string;
  subtitle?: string;
};

export function AdjacentNav({
  ariaLabel,
  prevLabel,
  nextLabel,
  prev,
  next,
  subtitleClamp = "line-clamp-1",
  className = "mt-10",
}: {
  ariaLabel: string;
  prevLabel: string;
  nextLabel: string;
  prev: AdjacentItem | null;
  next: AdjacentItem | null;
  subtitleClamp?: "line-clamp-1" | "line-clamp-2";
  className?: string;
}) {
  if (!prev && !next) return null;

  return (
    <nav
      aria-label={ariaLabel}
      className={`${className} grid gap-6 border-t border-border pt-6 sm:grid-cols-2`}
    >
      {prev ? (
        <Link href={prev.href} className="group block text-left no-underline">
          <div className="flex items-center gap-1.5 text-[0.8125rem] text-fg-subtle">
            <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
            <span>{prevLabel}</span>
          </div>
          <p className="mt-1.5 text-[0.9375rem] font-semibold text-fg transition-colors duration-150 group-hover:text-accent">
            {prev.title}
          </p>
          {prev.subtitle ? (
            <p className={`mt-1 ${subtitleClamp} text-[0.8125rem] text-fg-muted`}>
              {prev.subtitle}
            </p>
          ) : null}
        </Link>
      ) : (
        <div />
      )}

      {next ? (
        <Link href={next.href} className="group block text-left no-underline sm:text-right">
          <div className="flex items-center gap-1.5 text-[0.8125rem] text-fg-subtle sm:justify-end">
            <span>{nextLabel}</span>
            <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
          <p className="mt-1.5 text-[0.9375rem] font-semibold text-fg transition-colors duration-150 group-hover:text-accent">
            {next.title}
          </p>
          {next.subtitle ? (
            <p className={`mt-1 ${subtitleClamp} text-[0.8125rem] text-fg-muted`}>
              {next.subtitle}
            </p>
          ) : null}
        </Link>
      ) : (
        <div />
      )}
    </nav>
  );
}
