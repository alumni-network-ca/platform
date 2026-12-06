"use client";

import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { signOutHere } from "@/lib/notifications/device";

/**
 * Ends this address's session only (DEC-13), then loads `to` so the server sees the signed-out state. A text link
 * unless `variant` gives it a button's look.
 */
export function SignOutButton({
  to = "/",
  label = "Sign out",
  variant = "link",
  size,
  className,
}: {
  to?: string;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        // This device stops getting this person's notifications first (ADR 0025).
        await signOutHere(to);
      }}
    >
      {label}
    </Button>
  );
}
