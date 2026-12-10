import { getViewer } from "../actions/auth";

// A server component in its own file: the layout that uses it stays mounted
// across navigations, and the router refreshes just this island's HTML.
export default function Viewer() {
  "use server";
  const viewer = getViewer();
  if (!viewer) return null;

  return (
    <a href="/app/settings" class="hover:underline" title={viewer.email}>
      {viewer.name}
      <span class="hidden text-soft sm:inline"> · {viewer.role}</span>
    </a>
  );
}
