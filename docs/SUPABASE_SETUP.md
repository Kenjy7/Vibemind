# Supabase setup voor Vibemind multi-user

Eenmalige setup-stappen. Verwacht ~30 minuten.

## 1. Nieuw Supabase-project

1. Ga naar [app.supabase.com](https://app.supabase.com) en log in
2. New project:
   - **Name**: `vibemind`
   - **Database password**: genereer een sterk wachtwoord en **bewaar in 1Password** (geen recovery mogelijk!)
   - **Region**: `West EU (Frankfurt)` of `West EU (Ireland)` — dichtstbij voor BE
   - **Pricing plan**: Free
3. Wacht ~2 min tot het project klaarstaat

## 2. Schema toepassen

1. Open **SQL Editor** (linker sidebar)
2. New query
3. Plak de volledige inhoud van `supabase/migrations/0001_initial.sql`
4. Run (Cmd+Enter)
5. Check op errors. Bij `relation already exists`: schema is al toegepast (idempotent).

Verifieer in **Table Editor**: je moet zien staan:
- `teams`
- `team_members`
- `team_invites`
- `workspaces`
- `tasks`

En in **Database → Publications** → `supabase_realtime`: `tasks` en `workspaces` moeten aangevinkt staan.

## 3. GitHub OAuth App aanmaken

Op GitHub (niet Supabase):

1. [github.com/settings/developers](https://github.com/settings/developers) → New OAuth App
2. Invullen:
   - **Application name**: `Vibemind`
   - **Homepage URL**: `https://github.com/<jij>/vibemind` (of je toekomstige PWA-domein)
   - **Authorization callback URL**: `https://<project-ref>.supabase.co/auth/v1/callback`
     - `<project-ref>` vind je in Supabase → Project Settings → General → Reference ID
3. Register application
4. **Client ID**: kopieer
5. **Generate a new client secret**: kopieer (zie je maar één keer!)

## 4. GitHub provider in Supabase aanzetten

1. Supabase → Authentication → Providers → **GitHub**
2. Enabled aanvinken
3. **Client ID**: plak in
4. **Client Secret**: plak in
5. **Redirect URL** (read-only) = wat je net in GitHub hebt ingevuld
6. Save

## 5. Lokale env-vars

In de Vibemind-repo:

```bash
cp .env.example .env
```

Bewerk `.env` en vul in:

- `VITE_SUPABASE_URL`: vind in Supabase → Project Settings → API → Project URL
  - Vorm: `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY`: zelfde scherm → `anon public` key (lang JWT)
  - **Niet** de `service_role` key gebruiken — die hoort nooit in de client

`.env` staat in `.gitignore`, dus deze waarden raken niet in git.

## 6. Verifieer connectie (optioneel)

In een Vibemind dev-build:

```ts
import { supabase } from "./lib/supabase";
const { data, error } = await supabase.auth.getSession();
console.log({ data, error });
```

Verwacht: `{ data: { session: null }, error: null }` (nog niet ingelogd, maar wel reachable).

## 7. Eerste team handmatig zaaien (voor dev)

Voor dev-test maak je via SQL editor een team:

```sql
-- Vervang door je eigen auth user id (te vinden via Authentication → Users
-- nadat je éénmaal hebt ingelogd via GitHub).
insert into public.teams (name, created_by)
values ('Jukecoding', '<jouw-auth-user-id>');
```

De `teams_creator_owner` trigger zet jou automatisch als `owner`-member.

## Klaar

Na deze stappen kan fase 2 (desktop sync layer) beginnen.
