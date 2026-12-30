import { randomBytes } from 'node:crypto';

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function loadConfig(env = process.env) {
  // Render sets RENDER_EXTERNAL_URL, so a first deploy works before there is a domain.
  const baseUrl = (text(env.BASE_URL) || text(env.RENDER_EXTERNAL_URL)).replace(/\/+$/, '');
  if (baseUrl && !URL.canParse(baseUrl)) throw new Error('BASE_URL must look like https://example.com.au');
  if (env.NODE_ENV === 'production') {
    const missing = [];
    if (!(env.ADMIN_PASSWORD?.length >= 12)) missing.push('ADMIN_PASSWORD (at least 12 characters)');
    if (!(env.SESSION_SECRET?.length >= 32)) missing.push('SESSION_SECRET (at least 32 characters)');
    if (!baseUrl.startsWith('https://')) missing.push('BASE_URL (the public https address)');
    if (missing.length) throw new Error(`In production, set ${missing.join(', ')}.`);
  }
  // Only link types that open mail, phone or a web page.
  const contact = text(env.CONTACT_URL);
  const privacyEmail = text(env.PRIVACY_EMAIL);
  return {
    brandName: text(env.BRAND_NAME) || 'Stamp Card',
    contactUrl: /^(mailto:|tel:|sms:|https:\/\/)/i.test(contact) ? contact : '',
    // The "get it for your café" form on the site. ENQUIRIES=off hides it.
    enquiries: text(env.ENQUIRIES).toLowerCase() !== 'off',
    // Shown on the privacy page and on receipts.
    businessName: text(env.BUSINESS_NAME),
    abn: text(env.ABN),
    privacyEmail: EMAIL.test(privacyEmail) ? privacyEmail : '',
    dataLocation: text(env.DATA_LOCATION),
    // Used to sign message drafts and receipts.
    senderName: text(env.SENDER_NAME),
    paymentDetails: text(env.PAYMENT_DETAILS),
    // Optional price sentence for the printed flyer, e.g. "A$15 a month. No lock-in."
    priceLine: text(env.PRICE_LINE),
    // Lets search engines list the home page. Every other page stays hidden.
    indexable: env.INDEXABLE === '1',
    port: Number(env.PORT) || 3000,
    baseUrl,
    dataDir: env.DATA_DIR || 'data',
    backupKeep: Number(env.BACKUP_KEEP) || 14,
    timeZone: env.TIMEZONE || 'Australia/Brisbane',
    // The number of proxies in front (usually 1). Check the address shown on the Sistema tab.
    trustProxy: Number.parseInt(env.TRUST_PROXY, 10) > 0 ? Number.parseInt(env.TRUST_PROXY, 10) : 0,
    mediaLimitMb: Number(env.MEDIA_LIMIT_MB) > 0 ? Number(env.MEDIA_LIMIT_MB) : 500,
    adminPassword: env.ADMIN_PASSWORD || randomBytes(9).toString('base64url'),
    generatedPassword: !env.ADMIN_PASSWORD,
    sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
  };
}
