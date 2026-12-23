import Constants from "expo-constants";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { Linking, View } from "react-native";
import { verificationStatus, type Verification } from "@web/coach/club/clubService";
import { deleteMyAccount } from "@web/setup/setupService";
import { useAction } from "@/auth/useAction";
import { mayChooseScope } from "@/calendar/calendarService";
import { TERMS, PRIVACY } from "@/auth/legal";
import { Group, GroupButton, GroupChoice, GroupLink, GroupStack, GroupToggle } from "@/design/Grouped";
import { Hint, useHints } from "@/design/Hint";
import { Page } from "@/design/Page";
import { Segmented } from "@/design/Segmented";
import { useTheme, type Appearance } from "@/design/theme";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { pace } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { distanceUnit, helperText, selfieByDefault, waterScope } from "@/lib/prefs";
import { useSession } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import { usePostEvents } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { currentViewer } from "@/lib/viewer";
import { Confirm } from "@/shell/Confirm";
import { replayTour } from "@/tour/tourState";
import { isAppAdmin, loadMine } from "./settingsService";

const SUPPORT = "support@rowingpals.com";
const EXAMPLE_SPLIT = 118_700;
const APPEARANCES: readonly { value: Appearance; label: string; detail: string }[] = [
  { value: "dark", label: "Dark mode", detail: "Reduce glare in low light." },
  { value: "light", label: "Light mode", detail: "Higher contrast in daylight." },
  { value: "system", label: "Match phone", detail: "Switches with your phone’s light or dark setting." },
];
const VERIFICATION: Record<Verification, string> = { none: "Not verified", pending: "Waiting", declined: "Not approved", verified: "Verified" };

async function load() {
  const [viewer, mine, admin] = await Promise.all([currentViewer(), loadMine(), isAppAdmin().catch(() => false)]);
  const verification = viewer.clubRole === "owner" && viewer.clubId ? await verificationStatus(getSupabase()).catch(() => "none" as const) : null;
  return { viewer, isPrivate: mine.isPrivate, admin, verification };
}

