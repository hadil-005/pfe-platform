// =====================================================
// backend/src/config/defenseRules.js
// Rules of the defense scheduling that differ from one university to
// another. CHANGE these values to match yours.
// =====================================================

export const DEFENSE_RULES = Object.freeze({
  // Is the supervisor part of the jury of his own student?
  //   "allowed"   : he may be one of the 3 members, or not
  //   "forbidden" : he must NOT be one of the 3
  //   "required"  : he must be one of the 3
  SUPERVISOR_IN_JURY: "allowed",

  // Days of the week on which no defense can be scheduled.
  // 0 = Sunday, 1 = Monday ... 5 = Friday, 6 = Saturday.
  // Example for Friday and Saturday: [5, 6]
  FORBIDDEN_WEEKDAYS: [],

  MAX_DAYS_AHEAD: 400,     // a defense cannot be scheduled further than that
  ALLOW_PAST_DATES: false, // false: the date must be today or later
});