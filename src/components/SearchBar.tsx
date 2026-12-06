import { Search } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * The directory's search bar (directory page): icon, field and button on one line at every width, so
 * the button never drops under the field on a phone. Used by the directory and the home page's "Find someone".
 * Put it inside the form that submits it.
 */
export function SearchBar({
  id,
  label,
  placeholder,
  submitLabel,
  defaultValue,
}: {
  id: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  defaultValue?: string;
}) {
  return (
    <div
      className="flex items-center gap-3 rounded-lg border border-input bg-card py-1.5 pr-1.5 pl-4.5 shadow-xs transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25"
      role="search"
    >
      <Search aria-hidden size={20} strokeWidth={2.2} className="shrink-0 text-muted-foreground" />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent py-3 text-[1rem] text-foreground outline-none placeholder:text-placeholder"
      />
      <SubmitButton className="h-10 rounded-sm">{submitLabel}</SubmitButton>
    </div>
  );
}
