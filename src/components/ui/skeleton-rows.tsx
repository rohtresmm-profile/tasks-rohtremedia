// Skeleton, not spinner (2026-12-24): while a list loads, show grey rows
// shaped like what is coming (a dot for a person, a long and a short line),
// shimmering softly. Feels faster than a spinner for the same wait.
const W1 = [78, 64, 86, 70, 58, 74];
const W2 = [42, 55, 36, 48, 30, 52];

export function SkeletonRows({ rows = 4, avatar = false, lines = 2, label = "Loading" }: { rows?: number; avatar?: boolean; lines?: 1 | 2; label?: string }) {
  return (
    <div className="skr" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skr-row">
          {avatar && <span className="sk skr-av" />}
          <span className="skr-lines">
            <span className="sk skr-l1" style={{ width: `${W1[i % W1.length]}%` }} />
            {lines > 1 && <span className="sk skr-l2" style={{ width: `${W2[i % W2.length]}%` }} />}
          </span>
        </div>
      ))}
    </div>
  );
}
