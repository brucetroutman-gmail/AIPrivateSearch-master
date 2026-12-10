// The shared tester account.
//
// Testers all log in as ONE account: an administrator on the premium tier that also carries the
// tester flag (adm-prem-test). The flag, and nothing else, unlocks the Test menu and the remote
// test DB (routes/database.mjs is gated on it). Other accounts, admins included, never get them.
//
// It is a user under the tester customer account: tester machines are licensed to that customer
// (see lib/licensing/testerLicense.mjs), and login is refused on any other machine. If an account
// with the tester email already exists on the machine, it is adopted as the tester account.
//
// The account is driven by .env-aips so one switch turns tester access on or off for a machine
// (see tools/testdb.sh):
//
//   TESTER_EMAIL and TESTER_PASSWORD set  -> the account exists locally, active, admin + premium
//                                            + tester, with that password
//   either one missing                    -> every tester account is deactivated
//
// The flag cannot be set through the HTTP API: only this module writes it. This is a convenience
// gate for a trusted group, not a security boundary: the DB_* settings still sit in the same
// .env-aips.

import { UserManager } from './userManager.mjs';
import { verifyPassword } from './passwordHasher.mjs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TESTER_USER_ROLE = 'admin';
export const TESTER_TIER = 'premium';

const isTesterAccount = (u) => u.tester === true || u.userRole === 'tester'; // 'tester' role: v21.91 accounts

export async function ensureTesterAccount(env = process.env, userManager = new UserManager()) {
  const email = env.TESTER_EMAIL;
  const password = env.TESTER_PASSWORD;
  const users = await userManager.loadUsers();
  const testers = users.filter(isTesterAccount);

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
  if (!EMAIL_PATTERN.test(email)) {
    await deactivate(testers);
    return { enabled: false, message: 'Tester access is off: TESTER_EMAIL must be an email address' };
  }

  // Any tester account under a different email is stale (the shared account was changed).
  await deactivate(testers.filter(t => t.email !== email));

  const existing = users.find(u => u.email === email);
  if (!existing) {
    await userManager.createUser(email, password, TESTER_TIER, TESTER_USER_ROLE, true);
    return { enabled: true, message: `Tester account created for ${email}` };
  }
  // A plain account with the tester email (for example added in User Management) is adopted as the
  // tester account.
  const adopted = !isTesterAccount(existing);

  // Keep the account exactly as defined, even if it was edited through User Management.
  const updates = {};
  if (!existing.active) updates.isActive = true;
  if (existing.tester !== true) updates.tester = true;
  if (existing.userRole !== TESTER_USER_ROLE) updates.userRole = TESTER_USER_ROLE;
  if (existing.subscriptionTier !== TESTER_TIER) updates.subscriptionTier = TESTER_TIER;
  if (!(await verifyPassword(password, existing.passwordHash))) updates.password = password;
  if (Object.keys(updates).length) await userManager.updateUser(existing.id, updates);
  const note = adopted ? ' (existing account adopted)' : Object.keys(updates).length ? ' (updated)' : '';
  return { enabled: true, message: `Tester account ready for ${email}${note}` };
}
