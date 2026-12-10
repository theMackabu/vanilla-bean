import { Head } from "vanilla-bean";
import { h1, link } from "../../lib/ui.js";

// Unknown URLs under /app keep the dashboard navigation around the 404.
export default () => (
  <Fragment>
    <Head>
      <title>Not found · Roastery</title>
    </Head>
    <h1 class={h1}>Page not found</h1>
    <p class="mt-3 text-sm text-soft">
      There's nothing at this address.{" "}
      <a href="/app" class={link}>
        Back to the overview
      </a>
    </p>
  </Fragment>
);
