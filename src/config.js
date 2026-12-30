import { randomBytes } from 'node:crypto';

export function loadConfig(env = process.env) {
  if (env.NODE_ENV === 'production' && !(env.ADMIN_PASSWORD && env.SESSION_SECRET && env.BASE_URL)) {
    throw new Error('In production, set ADMIN_PASSWORD, SESSION_SECRET and BASE_URL.');
  }
  // Only link types that open mail, phone or a web page.
  const contact = (env.CONTACT_URL || '').trim();
  return {
    brandName: (env.BRAND_NAME || '').trim() || 'Stamp Card',
    contactUrl: /^(mailto:|tel:|sms:|https:\/\/)/i.test(contact) ? contact : '',
    port: Number(env.PORT) || 3000,
    baseUrl: (env.BASE_URL || '').replace(/\/+$/, ''),
    dataDir: env.DATA_DIR || 'data',
    timeZone: env.TIMEZONE || 'Australia/Brisbane',
    trustProxy: env.TRUST_PROXY === '1',
    adminPassword: env.ADMIN_PASSWORD || randomBytes(9).toString('base64url'),
    generatedPassword: !env.ADMIN_PASSWORD,
    sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
  };
}
