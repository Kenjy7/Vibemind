import { invoke } from "./tauri";

export interface FsEntry {
  name: string;
  path: string;
  isDir: boolean;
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
