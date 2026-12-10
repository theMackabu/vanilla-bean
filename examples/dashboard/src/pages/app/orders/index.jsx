import { Head, useLocation } from "vanilla-bean";
import { listOrders } from "../../../actions/orders";
import { PageHeader } from "../../../components/PageHeader.jsx";
import { Search } from "../../../components/Search.jsx";
import { Status } from "../../../components/Status.jsx";
import { pager } from "../../../components/Pager.jsx";
import { money, dateTime, withQuery } from "../../../lib/format.js";
import { btn, link, table, tabs, tab, num } from "../../../lib/ui.js";

const TABS = ["", "pending", "paid", "fulfilled", "refunded", "cancelled"];

function Orders() {
  "use server";
  const { query } = useLocation();
  const data = listOrders(query);

  return (
    <Fragment>
      <nav class={tabs} aria-label="Filter by status">
        {TABS.map((status) => (
          <a key={status} class={tab} href={withQuery(query, { status: status || null, page: null })} aria-current={status === data.status ? "page" : null}>
            <span class="capitalize">{status || "All"}</span> <span class="text-xs tabular-nums">{data.counts[status]}</span>
          </a>
        ))}
      </nav>

      <div class="mt-4 overflow-x-auto">
        <table class={table}>
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Placed</th>
              <th class={num}>Bags</th>
              <th class={num}>Total</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((order) => (
              <tr key={order.id}>
                <td>
                  <a class={link} href={"/app/orders/" + order.id}>
                    #{order.id}
                  </a>
                </td>
                <td>
                  <a class="hover:underline" href={"/app/customers/" + order.customerId}>
                    {order.customer}
                  </a>
                </td>
                <td>
                  <Status value={order.status} />
                </td>
                <td class="text-soft">{dateTime(order.createdAt)}</td>
                <td class={num}>{order.units}</td>
                <td class={num}>{money(order.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.length === 0 && <p class="py-8 text-sm text-soft">No orders match these filters.</p>}
      {pager(query, data, "order")}
    </Fragment>
  );
}

export default function OrdersPage() {
  const { query } = useLocation();

  return (
    <Fragment>
      <Head>
        <title>Orders · Roastery</title>
      </Head>
      <PageHeader title="Orders">
        <Search label="Search order number or customer" />
        <a class={btn} href={"/api/orders/export" + withQuery({ status: query.status }, {})} download>
          Export CSV
        </a>
      </PageHeader>
      <Orders />
    </Fragment>
  );
}
