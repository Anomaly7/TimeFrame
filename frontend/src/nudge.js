// Nudge inside TimeFrame (Sam, 2026-12-02; demo first): type or say one sentence and TimeFrame does it.
// Same idea as Sam's Nudge app (chrono-node for dates and times, plus simple rules for what you want done).
// Three actions:
//   remind  "remind me tomorrow at 9 to submit the lab report"   -> a reminder (this device + Google Calendar)
//   block   "block Friday 2 to 5 for studying" / "I'm busy Thursday 6-8pm" -> a busy block on your calendar
//   find    "find an hour with Robotics next week"               -> opens that group, length and week
// Nothing happens until the person confirms the preview, so a wrong guess never changes anything.
import * as chrono from "chrono-node";

const REMIND = /\b(remind|nudge|don'?t let me forget|alert me|ping me|tell me)\b/i;
const BLOCK = /\b(block|busy|i'?m (?:out|away|unavailable|at)|mark|unavailable|can'?t (?:do|make)|reserve)\b/i;
const FIND = /\b(find|when (?:is|are|can)|free time|free slot|best time|meet(?:ing)?|get together|time (?:with|for))\b/i;

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, half: 0.5 };

// "for 2 hours", "an hour", "90 min", "half an hour", "1.5h" -> minutes (or null)
export function durationMinutes(text) {
  const t = text.toLowerCase();
  if (/\bhalf an? hour\b/.test(t)) return 30;
  const m = t.match(/\b(\d+(?:\.\d+)?|an?|one|two|three|four|five)\s*(?:-|\s)?(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/);
  if (!m) return null;
  const n = NUM[m[1]] ?? parseFloat(m[1]);
  const mins = /^h/.test(m[2]) ? n * 60 : n;
  return mins > 0 && mins <= 12 * 60 ? Math.round(mins) : null;
}

function clean(s) {
  return s.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "").trim();
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// What the reminder/block is about: the sentence minus the command words, the date/time and the duration.
function subject(text, dateText) {
  let s = text;
  if (dateText) s = s.replace(dateText, " ");
  s = s
    .replace(/\b(please|can you|could you|hey|timeframe|nudge)\b/gi, " ")
    .replace(/\b(remind me|remind|nudge me|don'?t let me forget|alert me|ping me|tell me)\b/gi, " ")
    .replace(/\b(block(?: off| out)?|mark me (?:as )?busy|mark|i'?m busy|busy|reserve)\b/gi, " ")
    .replace(/\bfor\s+(?:\d+(?:\.\d+)?|an?|one|two|three|four|five|half an?)\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/gi, " ")
    .replace(/^\s*(?:to|that|about|for)\b/i, " ");
  s = clean(s).replace(/^(?:to|that|about|for)\s+/i, "").replace(/\s+(?:at|on|by)$/i, "");
  return capitalize(clean(s));
}

function findGroup(text, groups) {
  const t = text.toLowerCase();
  let best = null;
  for (const g of groups || []) {
    const name = (g.name || "").toLowerCase().trim();
    if (!name) continue;
    if (t.includes(name) && (!best || name.length > best.name.length)) best = g;
    else if (!best && name.split(/\s+/).some((w) => w.length >= 4 && t.includes(w))) best = g;
  }
  return best;
}

// Returns { kind, ...details, summary } or { kind: "unknown", error }.
export function parseCommand(input, { groups = [], now = new Date() } = {}) {
  const text = clean(String(input || ""));
  if (!text) return { kind: "unknown", error: "Type what you want, like “remind me tomorrow at 9 to submit the lab”." };
  // Durations ("for 2 hours", and for "find" also "an hour") aren't dates; keep "in 1 hour" (a relative time).
  const DUR = /(?:\d+(?:\.\d+)?|an?|one|two|three|four|five|half an?)\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/.source;
  let dateText = text.replace(new RegExp(String.raw`\bfor\s+` + DUR, "gi"), " ");
  if (FIND.test(text)) dateText = dateText.replace(new RegExp(String.raw`(^|[^n]\s)` + DUR, "gi"), "$1 ");
  const results = chrono.parse(dateText, now, { forwardDate: true });
  const r = results[0];
  // "2 to 5" with no am/pm: people mean the afternoon (nobody books 2 AM). Hours 1-6 without am/pm -> pm.
  for (const c of [r?.start, r?.end]) {
    if (c && c.isCertain("hour") && !c.isCertain("meridiem") && c.get("hour") >= 1 && c.get("hour") <= 6) c.assign("hour", c.get("hour") + 12);
  }
  const start = r?.start?.date();
  const hasTime = r?.start?.isCertain("hour");
  const minutes = durationMinutes(text);

  if (FIND.test(text) && !REMIND.test(text)) {
    const g = findGroup(text, groups);
    const day = start || now;
    return {
      kind: "find",
      groupId: g ? g.id : null,
      groupName: g ? g.name : null,
      minutes: minutes || 60,
      date: day,
      summary: `Find ${minutes ? fmtDur(minutes) : "1 hour"} ${g ? `with ${g.name}` : "on your calendar"}${r ? `, ${r.text}` : ""}`,
    };
  }

  if (BLOCK.test(text) && !REMIND.test(text)) {
    if (!start) return { kind: "unknown", error: "When should I block? Try “block Friday 2 to 5”." };
    let s = new Date(start);
    if (!hasTime) s.setHours(9, 0, 0, 0);
    let e = r.end?.date();
    if (!e) e = new Date(s.getTime() + (minutes || (hasTime ? 60 : 8 * 60)) * 60000);
    if (e <= s) return { kind: "unknown", error: "The end time is before the start. Try “block Friday 2 to 5pm”." };
    const label = subject(text, r.text) || "Busy";
    return { kind: "block", start: s, end: e, label, summary: `Block ${fmtRange(s, e)}${label !== "Busy" ? ` · ${label}` : ""}` };
  }

  if (REMIND.test(text) || start) {
    if (!start) return { kind: "unknown", error: "When should I remind you? Try “remind me tomorrow at 9 to …”." };
    const at = new Date(start);
    if (!hasTime) at.setHours(9, 0, 0, 0);
    if (at.getTime() < now.getTime() - 60000) return { kind: "unknown", error: "That time has already passed." };
    const what = subject(text, r.text) || "Reminder";
    return { kind: "remind", at, text: what, summary: `Remind you ${fmtWhen(at)} · ${what}` };
  }

  return {
    kind: "unknown",
    error: "I didn't catch a time. Try “remind me at 3 to call mom”, “block Friday 2–5”, or “find an hour with my group next week”.",
  };
}

export function fmtDur(m) {
  const h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h}h ${r}m` : `${h} hour${h > 1 ? "s" : ""}`) : `${r} min`;
}
export function fmtWhen(d) {
  return d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
export function fmtRange(s, e) {
  const sameDay = s.toDateString() === e.toDateString();
  const t = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return sameDay ? `${s.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}, ${t(s)}–${t(e)}` : `${fmtWhen(s)} – ${fmtWhen(e)}`;
}

// Reminders made here live on this device (localStorage) and fire while TimeFrame is open; "Add to Google Calendar"
// makes them ring on the phone too. (Server-side delivery comes later.)
const KEY = "tf-nudges";
export const loadNudges = () => {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
};
export const saveNudges = (list) => localStorage.setItem(KEY, JSON.stringify(list.slice(-100)));
