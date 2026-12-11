export interface RubricLine { key: string; label: string; max: number }

/** Capstone rubric (spec F10): every topic of the AI/ML & DS curriculum, 10 points each. */
export const CAPSTONE_RUBRIC: RubricLine[] = [
  { key: "sql", label: "SQL", max: 10 },
  { key: "python_pandas", label: "Python / Pandas", max: 10 },
  { key: "visualisation", label: "Data visualisation", max: 10 },
  { key: "warehousing", label: "Data warehousing", max: 10 },
  { key: "db_design", label: "Database design (normalisation)", max: 10 },
  { key: "statistics", label: "Statistics", max: 10 },
  { key: "ml", label: "Machine learning", max: 10 },
  { key: "nlp", label: "NLP basics", max: 10 },
  { key: "transformers", label: "Transformer architecture", max: 10 },
  { key: "genai", label: "Prompt engineering & GenAI", max: 10 },
];

export const TOPIC_TAGS = ["SQL", "Python", "Pandas", "Visualisation", "Warehousing", "DB design", "Statistics", "ML", "NLP", "Transformers", "Prompt engineering", "GenAI"];

/** "2027-01-10T23:59" typed in IST → ISO instant */
export const istLocalToIso = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
/** ISO instant → "2027-01-10T23:59" in IST, for datetime-local inputs */
export const isoToIstLocal = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 16) : "";

export function fmtDue(iso: string | null, tz?: string | null) {
  if (!iso) return "no due date";
  const zone = tz ?? "Asia/Kolkata";
  // dateStyle/timeStyle can't be combined with timeZoneName, so spell the fields out
  const text = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    ...(zone === "Asia/Kolkata" ? {} : { timeZoneName: "short" }),
  }).format(new Date(iso));
  return zone === "Asia/Kolkata" ? `${text} IST` : text;
}
