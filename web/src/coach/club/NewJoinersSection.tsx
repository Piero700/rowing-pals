// Club › New joiners (decision 137, draft J): rowers who joined in the last 14 days, each with Pick a squad, so in
// September the novice captain puts freshers in a squad here instead of searching Members. Picking a squad adds them to
// it with the existing set_squad_members; picking it again takes them out. Rowers can be in more than one squad.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { getSupabase } from "../../lib/supabase";
import { loadClubMembers, loadSquads, setSquadMembers, type ClubPerson, type ClubSquad } from "./clubService";
import { joinedText, newJoiners, NEW_JOINER_DAYS } from "./committeeService";
import "../fleet/fleet.css";

function SquadChip({ person, squads, busy, onToggle }: { person: ClubPerson; squads: readonly ClubSquad[]; busy: boolean; onToggle: (squad: ClubSquad) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const inSquads = squads.filter((s) => s.memberIds.includes(person.id));

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    menu.current?.querySelector<HTMLElement>('[role="menuitemcheckbox"]')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const onMenuKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      chip.current?.focus();
      return;
    }
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };

  const label = inSquads.length === 0 ? "Pick a squad" : inSquads.map((s) => s.name).join(", ");
  return (
    <div className="cf-chip-wrap" ref={wrap}>
      <div className={inSquads.length > 0 ? "cf-chip cf-chip-set" : "cf-chip"}>
        <button ref={chip} type="button" className="cf-chip-button" aria-haspopup="menu" aria-expanded={open} disabled={busy || squads.length === 0}
          aria-label={`${person.displayName}’s squad: ${label}`} onClick={() => setOpen((o) => !o)}>
          <span className="cf-chip-text">{label}</span>
        </button>
      </div>
      {open && (
        <div className="cf-menu" role="menu" aria-label={`Squads for ${person.displayName}`} ref={menu} onKeyDown={onMenuKey}>
          {squads.map((s) => (
            <button key={s.id} type="button" role="menuitemcheckbox" aria-checked={s.memberIds.includes(person.id)} className="cf-menu-item" tabIndex={-1}
              onClick={() => {
                setOpen(false);
                chip.current?.focus();
                onToggle(s);
              }}>
              <span className="cf-chip-text">{s.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function NewJoinersSection({ clubId, client, now, onChanged }: {
  clubId: string;
  client?: SupabaseClient;
  /** Today; the real clock when not given. */
  now?: Date;
  /** A squad changed: the Squads section reads again. */
  onChanged?: () => void;
}) {
  const [joiners, setJoiners] = useState<ClubPerson[] | null>(null);
  const [squads, setSquads] = useState<ClubSquad[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [members, list] = await Promise.all([loadClubMembers(sb, clubId), loadSquads(sb, clubId)]);
      if (token !== latest.current) return;
      setJoiners(newJoiners(members, now ?? new Date()));
      setSquads(list);
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load new joiners. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId, now]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  async function toggle(person: ClubPerson, squad: ClubSquad) {
    setBusy(person.id);
    setSaveError(null);
    const members = squad.memberIds.includes(person.id) ? squad.memberIds.filter((id) => id !== person.id) : [...squad.memberIds, person.id];
    try {
      await setSquadMembers(client ?? getSupabase(), squad.id, members);
      setSquads((list) => list.map((s) => (s.id === squad.id ? { ...s, memberIds: members } : s)));
      onChanged?.();
    } catch (e) {
      setSaveError(`Couldn’t change ${squad.name}. ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="cl-joiners">
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      {joiners === null && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {joiners !== null && <p className="cl-note num">{`Last ${NEW_JOINER_DAYS} days · ${joiners.length}`}</p>}
      {joiners !== null && (
        <div className="cm-list cl-list">
          {joiners.length === 0 && <p className="cm-empty">{`Nobody has joined in the last ${NEW_JOINER_DAYS} days.`}</p>}
          {joiners.map((p) => (
            <div key={p.id} className="cl-row">
              <span className="cm-name">{p.displayName}</span>
              <span className="cl-faint num">{joinedText(p.clubJoinedAt!, now ?? new Date())}</span>
              <span className="cl-value"><SquadChip person={p} squads={squads} busy={busy === p.id} onToggle={(s) => void toggle(p, s)} /></span>
            </div>
          ))}
        </div>
      )}
      {joiners !== null && joiners.length > 0 && squads.length === 0 && <p className="cl-note">Make a squad in Squads to put new joiners in one.</p>}
      {saveError && <p className="cal-error" role="alert">{saveError}</p>}
    </div>
  );
}
