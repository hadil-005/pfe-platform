// =====================================================
// frontend/src/utils/routing.js
// Where to send a user right after login.
// =====================================================

import { ROLE_HOME } from "../config/navigation.js";

// Goes back to the page the user wanted ("fromPath") ONLY if it belongs to
// his own interface. Anything else goes to his home page.
// ("/admin-evil" is refused: we require "/admin" or "/admin/...")
export function resolvePostLoginPath(user, fromPath) {
  const home = ROLE_HOME[user.role];
  const belongsToUser = fromPath && (fromPath === home || fromPath.startsWith(`${home}/`));
  return belongsToUser ? fromPath : home;
}