import { Head, useLocation } from "vanilla-bean";
import { getOverview, simulateOrder } from "../../actions/orders";
import { PageHeader } from "../../components/PageHeader.jsx";
import { Status } from "../../components/Status.jsx";
import { money, moneyWhole, shortDate, ago } from "../../lib/format.js";
import { btn, h2, link, table, tabs, tab, num } from "../../lib/ui.js";

const RANGES = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["90d", "90 days"],
];

function Figure({ label, value, now, before, days }) {
  const delta = before ? ((now - before) / before) * 100 : null;
  return (
    <div class="border-l border-rule py-1 pl-4 first:border-l-0 first:pl-0 max-lg:odd:border-l-0 max-lg:odd:pl-0">
      <p class="text-sm text-soft">{label}</p>
      <p class="mt-1 font-serif text-3xl tabular-nums">{value}</p>
      <p class="mt-1 text-xs text-soft tabular-nums">
        {delta == null ? "No earlier data" : `${delta >= 0 ? "+" : "−"}${Math.abs(delta).toFixed(1)}% on the ${days} days before`}
      </p>
    </div>
  );
}

function Meter({ share }) {
  return (
    <div class="h-1 bg-wash">
      <i class="block h-full bg-chart" style={`width:${(share * 100).toFixed(2)}%`} />
    </div>
  );
}

// Everything below the page header is rendered on the server from live data
// and ships no JavaScript. Range tabs are ordinary links (?range=7d).
function Overview() {
  "use server";
  const { query } = useLocation();
  const data = getOverview(query.range);
  const { current, previous, days } = data;
  const peak = Math.max(1, ...data.series.map((day) => day.revenue));
  const topRevenue = Math.max(1, ...data.products.map((p) => p.revenue));
  const topStatus = Math.max(1, ...data.statuses.map((s) => s.count));
  const last = data.series.length - 1;
  const tip = (index) => (index < 4 ? "left-0" : index > last - 4 ? "right-0" : "left-1/2 -translate-x-1/2");

  return (
    <Fragment>
      <nav class={tabs} aria-label="Date range">
        {RANGES.map(([key, label]) => (
          <a key={key} class={tab} href={key === "30d" ? "?" : "?range=" + key} aria-current={key === data.range ? "page" : null}>
            {label}
          </a>
        ))}
      </nav>

      <section class="mt-6 grid grid-cols-2 gap-y-6 lg:grid-cols-4">
        <Figure label="Revenue" value={moneyWhole(current.revenue)} now={current.revenue} before={previous.revenue} days={days} />
        <Figure label="Orders" value={current.orders} now={current.orders} before={previous.orders} days={days} />
        <Figure label="Average order" value={money(current.average)} now={current.average} before={previous.average} days={days} />
        <Figure label="New customers" value={current.customers} now={current.customers} before={previous.customers} days={days} />
      </section>

      <section class="mt-10">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 class={h2}>Revenue per day</h2>
          <p class="text-xs text-soft">Paid and fulfilled orders. Tallest bar is {moneyWhole(peak)}.</p>
        </div>
        <div class="flex h-44 items-end gap-0.5 border-b border-rule" role="img" aria-label={`Daily revenue for the last ${days} days, peaking at ${moneyWhole(peak)}`}>
          {data.series.map((day, index) => (
            <div key={day.at} class="group relative flex h-full min-w-0 flex-1 items-end">
              <i class="block min-h-px w-full rounded-t-sm bg-chart group-hover:opacity-70" style={`height:${((day.revenue / peak) * 100).toFixed(2)}%`} />
              <span class={"pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded bg-ink px-2 py-1 text-xs whitespace-nowrap text-paper group-hover:block " + tip(index)}>
                {shortDate(day.at)}: {money(day.revenue)} from {day.orders} {day.orders === 1 ? "order" : "orders"}
              </span>
            </div>
          ))}
        </div>
        <div class="mt-1.5 flex justify-between text-xs text-soft">
          <span>{shortDate(data.series[0].at)}</span>
          <span>{shortDate(data.series[Math.floor(last / 2)].at)}</span>
          <span>{shortDate(data.series[last].at)}</span>
        </div>
      </section>

      <div class="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section>
          <h2 class={h2 + " mb-3"}>Top products by revenue</h2>
          {data.products.length === 0 && <p class="text-sm text-soft">No sales in this period.</p>}
          <ul class="flex flex-col gap-3">
            {data.products.map((product) => (
              <li key={product.id}>
                <div class="mb-1 flex justify-between gap-3 text-sm">
                  <span class="truncate">{product.name}</span>
                  <span class="tabular-nums">
                    {moneyWhole(product.revenue)} <span class="text-soft">from {product.units} bags</span>
                  </span>
                </div>
                <Meter share={product.revenue / topRevenue} />
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 class={h2 + " mb-3"}>Orders by status</h2>
          <ul class="flex flex-col gap-3">
            {data.statuses.map((entry) => (
              <li key={entry.status}>
                <div class="mb-1 flex justify-between gap-3 text-sm">
                  <a href={"/app/orders?status=" + entry.status} class="hover:underline">
                    <Status value={entry.status} />
                  </a>
                  <span class="tabular-nums">{entry.count}</span>
                </div>
                <Meter share={entry.count / topStatus} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div class="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-5">
        <section class="lg:col-span-3">
          <div class="mb-3 flex items-baseline justify-between">
            <h2 class={h2}>Latest orders</h2>
            <a href="/app/orders" class={link + " text-xs text-soft"}>
              All orders
            </a>
          </div>
          <div class="overflow-x-auto">
            <table class={table}>
              <tbody>
                {data.recent.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <a class={link} href={"/app/orders/" + order.id}>
                        #{order.id}
                      </a>
                    </td>
                    <td>{order.customer}</td>
                    <td>
                      <Status value={order.status} />
                    </td>
                    <td class={num}>{money(order.total)}</td>
                    <td class={num + " text-soft"}>{ago(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section class="lg:col-span-2">
          <div class="mb-3 flex items-baseline justify-between">
            <h2 class={h2}>Activity</h2>
            <a href="/app/activity" class={link + " text-xs text-soft"}>
              All activity
            </a>
          </div>
          <ul class="flex flex-col gap-2.5 border-t border-rule pt-2.5 text-sm">
            {data.activity.map((event) => (
              <li key={event.id}>
                <a href={event.href} class="hover:underline">
                  {event.text}
                </a>
                <p class="text-xs text-soft">
                  {event.actor}, {ago(event.at)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Fragment>
  );
}

export default function OverviewPage() {
  return (
    <Fragment>
      <Head>
        <title>Overview · Roastery</title>
      </Head>
      <PageHeader title="Overview">
        <form action={simulateOrder}>
          <button type="submit" class={btn}>
            Simulate an order
          </button>
        </form>
      </PageHeader>
      <Overview />
    </Fragment>
  );
}
