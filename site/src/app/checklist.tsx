"use client";

import { useEffect, useState } from "react";

export type Group = { id: string; title: string; items: { id: string; text: string; hint?: string }[] };

export default function Checklist({ groups }: { groups: Group[] }) {
  const [done, setDone] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem("hv-checklist");
      if (raw) setDone(JSON.parse(raw));
    } catch {}
  }, []);

  const toggle = (id: string) => {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    localStorage.setItem("hv-checklist", JSON.stringify(next));
  };

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const finished = groups.reduce((n, g) => n + g.items.filter((i) => done[i.id]).length, 0);

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${(finished / total) * 100}%` }} />
        </div>
        <span className="text-sm text-slate-400">
          {finished} / {total}
        </span>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {groups.map((g) => (
          <div key={g.id} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h3 className="mb-3 text-base font-semibold text-amber-300">{g.title}</h3>
            <ul className="space-y-3">
              {g.items.map((i) => (
                <li key={i.id}>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={!!done[i.id]}
                      onChange={() => toggle(i.id)}
                      className="mt-1 h-4 w-4 accent-amber-400"
                    />
                    <span className={done[i.id] ? "text-slate-500 line-through" : "text-slate-200"}>
                      {i.text}
                      {i.hint && <span className="mt-0.5 block text-xs text-slate-500 no-underline">{i.hint}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
