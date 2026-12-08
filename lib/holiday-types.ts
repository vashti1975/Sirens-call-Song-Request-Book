export const holidays = ["Halloween", "Christmas"] as const;
export type Holiday = typeof holidays[number];
export const musicSections = ["Normal music", ...holidays] as const;
export type MusicSection = typeof musicSections[number];
export type HolidaySettings = Record<MusicSection, boolean>;
