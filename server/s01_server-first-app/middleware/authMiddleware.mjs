 
 
import { UserManager } from '../lib/auth/userManager.mjs';
import { checkTesterLicense } from '../lib/licensing/testerLicense.mjs';

const userManager = new UserManager();

export async function requireAuth(req, res, next) {
  try {
    const sessionId = req.headers.authorization?.replace('Bearer ', '');
    
    if (!sessionId) {
      console.log('No sessionId found');
      return res.status(401).json({ error: 'Authentication required' });
    }

    const user = await userManager.validateSession(sessionId);
    console.log('Validated user:', user ? user.email : 'null');
    if (!user) {
      console.log('User validation failed');
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    req.user = user;
    next();
  } catch (error) {
    console.log('Auth error:', error);
    res.status(500).json({ error: 'Authentication error' });
  }
}

export function requireRole(roles) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Check if user has required subscription tier or user role
    const hasAccess = roles.some(role => {
      if (['standard', 'premium', 'professional'].includes(role)) {
        return req.user.subscriptionTier === role;
      }
      if (['admin', 'searcher'].includes(role)) {
        return req.user.userRole === role;
      }
      return false;
    });

    if (!hasAccess) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
}

// Access to the remote test database is limited to the shared tester account, on a machine that
// is licensed to the tester customer account. The session must be valid (requireAuth), belong to
// the account flagged tester:true (only ensureTesterAccount() sets that flag), and the licence
// check must pass. Anyone else, including other admins on the same machine, is refused.
export async function requireTester(req, res, next) {
  if (!req.user || req.user.tester !== true) {
    return res.status(403).json({
      success: false,
      error: 'The test database is only available when logged in as the tester account'
    });
  }
  try {
    const license = await checkTesterLicense();
    if (!license.ok) {
      return res.status(403).json({
        success: false,
        error: `The test database is not available: ${license.reason}`
      });
    }
    next();
  } catch (error) {
    console.error('Tester licence check failed:', error.message);
    res.status(500).json({ success: false, error: 'Tester licence check failed' });
  }
}
