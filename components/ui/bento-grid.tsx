/* Aceternity UI "Bento Grid" (free, ui.aceternity.com/components/bento-grid), patched:
   monochrome tokens, no shadows, optional link card, hover shift only with motion allowed. */
import Link from "next/link";
import { cn } from "@/lib/utils";

export const BentoGrid = ({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) => {
  return (
    <div
      className={cn(
        "mx-auto grid max-w-7xl grid-cols-1 gap-4 md:auto-rows-[20rem] md:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const BentoGridItem = ({
  className,
  title,
  description,
  header,
  icon,
  footer,
  href,
}: {
  className?: string;
  title?: string | React.ReactNode;
  description?: string | React.ReactNode;
  header?: React.ReactNode;
  icon?: React.ReactNode;
  footer?: React.ReactNode;
  /** Makes the whole card one link (the title is the link text). */
  href?: string;
}) => {
  return (
    <div
      className={cn(
        "group/bento relative row-span-1 flex flex-col justify-between gap-4 rounded-lg border bg-background p-5 transition-colors duration-200 focus-within:ring-2 focus-within:ring-ring hover:bg-hover",
        className,
      )}
    >
      {header}
      <div className="transition-transform duration-200 motion-safe:group-hover/bento:translate-x-1">
        {icon}
        <div className="mt-2 mb-1.5 font-semibold tracking-tight">
          {href ? (
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:content-['']"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </div>
        <div className="text-sm text-muted-foreground">{description}</div>
        {footer}
      </div>
    </div>
  );
};
