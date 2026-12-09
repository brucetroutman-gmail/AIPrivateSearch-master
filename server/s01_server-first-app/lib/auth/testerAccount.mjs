// The shared tester account.
//
// Testers all log in as one account. Its presence is driven by .env-aips so one switch turns
// tester access on or off for a machine (see tools/testdb.sh):
//
//   TESTER_EMAIL / TESTER_PASSWORD   set    -> the account exists locally, active, role 'tester'
//   either one missing                      -> every tester account is deactivated
//
// Logging in as that account is what makes the Test menu visible and the remote DB reachable
// (routes/database.mjs is gated on role 'tester'). This is a convenience gate for a trusted
// group, not a security boundary: the DB_* settings still sit in the same .env-aips.

import { UserManager } from './userManager.mjs';
import { verifyPassword } from './passwordHasher.mjs';

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TESTER_ROLE = 'tester';

export async function ensureTesterAccount(env = process.env, userManager = new UserManager()) {
  const email = env.TESTER_EMAIL;
  const password = env.TESTER_PASSWORD;
  const users = await userManager.loadUsers();
  const testers = users.filter(u => u.userRole === TESTER_ROLE);

  const deactivate = async (list) => {
    let count = 0;
    for (const tester of list) {
      if (tester.active) {
        await userManager.updateUser(tester.id, { isActive: false });
        count++;
      }
    }
    return count;
  };

  if (!email && !password) {
    const off = await deactivate(testers);
    return { enabled: false, message: `Tester access is off (TESTER_EMAIL/TESTER_PASSWORD not set)${off ? `; deactivated ${off} tester account(s)` : ''}` };
  }
  if (!email || !password) {
    await deactivate(testers);
    return { enabled: false, message: 'Tester access is off: set BOTH TESTER_EMAIL and TESTER_PASSWORD' };
  }
  if (!EMAIL_PATTERN.test(email) || password.length < MIN_PASSWORD_LENGTH) {
    await deactivate(testers);
    return { enabled: false, message: `Tester access is off: TESTER_EMAIL must be an email address and TESTER_PASSWORD at least ${MIN_PASSWORD_LENGTH} characters` };
  }

  // Any tester account under a different email is stale (the shared account was changed).
  await deactivate(testers.filter(t => t.email !== email));

  const existing = users.find(u => u.email === email);
  if (!existing) {
    await userManager.createUser(email, password, 'professional', TESTER_ROLE);
    return { enabled: true, message: `Tester account created for ${email}` };
  }
  if (existing.userRole !== TESTER_ROLE) {
    // Never turn a real user's account into the shared one.
    return { enabled: false, message: `Tester access is off: ${email} is already a ${existing.userRole} account; use a different TESTER_EMAIL` };
  }

  const updates = {};
  if (!existing.active) updates.isActive = true;
  if (!(await verifyPassword(password, existing.passwordHash))) updates.password = password;
  if (Object.keys(updates).length) await userManager.updateUser(existing.id, updates);
  return { enabled: true, message: `Tester account ready for ${email}${Object.keys(updates).length ? ' (updated)' : ''}` };
}
