// =====================================================
// frontend/src/components/ui/Card.jsx
// A white rounded box with an optional title.
// =====================================================

export default function Card({ title, children, className = "" }) {
  return (
    <section className={`card ${className}`.trim()}>
      {title && <h2 className="card__title">{title}</h2>}
      <div className="card__body">{children}</div>
    </section>
  );
}