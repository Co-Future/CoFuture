export const REQUEST_STATUS_LABELS: Record<string, string> = {
  new: "Neu",
  in_progress: "In Arbeit",
  waiting: "Wartet",
  done: "Erledigt",
};

export const URGENCY_LABELS: Record<string, string> = { low: "Niedrig", normal: "Normal", high: "Hoch" };

export const SOURCE_LABELS: Record<string, string> = { manual: "Von Hand", email: "E-Mail", web: "Webseite" };

export const EVENT_LABELS: Record<string, string> = {
  note: "Notiz",
  email: "E-Mail",
  request: "Anfrage",
  status: "Änderung",
  meeting: "Besprechung",
};
