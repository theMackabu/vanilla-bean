import { navigate, revalidate, useLocation } from "vanilla-bean";
import { input } from "../lib/ui.js";

// Keeps ?q= in the URL and asks the server to re-render the page's server
// components. The input itself is never rebuilt, so focus is never lost.
export function Search({ label }) {
  const { query } = useLocation();
  let timer;

  const onInput = (event) => {
    const value = event.target.value.trim();
    clearTimeout(timer);
    timer = setTimeout(() => {
      navigate.params.set("q", value || null);
      navigate.params.delete("page");
      revalidate();
    }, 180);
  };

  return <input type="search" class={input + " sm:w-64"} aria-label={label} placeholder={label} value={query.q ?? ""} onInput={onInput} autocomplete="off" />;
}
