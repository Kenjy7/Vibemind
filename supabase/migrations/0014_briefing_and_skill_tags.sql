-- Projectbriefing per workspace + tags op skills.
--
-- 1. `workspaces.briefing` — de stack/conventies/do-nots die vóór elke
--    geïnjecteerde prompt meegaan. Dit is een project-eigenschap: "wij gebruiken
--    server actions" is op elke machine waar, dus het hoort bij het team en niet
--    bij één laptop. Daarom synct het WEL, terwijl `cwd` dat bewust niet doet —
--    dat is een pad dat per machine verschilt.
--
--    Wat NIET synct: runs, checkpoints en verify-uitslagen (die verwijzen naar
--    pane-id's, git-refs en lokale paden, en output-snapshots kunnen fragmenten
--    van terminaluitvoer bevatten), en de verify-commando's zelf. Een check is
--    een commando dat op jouw machine uitgevoerd wordt; zou het van de server
--    komen, dan kon een teamlid code op jouw machine laten draaien zodra het
--    controleren op "automatisch" staat. Die blijven dus lokaal.
--
-- 2. `skills.tags` — het tag-vocabulaire uit src/types.ts bestond alleen in het
--    geheugen: de schijf-serialisatie in Rust kende `tags` niet en deze tabel had
--    er geen kolom voor. Eigen skills verloren hun tags dus bij elke
--    round-trip. text[] zodat filteren in SQL mogelijk blijft.
--
-- Geen nieuwe RLS-policies nodig: het zijn kolommen op tabellen waarvan de
-- policies al op `is_team_member(...) and has_app_access()` staan (0012/0013).
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. Projectbriefing
-- ---------------------------------------------------------------------------

alter table public.workspaces
  add column if not exists briefing text;

alter table public.workspaces
  add column if not exists briefing_enabled boolean not null default false;

comment on column public.workspaces.briefing is
  'Projectbriefing (Engels) die vóór elke geïnjecteerde prompt meegaat. Team-breed, i.t.t. cwd.';

-- ---------------------------------------------------------------------------
-- 2. Skill-tags
-- ---------------------------------------------------------------------------

alter table public.skills
  add column if not exists tags text[] not null default '{}';

comment on column public.skills.tags is
  'Vast vocabulaire uit src/types.ts SKILL_TAGS. Onbekende waarden worden client-side gefilterd.';
