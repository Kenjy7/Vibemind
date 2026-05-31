import { useMemo } from "react";
import { Mosaic, MosaicWindow } from "react-mosaic-component";
import "react-mosaic-component/react-mosaic-component.css";

import { useStore } from "../store";
import { TerminalPane } from "./TerminalPane";

export function PaneGrid() {
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const workspaces = useStore((s) => s.workspaces);
  const allPanes = useStore((s) => s.panes);
  const setLayout = useStore((s) => s.setLayout);
  const addPane = useStore((s) => s.addPane);

  const workspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId),
    [workspaces, activeWorkspaceId]
  );
  const panes = useMemo(
    () =>
      workspace ? allPanes.filter((p) => p.workspaceId === workspace.id) : [],
    [allPanes, workspace?.id]
  );

  if (!workspace) {
    return (
      <div className="grid-empty">
        <h2>No workspace selected</h2>
        <p>Create a workspace on the left to start spawning Claude sessions.</p>
      </div>
    );
  }

  if (!workspace.layout || panes.length === 0) {
    if (!workspace.cwd) {
      return (
        <div className="grid-empty">
          <h2>{workspace.name}</h2>
          <p className="muted">
            Geen lokale folder gekoppeld voor deze workspace.
          </p>
          <p className="muted">
            Klik op het <strong>📁</strong> icoon naast de workspace-naam in de
            sidebar om een folder te kiezen. Daarna kan je Claude-panes
            spawnen.
          </p>
        </div>
      );
    }
    return (
      <div className="grid-empty">
        <h2>{workspace.name}</h2>
        <p className="muted">{workspace.cwd}</p>
        <button
          className="btn btn--primary"
          onClick={() => addPane(workspace.id, { command: "claude" })}
        >
          + Spawn Claude pane
        </button>
        <button
          className="btn"
          onClick={() => addPane(workspace.id, { command: "", title: "shell" })}
        >
          + Spawn plain shell
        </button>
      </div>
    );
  }

  return (
    <div className="grid-wrap">
      <Mosaic<string>
        renderTile={(id, path) => {
          const pane = panes.find((p) => p.id === id);
          return (
            <MosaicWindow<string>
              path={path}
              title={pane?.title ?? "pane"}
              toolbarControls={<span />}
              draggable={false}
            >
              <TerminalPane paneId={id} />
            </MosaicWindow>
          );
        }}
        value={workspace.layout}
        onChange={(next) => setLayout(workspace.id, next)}
        className="mosaic-blueprint-theme vibemind-mosaic"
      />
    </div>
  );
}
