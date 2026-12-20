/** One card of the tour: what it says, the part of the page it points at, and (on the coach site) the page shown behind it,
 *  as the iPhone's tour changes the tab behind each card (decision 109). */
export interface TourStep {
  id: string;
  title: string;
  body: string;
  /** Where to look for the part it points at, best first. When none is on the page the card sits in the middle. */
  targets: string[];
  /** The coach site's page behind the card. */
  route?: string;
}

const nav = (path: string) => `nav[aria-label="Coach"] a.coach-nav[href$="${path}"]`;

/** The coach site's tour: This week and Needs doing, Rowers, Boats, Races, Payments (admins only) and Club. */
export function coachTourSteps({ admin }: { admin: boolean }): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "week",
      title: "This week and Needs doing",
      body: "Your squad’s sessions and races, day by day. Under the week, Needs doing lists what’s waiting on a coach, each with one button and a ✓ when it’s done.",
      targets: ["section.nd", 'nav[aria-label="Coach"] a.coach-nav'],
      route: "/",
    },
    {
      id: "rowers",
      title: "Your rowers",
      body: "Every rower in one table: metres, attendance, predicted 2k and safety details. Open a rower for their tests, notes and safety.",
      targets: [nav("/rowers")],
      route: "/rowers",
    },
    {
      id: "boats",
      title: "Boats",
      body: "Put crews in boats for an outing, and keep the club’s fleet: boats, oars and any damage reported.",
      targets: [nav("/boats")],
      route: "/boats",
    },
    {
      id: "races",
      title: "Races",
      body: "Each race’s crews, who can race, entries before they close, and travel: trailers, minibuses and cars.",
      targets: [nav("/races")],
      route: "/races",
    },
    {
      id: "payments",
      title: "Payments",
      body: "Keep track of who has paid each fee. Nobody pays through the app: you mark fees paid, confirm what rowers say they’ve paid and remind who still owes.",
      targets: [nav("/payments")],
      route: "/payments",
    },
    {
      id: "club",
      title: "Your club",
      body: "Members, squads, the committee, documents, safety rules and new joiners. You can see this tour again from your Profile.",
      targets: [nav("/club")],
      route: "/club",
    },
  ];
  return admin ? steps : steps.filter((s) => s.id !== "payments");
}

/** /go's tour: your week, answering, To do and your club. To do and Your club only where the database has them. */
export function goTourSteps({ club, todo = club, yourClub = club }: {
  club: boolean;
  /** The To do card is on the page (it isn't when there is nothing to do). */
  todo?: boolean;
  /** The Your club card is on the page (it isn't when the club has no roles, documents or boats). */
  yourClub?: boolean;
}): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "week",
      title: "Your week",
      body: "The sessions, outings and races your coaches set, day by day. Next week is one tap away.",
      targets: [".week-tabs"],
    },
    {
      id: "answer",
      title: "Say if you can come",
      body: "Tap Available or Can’t on each session, and answer Can you race? for a race. You can change it until the session starts.",
      targets: [".week-actions", ".week-day"],
    },
    {
      id: "todo",
      title: "To do",
      body: "Fees to pay, sign-ups and missing safety details show at the top of your week. Tap I’ve paid once you have: your treasurer checks it.",
      targets: [".go-todo"],
    },
    {
      id: "club",
      title: "Your club",
      body: "Your welfare and safety officers, the club’s documents, and Report damage for a boat. You can see this tour again from Account.",
      targets: ['section[aria-labelledby="go-club-heading"]'],
    },
  ];
  // A card is left out when its part isn't on the page, so none points at nothing. Without Your club the last card says
  // where the tour is kept instead.
  const shown = steps.filter((s) => (s.id !== "todo" || (club && todo)) && (s.id !== "club" || (club && yourClub)));
  if (shown.some((s) => s.id === "club")) return shown;
  const last = shown.length - 1;
  return shown.map((s, i) => (i === last ? { ...s, body: `${s.body} You can see this tour again from Account.` } : s));
}

/** "2 of 6", for the card and for a screen reader. */
export const progressText = (index: number, count: number) => `${index + 1} of ${count}`;
