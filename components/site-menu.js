"use client";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { Menu, Close } from "./icons";
export default function SiteMenu() {
  const [open, toggle] = useState(false),
    wrap = useRef(null),
    trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function away(e) {
      if (!wrap.current?.contains(e.target)) toggle(false);
    }
    function escape(e) {
      if (e.key === "Escape") {
        toggle(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={wrap} className="site-links">
      <button
        ref={trigger}
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => toggle(!open)}
      >
        {open ? <Close /> : <Menu />}
      </button>
      <nav
        id="site-nav"
        aria-label="Main"
        data-open={open}
        onClick={() => toggle(false)}
      >
        <Link href="/#voices">Voices</Link>
        <Link href="/#how">How it works</Link>
        <Link href="/#studio">Studio</Link>
        <Link href="/#plans">Plans</Link>
        <Link href="/business">Business</Link>
        <Link className="mobile-in" href="/sign-in">
          Sign in
        </Link>
      </nav>
    </div>
  );
}
