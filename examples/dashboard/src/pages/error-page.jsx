import { Head } from "vanilla-bean";
import { h1, btn } from "../lib/ui.js";

export default ({ error, reset }) => (
  <div class="mx-auto max-w-xl px-5 py-24">
    <Head>
      <title>Something broke · Roastery</title>
    </Head>
    <h1 class={h1}>Something broke</h1>
    <pre class="mt-3 text-sm whitespace-pre-wrap text-soft">{String(error?.message ?? error)}</pre>
    <button type="button" class={btn + " mt-5"} onClick={reset}>
      Try again
    </button>
  </div>
);
