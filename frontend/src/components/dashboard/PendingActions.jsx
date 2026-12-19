// =====================================================
// frontend/src/components/dashboard/PendingActions.jsx
// The administrative actions waiting for the administrator.
// =====================================================

import { Link } from "react-router-dom";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import { PENDING_ACTIONS } from "../../config/dashboard.js";

export default function PendingActions({ actions }) {
  const known = actions.filter((action) => PENDING_ACTIONS[action.key]);

  if (known.length === 0) {
    return <Alert tone="success">Aucune action en attente : tout est à jour.</Alert>;
  }

  return (
    <Card title="Actions administratives en attente">
      <ul className="pending-list">
        {known.map(({ key, count }) => {
          const info = PENDING_ACTIONS[key];
          return (
            <li key={key}>
              <span className="pending-list__count">{count}</span>
              <span>{info.label(count)}</span>
              <Button as={Link} to={info.to} size="sm" variant="secondary">{info.cta}</Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}