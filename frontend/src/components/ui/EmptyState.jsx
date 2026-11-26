// =====================================================
// frontend/src/components/ui/EmptyState.jsx
// Shown when a list has nothing in it yet.
// =====================================================

export default function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={40} aria-hidden="true" />}
      <h2>{title}</h2>
      {text && <p className="text-muted">{text}</p>}
      {action}
    </div>
  );
}