import { create } from "zustand";

import {
  addAccount,
  listAccounts,
  removeAccount,
  renameAccount,
  setAccountKey,
  setActiveAccount,
  type Account,
  type AccountKind,
  type Provider,
} from "../lib/accounts";

// Alleen account-metadata (labels, actief, kind) — key-values blijven in Rust.

interface AccountsState {
  accounts: Account[];
  loaded: boolean;
}

interface AccountsActions {
  refresh: () => Promise<void>;
  add: (provider: Provider, label: string, kind: AccountKind) => Promise<Account>;
  rename: (id: string, label: string) => Promise<void>;
  remove: (id: string, deleteConfigDir: boolean) => Promise<void>;
  setKey: (id: string, value: string) => Promise<void>;
  setActive: (id: string) => Promise<void>;
}

export const useAccountsStore = create<AccountsState & AccountsActions>(
  (set, get) => ({
    accounts: [],
    loaded: false,

    refresh: async () => {
      try {
        set({ accounts: await listAccounts(), loaded: true });
      } catch {
        // Niet in Tauri (web-fallback) — accounts-beheer is dan niet beschikbaar.
        set({ loaded: true });
      }
    },

    add: async (provider, label, kind) => {
      const account = await addAccount(provider, label, kind);
      await get().refresh();
      return account;
    },

    rename: async (id, label) => {
      await renameAccount(id, label);
      await get().refresh();
    },

    remove: async (id, deleteConfigDir) => {
      await removeAccount(id, deleteConfigDir);
      await get().refresh();
    },

    setKey: async (id, value) => {
      await setAccountKey(id, value);
      await get().refresh();
    },

    setActive: async (id) => {
      await setActiveAccount(id);
      await get().refresh();
    },
  })
);
