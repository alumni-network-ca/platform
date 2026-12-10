"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import type { Locale } from "@/lib/i18n";
import { menuChip } from "@/components/ui/menu";
import { RowBody, settingsRow } from "./SettingsRow";

/** Switches the language in place, as the account menu's Language item does. */
export function LanguageRow({
  switchTo,
  label,
  hint,
  chip,
}: {
  switchTo: Locale;
  label: string;
  hint: string;
  chip: string;
}) {
  const { setLocale } = useLanguage();
  const router = useRouter();
  return (
    <button
      type="button"
      className={settingsRow}
      onClick={() => {
        setLocale(switchTo);
        // Server pages read the language cookie.
        router.refresh();
      }}
    >
      <RowBody
        icon={Languages}
        label={label}
        hint={hint}
        end={<span className={menuChip({ kind: "info" })}>{chip}</span>}
      />
    </button>
  );
}
