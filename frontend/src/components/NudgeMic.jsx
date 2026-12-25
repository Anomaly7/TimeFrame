// Nudge inside TimeFrame (Sam, 2026-12-02: "keep it as the one mic button, keep the exact functionality of the original
// Nudge app"). One round mic button; it opens the real Nudge web app in a panel, so everything works exactly like Nudge:
// speak or type one sentence, repeats, urgency, Bark ringing, Google Calendar, the same reminders and account.
// Nudge allows TimeFrame to frame it (nudge vercel.json frame-ancestors) and the mic is delegated with allow="microphone".
import Icon from "./Icon";
import { useEffect, useState } from "react";

const NUDGE_URL = (import.meta.env.VITE_NUDGE_URL || "https://nudge-taupe-tau.vercel.app").replace(/\/$/, "");

export default function NudgeMic() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false); // load Nudge the first time it's opened, then keep it

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" className={`nudge-fab ${open ? "on" : ""}`} aria-label={open ? "Close Nudge" : "Nudge: speak a reminder"}
        title="Nudge" onClick={() => { setLoaded(true); setOpen((o) => !o); }}>
        {open ? <Icon name="close" size={24} /> : (
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z" />
          </svg>
        )}
      </button>
      {loaded && (
        <div className={`nudge-panel ${open ? "open" : ""}`} role="dialog" aria-label="Nudge" aria-hidden={!open}>
          <div className="nudge-panel-head">
            <strong>Nudge</strong>
            <a href={NUDGE_URL} target="_blank" rel="noopener noreferrer">Open in a tab</a>
          </div>
          <iframe title="Nudge" src={NUDGE_URL} allow="microphone; clipboard-write" />
        </div>
      )}
    </>
  );
}
