import { Head } from "vanilla-bean";
import { listProducts, restock } from "../../actions/products";
import { PageHeader } from "../../components/PageHeader.jsx";
import { money } from "../../lib/format.js";
import { btn, table, num } from "../../lib/ui.js";

function Products() {
  "use server";
  const products = listProducts();
  const most = Math.max(1, ...products.map((p) => p.stock));

  return (
    <div class="overflow-x-auto">
      <table class={table}>
        <thead>
          <tr>
            <th>Product</th>
            <th>Origin</th>
            <th>Roast</th>
            <th class={num}>Price</th>
            <th class={num}>Sold in 30 days</th>
            <th class="w-52">In stock</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.id}>
              <td class="font-medium">{product.name}</td>
              <td class="text-soft">{product.origin}</td>
              <td class="text-soft">{product.roast}</td>
              <td class={num}>{money(product.price)}</td>
              <td class={num}>{product.sold}</td>
              <td>
                <div class="mb-1 flex justify-between gap-2 text-xs tabular-nums">
                  <span>{product.stock} bags</span>
                  {product.low && <span class="font-medium text-amber-700 dark:text-amber-400">Running low</span>}
                </div>
                <div class="h-1 bg-wash">
                  <i class="block h-full bg-chart" style={`width:${((product.stock / most) * 100).toFixed(2)}%`} />
                </div>
              </td>
              <td class={num}>
                <button type="submit" name="id" value={product.id} class={btn}>
                  Restock 24
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Fragment>
      <Head>
        <title>Products · Roastery</title>
      </Head>
      <PageHeader title="Products" />
      {/* One form for the whole table: each row's button submits its product id. */}
      <form action={restock}>
        <Products />
      </form>
    </Fragment>
  );
}
