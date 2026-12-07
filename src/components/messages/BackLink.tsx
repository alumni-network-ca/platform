import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/** "← Messages" above a messages page, like the notifications settings page's. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
    >
      <ArrowLeft size={16} aria-hidden />
      {children}
    </Link>
  );
}
