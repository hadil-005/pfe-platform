// =====================================================
// frontend/src/components/dashboard/BreakdownBar.jsx
// A bar split in colored parts, with its legend. segments:
// [{ label: "affectés", value: 4, tone: "success" }, ...]
// tone: success | warning | danger | primary | neutral
// The bar is described in words for screen readers.
// =====================================================

export default function BreakdownBar({ label, segments }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const description = `${label} : ${segments.map((segment) => `${segment.value} ${segment.label}`).join(", ")}`;

  return (
    <div className="breakdown">
      <div className="breakdown__bar" role="img" aria-label={description}>
        {total > 0 ? (
          segments
            .filter((segment) => segment.value > 0)
            .map((segment) => (
              <div
                key={segment.label}
                className={`breakdown__segment breakdown__segment--${segment.tone}`}
                style={{ width: `${(segment.value / total) * 100}%` }}
              />
            ))
        ) : (
          <div className="breakdown__segment breakdown__segment--empty" style={{ width: "100%" }} />
        )}
      </div>
      <ul className="breakdown__legend" aria-hidden="true">
        {segments.map((segment) => (
          <li key={segment.label}>
            <span className={`breakdown__dot breakdown__dot--${segment.tone}`} />
            {segment.value} {segment.label}
          </li>
        ))}
      </ul>
    </div>
  );
}