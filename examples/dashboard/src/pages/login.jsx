import { Head, signal, useLocation } from "vanilla-bean";
import { login } from "../actions/auth";
import { Mark } from "../components/Mark.jsx";
import { h1, btnPrimary, field, input, link } from "../lib/ui.js";

export default function Login() {
  const { query } = useLocation();
  const error = signal("");
  const busy = signal(false);

  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    busy = true;
    error = "";
    try {
      // On success the action redirects and the router navigates for us.
      const result = await login({ email: data.get("email"), password: data.get("password"), next: query.next });
      if (result?.error) error = result.error;
    } catch {
      error = "Couldn't reach the server. Try again.";
    }
    busy = false;
  };

  const useDemo = (event) => {
    const form = event.currentTarget.form;
    form.email.value = event.currentTarget.value;
    form.password.value = "vanilla";
    form.requestSubmit();
  };

  return (
    <main class="mx-auto max-w-sm px-5 py-20">
      <Head>
        <title>Sign in · Roastery</title>
      </Head>
      <p class="mb-10 flex items-center gap-2 font-serif text-lg">
        <Mark />
        Roastery
      </p>
      <h1 class={h1}>Sign in</h1>

      <form class="mt-6 flex flex-col gap-4" onSubmit={submit}>
        <label class={field}>
          Email
          <input class={input} type="email" name="email" autocomplete="username" required autofocus />
        </label>
        <label class={field}>
          Password
          <input class={input} type="password" name="password" autocomplete="current-password" required />
        </label>
        {error && (
          <p class="text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}
        <button type="submit" class={btnPrimary} disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <p class="border-t border-rule pt-4 text-sm text-soft">
          Demo accounts:{" "}
          <button type="button" class={link + " cursor-pointer text-ink"} value="ada@roastery.dev" onClick={useDemo}>
            Ada, an admin
          </button>{" "}
          or{" "}
          <button type="button" class={link + " cursor-pointer text-ink"} value="grace@roastery.dev" onClick={useDemo}>
            Grace, a member
          </button>
          . The password is “vanilla”.
        </p>
      </form>

      <p class="mt-4 text-sm text-soft">
        No account?{" "}
        <a href="/signup" class={link + " text-ink"}>
          Create one
        </a>
      </p>
    </main>
  );
}
