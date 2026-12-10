import { Head } from "vanilla-bean";
import { getViewer, updateProfile, changePassword, listSessions, revokeSession } from "../../actions/auth";
import { PageHeader } from "../../components/PageHeader.jsx";
import { dateTime, ago } from "../../lib/format.js";
import { h2, btn, btnPrimary, field, input } from "../../lib/ui.js";

// A settings section: its name on the left, its form on the right.
function Section({ title, children }) {
  return (
    <section class="grid gap-x-8 gap-y-3 border-t border-rule py-6 md:grid-cols-[12rem_1fr]">
      <h2 class={h2}>{title}</h2>
      <div class="max-w-xl">{children}</div>
    </section>
  );
}

// Prefilled on the server with the signed-in user's details.
function ProfileFields() {
  "use server";
  const viewer = getViewer();
  if (!viewer) return null;

  return (
    <div class="grid gap-4 sm:grid-cols-2">
      <label class={field}>
        Name
        <input class={input} name="name" value={viewer.name} autocomplete="name" required />
      </label>
      <label class={field}>
        Email
        <input class={input} type="email" name="email" value={viewer.email} autocomplete="email" required />
      </label>
    </div>
  );
}

function Sessions() {
  "use server";
  const sessions = listSessions();

  return (
    <ul class="text-sm">
      {sessions.map((session) => (
        <li key={session.id} class="flex items-center justify-between gap-3 border-b border-rule/60 py-2.5 first:pt-0">
          <div>
            <p class="font-medium">
              {session.agent}
              {session.current && <span class="font-normal text-soft"> (this device)</span>}
            </p>
            <p class="text-xs text-soft">
              Signed in {dateTime(session.createdAt)}, active {ago(session.seenAt)}
            </p>
          </div>
          {!session.current && (
            <button type="submit" name="id" value={session.id} class={btn}>
              Sign out
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function SettingsPage() {
  return (
    <Fragment>
      <Head>
        <title>Settings · Roastery</title>
      </Head>
      <PageHeader title="Settings" />

      <Section title="Profile">
        <form action={updateProfile}>
          <ProfileFields />
          <button type="submit" class={btnPrimary + " mt-4"}>
            Save profile
          </button>
        </form>
      </Section>

      <Section title="Password">
        <form action={changePassword}>
          <div class="grid gap-4 sm:grid-cols-2">
            <label class={field}>
              Current password
              <input class={input} type="password" name="current" autocomplete="current-password" required />
            </label>
            <label class={field}>
              New password
              <input class={input} type="password" name="next" autocomplete="new-password" minlength="8" required />
            </label>
          </div>
          <button type="submit" class={btn + " mt-4"}>
            Change password
          </button>
        </form>
      </Section>

      <Section title="Signed-in devices">
        <form action={revokeSession}>
          <Sessions />
          <button type="submit" name="id" value="others" class={btn + " mt-4"}>
            Sign out everywhere else
          </button>
        </form>
      </Section>
    </Fragment>
  );
}
