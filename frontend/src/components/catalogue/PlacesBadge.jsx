// =====================================================
// frontend/src/components/catalogue/PlacesBadge.jsx
// "1 place disponible" (green) or "Complet" (red).
// =====================================================

import Badge from "../ui/Badge.jsx";

export default function PlacesBadge({ placesLeft }) {
  if (placesLeft === 0) return <Badge tone="danger">Complet</Badge>;
  const plural = placesLeft > 1 ? "s" : "";
  return <Badge tone="success">{placesLeft} place{plural} disponible{plural}</Badge>;
}
