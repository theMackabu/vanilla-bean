import { useLocation, redirect } from "vanilla-bean";
import { currentUser } from "./server/auth.js";

// Runs on the server before every page render, including client-side
// navigations (the router asks the server before swapping the page in).
export default function middleware() {
  const { path, search } = useLocation();
  const user = currentUser();
  const inApp = path === "/app" || path.startsWith("/app/");

  if (path === "/") redirect(user ? "/app" : "/login");
  if (inApp && !user) redirect("/login?next=" + encodeURIComponent(path + search));
  if ((path === "/login" || path === "/signup") && user) redirect("/app");
}
