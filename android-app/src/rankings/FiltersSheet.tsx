import { View } from "react-native";
import { Pill, TextButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { Segmented } from "@/design/Segmented";
import { Sheet } from "@/design/Sheet";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useState, type ReactNode } from "react";
import type { Viewer } from "@/lib/viewer";
import { filtersText, groupLabel, ownFilters, type Filters } from "./filters";

const GENDERS = ["M", "F", null] as const;
const LEVELS = ["senior", "novice", null] as const;
const SCOPES = ["club", "following"] as const;

/** The button naming who a board is showing, and the panel to change it. */
export function FiltersButton({ filters, viewer, onChange }: { filters: Filters; viewer: Viewer | null; onChange: (filters: Filters) => void }) {
  const [open, setOpen] = useState(false);
  const own = viewer ? ownFilters(viewer) : null;
  const group = own ? groupLabel(own).toLowerCase() : "";
  return (
    <View style={{ alignSelf: "flex-start", flexShrink: 1 }}>
      <Pill icon="filter" title={filtersText(filters)} label={`Filters: ${filtersText(filters)}`} onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Filters" onClose={() => setOpen(false)}>
          <Axis title="Gender"><Segmented label="Gender" options={["Men", "Women", "All"]} selected={GENDERS.indexOf(filters.gender)} onSelect={(i) => onChange({ ...filters, gender: GENDERS[i] })} /></Axis>
          <Axis title="Level"><Segmented label="Level" options={["Senior", "Novice", "All"]} selected={LEVELS.indexOf(filters.level)} onSelect={(i) => onChange({ ...filters, level: LEVELS[i] })} /></Axis>
          <Axis title="Rowers"><Segmented label="Rowers" options={["My club", "Following"]} selected={SCOPES.indexOf(filters.scope)} onSelect={(i) => onChange({ ...filters, scope: SCOPES[i] })} /></Axis>
          {viewer ? <Hint>{`Opens on your own group: ${group} in ${viewer.clubName ?? "your club"}.`}</Hint> : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {own ? <TextButton title="Reset" onPress={() => onChange(own)} /> : <View />}
            <TextButton title="Done" onPress={() => setOpen(false)} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

function Axis({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: space.tight }}><Txt kind="metaStrong">{title}</Txt>{children}</View>;
}
