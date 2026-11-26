// =====================================================
// frontend/src/components/ui/Badge.jsx
// Small status label. tone: neutral | primary | success | warning | danger
// =====================================================

export default function Badge({ tone = "neutral", children }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}