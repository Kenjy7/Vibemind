import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export interface SpawnArgs {
  cwd: string;
  command: string;
  cols: number;
  rows: number;
}

export async function spawnPty(args: SpawnArgs): Promise<string> {
  const result = await invoke<{ id: string }>("spawn_pty", {
    cwd: args.cwd,
    command: args.command,
    cols: args.cols,
    rows: args.rows,
  });
  return result.id;
}

export function writePty(id: string, data: string): Promise<void> {
  return invoke("write_pty", { id, data });
}

export function resizePty(id: string, cols: number, rows: number): Promise<void> {
  return invoke("resize_pty", { id, cols, rows });
}

export function killPty(id: string): Promise<void> {
  return invoke("kill_pty", { id });
}

export function onPtyData(id: string, handler: (chunk: string) => void): Promise<UnlistenFn> {
  return listen<string>(`pty:${id}:data`, (e) => handler(e.payload));
}

export function onPtyExit(id: string, handler: () => void): Promise<UnlistenFn> {
  return listen(`pty:${id}:exit`, () => handler());
}
