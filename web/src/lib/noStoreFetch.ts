/**
 * fetch for the Supabase client that tells the browser never to keep an answer. The database sends no caching
 * headers, and a browser may still keep some answers (a 300 "ambiguous" error among them) and replay them after
 * the database is fixed: on 20 Dec 2026 that left people seeing "Couldn't load your account" after the fix.
 */
export function noStoreFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, cache: "no-store" });
}
