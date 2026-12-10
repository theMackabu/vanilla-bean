import { redirect } from "vanilla-bean";

// middleware.js sends "/" to the dashboard or the login page before this renders.
export default function Index() {
  redirect("/app");
}
