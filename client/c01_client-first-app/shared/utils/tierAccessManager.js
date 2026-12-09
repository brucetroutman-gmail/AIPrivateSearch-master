/**
 * Tier Access Manager - Client-side utility for role and tier-based access control
 */

class TierAccessManager {
  constructor() {
    this.config = null;
    this.configPath = './config/tier-access.json';
  }

  async loadConfig() {
    if (this.config) return this.config;
    
    try {
      const response = await fetch(`${window.API_BASE_URL}/api/config/tier-access.json`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      this.config = data.content ? JSON.parse(data.content) : data;
      return this.config;
    } catch (error) {
      // Fail closed. The old fallback set enabled:false, which makes checkFeatureAccess allow
      // every feature to every user whenever this file failed to load.
      console.error('Failed to load tier-access.json:', error);
      throw new Error(`Access control configuration could not be loaded (${error.message})`);
    }
  }

  async isEnabled() {
    const config = await this.loadConfig();
    return config.config?.enabled || false;
  }

  async getUserTypeInfo(tier, role) {
    const config = await this.loadConfig();
    if (role === 'tester') {
      // The shared tester account sees everything an administrator sees except the
      // administrator-only items, whatever the license tier is.
      const base = config.userTypes['professional-admin'];
      if (!base) throw new Error('tier-access.json has no "professional-admin" entry to base the tester role on');
      const adminOnly = ['.admin-only', '.menu-user-management'];
      return {
        ...base,
        cssShow: (base.cssShow || []).filter(c => !adminOnly.includes(c)),
        cssHide: [...new Set([...(base.cssHide || []), ...adminOnly])]
      };
    }
    const tierNames = { 1: 'standard', 2: 'premium', 3: 'professional' };
    const tierName = tierNames[tier] || 'standard';
    const userTypeKey = `${tierName}-${role}`;
    return config.userTypes[userTypeKey] || config.userTypes['standard-searcher'];
  }

  async checkFeatureAccess(featureName, tier, role) {
    const config = await this.loadConfig();
    
    if (!config.config.enabled) {
      return true; // If disabled, allow everything
    }

    const featureGate = config.featureGates[featureName];
    if (!featureGate) {
      return true; // If not defined, allow by default
    }

    // Check tier requirement
    if (featureGate.requiredTier && tier < featureGate.requiredTier) {
      return false;
    }

    // Check role requirement  
    if (featureGate.requiredRole && role !== featureGate.requiredRole) {
      return false;
    }

    return true;
  }

  async getAccessMatrix(tier, role) {
    const userType = await this.getUserTypeInfo(tier, role);
    return {
      menuAccess: userType.menuAccess || [],
      features: userType.features || [],
      restrictions: userType.restrictions || []
    };
  }

  async applyCSSClasses(tier, role) {
    const config = await this.loadConfig();
    
    if (!config.config.enabled) {
      return;
    }

    const userType = await this.getUserTypeInfo(tier, role);
    
    // Show elements
    (userType.cssShow || []).forEach(className => {
      const els = document.querySelectorAll(className);
      console.log(`🔐 TIER CSS SHOW: ${className} → found ${els.length} elements`);
      els.forEach(el => {
        el.classList.remove('hidden');
        el.style.display = '';
      });
    });

    // Hide elements
    (userType.cssHide || []).forEach(className => {
      const els = document.querySelectorAll(className);
      console.log(`🔐 TIER CSS HIDE: ${className} → found ${els.length} elements`);
      els.forEach(el => {
        el.classList.add('hidden');
      });
    });

    // The Test menu belongs to the tester account only: shown for role 'tester', hidden for
    // everyone else, whatever their tier. Applied last so it overrides the tier lists above.
    const isTester = role === 'tester';
    document.querySelectorAll('.menu-test, .tester-only').forEach(el => {
      el.classList.toggle('hidden', !isTester);
      if (isTester) el.style.display = '';
    });
  }

  async getMenuItems(tier, role) {
    const accessMatrix = await this.getAccessMatrix(tier, role);
    return accessMatrix.menuAccess;
  }

  async getFeatures(tier, role) {
    const accessMatrix = await this.getAccessMatrix(tier, role);
    return accessMatrix.features;
  }

  async getRestrictions(tier, role) {
    const accessMatrix = await this.getAccessMatrix(tier, role);
    return accessMatrix.restrictions;
  }

  async logAccessAttempt(featureName, tier, role, allowed) {
    const config = await this.loadConfig();
    
    if (config.config.logAccessAttempts) {
      console.log(`Access attempt: ${featureName} | Tier: ${tier} | Role: ${role} | Allowed: ${allowed}`);
    }
  }

  // Utility method to get current user's tier and role from license system
  async getCurrentUserInfo() {
    // Get tier from license system
    let tier = 1; // default to standard
    let tierName = 'standard';
    
    try {
      // Get tier from license checker
      if (window.licenseChecker) {
        await window.licenseChecker.initialize();
        const licenseStatus = await window.licenseChecker.checkLicenseStatus();
        console.log('🔐 TIER ACCESS DEBUG: License status from checker:', licenseStatus);
        if (licenseStatus && licenseStatus.valid) {
          tier = licenseStatus.tier || 1;
          const tierNames = { 1: 'standard', 2: 'premium', 3: 'professional' };
          tierName = tierNames[tier] || 'standard';
          console.log('🔐 TIER ACCESS DEBUG: Got tier from license system:', { tier, tierName });
        } else {
          console.error('🔐 TIER ACCESS ERROR: License not valid — defaulting to standard tier. Status:', licenseStatus);
        }
      } else {
        console.error('🔐 TIER ACCESS ERROR: No license checker available — license-checker.js not loaded on this page');
      }
    } catch (error) {
      console.warn('🔐 TIER ACCESS DEBUG: Could not get tier from license system:', error);
    }
    
    // Get role from localStorage (this should be set during login)
    const userUserRole = localStorage.getItem('userUserRole') || 'searcher';
    console.log('🔐 TIER ACCESS DEBUG: Got role from localStorage:', userUserRole);
    
    const result = {
      tier: tier,
      role: userUserRole,
      tierName: tierName
    };
    
    console.log('🔐 TIER ACCESS DEBUG: Final user info:', result);
    return result;
  }

  // Apply access control to current page
  async applyAccessControl() {
    const userInfo = await this.getCurrentUserInfo();
    console.log('🔐 TIER ACCESS: Applying access control for user:', userInfo);
    try {
      await this.applyCSSClasses(userInfo.tier, userInfo.role);
    } catch (error) {
      this.showConfigError(error.message);
      throw error;
    }
  }

  showConfigError(message) {
    if (typeof document === 'undefined' || document.getElementById('tier-access-error')) return;
    const banner = document.createElement('div');
    banner.id = 'tier-access-error';
    banner.style.cssText = 'background:#b00020;color:#fff;padding:0.5rem 1rem;text-align:center;font-size:0.9rem;';
    banner.textContent = `${message}. Reload the page; if this continues, check config/tier-access.json.`;
    document.body.insertBefore(banner, document.body.firstChild);
  }
}

// Create global instance
const tierAccessManager = new TierAccessManager();

// Make available globally
if (typeof window !== 'undefined') {
  window.tierAccessManager = tierAccessManager;
}

export default tierAccessManager;