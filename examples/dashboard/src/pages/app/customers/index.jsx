import { Head, useLocation } from "vanilla-bean";
import { listCustomers, createCustomer } from "../../../actions/customers";
import { PageHeader } from "../../../components/PageHeader.jsx";
import { Search } from "../../../components/Search.jsx";
import { pager } from "../../../components/Pager.jsx";
import { money, ago } from "../../../lib/format.js";
import { h2, btn, btnPrimary, field, input, link, table, num } from "../../../lib/ui.js";

function Customers() {
  "use server";
  const { query } = useLocation();
  const data = listCustomers(query);

  return (
    <Fragment>
      <div class="overflow-x-auto">
        <table class={table}>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Email</th>
              <th>City</th>
              <th class={num}>Orders</th>
              <th class={num}>Lifetime spend</th>
              <th class={num}>Last order</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((customer) => (
              <tr key={customer.id}>
                <td>
                  <a href={"/app/customers/" + customer.id} class={link}>
                    {customer.name}
                  </a>
                </td>
                <td class="text-soft">{customer.email}</td>
                <td>{customer.city}</td>
                <td class={num}>{customer.orders}</td>
                <td class={num}>{money(customer.spent)}</td>
                <td class={num + " text-soft"}>{customer.lastOrderAt ? ago(customer.lastOrderAt) : "never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.length === 0 && <p class="py-8 text-sm text-soft">No customers match that search.</p>}
      {pager(query, data, "customer")}
    </Fragment>
  );
}

export default function CustomersPage() {
  const dialog = () => document.getElementById("new-customer");

  return (
    <Fragment>
      <Head>
        <title>Customers · Roastery</title>
      </Head>
      <PageHeader title="Customers">
        <Search label="Search name, email or city" />
        <button type="button" class={btnPrimary} onClick={() => dialog().showModal()}>
          Add customer
        </button>
      </PageHeader>
      <Customers />

      <dialog id="new-customer" class="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-md border border-rule bg-paper p-5 text-ink shadow-xl backdrop:bg-black/40">
        <h2 class={h2 + " mb-4"}>Add a customer</h2>
        <form action={createCustomer} class="flex flex-col gap-4">
          <label class={field}>
            Name
            <input class={input} name="name" required />
          </label>
          <label class={field}>
            Email
            <input class={input} type="email" name="email" required />
          </label>
          <label class={field}>
            City
            <input class={input} name="city" />
          </label>
          <div class="flex justify-end gap-2">
            <button type="button" class={btn} onClick={() => dialog().close()}>
              Cancel
            </button>
            <button type="submit" class={btnPrimary}>
              Add customer
            </button>
          </div>
        </form>
      </dialog>
    </Fragment>
  );
}
