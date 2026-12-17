
// =====================================================
// frontend/src/config/resources.js
// Settings of the "Salles et jurys" page.
// Limits must match the backend (validators/defenseResource.validators.js).
// =====================================================

export const RESOURCE_VIEWS = Object.freeze([
  { key: "rooms", label: "Salles" },
  { key: "slots", label: "Créneaux horaires" },
  { key: "jury", label: "Jurys" },
]);

export const LIMITS = Object.freeze({
  roomName: { min: 2, max: 80 },
  building: { max: 80 },
  capacity: { min: 1, max: 1000 },
  slotLabel: { min: 1, max: 40 },
});

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// A jury has 3 teachers, one of them is the president (your specification)
export const JURY_SIZE = 3;
