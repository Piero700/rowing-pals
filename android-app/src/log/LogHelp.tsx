import { View } from "react-native";
import { Sheet } from "@/design/Sheet";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

const HELP: readonly [string, string][] = [
  ["One tap, two photos", "The shutter takes the monitor with the back camera, then turns to the front camera and takes you a moment later. Keep hold of the phone until it’s done both."],
  ["One at a time", "Choose One at a time to take the monitor first, then a second photo whenever you’re ready, before you post. It opens on the back camera for your surroundings, and flip turns it to your face. Skip it if you like. There’s no time limit, but closing the app loses the photos. The session still counts on leaderboards."],
  ["No selfie", "Turn Selfie off under the camera to take just the monitor photo this time. The session still counts on leaderboards."],
  ["Photograph the right screen", "On a Concept2 PM5, open Menu › Memory › View Detail for the piece. The app reads the table on that screen: time, metres, /500m and rate."],
  ["Keep it sharp", "Fill the frame with the screen, hold still, and avoid glare from lights above."],
  ["Several pieces", "Choose several photos from your library at once, or use Add another photo on the next screen. Each monitor photo becomes a piece, and the next screens of one workout join into it. If two photos belong together, tap Same workout as the piece above. Tap any photo to enlarge it."],
  ["Rowed in turns", "Sharing an erg? On the next screen switch on Rowed in turns, choose who rowed and in what order, and the pieces go round. Move any piece to someone else, then post once. Everyone gets their own post and can check their splits."],
  ["No photo?", "Enter session manually, or choose a monitor photo from your library. A library photo of the monitor counts like a live one, tests and leaderboards included; a typed-in session counts for your own totals and streak only."],
  ["Move the small photo", "Press and hold the small picture over the camera to put it in another corner."],
];

export function LogHelp({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Logging a workout" onClose={onClose}>
      {HELP.map(([title, text]) => (
        <View key={title} style={{ gap: space.caption }}>
          <Txt kind="row">{title}</Txt>
          <Txt kind="meta" colour="inkSecondary">{text}</Txt>
        </View>
      ))}
    </Sheet>
  );
}
