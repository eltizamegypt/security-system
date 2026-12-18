"use client";

import { useState,type ReactNode } from "react";

export default function TypableCount({
  className, display, initial, max, onCommit,
}: {
  className: string;
  display: ReactNode;
  initial: string;
  max: number;
  onCommit: (n: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  function commit() {
    setEditing(false);
    if (text.trim() === "") return;
    const n = parseInt(text, 10);
    if (Number.isNaN(n)) return;
    onCommit(Math.min(Math.max(0, n), max));
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => { setText(initial); setEditing(true); }}
        className={className + " flex items-center justify-center"}
      >
        {display}
      </button>
    );
  }

  return (
    <input
      autoFocus
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 4))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      className={className}
    />
  );
}
