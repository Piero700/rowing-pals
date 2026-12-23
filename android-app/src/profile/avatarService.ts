import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from "expo-image-picker";
import { refreshAvatar } from "@/lib/avatars";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { photoBytes } from "@/log/photoFiles";

const SIDE = 600;
const bucket = () => getSupabase().storage.from("avatars");
async function pathOf(id: string): Promise<string | null> {
  return rowsOf<{ avatar_path: string | null }>(await getSupabase().from("profiles").select("avatar_path").eq("id", id).single()).avatar_path;
}
async function swap(id: string, path: string | null): Promise<void> {
  const old = await pathOf(id);
  const { error } = await getSupabase().from("profiles").update({ avatar_path: path }).eq("id", id);
  if (error) throw error;
  // The old file can't be seen by anyone once nothing points at it, so failing to tidy it isn't shown.
  if (old && old !== path) await bucket().remove([old]).catch(() => undefined);
  refreshAvatar(id);
}

/** The photo picked or taken, or null when the rower backs out. */
export async function pickAvatar(from: "camera" | "library"): Promise<string | null> {
  if (from === "camera" && !(await requestCameraPermissionsAsync()).granted) throw new Error("Rowing Pals can’t use the camera. Allow it in the phone’s settings, or choose a photo instead.");
  const options = { mediaTypes: ["images" as const], quality: 1 };
  const picked = from === "camera" ? await launchCameraAsync(options) : await launchImageLibraryAsync(options);
  return picked.canceled ? null : picked.assets[0].uri;
}

/** Cuts the middle square out of a photo and makes it the person's picture. */
export async function saveAvatar(uri: string): Promise<void> {
  const { userId } = await currentViewer();
  const whole = await ImageManipulator.manipulate(uri).renderAsync();
  const edge = Math.min(whole.width, whole.height);
  const side = Math.min(edge, SIDE);
  const square = await ImageManipulator.manipulate(whole).crop({ originX: (whole.width - edge) / 2, originY: (whole.height - edge) / 2, width: edge, height: edge }).resize({ width: side, height: side }).renderAsync();
  const file = await square.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
  const path = `${userId.toLowerCase()}/avatar-${Math.floor(Date.now() / 1000)}.jpg`;
  const { error } = await bucket().upload(path, await photoBytes(file.uri), { contentType: "image/jpeg" });
  if (error) throw error;
  await swap(userId, path);
}
export const removeAvatar = async (): Promise<void> => swap((await currentViewer()).userId, null);
