import { useLocation } from "vanilla-bean";
import { logout } from "../../actions/auth";
import { Mark } from "../../components/Mark.jsx";
import Viewer from "../../components/Viewer.jsx";
import Toaster from "../../components/Toaster.jsx";
import Live from "../../components/Live.jsx";

const links = [
  { href: "/app", label: "Overview" },
  { href: "/app/orders", label: "Orders" },
  { href: "/app/customers", label: "Customers" },
  { href: "/app/products", label: "Products" },
  { href: "/app/activity", label: "Activity" },
  { href: "/app/team", label: "Team" },
];

export default function AppLayout({ children }) {
  const { path } = useLocation();
  const current = (href) => ((href === "/app" ? path === href : path === href || path.startsWith(href + "/")) ? "page" : null);

  return (
    <Fragment>
      <header class="shadow-[inset_0_-1px_0_var(--color-rule)]">
        <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 gap-y-2 px-5 pt-4 text-sm">
          <a href="/app" class="flex items-center gap-2 pb-3 font-serif text-lg">
            <Mark />
            Roastery
          </a>
          <nav class="order-last flex w-full gap-6 self-end overflow-x-auto md:order-none md:w-auto md:flex-1" aria-label="Main">
            {links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={current(item.href)}
                class="border-b-2 border-transparent pb-3 whitespace-nowrap text-soft hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div class="ml-auto flex items-center gap-4 pb-3">
            <Live />
            <Viewer />
            <form action={logout}>
              <button type="submit" class="cursor-pointer text-soft hover:text-ink">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-5xl px-5 py-8">{children}</main>
      <Toaster />
    </Fragment>
  );
}
