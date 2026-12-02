export const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;

export const DEFAULT_STATUS_QUESTIONS = [
  "Was hast du seit der letzten Statusrunde geschafft?",
  "Was steht bei dir als Nächstes an?",
  "Was blockiert dich oder wobei brauchst du Hilfe?",
];

export const STATUS_PAUSE_REASONS: Record<string, string> = {
  too_few: "Pausiert: Im Team ist niemand, der antworten kann.",
  starter_left: "Pausiert: Die Person, die die Statusrunde eingerichtet hat, ist nicht mehr im Team. Die Teamleitung kann sie neu einschalten.",
  failed: "Pausiert: Die letzte Statusrunde konnte nicht gestartet werden. Die Teamleitung kann sie neu einschalten.",
};

/** "jeden Montag um 09:00 Uhr" */
export function scheduleText(weekday: number, time: string): string {
  return `jeden ${WEEKDAYS[weekday - 1]} um ${time.slice(0, 5)} Uhr`;
}
