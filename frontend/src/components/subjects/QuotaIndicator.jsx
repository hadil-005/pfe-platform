// =====================================================
// frontend/src/components/subjects/QuotaIndicator.jsx
// "2 subjects out of 3" with a progress bar and a hint.
// Data comes from the backend: { used, max, minRecommended, remaining }
// =====================================================

import Badge from "../ui/Badge.jsx";

export default function QuotaIndicator({ quota }) {
  const { used, max, minRecommended, remaining } = quota;
  const percent = Math.min(100, Math.round((used / max) * 100));
  const belowMinimum = used < minRecommended;

  let message;
  if (belowMinimum) {
    const missing = minRecommended - used;
    message = `L'établissement attend ${minRecommended} à ${max} sujets par enseignant : il vous en manque encore ${missing}.`;
  } else if (remaining === 0) {
    message = "Vous avez atteint le nombre maximal de sujets.";
  } else {
    message = `Vous pouvez encore proposer ${remaining} sujet${remaining > 1 ? "s" : ""}.`;
  }

  return (
    <div className="quota">
      <div className="quota__head">
        <strong>{used} sujet{used > 1 ? "s" : ""} sur {max}</strong>
        <Badge tone={belowMinimum ? "warning" : "success"}>
          {belowMinimum ? "Quota minimum non atteint" : "Quota respecté"}
        </Badge>
      </div>
      <div
        className="quota__bar"
        role="progressbar"
        aria-label="Sujets proposés"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={used}
      >
        <div className={`quota__fill${belowMinimum ? " quota__fill--warning" : ""}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="text-muted">{message}</p>
    </div>
  );
}