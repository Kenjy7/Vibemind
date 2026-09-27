import { useEffect, useMemo, useRef, useState } from "react";

import { useStore } from "../store";
import { startRun } from "../lib/runner";
import type { Skill } from "../types";

interface Props {
  onClose: () => void;
}

function score(skill: Skill, q: string): number {
  const name = skill.name.toLowerCase();
  const desc = skill.description.toLowerCase();
  const cat = skill.category.toLowerCase();
  if (name.startsWith(q)) return 100;
  if (name.includes(q)) return 50;
  if (cat.includes(q)) return 20;
  if (desc.includes(q)) return 10;
  return 0;
}

export function SkillPicker({ onClose }: Props) {
  const skills = useStore((s) => s.skills);
  const focusedPaneId = useStore((s) => s.focusedPaneId);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return skills.slice(0, 50);
    return skills
      .map((s) => ({ s, score: score(s, q) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 50)
      .map(({ s }) => s);
  }, [skills, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${selectedIdx}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  function commit(skill: Skill | undefined) {
    if (!skill) return;
    if (!focusedPaneId) {
      onClose();
      return;
    }
    // Via startRun, zodat ook een skill uit het palet een checkpoint en een
    // journaalregel krijgt.
    void startRun({
      paneId: focusedPaneId,
      source: "skill",
      sourceId: skill.id,
      label: skill.name,
      body: skill.body,
    });
    onClose();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, matches.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      commit(matches[selectedIdx]);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal--picker"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <input
          className="picker__input"
          placeholder={
            focusedPaneId
              ? "Search skills — Enter to inject"
              : "No pane focused — click one first"
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <div className="picker__list" ref={listRef}>
          {matches.length === 0 && (
            <div className="picker__empty">No matching skills</div>
          )}
          {matches.map((skill, idx) => (
            <button
              key={skill.id}
              type="button"
              data-idx={idx}
              className={`picker__row ${
                idx === selectedIdx ? "picker__row--active" : ""
              }`}
              onMouseEnter={() => setSelectedIdx(idx)}
              onClick={() => commit(skill)}
            >
              <div className="picker__row-main">
                <span className="picker__name">{skill.name}</span>
                {skill.badge && (
                  <span className="picker__badge">{skill.badge}</span>
                )}
              </div>
              <div className="picker__desc">{skill.description}</div>
              <div className="picker__cat">{skill.category}</div>
            </button>
          ))}
        </div>
        <div className="picker__footer">
          <span>↑↓ navigate</span>
          <span>↵ inject</span>
          <span>esc cancel</span>
        </div>
      </div>
    </div>
  );
}
