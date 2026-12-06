# Supabase setup for team sync (optional)

Vibemind works fully locally without an account. You only need this if you want to
share workspaces, tasks and custom skills with a team. It takes about 30 minutes,
once.

## Fast: let an AI assistant do it

Open this repo in a coding agent that can run commands (Claude Code, Cursor,
Codex, ...) and paste this prompt:

```text
You are setting up optional team sync for Vibemind (a Tauri + React app) with a
Supabase project. Run commands yourself and stop to ask me only for values only I
can give. Never print secret values back to me and never commit .env files.

1. Ask me whether I already have a Supabase project. If not, tell me to create a
   free one at https://supabase.com/dashboard (region close to me) and wait.
2. Apply every SQL file in supabase/migrations in filename order. Prefer the
   Supabase CLI (`npx supabase link` then `npx supabase db push`); if that is not
   possible, tell me to paste each file in the SQL Editor in order and wait for my
   "done" after each one.
3. Tell me to create a GitHub OAuth app at https://github.com/settings/developers
   with callback URL https://<project-ref>.supabase.co/auth/v1/callback, then to
   enable the GitHub provider in Supabase > Authentication > Providers with that
   client id and secret. Wait for my "done".
4. Ask me for the Project URL and the publishable (anon) key from
   Project Settings > API. Never use the secret/service_role key. Copy
   .env.example to .env and web/.env.example to web/.env and fill in
   VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in both.
5. Run `pnpm install` and `pnpm build` to check everything compiles.
6. Tell me to start the app (`pnpm tauri dev`), open Settings > Account and click
   "Sign in with GitHub". A team is created automatically on first sign-in.
7. Finish with a short summary of what is configured.
```

## Manual

### 1. New Supabase project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. New project:
   - **Name**: `vibemind`
   - **Database password**: generate a strong password and store it in a password
     manager (it cannot be recovered).
   - **Region**: the one closest to you.
   - **Pricing plan**: Free
3. Wait about 2 minutes until the project is ready.

### 2. Apply the schema

Apply every file in `supabase/migrations/` in filename order (0001, 0002, ...).
Either with the Supabase CLI:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

or by pasting each file in the **SQL Editor** and running it, in order.

Check in the **Table Editor** that at least `teams`, `team_members`,
`team_invites`, `workspaces`, `tasks` and `skills` exist, and in
**Database → Publications → `supabase_realtime`** that `tasks` and `workspaces`
are enabled.

### 3. Create a GitHub OAuth app

On GitHub (not Supabase):

1. [github.com/settings/developers](https://github.com/settings/developers) → New
   OAuth App
2. Fill in:
   - **Application name**: `Vibemind`
   - **Homepage URL**: your fork's URL or your own domain
   - **Authorization callback URL**:
     `https://<project-ref>.supabase.co/auth/v1/callback` (the project ref is in
     Supabase → Project Settings → General → Reference ID)
3. Register the application.
4. Copy the **Client ID**.
5. **Generate a new client secret** and copy it (you only see it once).

### 4. Enable the GitHub provider in Supabase

1. Supabase → Authentication → Providers → **GitHub**
2. Enable it.
3. Paste the **Client ID** and **Client Secret**.
4. The **Redirect URL** (read-only) matches what you entered on GitHub.
5. Save.

### 5. Local env vars

In the Vibemind repo:

```bash
cp .env.example .env
cp web/.env.example web/.env
```

Fill in both files:

- `VITE_SUPABASE_URL`: Supabase → Project Settings → API → Project URL
  (`https://<project-ref>.supabase.co`, no `/rest/v1/` suffix)
- `VITE_SUPABASE_ANON_KEY`: same screen, the publishable (anon) key. **Never** use
  the secret/service_role key; it bypasses RLS and does not belong in a client.

`.env` files are in `.gitignore`, so these values never end up in git.

### 6. Sign in

Start the app (`pnpm tauri dev`), open **Settings → Account** and click **Sign in
with GitHub**. On first sign-in a team is created for you automatically
(`0006_auto_team.sql`), and you become its owner. Invite teammates from the web
app with a one-time link.
