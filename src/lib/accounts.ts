import { invoke } from "./tauri";

// Provider-accounts: meerdere API-keys of abonnement-logins per provider.
// Alleen metadata komt naar de frontend — key-values blijven in Rust
// (secrets.env), zie src-tauri/src/lib.rs.

export type Provider = "anthropic" | "openai" | "deepseek";
export type AccountKind = "api-key" | "login";

export interface Account {
  id: string;
  provider: Provider;
  label: string;
  kind: AccountKind;
  active: boolean;
  hasKey: boolean;
}

export interface ProviderInfo {
  label: string;
  canonicalEnv: string;
  hint: string;
  // Abonnement-login via de CLI (claude /login, codex login) ondersteund?
  supportsLogin: boolean;
  loginCommand?: string;
  loginHint?: string;
}

export const PROVIDERS: Record<Provider, ProviderInfo> = {
  anthropic: {
    label: "Anthropic",
    canonicalEnv: "ANTHROPIC_API_KEY",
    hint: "For Claude Code agents. console.anthropic.com → API keys.",
    supportsLogin: true,
    loginCommand: "claude",
    loginHint: "Run /login in the pane to connect this Claude subscription.",
  },
  openai: {
    label: "OpenAI",
    canonicalEnv: "OPENAI_API_KEY",
    hint: "For Aider and voice input. platform.openai.com → API keys.",
    supportsLogin: true,
    loginCommand: "codex login",
    loginHint: "Codex signs in through your ChatGPT account in the browser.",
  },
  deepseek: {
    label: "DeepSeek",
    canonicalEnv: "DEEPSEEK_API_KEY",
    hint: "For Aider · DeepSeek. platform.deepseek.com → API keys.",
    supportsLogin: false,
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as Provider[];

// Welke provider hoort bij het commando van een pane? Gebruikt om na een
// account-switch de getroffen panes te vinden en om limit-meldingen aan een
// provider te koppelen.
export function providerForCommand(command: string): Provider | null {
  const cmd = command.trim().toLowerCase();
  if (!cmd) return null;
  if (cmd.startsWith("claude")) return "anthropic";
  if (cmd.startsWith("codex")) return "openai";
  if (cmd.startsWith("aider")) {
    return cmd.includes("deepseek") ? "deepseek" : "openai";
  }
  return null;
}

// Koppel de credential-opslag in Rust aan de ingelogde Vibemind-gebruiker,
// zodat accounts/keys per gebruiker gescheiden blijven op één machine.
// null = scope wissen (uitgelogd). Faalt stil buiten Tauri (web-fallback).
export async function setCredentialScope(userId: string | null): Promise<void> {
  try {
    await invoke("set_credential_scope", { userId });
  } catch {
    /* niet in Tauri */
  }
}

export function listAccounts(): Promise<Account[]> {
  return invoke<Account[]>("list_accounts");
}

export function addAccount(
  provider: Provider,
  label: string,
  kind: AccountKind
): Promise<Account> {
  return invoke<Account>("add_account", { provider, label, kind });
}

export function renameAccount(id: string, label: string): Promise<void> {
  return invoke("rename_account", { id, label });
}

export function removeAccount(
  id: string,
  deleteConfigDir: boolean
): Promise<void> {
  return invoke("remove_account", { id, deleteConfigDir });
}

export function setAccountKey(id: string, value: string): Promise<void> {
  return invoke("set_account_key", { id, value });
}

export function setActiveAccount(id: string): Promise<void> {
  return invoke("set_active_account", { id });
}
