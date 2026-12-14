// The shared tester account.
//
// Being the tester is decided at login, from the email alone. There is no setting or stored flag:
// any session for TESTER_ACCOUNT_EMAIL is a tester session, and no other session is.
//
// The account is an ordinary local user that an administrator creates in User Management on a
// machine licensed to the tester customer account. Logging in as it is refused on a machine
// licensed to anyone else (routes/auth.mjs), and the remote test DB re-checks the licence
// (middleware/authMiddleware.mjs). While logged in, the account acts as an administrator on the
// premium tier with tester rights (the Test menu and the remote test DB), whatever its stored
// role and tier are.

export const TESTER_ACCOUNT_EMAIL = 'adm-prem-test@a.com';
export const TESTER_USER_ROLE = 'admin';
export const TESTER_TIER = 'premium';

export function isTesterEmail(email) {
  return typeof email === 'string' && email.trim().toLowerCase() === TESTER_ACCOUNT_EMAIL;
}

// The user as the rest of the app should see it for this session. Stored records are not changed.
export function applyTesterIdentity(user) {
  if (!user) return user;
  const { tester: _storedFlag, ...rest } = user; // flags stored by v21.91-v21.99 are ignored
  if (!isTesterEmail(rest.email)) return rest;
  return { ...rest, userRole: TESTER_USER_ROLE, subscriptionTier: TESTER_TIER, tester: true };
}
