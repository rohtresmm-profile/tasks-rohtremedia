"use client";

import { useLayoutEffect, useRef } from "react";
import { growFromCard } from "@/lib/card-motion";

// Placeholder for the card window, shown the instant a card is clicked while
// its data loads. (Page and board skeletons were removed 2026-12-17: page
// changes now keep the current page on screen until the next one is ready,
// with a thin progress line under the top bar; see nav-progress.tsx.)
// Shimmer is off with reduced motion.

/** The card window's shape, shown the instant a card is clicked. It grows out of the clicked card. */
export function CardSkeleton({ onClose }: { onClose?: () => void }) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (box.current) growFromCard(box.current); }, []);
  return (
    <div className="modal-wrap" aria-busy="true">
      <button type="button" className="modal-scrim" aria-label="Close card" onClick={onClose} />
      <article ref={box} className="modal modal-card sk-modal" role="dialog" aria-modal="true" aria-label="Loading the card">
        <div className="modal-top"><span className="sk" style={{ width: 140, height: 28 }} /></div>
        <div className="modal-body">
          <div className="modal-left">
            <div className="modal-head">
              <span className="sk" style={{ width: 70, height: 12 }} />
              <span className="sk" style={{ width: "70%", height: 26, marginTop: 10 }} />
              <div className="sk-row">
                {Array.from({ length: 5 }, (_, i) => <span key={i} className="sk" style={{ width: 92, height: 32 }} />)}
              </div>
            </div>
            <div className="modal-main">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sk-section">
                  <span className="sk" style={{ width: 140, height: 16 }} />
                  <span className="sk" style={{ width: "100%", height: 64 }} />
                </div>
              ))}
            </div>
          </div>
          <aside className="modal-right">
            <div className="feed">
              <span className="sk" style={{ width: "60%", height: 18, marginTop: 18 }} />
              <span className="sk" style={{ width: "100%", height: 40 }} />
              {[0, 1, 2, 3].map((i) => <span key={i} className="sk" style={{ width: `${90 - i * 8}%`, height: 14 }} />)}
            </div>
          </aside>
        </div>
      </article>
    </div>
  );
}
