import { randomUUID } from "expo-crypto";

/** A new row's id, lower case as the database writes them (photo paths are compared letter for letter). */
export const newId = (): string => randomUUID().toLowerCase();
