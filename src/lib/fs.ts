import { invoke } from "./tauri";

export interface FsEntry {
  name: string;
  path: string;
  isDir: boolean;
}

// Registreer de toegestane workspace-roots in de Rust-backend. De fs-commands
// weigeren elk pad buiten deze mappen, dus dit moet aangeroepen worden vóór de
// bestandenverkenner of editor iets leest/schrijft.
export function registerFsRoots(roots: string[]): Promise<void> {
  return invoke("register_fs_roots", { roots });
}

export async function readDir(path: string): Promise<FsEntry[]> {
  const raw = await invoke<{ name: string; path: string; is_dir: boolean }[]>(
    "read_dir",
    { path }
  );
  return raw.map((e) => ({ name: e.name, path: e.path, isDir: e.is_dir }));
}

export function readTextFile(path: string): Promise<string> {
  return invoke<string>("read_text_file", { path });
}

export function writeTextFile(path: string, content: string): Promise<void> {
  return invoke("write_text_file", { path, content });
}
