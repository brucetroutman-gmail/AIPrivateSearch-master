 
 
import { secureFs } from '../utils/secureFileOps.mjs';
import path from 'path';
import crypto from 'crypto';
import { USER_DEFAULTS } from './userDefaults.mjs';
import { hashPassword, verifyPassword, needsRehash } from './passwordHasher.mjs';

export class UserManager {
  constructor() {
    this.usersFile = '/Users/Shared/AIPrivateSearch/data/users.json';
    this.sessionsFile = '/Users/Shared/AIPrivateSearch/data/sessions.json';
    this.ensureDataDirectory();
  }

  async ensureDataDirectory() {
    const dataDir = path.dirname(this.usersFile);
    try {
      await secureFs.mkdir(dataDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  async loadUsers() {
    try {
      const data = await secureFs.readFile(this.usersFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      return [];
    }
  }

  async saveUsers(users) {
    await this.ensureDataDirectory();
    await secureFs.writeFile(this.usersFile, JSON.stringify(users, null, 2));
  }

  async loadSessions() {
    try {
      const data = await secureFs.readFile(this.sessionsFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      return {};
    }
  }

  async saveSessions(sessions) {
    await this.ensureDataDirectory();
    await secureFs.writeFile(this.sessionsFile, JSON.stringify(sessions, null, 2));
  }

  generateId() {
    return crypto.randomUUID();
  }

  async createUser(email, password, subscriptionTier = USER_DEFAULTS.SUBSCRIPTION_TIER, userRole = USER_DEFAULTS.USER_ROLE, tester = false) {
    const users = await this.loadUsers();
    
    if (users.find(u => u.email === email)) {
      throw new Error('User already exists');
    }

    const user = {
      id: this.generateId(),
      email,
      passwordHash: await hashPassword(password),
      subscriptionTier, // standard, premium, professional
      userRole, // admin, searcher
      ...(tester === true && { tester: true }), // shared tester account (see testerAccount.mjs); not settable through the API
      createdAt: new Date().toISOString(),
      lastLogin: null,
      active: true
    };

    users.push(user);
    await this.saveUsers(users);
    
    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  async authenticateUser(email, password) {
    const users = await this.loadUsers();
    const user = users.find(u => u.email === email && u.active);
    
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new Error('Invalid credentials');
    }

    // Accounts created before salted hashing hold an unsalted SHA-256; upgrade on first login.
    if (needsRehash(user.passwordHash)) {
      user.passwordHash = await hashPassword(password);
    }

    user.lastLogin = new Date().toISOString();
    await this.saveUsers(users);

    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  async getUserByEmail(email) {
    const users = await this.loadUsers();
    const user = users.find(u => u.email === email && u.active);
    
    if (!user) {
      throw new Error('User not found');
    }

    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  async getTokenTimeout() {
    // Fail hard: a session must never be issued with a lifetime the configuration did not set.
    const configPath = '/Users/Shared/AIPrivateSearch/config/app.json';
    let config;
    try {
      config = JSON.parse(await secureFs.readFile(configPath, 'utf8'));
    } catch (error) {
      throw new Error(`Cannot read bearer-token-timeout: ${configPath} is unreadable or invalid (${error.message})`);
    }
    const seconds = Number(config['bearer-token-timeout']);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new Error(`Invalid or missing "bearer-token-timeout" in ${configPath} (expected seconds > 0)`);
    }
    return seconds * 1000; // Convert seconds to milliseconds
  }

  async createSession(userId) {
    const sessions = await this.loadSessions();
    const sessionId = this.generateId();
    
    const expirationTime = await this.getTokenTimeout();
    
    sessions[sessionId] = {
      userId,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + expirationTime).toISOString()
    };

    await this.saveSessions(sessions);
    return sessionId;
  }

  async validateSession(sessionId) {
    const sessions = await this.loadSessions();
    const session = sessions[sessionId];
    
    console.log('Session lookup:', session ? 'found' : 'not found');
    if (session) {
      console.log('Session expires at:', session.expiresAt);
      console.log('Current time:', new Date().toISOString());
      console.log('Session expired?', new Date(session.expiresAt) < new Date());
    }
    
    if (!session || new Date(session.expiresAt) < new Date()) {
      return null;
    }

    const users = await this.loadUsers();
    console.log('Looking for userId:', session.userId);
    console.log('Available users:', users.map(u => ({ id: u.id, email: u.email, active: u.active })));
    
    const user = users.find(u => u.id === session.userId && u.active);
    
    console.log('User found for session:', user ? user.email : 'not found');
    
    if (!user) {
      const userById = users.find(u => u.id === session.userId);
      if (userById) {
        console.log('User exists but inactive:', userById.email, 'active:', userById.active);
      } else {
        console.log('No user found with ID:', session.userId);
      }
      return null;
    }

    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  async deleteSession(sessionId) {
    const sessions = await this.loadSessions();
    delete sessions[sessionId];
    await this.saveSessions(sessions);
  }

  async getAllUsers() {
    const users = await this.loadUsers();
    return users.map(({ passwordHash, ...user }) => user);
  }

  async updateUser(userId, updates) {
    const users = await this.loadUsers();
    const user = users.find(u => u.id === userId);
    
    if (!user) {
      throw new Error('User not found');
    }

    if (updates.subscriptionTier) user.subscriptionTier = updates.subscriptionTier;
    if (updates.userRole) user.userRole = updates.userRole;
    if (typeof updates.isActive === 'boolean') user.active = updates.isActive;
    if (typeof updates.tester === 'boolean') user.tester = updates.tester;
    if (updates.password) user.passwordHash = await hashPassword(updates.password);
    if (updates.email) user.email = updates.email;
    
    await this.saveUsers(users);
    
    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  async deleteUser(userId) {
    const users = await this.loadUsers();
    const userIndex = users.findIndex(u => u.id === userId);
    
    if (userIndex === -1) {
      throw new Error('User not found');
    }

    users.splice(userIndex, 1);
    await this.saveUsers(users);
    
    // Also delete all sessions for this user
    const sessions = await this.loadSessions();
    const updatedSessions = {};
    for (const [sessionId, session] of Object.entries(sessions)) {
      if (session.userId !== userId) {
        updatedSessions[sessionId] = session;
      }
    }
    await this.saveSessions(updatedSessions);
  }
}