import { Head } from "vanilla-bean";
import { listTeam, inviteMember, updateMember } from "../../actions/team";
import { PageHeader } from "../../components/PageHeader.jsx";
import { shortDate } from "../../lib/format.js";
import { h2, btn, btnPrimary, btnDanger, field, input, table, num } from "../../lib/ui.js";

function Members() {
  "use server";
  const { isAdmin, members } = listTeam();

  return (
    <div class="overflow-x-auto">
      <table class={table}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Joined</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.id}>
              <td class="font-medium">
                {member.name}
                {member.you && <span class="font-normal text-soft"> (you)</span>}
              </td>
              <td class="text-soft">{member.email}</td>
              <td class="capitalize">{member.role}</td>
              <td class="text-soft">{shortDate(member.createdAt)}</td>
              <td class={num}>
                {isAdmin && !member.you && (
                  <span class="inline-flex gap-2">
                    <button type="submit" name="op" value={(member.role === "admin" ? "demote:" : "promote:") + member.id} class={btn}>
                      {member.role === "admin" ? "Make member" : "Make admin"}
                    </button>
                    <button type="submit" name="op" value={"remove:" + member.id} class={btnDanger}>
                      Remove
                    </button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Members see an explanation instead of the invite fields; the action checks
// the role again on its own, since hiding a form is not access control.
function Invite() {
  "use server";
  const { isAdmin } = listTeam();
  if (!isAdmin) {
    return <p class="text-sm text-soft">You're signed in as a member. Admins can invite people, change roles and remove teammates.</p>;
  }

  return (
    <Fragment>
      <h2 class={h2}>Invite a teammate</h2>
      <p class="mt-1 mb-4 text-sm text-soft">They join as a member and sign in with the temporary password.</p>
      <div class="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <label class={field}>
          Name
          <input class={input} name="name" required />
        </label>
        <label class={field}>
          Email
          <input class={input} type="email" name="email" required />
        </label>
        <label class={field}>
          Temporary password
          <input class={input} type="password" name="password" minlength="8" autocomplete="new-password" required />
        </label>
        <button type="submit" class={btnPrimary}>
          Invite
        </button>
      </div>
    </Fragment>
  );
}

export default function TeamPage() {
  return (
    <Fragment>
      <Head>
        <title>Team · Roastery</title>
      </Head>
      <PageHeader title="Team" />
      <form action={updateMember}>
        <Members />
      </form>
      <form action={inviteMember} class="mt-10">
        <Invite />
      </form>
    </Fragment>
  );
}
