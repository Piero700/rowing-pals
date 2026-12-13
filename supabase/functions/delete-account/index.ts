// delete-account
//
// Task 18: account deletion has to complete entirely in-app, and deleting
// an auth.users row needs the service-role key — which never ships in the
// client (see CLAUDE.md's hard rule on secrets). This function is the only
// place that key is used.
//
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
// injected automatically into every Edge Function's environment; nothing
// to configure by hand beyond deploying this file.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { withCors } from "../_shared/cors.ts"

const PAGE = 1000

// deno-lint-ignore no-explicit-any
async function removeAll(admin: any, bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + PAGE))
    if (error) throw error
  }
}

// Every file under <uid>/ in a bucket, walking its sub-folders (the list API isn't recursive and
// returns a folder as an entry with no id), a page at a time until a page comes back short. Only
// paths strictly inside the account's own folder are returned.
// deno-lint-ignore no-explicit-any
async function listOwnFolder(admin: any, bucket: string, uid: string): Promise<string[]> {
  const ownPath = new RegExp(`^${uid}/[^/]+(/[^/]+)*$`)
  const files: string[] = []
  const folders = [uid]
  while (folders.length > 0) {
    const folder = folders.pop() as string
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await admin.storage
        .from(bucket)
        .list(folder, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } })
      if (error) throw error
      const entries = (data ?? []) as { id: string | null; name: string }[]
      for (const entry of entries) {
        if (!entry.name || entry.name === "." || entry.name === ".." || entry.name.includes("/")) continue
        const path = `${folder}/${entry.name}`
        if (entry.id === null) {
          folders.push(path)
        } else if (ownPath.test(path) && !path.split("/").includes("..")) {
          files.push(path)
        }
      }
      if (entries.length < PAGE) break
    }
  }
  return files
}

Deno.serve(withCors(async (req) => {
  const authHeader = req.headers.get("Authorization")
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Missing Authorization header" }), { status: 401 })
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!

  // Identify the caller from their own JWT — never trust a client-supplied
  // user id, or anyone could ask this function to delete someone else.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const {
    data: { user },
    error: userError,
  } = await callerClient.auth.getUser()
  if (userError || !user) {
    return new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401 })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey)

  try {
    // Storage objects aren't reachable by a DB foreign key, so they're not
    // touched by auth.admin.deleteUser()'s cascade below — clear them first.
    // Everything in this account's own folder goes, found by listing the folder
    // rather than from the rows: a photo the account uploaded for a workout
    // rowed in turns may be used only by someone else's post
    // (docs/migrations/2026-11-26-rowing-in-turns.sql), and once the account is
    // gone nothing could read or delete it. Photos in other people's folders
    // (a post made for this account) stay. Any failure stops here, before the
    // account goes; trying again is safe because removing a missing file is not
    // an error.
    const uid = user.id
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("avatar_path")
      .eq("id", uid)
      .maybeSingle()
    if (profileError) throw profileError

    // monitors: <uid>/<session>/<n>.jpg; selfies: <uid>/<session>.jpg.
    await removeAll(admin, "monitors", await listOwnFolder(admin, "monitors", uid))
    await removeAll(admin, "selfies", await listOwnFolder(admin, "selfies", uid))
    await removeAll(admin, "avatars", profile?.avatar_path ? [profile.avatar_path] : [])

  } catch (error) {
    const message = error instanceof Error ? error.message : (error as { message?: string }).message
    return new Response(JSON.stringify({ error: message ?? "Could not remove your photos" }), { status: 500 })
  }

  // Cascades profiles, sessions, segments, test_results, reactions,
  // comments, follows, blocks, reports, daily_totals — every FK in
  // docs/schema.sql back to profiles/auth.users reads `on delete cascade`.
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id)
  if (deleteError) {
    return new Response(JSON.stringify({ error: deleteError.message }), { status: 500 })
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  })
}))
