"use client";
import { useEffect, useRef } from "react";
import { Close } from "./icons";
// Slides up from the bottom on a phone and opens in the centre on a bigger screen.
export function Sheet({ open, title, onClose, children, wide }) {
  const el = useRef(null);
  useEffect(() => { const d = el.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={el} className={wide ? "sheet-up wide" : "sheet-up"} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === el.current) onClose(); }}>
      {open && <div className="sheet-in"><header><h2>{title}</h2><button type="button" className="ib" aria-label="Close" onClick={onClose}><Close /></button></header>{children}</div>}
    </dialog>
  );
}
