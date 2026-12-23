import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { normalised } from "@web/rules/username";
import { startingBirthDate } from "@/auth/SignInFlow";
import { useAction } from "@/auth/useAction";
import { UsernameNote, useUsernameFree } from "@/auth/UsernameNote";
import { TextButton } from "@/design/Buttons";
import { DateField } from "@/design/DateField";
import { Group, GroupField, GroupNote, GroupStack, GroupToggle } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { goBack, Page } from "@/design/Page";
import { Segmented } from "@/design/Segmented";
import { useColours } from "@/design/theme";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { tellPosts } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { SIDE_NAMES, SIDES } from "@/onboarding/Onboarding";
import { MyPicture } from "@/profile/MyPicture";
import { canSave, isJunior, loadMine, problemsIn, saveMine, type Details, type MyDetails } from "./settingsService";

export function EditProfile() {
  const colours = useColours();
  const { data, error } = useLoad(useCallback(loadMine, []));
  if (data) return <Form mine={data} />;
  return <Page title="Edit profile">{error ? <Txt colour="error">{error}</Txt> : <ActivityIndicator color={colours.ink} />}</Page>;
}

function Form({ mine }: { mine: MyDetails }) {
  const [details, setDetails] = useState(mine.details);
  const change = (values: Partial<Details>) => setDetails((held) => ({ ...held, ...values }));
  const isNewName = normalised(details.username) !== mine.details.username;
  const free = useUsernameFree(isNewName ? details.username : "");
  const { busy, error, run } = useAction();
  const problems = problemsIn(details);
  const save = () => run(async () => {
    await saveMine(mine.id, details, mine.details);
    // Names, levels and what this person may see are on every tab.
    tellPosts({ kind: "clubChanged" });
    goBack();
  });
  const birthDate = <DateField label="Date of birth" value={details.birthDate} onChange={(day) => change({ birthDate: day })} startAt={startingBirthDate()} max={new Date()} />;
  return (
    <Page title="Edit profile" action={<TextButton title="Save" busy={busy} disabled={!canSave(details, mine.details) || (isNewName && free === false)} onPress={() => void save()} />}>
      <View style={{ alignItems: "center", gap: space.tight }}>
        <MyPicture id={mine.id} name={details.name} />
        <Txt kind="meta" colour="inkSecondary">Tap your picture to change it</Txt>
      </View>
      {error ? <GroupNote error>{error}</GroupNote> : null}
      <View style={{ gap: space.tight }}>
        <Group>
          <GroupField label="Name" placeholder="Your name" value={details.name} onChangeText={(name) => change({ name })} autoCapitalize="words" />
          <GroupField label="Username" placeholder="username" value={details.username} onChangeText={(username) => change({ username })} autoCapitalize="none" autoCorrect={false} />
        </Group>
        {isNewName ? <UsernameNote text={details.username} free={free} /> : <Hint>People can find you by it, and you can sign in with it instead of your email.</Hint>}
      </View>
      <Group header="Account type">
        <GroupStack label="How you use Rowing Pals">
          <Segmented label="How you use Rowing Pals" options={["I row", "Coach only"]} selected={details.isRower ? 0 : 1} onSelect={(index) => change({ isRower: index === 0 })} />
        </GroupStack>
      </Group>
      {details.isRower ? (
        <>
          <Group header="Rankings" footer="Rankings compare you with rowers of the same gender and level. You can change your level at any time.">
            <GroupStack label="Gender"><Segmented label="Gender" options={["Male", "Female"]} selected={details.gender === "F" ? 1 : 0} onSelect={(index) => change({ gender: index === 1 ? "F" : "M" })} /></GroupStack>
            <GroupStack label="Level" detail="Novice means you’re in your first season."><Segmented label="Level" options={["Novice", "Senior"]} selected={details.level === "senior" ? 1 : 0} onSelect={(index) => change({ level: index === 1 ? "senior" : "novice" })} /></GroupStack>
            <GroupStack label="Side" detail="The side you row on in sweep boats, or Cox if you cox. Your coach sees it when seating you.">
              <Segmented label="Side" options={SIDE_NAMES} selected={SIDES.findIndex((side) => side === details.side)} onSelect={(index) => change({ side: SIDES[index] })} />
            </GroupStack>
          </Group>
          <View style={{ gap: space.tight }}>
            <Group header="About you">
              {birthDate}
              <GroupField label="Weight (kg)" placeholder="0" value={details.weight} onChangeText={(weight) => change({ weight })} keyboardType="decimal-pad" />
              {isJunior(details.birthDate) ? <GroupToggle label="Parent or guardian agrees" detail="Your coaches see your weight only when this is on." value={details.guardianAgrees} onChange={(guardianAgrees) => change({ guardianAgrees })} /> : null}
              <GroupField label="Weekly target (km)" placeholder="0" value={details.target} onChangeText={(target) => change({ target })} keyboardType="decimal-pad" />
            </Group>
            {[problems.birthDate, problems.weight, problems.target].map((text) => (text ? <GroupNote key={text} error>{text}</GroupNote> : null))}
            <Hint>Visible to you and your club’s coaches (under 18, your weight only with a parent’s or guardian’s OK). Bodyweight is used for watts per kilo. Any logged session counts towards your weekly target.</Hint>
          </View>
        </>
      ) : (
        <View style={{ gap: space.tight }}>
          <Group header="About you" footer="Visible only to you.">{birthDate}</Group>
          {problems.birthDate ? <GroupNote error>{problems.birthDate}</GroupNote> : null}
        </View>
      )}
    </Page>
  );
}
