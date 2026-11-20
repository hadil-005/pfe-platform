// =====================================================
// backend/src/utils/userPayload.js
// The ONLY shape in which a user is sent to the browser.
// No password hash, no tokens, no internal fields.
// =====================================================

export function toPublicUser(user) {
  // "student" or "teacher" are filled in when the user was loaded with populate()
  const profile = user.student?.firstName ? user.student : user.teacher;
  const firstName = profile?.firstName ?? null;
  const lastName = profile?.lastName ?? null;

  return {
    id: String(user._id),
    email: user.email,
    role: user.role,
    firstName,
    lastName,
    // Students and teachers: their real name. Admins: the displayName of the account.
    displayName: profile ? `${firstName} ${lastName}` : user.displayName ?? null,
  };
}