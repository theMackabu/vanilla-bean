import { Head, signal } from "vanilla-bean";
import { signup } from "../actions/auth";
import { Mark } from "../components/Mark.jsx";
import { h1, btnPrimary, field, input, link } from "../lib/ui.js";

export default function Signup() {
  const error = signal("");
  const busy = signal(false);

  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    busy = true;
    error = "";
    try {
      const result = await signup(Object.fromEntries(data));
      if (result?.error) error = result.error;
    } catch {
      error = "Couldn't reach the server. Try again.";
    }
    busy = false;
  };

  return (
    <main class="mx-auto max-w-sm px-5 py-20">
      <Head>
        <title>Create account · Roastery</title>
      </Head>
      <p class="mb-10 flex items-center gap-2 font-serif text-lg">
        <Mark />
        Roastery
      </p>
      <h1 class={h1}>Create an account</h1>
      <p class="mt-2 text-sm text-soft">New accounts join the team as members.</p>

      <form class="mt-6 flex flex-col gap-4" onSubmit={submit}>
        <label class={field}>
          Name
          <input class={input} name="name" autocomplete="name" required autofocus />
        </label>
        <label class={field}>
          Email
          <input class={input} type="email" name="email" autocomplete="username" required />
        </label>
        <label class={field}>
          Password
          <input class={input} type="password" name="password" autocomplete="new-password" minlength="8" required />
          <span class="text-xs font-normal text-soft">At least 8 characters.</span>
        </label>
        {error && (
          <p class="text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}
        <button type="submit" class={btnPrimary} disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p class="mt-4 text-sm text-soft">
        Already have one?{" "}
        <a href="/login" class={link + " text-ink"}>
          Sign in
        </a>
      </p>
    </main>
  );
}
