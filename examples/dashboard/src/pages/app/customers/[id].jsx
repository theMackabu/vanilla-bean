import { Head, useLocation } from "vanilla-bean";
import { getCustomer, saveCustomerNotes, deleteCustomer } from "../../../actions/customers";
import { Status } from "../../../components/Status.jsx";
import { money, dateTime, shortDate } from "../../../lib/format.js";
import { h1, h2, btn, btnDanger, field, textarea, link, table, num } from "../../../lib/ui.js";

function Profile() {
  "use server";
  const { params } = useLocation();
  const customer = getCustomer(params.id);

  if (!customer) {
    return (
      <Fragment>
        <h1 class={h1}>No such customer</h1>
        <p class="mt-3 text-sm text-soft">They may have been deleted.</p>
      </Fragment>
    );
  }

  return (
    <Fragment>
      <h1 class={h1}>{customer.name}</h1>
      <p class="mt-2 text-sm text-soft">
        {customer.email} · {customer.city} · customer since {shortDate(customer.createdAt)}
      </p>

      <dl class="mt-6 flex flex-wrap gap-x-12 gap-y-4 border-y border-rule py-4">
        <div>
          <dt class="text-sm text-soft">Lifetime spend</dt>
          <dd class="font-serif text-2xl tabular-nums">{money(customer.spent)}</dd>
        </div>
        <div>
          <dt class="text-sm text-soft">Orders</dt>
          <dd class="font-serif text-2xl tabular-nums">{customer.orders}</dd>
        </div>
        <div>
          <dt class="text-sm text-soft">Last order</dt>
          <dd class="font-serif text-2xl">{customer.lastOrderAt ? shortDate(customer.lastOrderAt) : "Never"}</dd>
        </div>
      </dl>

      <section class="mt-8">
        <h2 class={h2 + " mb-3"}>Recent orders</h2>
        {customer.history.length === 0 ? (
          <p class="text-sm text-soft">No orders yet.</p>
        ) : (
          <div class="overflow-x-auto">
            <table class={table}>
              <tbody>
                {customer.history.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <a class={link} href={"/app/orders/" + order.id}>
                        #{order.id}
                      </a>
                    </td>
                    <td>
                      <Status value={order.status} />
                    </td>
                    <td class="text-soft">{dateTime(order.createdAt)}</td>
                    <td class={num}>{money(order.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Fragment>
  );
}

// The saved notes come from the server; the surrounding <form> is on the page.
function NotesField() {
  "use server";
  const { params } = useLocation();
  const customer = getCustomer(params.id);
  if (!customer) return null;

  return (
    <section class="mt-8 max-w-xl">
      <label class={field}>
        Notes
        <textarea class={textarea} name="notes" rows="4" maxlength="2000" placeholder="Preferences, wholesale terms, anything the team should know" textContent={customer.notes} />
      </label>
      <button type="submit" class={btn + " mt-3"}>
        Save notes
      </button>
    </section>
  );
}

function DeleteButton() {
  "use server";
  const { params } = useLocation();
  const customer = getCustomer(params.id);
  if (!customer?.canDelete) return null;

  return (
    <section class="mt-10 flex max-w-xl flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
      <p class="text-sm text-soft">Deleting removes the profile and keeps past orders.</p>
      <button type="submit" class={btnDanger}>
        Delete customer
      </button>
    </section>
  );
}

export default function CustomerPage({ params }) {
  // Registered before the action's own submit handler, so cancelling here stops it.
  const confirmDelete = (event) => {
    if (confirm("Delete this customer?")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  return (
    <Fragment>
      <Head>
        <title>Customer · Roastery</title>
      </Head>
      <a href="/app/customers" class={link + " mb-4 inline-block text-sm text-soft"}>
        Customers
      </a>
      <Profile />
      <form action={saveCustomerNotes}>
        <input type="hidden" name="id" value={params.id} />
        <NotesField />
      </form>
      <form onSubmit={confirmDelete} action={deleteCustomer}>
        <input type="hidden" name="id" value={params.id} />
        <DeleteButton />
      </form>
    </Fragment>
  );
}
