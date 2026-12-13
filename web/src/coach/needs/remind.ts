// Remind (spec §2.2): the app has no rower phone numbers, so Remind opens WhatsApp with the message filled in and the
// coach picks the chat.
export const ANSWER_LINK = "rowingpals.com/go";

/** A display name's first word: "Ben Carter" is "Ben". */
export const firstName = (displayName: string): string => displayName.trim().split(/\s+/)[0] ?? "";

const whatsApp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** `https://wa.me/?text=` and "Hi Ben, can you say which practices you can make next week? rowingpals.com/go". */
export const remindLink = (first: string): string =>
  whatsApp(`Hi${first ? ` ${first}` : ""}, can you say which practices you can make next week? ${ANSWER_LINK}`);

/** "Ben", "Ben and Tom", "Ben, Tom and Sam". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Remind all: one message for the squad's group chat with everyone's first name in it. */
export const remindAllLink = (firsts: string[]): string => {
  const names = joinNames(firsts.filter(Boolean));
  return whatsApp(`Hi${names ? ` ${names}` : ""}, can you say which practices you can make next week? ${ANSWER_LINK}`);
};

/** Compare's Message them: WhatsApp with a greeting to the ticked rowers by first name, and the coach picks the chat. */
export const messageLink = (firsts: string[]): string => {
  const names = joinNames(firsts.filter(Boolean));
  return whatsApp(`Hi${names ? ` ${names}` : ""},`);
};
