import {
  EMAIL_FOOTER,
  EMAIL_UNSUBSCRIBE,
  LINK_PLACEHOLDERS,
  PLACEHOLDER_PATTERN,
} from "@/config/email";
import type { EmailBrand, Placeholders, RenderedEmail } from "@/types/email";
import { escapeHtml, linkifyText } from "@/lib/html";

// Turns an approved template (plain text with {placeholders}, EML-03) into the email that is sent: the subject,
// a plain-text part and a branded HTML part. Pure, so it is unit-tested; lib/email/outbox.ts loads the data.

/** Replaces each {placeholder}. A missing value becomes empty text, never the raw "{reason}". */
export function fillPlaceholders(template: string, values: Placeholders): string {
  return template
    .replace(
      PLACEHOLDER_PATTERN,
      (_, key: string) => (values as Record<string, string | null>)[key] ?? "",
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function renderEmail(
  template: { subject: string; body: string },
  values: Placeholders,
  brand: EmailBrand,
): RenderedEmail {
  // Subjects are one line: a value with a line break must not add a header.
  const subject = fillPlaceholders(template.subject, values).replace(/\s+/g, " ");
  const text = fillPlaceholders(template.body, values);
  const color = brand.primaryColor;
  const links = new Set(
    LINK_PLACEHOLDERS.map((key) => values[key]).filter((link): link is string => !!link),
  );
  const footer = EMAIL_FOOTER[brand.locale].replace("{network}", brand.networkName);
  const stop = brand.unsubscribeUrl
    ? { url: brand.unsubscribeUrl, label: EMAIL_UNSUBSCRIBE[brand.locale] }
    : null;
  const paragraphs = text
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${linkifyText(p, links, color)}</p>`,
    )
    .join("");
  const header = brand.logoUrl
    ? `<img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.networkName)}" height="48" style="display:block;height:48px;width:auto;border:0;">`
    : `<span style="font-size:18px;font-weight:600;">${escapeHtml(brand.networkName)}</span>`;

  const html = `<!doctype html>
<html lang="${brand.locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
<tr><td align="center" style="padding:24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;border-top:4px solid ${color};">
<tr><td style="padding:24px 32px 8px;">${header}</td></tr>
<tr><td style="padding:16px 32px 8px;">${paragraphs}</td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#71717a;">${escapeHtml(footer)}${stop ? ` <a href="${escapeHtml(stop.url)}" style="color:#71717a;text-decoration:underline;">${escapeHtml(stop.label)}</a>` : ""}</p>
</td></tr>
</table>
</body>
</html>`;

  // The plain-text part gets the link too, under a separator.
  const textWithStop = stop
    ? `${text}

--
${stop.label}: ${stop.url}`
    : text;
  return { subject, text: textWithStop, html };
}
