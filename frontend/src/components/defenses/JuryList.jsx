// =====================================================
// frontend/src/components/defenses/JuryList.jsx
// The three jury members, the president first.
// =====================================================

import Badge from "../ui/Badge.jsx";
import { JURY_ROLE_LABELS } from "../../config/defenses.js";

export default function JuryList({ jury }) {
  const sorted = [...jury].sort((a, b) => (a.role === "president" ? -1 : b.role === "president" ? 1 : 0));
  return (
    <ul className="jury-list" aria-label="Membres du jury">
      {sorted.map((member) => (
        <li key={`${member.name}-${member.role}`}>
          <span>{member.name}</span>
          <Badge tone={member.role === "president" ? "primary" : "neutral"}>
            {JURY_ROLE_LABELS[member.role] ?? member.role}
          </Badge>
        </li>
      ))}
    </ul>
  );
}