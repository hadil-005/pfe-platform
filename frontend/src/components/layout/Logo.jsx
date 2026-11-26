// =====================================================
// frontend/src/components/layout/Logo.jsx
// Placeholder logo. To use your university's logo later,
// replace this component's content with an <img>.
// =====================================================

export default function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Logo PFE">
      <rect width="32" height="32" rx="8" fill="#101886" />
      <text
        x="16" y="21" fontFamily="Arial, sans-serif" fontSize="12"
        fontWeight="700" textAnchor="middle" fill="#ffffff"
      >
        PFE
      </text>
    </svg>
  );
}