// Speed pass: placeholders shown the moment a page or a card is opened,
// while its data loads. Plain markup (no state), so they work in loading.tsx
// files and in client components alike. Shimmer is off with reduced motion.

const LIST_CARDS = [3, 5, 2, 4];

export function BoardSkeleton() {
  return (
    <div className="board-page sk-board" aria-busy="true" aria-label="Loading the board">
      <header className="board-bar">
        <span className="sk sk-dark" style={{ width: 180, height: 20 }} />
        <span className="sk sk-dark" style={{ width: 44, height: 18 }} />
        <span className="board-bar-end"><span className="sk sk-dark" style={{ width: 120, height: 30 }} /></span>
      </header>
      <div className="board-canvas">
        {LIST_CARDS.map((n, i) => (
          <div key={i} className="list sk-list">
            <div className="list-head"><span className="sk" style={{ width: 110, height: 14 }} /></div>
            <div className="list-cards">
              {Array.from({ length: n }, (_, j) => (
                <div key={j} className="sk-card">
                  <span className="sk" style={{ width: j % 2 ? "70%" : "90%", height: 12 }} />
                  <span className="sk" style={{ width: "45%", height: 10 }} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton({ tiles = 0 }: { tiles?: number }) {
  return (
    <div className="page-inner" aria-busy="true" aria-label="Loading">
      <div className="page-head">
        <div>
          <span className="sk" style={{ width: 90, height: 12 }} />
          <span className="sk" style={{ width: 220, height: 30, marginTop: 10 }} />
          <span className="sk" style={{ width: 300, height: 14, marginTop: 12 }} />
        </div>
      </div>
      {tiles > 0 ? (
        <div className="sk-tiles">
          {Array.from({ length: tiles }, (_, i) => <span key={i} className="sk sk-tile" />)}
        </div>
      ) : (
        <div className="sk-rows">
          {Array.from({ length: 6 }, (_, i) => <span key={i} className="sk" style={{ width: `${90 - i * 7}%`, height: 16 }} />)}
        </div>
      )}
    </div>
  );
}

/** The card window's shape, shown the instant a card is clicked. */
export function CardSkeleton({ onClose }: { onClose?: () => void }) {
  return (
    <div className="modal-wrap" aria-busy="true">
      <button type="button" className="modal-scrim" aria-label="Close card" onClick={onClose} />
      <article className="modal modal-card sk-modal" role="dialog" aria-modal="true" aria-label="Loading the card">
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
