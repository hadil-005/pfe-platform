// =====================================================
// frontend/src/components/defenses/ConflictList.jsx
// The conflicts sent by the server, in plain French.
// details: [{ kind: "room" | "teacher" | "unknown", name }]
// =====================================================

import Alert from "../ui/Alert.jsx";

const SENTENCES = {
  room: (name) => `La salle « ${name} » est déjà occupée à ce créneau.`,
  teacher: (name) =>
    `${name} est déjà pris à ce créneau (encadrant ou membre d'un autre jury).`,
  unknown: () => "Une autre programmation vient d'occuper une de ces ressources. Rechargez et réessayez.",
};

export default function ConflictList({ details }) {
  if (!Array.isArray(details) || details.length === 0) return null;
  return (
    <Alert tone="error">
      <strong>Conflits détectés</strong>
      <ul className="conflict-list">
        {details.map((item, index) => (
          <li key={`${item.kind}-${item.name}-${index}`}>
            {(SENTENCES[item.kind] ?? SENTENCES.unknown)(item.name)}
          </li>
        ))}
      </ul>
    </Alert>
  );
}