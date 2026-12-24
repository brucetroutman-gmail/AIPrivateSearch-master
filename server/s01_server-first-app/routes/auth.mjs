 
 
import express from 'express';
import { UserManager } from '../lib/auth/userManager.mjs';
import { requireAuth, requireRole } from '../middleware/authMiddleware.mjs';
import { USER_DEFAULTS, VALID_SUBSCRIPTION_TIERS, VALID_USER_ROLES } from '../lib/auth/userDefaults.mjs';
import { checkTesterLicense } from '../lib/licensing/testerLicense.mjs';
import { loginThrottle } from '../lib/auth/loginThrottle.mjs';
import { syncTestDbForLogin } from '../lib/utils/testDbConfig.mjs';

const router = express.Router();
const userManager = new UserManager();

// The shared tester account only works on a machine licensed to the tester customer account.
// Returns an error message when this user must not get a session, otherwise null.
async function testerLoginBlocked(user) {
  if (user.tester !== true) return null;
  const license = await checkTesterLicense();
  return license.ok ? null : `The tester account cannot be used here: ${license.reason}`;
}

// Minimum length of the admin password chosen at license activation.
const MIN_ADMIN_PASSWORD_LENGTH = 8;
const isString = (value) => typeof value === 'string';

// Loopback addresses as Node reports them (plain IPv4, IPv6, and IPv4-mapped IPv6).
const LOOPBACK_ADDRESSES = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
const isLoopbackRequest = (req) => LOOPBACK_ADDRESSES.includes(req.socket?.remoteAddress);

// Register new user
router.post('/register', requireAuth, async (req, res) => {
  try {
    // Only admins can register new users
    if (req.user.userRole !== 'admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    
    const { email, password, userRole = USER_DEFAULTS.USER_ROLE } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // New users get the same subscription tier as the admin creating them
    const user = await userManager.createUser(email, password, req.user.subscriptionTier, userRole);
    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const waitMinutes = loginThrottle.blockedFor(email);
    if (waitMinutes) {
      return res.status(429).json({ error: `Too many failed logins for this account. Try again in ${waitMinutes} minute(s).` });
    }
    let user;
    try {
      user = await userManager.authenticateUser(email, password);
    } catch (error) {
      loginThrottle.recordFailure(email);
      throw error;
    }
    loginThrottle.recordSuccess(email);
    const blocked = await testerLoginBlocked(user);
    if (blocked) return res.status(403).json({ error: blocked });
    const sessionId = await userManager.createSession(user.id);
    // Tester login adds the remote test DB settings, any other login removes them (never fails the login).
    await syncTestDbForLogin(user, () => userManager.hasActiveTesterSession());

    res.json({ success: true, user, sessionId });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

// Logout
router.post('/logout', requireAuth, async (req, res) => {
  try {
    const sessionId = req.headers.authorization?.replace('Bearer ', '') || 
                     req.cookies?.sessionId;
    
    if (sessionId) {
      await userManager.deleteSession(sessionId);
    }
    
    res.clearCookie('sessionId');
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get current user
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Get all users (admin only, filtered by subscription tier)
router.get('/users', requireAuth, async (req, res) => {
  if (req.user.userRole !== 'admin') {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  try {
    const allUsers = await userManager.getAllUsers();
    // Filter users to only show those with the same subscription tier as the admin
    const users = allUsers.filter(user => user.subscriptionTier === req.user.subscriptionTier);
    res.json({ users });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update user
router.put('/users/:userId', requireAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const { subscriptionTier, userRole, isActive, password, email } = req.body;
    
    const updates = {};
    const isAdmin = req.user.userRole === 'admin';
    const isOwnProfile = req.user.id === userId;
    
    // Check permissions
    if (!isAdmin && !isOwnProfile) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    
    // Admins can update everything for any user
    if (isAdmin) {
      if (userRole && VALID_USER_ROLES.includes(userRole)) {
        updates.userRole = userRole;
      }
      if (typeof isActive === 'boolean') {
        updates.isActive = isActive;
      }
      if (email) {
        updates.email = email;
      }
      if (password) {
        updates.password = password;
      }
    } 
    // Users can update their own email and password
    else if (isOwnProfile) {
      if (email) {
        updates.email = email;
      }
      if (password) {
        updates.password = password;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid updates provided' });
    }
    
    const user = await userManager.updateUser(userId, updates);
    res.json({ success: true, user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Delete user (admin only)
router.delete('/users/:userId', requireAuth, async (req, res) => {
  try {
    if (req.user.userRole !== 'admin') {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const { userId } = req.params;
    await userManager.deleteUser(userId);
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Create the first admin and log in (used once, by license activation).
// The email and password come from the person activating; there is no built-in default
// account. If the email already has an account, its password must match: this endpoint
// never returns a session for an existing account without proving the password.
router.post('/create-and-login-admin', async (req, res) => {
  try {
    // Defence in depth on top of the loopback-only listener: activation happens on the same
    // machine, so any request from another address is refused.
    if (!isLoopbackRequest(req)) {
      return res.status(403).json({ success: false, error: 'Admin activation is only available from this machine' });
    }
    const { email, password, subscriptionTier } = req.body;
    if (!isString(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, error: 'A valid email is required' });
    }
    if (!isString(password) || password.length < MIN_ADMIN_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, error: `Password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters` });
    }
    // Fail-fast: do not silently grant a tier. subscriptionTier must be explicit and valid.
    if (!VALID_SUBSCRIPTION_TIERS.includes(subscriptionTier)) {
      return res.status(400).json({ success: false, error: `subscriptionTier must be one of: ${VALID_SUBSCRIPTION_TIERS.join(', ')}` });
    }

    const existingUsers = await userManager.getAllUsers();
    let adminUser;
    if (existingUsers.some(user => user.email === email)) {
      const waitMinutes = loginThrottle.blockedFor(email);
      if (waitMinutes) {
        return res.status(429).json({ success: false, error: `Too many failed logins for this account. Try again in ${waitMinutes} minute(s).` });
      }
      try {
        adminUser = await userManager.authenticateUser(email, password);
      } catch {
        loginThrottle.recordFailure(email);
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }
      loginThrottle.recordSuccess(email);
      const blocked = await testerLoginBlocked(adminUser);
      if (blocked) return res.status(403).json({ success: false, error: blocked });
    } else {
      adminUser = await userManager.createUser(email, password, subscriptionTier, 'admin');
    }

    const sessionId = await userManager.createSession(adminUser.id);

    res.json({
      success: true,
      message: 'Admin created and logged in',
      user: adminUser,
      sessionId
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;