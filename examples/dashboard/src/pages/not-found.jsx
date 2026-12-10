import { Head } from "vanilla-bean";
import { h1, link } from "../lib/ui.js";

export default () => (
  <main class="mx-auto max-w-sm px-5 py-24">
    <Head>
      <title>Not found · Roastery</title>
    </Head>
    <h1 class={h1}>Page not found</h1>
    <p class="mt-3 text-sm text-soft">
      There's nothing at this address.{" "}
      <a href="/app" class={link}>
        Go to the dashboard
      </a>
    </p>
  </main>
);
