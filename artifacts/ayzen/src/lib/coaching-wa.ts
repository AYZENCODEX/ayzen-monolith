/** WhatsApp deep link for a Bangladeshi phone number. Accepts 01XXXXXXXXX, +8801…, 8801… or spaced/dashed input. */
export function waHref(phone: string, text?: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  let intl = digits;
  if (digits.startsWith("00")) intl = digits.slice(2);
  else if (digits.startsWith("880")) intl = digits;
  else if (digits.startsWith("0")) intl = `880${digits.slice(1)}`;
  else if (digits.length === 10) intl = `880${digits}`;
  const qs = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${intl}${qs}`;
}

/** Pretty 01XXXXXXXXX from any stored shape, for display only. */
export function prettyPhone(phone: string): string {
  const d = phone.replace(/[^\d]/g, "").replace(/^880/, "0");
  return d.length === 11 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : phone;
}
