// One shared DeviceLicenseClient for the whole server, so the licensing route and the tester
// gate use the same instance and share its five-minute status cache.

import { DeviceLicenseClient } from './device-license-client.mjs';
import { AppConfig } from '../utils/appConfig.mjs';

let client = null;
let starting = null;

export async function getLicenseClient() {
  if (client) return client;
  if (!starting) {
    starting = (async () => {
      const created = new DeviceLicenseClient();
      await created.initialize(AppConfig.getConfig().custmgr);
      client = created;
      console.log('Device license client initialized successfully');
      return created;
    })().catch((error) => {
      starting = null; // allow a later retry instead of caching the failure
      console.error('Failed to initialize device license client:', error);
      throw error;
    });
  }
  return starting;
}
