import { setNames, type Song } from "./songs";
export const holidays = ["Halloween", "Christmas"] as const;
export type Holiday = typeof holidays[number];
export const musicSections = ["Normal music", ...setNames] as const;
export type MusicSection = typeof musicSections[number];
export type HolidaySettings = Record<MusicSection, boolean>;
export function sectionEnabled(song:Song,settings:HolidaySettings) {
 return settings[song.set] && (holidays.includes(song.set as Holiday) || settings["Normal music"]);
}
