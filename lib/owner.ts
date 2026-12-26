import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../app/chatgpt-auth";
export async function isOwner() {
 const user = await getChatGPTUser();
 const config=env as unknown as {SONGBOOK_OWNER_EMAIL?:string;SONGBOOK_AUTH_MODE?:string;SONGBOOK_OWNER_KEY?:string};
 const owner=config.SONGBOOK_AUTH_MODE==="community-slot"?"owner@songbook.invalid":config.SONGBOOK_AUTH_MODE==="sites"||!config.SONGBOOK_OWNER_KEY?config.SONGBOOK_OWNER_EMAIL:"owner@songbook.invalid";
 return !!owner && !!user && user.email.toLowerCase() === owner.toLowerCase();
}
export function sameOrigin(request: Request) {
 return request.headers.get("origin") === new URL(request.url).origin;
}
export const privateHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie, oai-authenticated-user-id, oai-authenticated-user-email" };
