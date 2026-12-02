// "Tell TimeFrame…" bar: Nudge inside TimeFrame (Sam, 2026-12-02). Type or say one sentence; a preview card shows
// what TimeFrame understood and nothing happens until you press the button. Parsing: src/nudge.js.
import { useEffect, useRef, useState } from "react";
import { fmtRange, fmtWhen, loadNudges, parseCommand, saveNudges } from "../nudge.js";
import { googleCalendarUrl } from "../util.js";

const EXAMPLES = [
  "Remind me tomorrow at 9 to submit the lab report",
  "Block Friday 2 to 5 for studying",
  "Find an hour with my group next week",
];

const SpeechRec = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

export default function NudgeBar({ groups, onBlock, onFind, notify }) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState(null);
  const [listening, setListening] = useState(false);
  const [nudges, setNudges] = useState(loadNudges);
  const recRef = useRef(null);
  const timers = useRef({});

  // Save the list on this device whenever it changes.
  const update = (list) => { setNudges(list); saveNudges(list); };

  // Upcoming reminders fire while TimeFrame is open (a browser notification + an in-app message).
  useEffect(() => {
    const fire = (n) => {
      notify(`⏰ ${n.text}`, "info");
      try {
        if ("Notification" in window && Notification.permission === "granted") new Notification("TimeFrame reminder", { body: n.text, icon: "/icon-192.png" });
      } catch { /* some browsers only allow notifications from a service worker */ }
      setNudges((list) => {
        const next = list.map((x) => (x.id === n.id ? { ...x, done: true } : x));
        saveNudges(next);
        return next;
      });
    };
    for (const t of Object.values(timers.current)) clearTimeout(t);
    timers.current = {};
    const now = Date.now();
    for (const n of nudges) {
      const ms = new Date(n.at).getTime() - now;
      if (n.done || ms < 0 || ms > 24 * 3600 * 1000) continue;
      timers.current[n.id] = setTimeout(() => fire(n), ms);
    }
    return () => { for (const t of Object.values(timers.current)) clearTimeout(t); };
  }, [nudges]); // eslint-disable-line react-hooks/exhaustive-deps

  function understand(value = text) {
    const r = parseCommand(value, { groups });
    setPreview(r);
  }

  function confirm() {
    const p = preview;
    if (!p || p.kind === "unknown") return;
    if (p.kind === "remind") {
      const n = { id: `${Date.now()}`, at: p.at.toISOString(), text: p.text, done: false };
      update([...nudges, n].sort((a, b) => a.at.localeCompare(b.at)));
      if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
      notify(`Reminder set for ${fmtWhen(p.at)}.`, "success");
    } else if (p.kind === "block") {
      onBlock(p.start, p.end);
      notify(`Blocked ${fmtRange(p.start, p.end)}.`, "success");
    } else if (p.kind === "find") {
      onFind(p);
      notify(p.groupName ? `Showing the best ${p.minutes}-minute times with ${p.groupName}.` : `Showing your best ${p.minutes}-minute times.`, "success");
    }
    setText("");
    setPreview(null);
  }

  function mic() {
    if (!SpeechRec) return notify("Voice needs Chrome or Edge. You can still type.", "error");
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SpeechRec();
    rec.lang = navigator.language || "en-CA";
    rec.interimResults = true;
    rec.onresult = (e) => {
      const said = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      setText(said);
      if (e.results[e.results.length - 1].isFinal) understand(said);
    };
    rec.onerror = (e) => { if (e.error === "not-allowed") notify("Allow the microphone to talk to TimeFrame.", "error"); };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  const upcoming = nudges.filter((n) => !n.done && new Date(n.at) > new Date()).slice(0, 5);

  return (
    <section className="nudge-bar card" aria-label="Tell TimeFrame what to do">
      <form className="nudge-row" onSubmit={(e) => { e.preventDefault(); understand(); }}>
        <span className="nudge-spark" aria-hidden="true">✦</span>
        <input value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }}
          placeholder="Tell TimeFrame… “remind me at 3 to call mom”" aria-label="Tell TimeFrame what to do" maxLength={200} />
        <button type="button" className={`nudge-mic ${listening ? "on" : ""}`} onClick={mic} aria-label={listening ? "Stop listening" : "Speak"} title="Speak">
          🎤
        </button>
        <button type="submit" className="btn-primary nudge-go" disabled={!text.trim()}>Go</button>
      </form>

      {!preview && !text && (
        <div className="nudge-examples">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="nudge-chip" onClick={() => { setText(ex); understand(ex); }}>{ex}</button>
          ))}
        </div>
      )}

      {preview && (
        preview.kind === "unknown" ? (
          <p className="nudge-error">{preview.error}</p>
        ) : (
          <div className="nudge-preview">
            <span className={`nudge-kind k-${preview.kind}`}>{{ remind: "Reminder", block: "Busy block", find: "Find a time" }[preview.kind]}</span>
            <strong>{preview.summary}</strong>
            <div className="nudge-actions">
              <button type="button" className="btn-primary" onClick={confirm}>
                {{ remind: "Set reminder", block: "Block it", find: "Show times" }[preview.kind]}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setPreview(null)}>Cancel</button>
            </div>
          </div>
        )
      )}

      {upcoming.length > 0 && (
        <ul className="nudge-list">
          {upcoming.map((n) => {
            const at = new Date(n.at);
            return (
              <li key={n.id}>
                <span className="nudge-when">{fmtWhen(at)}</span>
                <span className="nudge-what">{n.text}</span>
                <a href={googleCalendarUrl({ title: n.text, start: at.toISOString(), end: new Date(at.getTime() + 15 * 60000).toISOString(), details: "Reminder from TimeFrame" })}
                  target="_blank" rel="noopener noreferrer" title="Add to Google Calendar so your phone reminds you too">+ Google Calendar</a>
                <button type="button" className="nudge-x" aria-label="Delete reminder" onClick={() => update(nudges.filter((x) => x.id !== n.id))}>×</button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
