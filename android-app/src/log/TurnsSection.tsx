import { useState } from "react";
import { View } from "react-native";
import { IconButton, PrimaryButton } from "@/design/Buttons";
import { Group, GroupLink, GroupNote, GroupToggle } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { OptionSheet } from "@/design/Select";
import { Sheet } from "@/design/Sheet";
import { icon, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { duration, metres, pace } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { moveTurn, setInTurns, setRowers, turnOwners, turnsProblem, type Person, type Review } from "./review";
import { turnsIn, type Turn } from "./turns";

type Props = { review: Review; people: readonly Person[]; onChange: (change: (review: Review) => Review) => void };

/** Several people on one erg: who rowed, in what order, and which piece was whose. */
export function TurnsSection({ review, people, onChange }: Props) {
  const { display } = usePaceDisplay();
  const [choosing, setChoosing] = useState(false);
  const [moving, setMoving] = useState<Turn | null>(null);
  const nameOf = (id: string) => (id === review.me ? "You" : people.find((person) => person.id === id)?.name ?? "Rower");
  const problem = turnsProblem(review);
  const owners = turnOwners(review);
  const turns = turnsIn(review.pieces);
  return (
    <View style={{ gap: space.gap }}>
      <Group>
        <GroupToggle label="Rowed in turns" value={review.inTurns} onChange={(on) => onChange((r) => setInTurns(r, on))} />
        {review.inTurns ? <GroupLink label="Who rowed" value={review.rowers.map(nameOf).join(", ")} onPress={() => setChoosing(true)} /> : null}
      </Group>
      <Hint>Took turns on one erg? Put everyone in the order you went and each person gets their own post with their pieces.</Hint>
      {review.inTurns && problem ? <GroupNote error>{problem}</GroupNote> : null}
      {review.inTurns ? (
        <Group header="Pieces">
          {turns.map((turn, index) => {
            const owner = owners[index] ? nameOf(owners[index]) : "–";
            return (
              <Press key={turn.key} accessibilityLabel={`Piece ${index + 1}, ${metres(turn.distanceM)} in ${duration(turn.timeMs)}, rowed by ${owner}. Move to…`} onPress={() => setMoving(turn)}
                style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.listRow, paddingHorizontal: space.card }}>
                <Txt kind="label" colour="inkFaint" style={{ width: size.repColumn }}>{index + 1}</Txt>
                <View style={{ flex: 1 }}>
                  <Txt>{`${metres(turn.distanceM)} · ${duration(turn.timeMs)}`}</Txt>
                  <Txt kind="label" colour="inkSecondary">{pace(turn.splitMs, display)}</Txt>
                </View>
                <Txt colour="brand" numberOfLines={1} style={{ flexShrink: 1 }}>{owner}</Txt>
                <Icon name="chevronUpDown" size={icon.small} colour="inkFaint" />
              </Press>
            );
          })}
        </Group>
      ) : null}
      {choosing ? <RowersSheet review={review} people={people} nameOf={nameOf} onChange={onChange} onClose={() => setChoosing(false)} /> : null}
      {moving ? (
        <OptionSheet title={`${metres(moving.distanceM)} · ${duration(moving.timeMs)} was rowed by…`} options={review.rowers.map((id) => ({ value: id, name: nameOf(id) }))} value={owners[turns.findIndex((turn) => turn.key === moving.key)]}
          onChange={(rower) => onChange((r) => moveTurn(r, moving.key, rower))} onClose={() => setMoving(null)} />
      ) : null}
    </View>
  );
}

function RowersSheet({ review, people, nameOf, onChange, onClose }: Props & { nameOf: (id: string) => string; onClose: () => void }) {
  const { rowers } = review;
  const others = people.filter((person) => !rowers.includes(person.id));
  const put = (ids: readonly string[]) => onChange((r) => setRowers(r, ids));
  const up = (index: number) => put(rowers.map((id, i) => (i === index - 1 ? rowers[index] : i === index ? rowers[index - 1] : id)));
  return (
    <Sheet title="Who rowed" onClose={onClose}>
      <Group header="In the order you rowed" footer="Each piece goes to the next person in this list.">
        {rowers.map((id, index) => (
          <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.listRow, paddingLeft: space.card, paddingRight: space.tight }}>
            <Txt kind="label" colour="inkFaint" style={{ width: size.repColumn }}>{index + 1}</Txt>
            <Txt numberOfLines={1} style={{ flex: 1 }}>{nameOf(id)}</Txt>
            {index > 0 ? <View style={{ transform: [{ rotate: "180deg" }] }}><IconButton name="chevronDown" label={`Move ${nameOf(id)} up`} onPress={() => up(index)} /></View> : null}
            {id === review.me ? null : <IconButton name="close" label={`Take ${nameOf(id)} out`} colour="inkSecondary" onPress={() => put(rowers.filter((other) => other !== id))} />}
          </View>
        ))}
      </Group>
      {others.length > 0 ? (
        <Group header="Add a rower">
          {others.map((person) => (
            <Press key={person.id} accessibilityLabel={`Add ${person.name}`} onPress={() => put([...rowers, person.id])} style={{ flexDirection: "row", alignItems: "center", minHeight: size.row, paddingHorizontal: space.card }}>
              <Txt style={{ flex: 1 }}>{person.name}</Txt>
              <Icon name="plusCircle" colour="brand" />
            </Press>
          ))}
        </Group>
      ) : null}
      {people.length === 0 ? <Txt colour="inkSecondary">Nobody to add yet: clubmates who row, and friends who follow you back, appear here.</Txt> : null}
      <PrimaryButton title="Done" onPress={onClose} />
    </Sheet>
  );
}
