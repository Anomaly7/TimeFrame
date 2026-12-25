import { useEffect, useRef } from "react";

// "Clear my schedule" deletes your hand-added busy times on every device, so it asks first (2026-12-24).
export default function ClearSchedule({ count, inGroup, onCancel, onConfirm }) {
  const keep = useRef(null);
  useEffect(() => {
    keep.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const what = count === 1 ? "the 1 busy time" : `all ${count} busy times`;
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="clear-title" aria-describedby="clear-text" onClick={(e) => e.stopPropagation()}>
        <h2 id="clear-title">Clear your schedule?</h2>
        <p id="clear-text" className="muted-line">
          {count ? `This deletes ${what} you added by hand, on every device you use.` : "You haven't added any busy times by hand."}
          {inGroup ? " It also takes you back to your own calendar; you stay in the group." : ""} Calendars you connected stay as they are.
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn-danger" onClick={onConfirm}>{count ? "Delete busy times" : "Clear"}</button>
          <button type="button" className="btn btn-ghost" ref={keep} onClick={onCancel}>Keep them</button>
        </div>
      </div>
    </div>
  );
}
