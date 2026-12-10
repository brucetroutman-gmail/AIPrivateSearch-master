// The tester account is tied to ONE customer account. It only works on a machine whose device
// licence is registered to that customer (checked with custmgr, the same validation the rest of
// the app uses), so a copy of the tester settings on a machine licensed to anyone else does
// nothing. Checked at login and on every request for the remote test DB.

import { getLicenseClient } from './licenseClientProvider.mjs';

export const TESTER_CUSTOMER_EMAIL = 'bonnie.troutman@gmail.com';

// A failed validation call (custmgr unreachable, 1 s timeout) is not the same as a refusal.
// After a successful check the result is trusted for this long if only the network fails.
const NETWORK_GRACE_MS = 60 * 60 * 1000;

const sameEmail = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

export function createTesterLicenseGate({
  getClient = getLicenseClient,
  allowedEmail = TESTER_CUSTOMER_EMAIL,
  graceMs = NETWORK_GRACE_MS,
  now = () => Date.now()
} = {}) {
  let lastGoodAt = 0;

  return async function checkTesterLicense() {
    let status;
    try {
      status = await (await getClient()).checkLicenseStatus();
    } catch (error) {
      return { ok: false, reason: `licence check could not run (${error.message})` };
    }

    if (status && status.valid) {
      if (sameEmail(status.email, allowedEmail)) {
        lastGoodAt = now();
        return { ok: true };
      }
      return { ok: false, reason: 'this machine is not licensed to the tester customer account' };
    }

    const reason = (status && status.reason) || 'licence is not valid';
    const networkOnly = typeof reason === 'string' && reason.startsWith('Validation failed');
    if (networkOnly && lastGoodAt && now() - lastGoodAt < graceMs) {
      return { ok: true, grace: true };
    }
    return { ok: false, reason };
  };
}

export const checkTesterLicense = createTesterLicenseGate();
