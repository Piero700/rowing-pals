import type { SupabaseClient } from "@supabase/supabase-js";

export type JoinPolicy = "open" | "approval" | "invite";

/** The choices of the create form (ClubJoinPolicy.choiceLabel on the iPhone). */
export const joinPolicyChoices: { value: JoinPolicy; label: string }[] = [
  { value: "open", label: "Anyone can join" },
  { value: "approval", label: "Request approval" },
  { value: "invite", label: "Invitation only" },
];

/** ClubFocus on the iPhone; the raw values are what the database stores. */
export const clubFocusChoices = ["All rowing", "Indoor rowing", "University crew"] as const;

export interface NewClub {
  name: string;
  description: string;
  location: string;
  policy: JoinPolicy;
  focus: string;
}

/** Creates the club and makes the caller its owner; returns the new club's id. */
export async function createClub(client: SupabaseClient, c: NewClub): Promise<string> {
  const { data, error } = await client.rpc("create_club", {
    p_name: c.name,
    p_description: c.description,
    p_location: c.location,
    p_policy: c.policy,
    p_focus: c.focus,
  });
  if (error) throw error;
  return data as string;
}

/** Whether no other club has this name, ignoring capitals and spaces. */
export async function clubNameIsFree(client: SupabaseClient, name: string, except?: string): Promise<boolean> {
  const { data, error } = await client.rpc("club_name_is_free", { p_name: name, p_except: except ?? null });
  if (error) throw error;
  return data === true;
}

/** The note under the form for the chosen "Who can join" (policyNote in ClubFormView.swift). */
export function policyNote(policy: JoinPolicy): string {
  switch (policy) {
    case "open":
      return "Anyone can join straight away. Owners can appoint admins or co-owners to help run the club.";
    case "approval":
      return "Rowers ask to join; admins, co-owners and the owner accept or decline.";
    case "invite":
      return "Only rowers you invite, or who have the club's code, can join.";
  }
}
