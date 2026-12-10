import { Head, useLocation } from "vanilla-bean";
import { getOrder, setOrderStatus } from "../../../actions/orders";
import { Status } from "../../../components/Status.jsx";
import { money, dateTime } from "../../../lib/format.js";
import { h1, h2, btn, btnPrimary, btnDanger, link, table, num } from "../../../lib/ui.js";

const ACTIONS = {
  paid: { label: "Mark as paid", style: btnPrimary },
  fulfilled: { label: "Mark as fulfilled", style: btnPrimary },
  refunded: { label: "Refund", style: btnDanger },
  cancelled: { label: "Cancel order", style: btnDanger },
};

// Server-rendered, including the buttons: which ones appear depends on the
// order's current status and the viewer's role. They submit the <form> that
// the page wraps around this component.
function Order() {
  "use server";
  const { params } = useLocation();
  const order = getOrder(params.id);

  if (!order) {
    return (
      <Fragment>
        <h1 class={h1}>No such order</h1>
        <p class="mt-3 text-sm text-soft">There is no order #{params.id}.</p>
      </Fragment>
    );
  }

  return (
    <Fragment>
      <header class="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 class={h1}>Order #{order.id}</h1>
          <p class="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-soft">
            <span class="text-ink">
              <Status value={order.status} />
            </span>
            Placed {dateTime(order.createdAt)}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          {order.next.map((status) => (
            <button key={status} type="submit" name="status" value={status} class={ACTIONS[status].style}>
              {ACTIONS[status].label}
            </button>
          ))}
        </div>
      </header>

      <div class="grid gap-x-12 gap-y-8 lg:grid-cols-3">
        <section class="lg:col-span-2">
          <table class={table}>
            <thead>
              <tr>
                <th>Item</th>
                <th class={num}>Price</th>
                <th class={num}>Qty</th>
                <th class={num}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.productId}>
                  <td>{item.name}</td>
                  <td class={num}>{money(item.price)}</td>
                  <td class={num}>{item.qty}</td>
                  <td class={num}>{money(item.price * item.qty)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="3" class={num + " border-t border-rule font-medium"}>
                  Total
                </td>
                <td class={num + " border-t border-rule font-semibold"}>{money(order.total)}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <div class="flex flex-col gap-8 text-sm">
          <section>
            <h2 class={h2 + " mb-2"}>Customer</h2>
            <a class={link} href={"/app/customers/" + order.customerId}>
              {order.customer}
            </a>
            <p class="mt-1 text-soft">{order.email}</p>
            <p class="text-soft">{order.city}</p>
          </section>

          <section>
            <h2 class={h2 + " mb-2"}>History</h2>
            <ol class="flex flex-col gap-2">
              {order.history.map((step) => (
                <li key={step.at + step.status}>
                  <Status value={step.status} />
                  <p class="text-xs text-soft">
                    {dateTime(step.at)}, {step.actor}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </Fragment>
  );
}

export default function OrderPage({ params }) {
  return (
    <Fragment>
      <Head>
        <title>Order #{params.id} · Roastery</title>
      </Head>
      <a href="/app/orders" class={link + " mb-4 inline-block text-sm text-soft"}>
        Orders
      </a>
      <form action={setOrderStatus}>
        <input type="hidden" name="id" value={params.id} />
        <Order />
      </form>
    </Fragment>
  );
}