export function SettingsScreen() {
  const { appearance, setAppearance } = useTheme();
  const { display, setDisplay } = usePaceDisplay();
  const [unit, setUnit] = distanceUnit.use();
  const [selfie, setSelfie] = selfieByDefault.use();
  const [scope, setScope] = waterScope.use();
  const [, setHelper] = helperText.use();
  const hints = useHints();
  const { signOut, refresh } = useSession();
  const { busy, error: failed, run } = useAction();
  const { data, error, reload } = useLoad(useCallback(load, []));
  usePostEvents((event) => {
    if (event.kind === "clubChanged") void reload();
  });
  const [deleting, setDeleting] = useState(false);
  const viewer = data?.viewer;
  const isCox = viewer?.side === "cox" && !mayChooseScope(viewer);
  const choosesBoats = viewer?.isRower && viewer.clubId && (mayChooseScope(viewer) || viewer.side === "cox");
  const version = Constants.expoConfig?.version ?? "1.0";
  const build = Constants.expoConfig?.android?.versionCode ?? 1;
  const problem = failed ?? error;
  return (
    <Page title="Settings">
      {problem ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{problem}</Txt> : null}
      <Group header="Appearance">
        {APPEARANCES.map((choice) => <GroupChoice key={choice.value} label={choice.label} detail={choice.detail} selected={appearance === choice.value} onPress={() => setAppearance(choice.value)} />)}
      </Group>
      {viewer?.clubRole === "owner" && viewer.clubName ? (
        <View style={{ gap: space.tight }}>
          <Group header="Your club">
            <GroupLink label="Club name" value={viewer.clubName} onPress={() => router.push("/settings/club-name")} />
            <GroupLink label="Verification" detail="A tag that shows your club is the real one" value={VERIFICATION[data?.verification ?? "none"]} onPress={() => router.push("/settings/verification")} />
          </Group>
          <Hint>Only the club’s owner sees this. Everything else about the club is in Manage club.</Hint>
        </View>
      ) : null}
      {choosesBoats ? (
        <Group header="Boats">
          <GroupStack label={isCox ? "Boats in Calendar" : "Water sessions in Calendar"} detail={isCox ? "Just the boat you’re in, or every boat going out." : "Just the ones you’re in, or every water session in the club."}>
            <Segmented label="Boats in Calendar" options={isCox ? ["Only my boat", "Every boat"] : ["Mine", "Whole club"]} selected={scope === "mine" ? 0 : 1} onSelect={(index) => setScope(index === 0 ? "mine" : "club")} />
          </GroupStack>
        </Group>
      ) : null}
      <Group header="Units and display">
        <GroupStack label="Leaderboard distance" detail="Volume rankings only; everything else is metres.">
          <Segmented label="Leaderboard distance" options={["Metres", "km"]} selected={unit === "metres" ? 0 : 1} onSelect={(index) => setUnit(index === 0 ? "metres" : "kilometres")} />
        </GroupStack>
        <GroupStack label="Average shown as" detail={display === "split" ? `${pace(EXAMPLE_SPLIT, "split")} /500m` : pace(EXAMPLE_SPLIT, "watts")}>
          <Segmented label="Average shown as" options={["Split", "Watts"]} selected={display === "split" ? 0 : 1} onSelect={(index) => setDisplay(index === 0 ? "split" : "watts")} />
        </GroupStack>
      </Group>
      {viewer?.isRower !== false ? (
        <View style={{ gap: space.tight }}>
          <Group header="Logging"><GroupToggle label="Selfie with each session" detail="The front camera takes you with the monitor photo." value={selfie === "on"} onChange={(on) => setSelfie(on ? "on" : "off")} /></Group>
          <Hint>You can still turn it on or off on the Log screen for one session.</Hint>
        </View>
      ) : null}
      <View style={{ gap: space.tight }}>
        <Group header="Privacy"><GroupLink label="Profile visibility" value={data ? (data.isPrivate ? "Private" : "Public") : ""} onPress={() => router.push("/settings/visibility")} /></Group>
        <Hint>Your club’s coaches can always see your training, age and bodyweight.</Hint>
      </View>
      <Group header="Account">
        <GroupLink label="Edit profile" detail="Name, gender, level and weekly target" onPress={() => router.push("/settings/profile")} />
        {viewer?.isRower !== false ? <GroupLink label="Your bests" detail="Your 2k, 5k and others, for your predictions" onPress={() => router.push("/settings/bests")} /> : null}
        <GroupButton title="Log out" disabled={busy} onPress={() => void run(signOut)} />
      </Group>
      {data?.admin ? <Group header="Admin"><GroupLink label="Club verifications" detail="Approve or decline the verified tag" onPress={() => router.push("/settings/verifications")} /></Group> : null}
      <Group header="Help">
        <GroupToggle label="Helper text" detail="Tips and explanations under sections and forms." value={hints} onChange={(on) => setHelper(on ? "on" : "off")} />
        <GroupLink label="Show the tour again" detail="A quick look round the main parts of the app." onPress={() => {
          router.dismissAll();
          replayTour();
        }} />
        <GroupLink label="Contact us" onPress={() => void run(() => Linking.openURL(`mailto:${SUPPORT}`).then(() => undefined, () => {
          throw new Error(`Couldn’t open your email app. Write to ${SUPPORT}.`);
        }))} />
        <GroupLink label="Terms of Service" onPress={() => void WebBrowser.openBrowserAsync(TERMS)} />
        <GroupLink label="Privacy Policy" onPress={() => void WebBrowser.openBrowserAsync(PRIVACY)} />
      </Group>
      <Group footer="Deleting your account removes every session, photo and comment permanently."><GroupButton title="Delete account" destructive disabled={busy} onPress={() => setDeleting(true)} /></Group>
      <Txt kind="meta" colour="inkSecondary" style={{ textAlign: "center" }}>{`Rowing Pals ${version} (${build})`}</Txt>
      {deleting ? (
        <Confirm title="Delete your account?" body="This permanently deletes your account and everything you’ve posted. This can’t be undone." action="Delete" onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteMyAccount(getSupabase());
            await refresh();
          }} />
      ) : null}
    </Page>
  );
}
