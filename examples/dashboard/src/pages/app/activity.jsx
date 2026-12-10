import { Head, useLocation } from "vanilla-bean";
import { listActivity } from "../../actions/activity";
import { PageHeader } from "../../components/PageHeader.jsx";
import { pager } from "../../components/Pager.jsx";
import { dateTime, ago } from "../../lib/format.js";
import { link, table, num } from "../../lib/ui.js";

function Feed() {
  "use server";
  const { query } = useLocation();
  const data = listActivity(query);

  return (
    <Fragment>
      <table class={table}>
        <tbody>
          {data.rows.map((event) => (
            <tr key={event.id}>
              <td>
                <a href={event.href} class={link}>
                  {event.text}
                </a>
              </td>
              <td class="text-soft">{event.actor}</td>
              <td class={num + " text-soft"}>
                <time title={dateTime(event.at)}>{ago(event.at)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pager(query, data, "event")}
    </Fragment>
  );
}

export default function ActivityPage() {
  return (
    <Fragment>
      <Head>
        <title>Activity · Roastery</title>
      </Head>
      <PageHeader title="Activity" />
      <Feed />
    </Fragment>
  );
}
