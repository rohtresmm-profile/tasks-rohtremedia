"use client";

// Spinner on the button you pressed, everywhere in Rohtrello (2026-12-17).
// Most buttons turn disabled while their save/delete/share runs. This watches
// the button that was just pressed: if it turns disabled within a moment, it
// is working, so it gets data-loading="true" (a spinner, see src/styles/base.css).
// The spinner stops when the button is enabled again, leaves the page, or the
// area around it changes (the comment appears, the popup updates). That last
// rule covers Save buttons that stay greyed out after saving because nothing
// is left to save. A 15 s safety stop ends any spinner that never settles.
// Buttons that were already disabled, or that stay enabled, are left alone.
import { useEffect } from "react";

const ARM_MS = 700;     // the button must turn disabled this soon after the press
const SETTLE_MS = 250;  // changes around it before this count as "still starting"
const MAX_MS = 15_000;

export function PressLoader() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest?.("button");
      if (!btn || btn.disabled || btn.closest("[data-no-loader]")) return;
      const armedAt = performance.now();
      let loadingAt = 0;
      const area = btn.closest("form, .pop, .modal, li, section, .panel") ?? btn.parentElement ?? document.body;
      const timers: number[] = [];

      const clear = () => {
        delete btn.dataset.loading;
        btn.removeAttribute("aria-busy");
        own.disconnect();
        around.disconnect();
        timers.forEach((t) => window.clearTimeout(t));
      };
      const own = new MutationObserver(() => {
        if (btn.disabled && !btn.dataset.loading && performance.now() - armedAt < ARM_MS) {
          btn.dataset.loading = "true";
          btn.setAttribute("aria-busy", "true");
          loadingAt = performance.now();
          around.observe(area, { childList: true, subtree: true, characterData: true });
        } else if (!btn.disabled && btn.dataset.loading) {
          clear();
        }
      });
      const around = new MutationObserver((records) => {
        if (!btn.isConnected) return clear();
        if (performance.now() - loadingAt < SETTLE_MS) return;
        if (records.some((r) => !btn.contains(r.target))) clear();
      });

      own.observe(btn, { attributes: true, attributeFilter: ["disabled"] });
      // nothing happened shortly after the press: stop watching
      timers.push(window.setTimeout(() => { if (!btn.dataset.loading) clear(); }, ARM_MS));
      timers.push(window.setTimeout(clear, MAX_MS));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
