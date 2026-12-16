import type {Song} from "./songs";

export type RockGenre = "Rock" | "Metal";
// The catalog groups rock and metal together. These familiar metal artists
// provide an optional browsing shortcut without changing the saved catalog.
const metalArtists = new Set([
 "architects","black sabbath","disturbed","dragonforce","evanescence",
 "falling in reverse","godsmack","korn","lita ford & ozzy osbourne",
 "linkin park","metallica","motionless in white","nightwish","rob zombie",
 "sleep token","slipknot","spiritbox","system of a down"
]);
export function matchesRockGenre(song:Song,genre:RockGenre|null):boolean {
 if(!genre)return true;
 if(song.set!=="Rock/Metal")return false;
 const metal=metalArtists.has(song.artist.trim().toLowerCase());
 return genre==="Metal"?metal:!metal;
}
