const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdWhole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const full = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export const money = (cents) => usd.format(cents / 100);
export const moneyWhole = (cents) => usdWhole.format(cents / 100);
export const shortDate = (ms) => day.format(new Date(ms));
export const dateTime = (ms) => full.format(new Date(ms));

export function ago(ms) {
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + "m ago";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + "h ago";
  const days = Math.round(hours / 24);
  return days < 30 ? days + "d ago" : shortDate(ms);
}


// "?status=paid&page=2" from the current query plus a patch; null removes a key.
export function withQuery(query, patch) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...patch })) {
    if (value != null && value !== "") params.set(key, String(value));
  }
  const out = params.toString();
  return out ? "?" + out : "?";
}
