import { env } from "cloudflare:workers";

// All manually entered tells share one source, outside the UUID cookie space.
// A character name is display credit only, never a listener identity.
export const tellVisitor = "owner:tell";

// A removal retains past requests for history. A removed song has no
// queue controls, so it must never block the next performance.
export const pendingRequestsCondition = "show_id=? AND played_at IS NULL AND NOT EXISTS(SELECT 1 FROM song_edits e WHERE e.id=listener_requests.song_id AND e.removed_at IS NOT NULL)";

// Kept separate from the current show so a list reset cannot reopen requests.
export const requestsOpenCondition = "COALESCE((SELECT show_id FROM show_state WHERE id='requests-open'),'open')='open'";

export async function areRequestsOpen(): Promise<boolean> {
  const row = await env.DB!.prepare("SELECT show_id AS value FROM show_state WHERE id='requests-open'").first<{value: string}>();
  return !row || row.value === "open";
}

export async function setRequestsOpen(open: boolean): Promise<void> {
  await env.DB!.batch([
    env.DB!.prepare("INSERT INTO show_state (id,show_id) VALUES ('requests-open',?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(open ? "open" : "closed"),
    ...(!open?[env.DB!.prepare("DELETE FROM show_state WHERE id='companion-telemetry'")]:[]),
  ]);
}

// Independent of show resets and request acceptance.
export async function includeRequesterNamesInSay(): Promise<boolean> {
  const row = await env.DB!.prepare("SELECT show_id AS value FROM show_state WHERE id='say-requester-names'").first<{value: string}>();
  return !row || row.value !== "off";
}

export async function setRequesterNamesInSay(includeNames: boolean): Promise<void> {
  await env.DB!.prepare("INSERT INTO show_state (id,show_id) VALUES ('say-requester-names',?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(includeNames ? "on" : "off").run();
}
