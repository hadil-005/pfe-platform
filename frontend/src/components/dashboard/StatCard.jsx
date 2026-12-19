// =====================================================
// frontend/src/components/dashboard/StatCard.jsx
// One indicator: a big number, a caption, optional content (bar, small
// figures) and an optional link to the page with the details.
// =====================================================

import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";

export default function StatCard({ title, value, caption, link, children }) {
  return (
    <Card title={title}>
      {value !== undefined && (
        <div className="stat">
          <span className="stat__value">{value}</span>
          {caption && <span className="text-muted">{caption}</span>}
        </div>
      )}
      {children}
      {link && (
        <div>
          <Button as={Link} to={link.to} variant="secondary" size="sm">{link.label}</Button>
        </div>
      )}
    </Card>
  );
}