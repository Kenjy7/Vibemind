import { invoke } from "./tauri";

// Names of the keys present in secrets.env (values stay in Rust, never sent up).
export function listSecretKeys(): Promise<string[]> {
  return invoke<string[]>("list_secret_keys");
}

// Upsert (empty value removes) an API key. Spawned agents pick it up immediately.
export function setSecret(key: string, value: string): Promise<void> {
  return invoke("set_secret", { key, value });
}
