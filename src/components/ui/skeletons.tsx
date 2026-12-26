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
    <div className="cd-layer" aria-busy="true">
      <button type="button" className="cd-scrim" aria-label="Close card" tabIndex={-1} onClick={onClose} />
      <article ref={box} className="cd" role="dialog" aria-modal="true" aria-label="Loading the card">
        <div className="cd-top"><span className="sk" style={{ width: 140, height: 36 }} /></div>
        <div className="cd-body">
          <div className="cd-left">
            <div className="cd-head">
              <span className="sk" style={{ width: "70%", height: 28 }} />
              <div className="cd-tools">
                {Array.from({ length: 5 }, (_, i) => <span key={i} className="sk" style={{ width: 96, height: 36 }} />)}
              </div>
            </div>
            <div className="cd-main">
              {[0, 1, 2].map((i) => (
                <div key={i} className="cd-sec">
                  <span className="sk" style={{ width: 160, height: 20 }} />
                  <span className="sk" style={{ width: "100%", height: 64 }} />
                </div>
              ))}
            </div>
          </div>
          <aside className="cd-right">
            <span className="sk" style={{ width: "60%", height: 20 }} />
            <span className="sk" style={{ width: "100%", height: 40 }} />
            {[0, 1, 2, 3].map((i) => <span key={i} className="sk" style={{ width: `${90 - i * 8}%`, height: 14 }} />)}
          </aside>
        </div>
      </article>
    </div>
  );
}
