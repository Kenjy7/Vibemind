// Sessie-only geheugen van accounts die recent een gebruikslimiet raakten.
// Voorkomt dat auto-wissel (LimitController) in een A→B→A-pingpong belandt:
// een net-gelimiteerd account is 30 minuten geen wisselkandidaat. Bewust niet
// gepersisteerd — na een herstart is opnieuw proberen prima.

const LIMITED_COOLDOWN_MS = 30 * 60 * 1000;

const limitedUntil = new Map<string, number>();

export function markLimited(accountId: string) {
  limitedUntil.set(accountId, Date.now() + LIMITED_COOLDOWN_MS);
}

export function isLimited(accountId: string): boolean {
  return (limitedUntil.get(accountId) ?? 0) > Date.now();
}
