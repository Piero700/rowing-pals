// Remind (spec §2.2): the app has no rower phone numbers, so Remind opens WhatsApp with the message filled in and the
// coach picks the chat.
export const ANSWER_LINK = "rowingpals.com/go";

const whatsApp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** "this week", "next week", or "in the week of 4 Jan". */
const askedWeek = (week: string) => (week.startsWith("the ") ? `in ${week}` : week);

/** `https://wa.me/?text=` and "Hi Ben, can you say which practices you can make next week? rowingpals.com/go". */
export const remindLink = (first: string, week = "next week"): string =>
  whatsApp(`Hi${first ? ` ${first}` : ""}, can you say which sessions you can make ${askedWeek(week)}? ${ANSWER_LINK}`);

/** "Ben", "Ben and Tom", "Ben, Tom and Sam". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Remind all: one message for the squad's group chat with everyone's first name in it. */
export const remindAllLink = (firsts: string[], week = "next week"): string => {
  const names = joinNames(firsts.filter(Boolean));
  return whatsApp(`Hi${names ? ` ${names}` : ""}, can you say which sessions you can make ${askedWeek(week)}? ${ANSWER_LINK}`);
};

/** A race's own reminder: "Hi Ben and Tom, can you say if you can race at Norwich Head on Sat 14 Nov? rowingpals.com/go". */
export const remindEventLink = (firsts: string[], event: { name: string; isRace: boolean; day: string }): string => {
  const names = joinNames(firsts.filter(Boolean));
  const ask = event.isRace ? `if you can race at ${event.name}` : `if you can come to ${event.name}`;
  return whatsApp(`Hi${names ? ` ${names}` : ""}, can you say ${ask} on ${event.day}? ${ANSWER_LINK}`);
};

/** Compare's Message them: WhatsApp with a greeting to the ticked rowers by first name, and the coach picks the chat. */
export const messageLink = (firsts: string[]): string => {
  const names = joinNames(firsts.filter(Boolean));
  return whatsApp(`Hi${names ? ` ${names}` : ""},`);
};
