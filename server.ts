import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  INITIAL_PROVIDERS,
  LEGAL_LIBRARY,
  OFFICIAL_HELPLINES,
  POLICE_BOND_VS_COURT_BAIL,
  UGANDA_DISTRICT_COORDS,
  VERIFIED_INSTITUTIONS,
  evaluateFamilyPathways,
} from './src/data/legalCorpus.ts';
import { getRelevantUgandanCases, UGANDA_CASE_LAW } from './src/data/caseLaw.ts';
import type {
  AppLanguage,
  AuditLogEntry,
  CaseItem,
  ErrorReportItem,
  FamilyAssessmentInput,
  FamilyAssessmentRecord,
  LegalProvider,
  ProviderRecommendation,
  LegalResourceTopic,
  NotificationItem,
  PublicInstitution,
  ReferralRequest,
  SavedConversation,
  SavedGuidanceItem,
  UserRole,
  VerificationStatus,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'hakiconnect-data')
  : path.resolve(__dirname, '.data');
const PRIVATE_CERTS_DIR = path.join(DATA_DIR, 'private_certs');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SECRET_FILE = path.join(DATA_DIR, 'secret.txt');

const ADMIN_EMAIL = 'anthonybyamukama111@gmail.com';

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(PRIVATE_CERTS_DIR)) {
  fs.mkdirSync(PRIVATE_CERTS_DIR, { recursive: true });
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, 'utf8');
  return generated;
}

const SESSION_SECRET = getSessionSecret();

interface UserRecord {
  id: string;
  firebaseUid?: string;
  username: string;
  fullName?: string;
  email?: string;
  emailVerified?: boolean;
  phone?: string;
  phoneVerified?: boolean;
  district?: string;
  town?: string;
  village?: string;
  preferredLanguage: AppLanguage;
  role: UserRole;
  authProvider: 'google' | 'email' | 'phone';
  passwordHash: string;
  salt: string;
  createdAt: string;
  updatedAt?: string;
}

interface StoredCaseRecord extends CaseItem {
  userId: string | null;
  guestToken: string | null;
}

interface SavedProviderBookmark {
  id: string;
  userId: string;
  providerId: string;
  providerName: string;
  district: string;
  createdAt: string;
}

interface StoredGuidanceRecord extends SavedGuidanceItem {
  userId: string;
}

interface StoredConversationRecord extends SavedConversation {
  userId: string;
}

interface OtpChallenge {
  phone: string;
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
}

interface ResetChallenge {
  email: string;
  tokenHash: string;
  expiresAt: number;
}

interface SystemErrorLog {
  id: string;
  route: string;
  message: string;
  createdAt: string;
}

interface Database {
  users: UserRecord[];
  cases: StoredCaseRecord[];
  providers: LegalProvider[];
  institutions: PublicInstitution[];
  legalTopics: LegalResourceTopic[];
  referrals: ReferralRequest[];
  assessments: FamilyAssessmentRecord[];
  savedGuidance: StoredGuidanceRecord[];
  savedProviders: SavedProviderBookmark[];
  conversations: StoredConversationRecord[];
  notifications: NotificationItem[];
  errorReports: ErrorReportItem[];
  auditLogs: AuditLogEntry[];
  systemErrors: SystemErrorLog[];
  otpChallenges: OtpChallenge[];
  resetChallenges: ResetChallenge[];
}

function sanitizeText(val: unknown, maxLen = 4000): string {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .trim()
    .slice(0, maxLen);
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('07') || digits.startsWith('03') || digits.startsWith('04')) {
    return `+256${digits.slice(1)}`;
  }
  if (digits.startsWith('256')) {
    return `+${digits}`;
  }
  return digits;
}

function readDb(): Database {
  const defaults: Database = {
    users: [],
    cases: [],
    providers: [...INITIAL_PROVIDERS],
    institutions: [...VERIFIED_INSTITUTIONS],
    legalTopics: [...LEGAL_LIBRARY],
    referrals: [],
    assessments: [],
    savedGuidance: [],
    savedProviders: [],
    conversations: [],
    notifications: [],
    errorReports: [],
    auditLogs: [],
    systemErrors: [],
    otpChallenges: [],
    resetChallenges: [],
  };

  if (!fs.existsSync(DB_FILE)) {
    return defaults;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<Database>;
    const migratedUsers: UserRecord[] = Array.isArray(parsed.users)
      ? parsed.users.map((u) => ({
          ...u,
          preferredLanguage:
            u.preferredLanguage === 'Luganda' || u.preferredLanguage === 'Kiswahili'
              ? u.preferredLanguage
              : 'English',
          role: u.role || 'general_user',
          authProvider: u.authProvider || 'email',
        }))
      : [];

    const existingProvidersRaw = Array.isArray(parsed.providers) && parsed.providers.length > 0
      ? parsed.providers
      : [...INITIAL_PROVIDERS];
    const existingProviders = existingProvidersRaw.filter(
      (provider) => !provider.isDemo && !String(provider.id || '').startsWith('prov-demo-')
    );
    // Ensure baseline provider records are present and refresh these public contact seeds once.
    const refreshedContactSeeds = new Set(['prov-fida-kampala', 'prov-jcu-kampala', 'prov-uls-lap']);
    for (const seed of INITIAL_PROVIDERS) {
      const existingIndex = existingProviders.findIndex((provider) => provider.id === seed.id);
      if (existingIndex < 0) {
        existingProviders.push(seed);
      } else if (
        refreshedContactSeeds.has(seed.id) &&
        existingProviders[existingIndex].lastVerifiedAt !== seed.lastVerifiedAt
      ) {
        // One-time refresh of these published directory contacts; preserve ownership metadata.
        existingProviders[existingIndex] = {
          ...seed,
          ...(existingProviders[existingIndex].ownerUserId
            ? { ownerUserId: existingProviders[existingIndex].ownerUserId }
            : {}),
        };
      }
    }

    const existingInstitutions = Array.isArray(parsed.institutions) && parsed.institutions.length > 0
      ? parsed.institutions
      : [...VERIFIED_INSTITUTIONS];

    const existingTopics = Array.isArray(parsed.legalTopics) && parsed.legalTopics.length > 0
      ? parsed.legalTopics
      : [...LEGAL_LIBRARY];

    return {
      users: migratedUsers,
      cases: Array.isArray(parsed.cases) ? parsed.cases : [],
      providers: existingProviders,
      institutions: existingInstitutions,
      legalTopics: existingTopics,
      referrals: Array.isArray(parsed.referrals) ? parsed.referrals : [],
      assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
      savedGuidance: Array.isArray(parsed.savedGuidance) ? parsed.savedGuidance : [],
      savedProviders: Array.isArray(parsed.savedProviders) ? parsed.savedProviders : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      errorReports: Array.isArray(parsed.errorReports) ? parsed.errorReports : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      systemErrors: Array.isArray(parsed.systemErrors) ? parsed.systemErrors : [],
      otpChallenges: Array.isArray(parsed.otpChallenges) ? parsed.otpChallenges : [],
      resetChallenges: Array.isArray(parsed.resetChallenges) ? parsed.resetChallenges : [],
    };
  } catch {
    return defaults;
  }
}

function writeDb(db: Database): void {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function hashSecret(secret: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, actualSalt, 64).toString('hex');
  return { hash, salt: actualSalt };
}

function verifySecret(secret: string, hash: string, salt: string): boolean {
  if (!hash || !salt) return false;
  const candidate = crypto.scryptSync(secret, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function signToken(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken<T>(token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function toPublicUser(u: UserRecord) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName || '',
    email: u.email || '',
    emailVerified: Boolean(u.emailVerified),
    phone: u.phone || '',
    phoneVerified: Boolean(u.phoneVerified),
    district: u.district || '',
    town: u.town || '',
    village: u.village || '',
    preferredLanguage: u.preferredLanguage || 'English',
    role: u.role || 'general_user',
    authProvider: u.authProvider || 'email',
    createdAt: u.createdAt,
  };
}

function addAuditLog(
  db: Database,
  actor: { id: string; email?: string; username?: string },
  action: string,
  targetType: string,
  targetId: string,
  details: string
) {
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    actorEmail: actor.email || actor.username || 'system',
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
  db.auditLogs = db.auditLogs.slice(0, 500);
}

function addNotification(
  db: Database,
  userId: string,
  title: string,
  body: string,
  linkPath?: string
) {
  db.notifications.unshift({
    id: crypto.randomUUID(),
    userId,
    title,
    body,
    read: false,
    linkPath,
    createdAt: new Date().toISOString(),
  });
  db.notifications = db.notifications.slice(0, 1000);
}

// Simple sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(keyPrefix: string, maxReq: number, windowMs: number): express.RequestHandler {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxReq) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const certUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function isHttpsRequest(req: express.Request): boolean {
  const forwarded = req.get('x-forwarded-proto');
  if (forwarded) {
    return forwarded.split(',')[0].trim().toLowerCase() === 'https';
  }
  return Boolean(req.secure);
}

function getCookieOptions(req: express.Request) {
  const isHttps = isHttpsRequest(req);
  return {
    httpOnly: true,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    secure: isHttps,
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  };
}

function getClearCookieOptions(req: express.Request) {
  const isHttps = isHttpsRequest(req);
  return {
    httpOnly: true,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    secure: isHttps,
    path: '/',
  };
}

function getAuthenticatedUser(req: express.Request): UserRecord | null {
  const authHeader = req.get('authorization');
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
  const cookieToken = req.cookies?.haki_session;
  const token = bearerToken || cookieToken;
  const payload = verifyToken<{ userId: string }>(token);
  if (payload?.userId) {
    const db = readDb();
    return db.users.find((u) => u.id === payload.userId) ?? null;
  }
  return null;
}

function getOrSetGuestToken(req: express.Request, res: express.Response): string {
  const existing = req.cookies?.haki_guest;
  if (typeof existing === 'string' && existing.length >= 16) {
    return existing;
  }
  const token = crypto.randomBytes(16).toString('hex');
  res.cookie('haki_guest', token, getCookieOptions(req));
  return token;
}

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  providerId: string;
} | null> {
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{
        localId: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: u.email || '',
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName || '',
      providerId: u.providerUserInfo?.[0]?.providerId || 'google.com',
    };
  } catch {
    return null;
  }
}



let firestoreAccessToken = '';
let firestoreAccessTokenExpiresAt = 0;

function encodeFirestoreValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value)
    ? { integerValue: String(value) }
    : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeFirestoreValue) } };
  if (typeof value === 'object') {
    return { mapValue: { fields: Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, encodeFirestoreValue(item)])
    ) } };
  }
  return { stringValue: String(value) };
}

function decodeFirestoreValue(value: any): any {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeFirestoreValue);
  if ('mapValue' in value) return decodeFirestoreFields(value.mapValue.fields || {});
  return null;
}

function decodeFirestoreFields(fields: Record<string, unknown>): Record<string, any> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeFirestoreValue(value)]));
}

async function getFirestoreAdminToken(): Promise<string> {
  if (firestoreAccessToken && firestoreAccessTokenExpiresAt > Date.now() + 60000) return firestoreAccessToken;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Firebase server credentials are not configured.');
  let account: { project_id?: string; client_email?: string; private_key?: string; token_uri?: string };
  try {
    account = JSON.parse(raw);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
  }
  if (account.project_id !== firebaseConfig.projectId || !account.client_email || !account.private_key) {
    throw new Error('Firebase service account does not match this HakiConnect Firebase project.');
  }
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = account.token_uri || 'https://oauth2.googleapis.com/token';
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  })).toString('base64url');
  const unsigned = header + '.' + claims;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), account.private_key).toString('base64url');
  const assertion = unsigned + '.' + signature;
  const tokenResponse = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenResponse.ok) throw new Error('Firebase service authentication failed (' + tokenResponse.status + ').');
  const tokenData = await tokenResponse.json() as { access_token?: string; expires_in?: number };
  if (!tokenData.access_token) throw new Error('Firebase did not return an access token.');
  firestoreAccessToken = tokenData.access_token;
  firestoreAccessTokenExpiresAt = Date.now() + (tokenData.expires_in || 3600) * 1000;
  return firestoreAccessToken;
}

function firestoreDocumentsUrl(path = ''): string {
  return 'https://firestore.googleapis.com/v1/projects/' + firebaseConfig.projectId +
    '/databases/' + encodeURIComponent(firebaseConfig.firestoreDatabaseId) + '/documents' + path;
}

async function firestoreRequest(path: string, init: RequestInit = {}): Promise<any> {
  const token = await getFirestoreAdminToken();
  const response = await fetch(firestoreDocumentsUrl(path), {
    ...init,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error('Firestore request failed (' + response.status + '): ' + detail.slice(0, 500));
  }
  if (response.status === 204) return null;
  return response.json();
}

async function firestoreGetDocument(collectionName: string, documentId: string): Promise<{ data: Record<string, any>; updateTime: string } | null> {
  try {
    const result = await firestoreRequest('/' + collectionName + '/' + encodeURIComponent(documentId));
    return { data: decodeFirestoreFields(result.fields || {}), updateTime: result.updateTime };
  } catch (error) {
    if (error instanceof Error && error.message.includes('(404)')) return null;
    throw error;
  }
}

async function firestoreSetDocument(
  collectionName: string,
  documentId: string,
  data: Record<string, unknown>,
  updateTime?: string
): Promise<any> {
  const query = updateTime
    ? '?currentDocument.updateTime=' + encodeURIComponent(updateTime)
    : '';
  const fields = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, encodeFirestoreValue(value)]));
  return firestoreRequest('/' + collectionName + '/' + encodeURIComponent(documentId) + query, {
    method: 'PATCH',
    body: JSON.stringify({ fields }),
  });
}

async function firestoreQuery(
  collectionName: string,
  filters: Array<{ field: string; value: string }> = [],
  max = 200
): Promise<Array<Record<string, any>>> {
  const where = filters.length === 0 ? undefined : filters.length === 1
    ? { fieldFilter: { field: { fieldPath: filters[0].field }, op: 'EQUAL', value: { stringValue: filters[0].value } } }
    : {
        compositeFilter: {
          op: 'AND',
          filters: filters.map((filter) => ({
            fieldFilter: { field: { fieldPath: filter.field }, op: 'EQUAL', value: { stringValue: filter.value } },
          })),
        },
      };
  const result = await firestoreRequest(':runQuery', {
    method: 'POST',
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: collectionName }],
      ...(where ? { where } : {}),
      limit: max,
    } }),
  });
  return (Array.isArray(result) ? result : [])
    .filter((item) => item.document)
    .map((item) => ({ ...decodeFirestoreFields(item.document.fields || {}), _updateTime: item.document.updateTime }));
}

async function getFirebaseApiUser(req: express.Request): Promise<{ id: string; email: string; emailVerified: boolean } | null> {
  const header = req.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const verified = await verifyFirebaseIdToken(token);
  return verified ? { id: verified.uid, email: verified.email, emailVerified: verified.emailVerified } : null;
}

async function linkGuestFirestoreCases(guestToken: string | undefined, userId: string): Promise<void> {
  if (!guestToken || guestToken.length < 16) return;
  const guestCases = await firestoreQuery('caseRecords', [{ field: 'guestToken', value: guestToken }], 100);
  for (const record of guestCases) {
    const current = await firestoreGetDocument('caseRecords', String(record.id));
    if (!current || current.data.userId || current.data.guestToken !== guestToken) continue;
    const linked = { ...current.data, userId, guestToken: '', poolStatus: 'Open' };
    await firestoreSetDocument('caseRecords', String(record.id), linked, current.updateTime);
    await firestoreSetDocument('cases', String(record.id), {
      id: record.id,
      userId,
      caseNumber: record.caseNumber,
      disputeType: record.disputeType,
      place: record.place,
      councilLevel: record.councilLevel,
      status: record.status,
      createdAt: record.createdAt,
    }).catch(() => undefined);
  }
}


async function hydrateProvidersFromFirestore(db: Database): Promise<void> {
  try {
    const storedProviders = await firestoreQuery('providers', [], 500);
    const storedIds = new Set(storedProviders.map((provider) => String(provider.id)));
    await Promise.all(db.providers
      .filter((provider) => provider.ownerUserId && !storedIds.has(provider.id))
      .map((provider) => firestoreSetDocument('providers', provider.id, publicProviderForFirestore(provider)).catch(() => undefined)));
    for (const stored of storedProviders) {
      if (Boolean(stored.isDemo) || String(stored.id || '').startsWith('prov-demo-')) {
        continue;
      }
      const restoredProvider = {
        id: String(stored.id),
        ownerUserId: stored.ownerUserId || undefined,
        parentProviderId: stored.parentProviderId || undefined,
        name: String(stored.name || 'Legal provider'),
        providerType: stored.providerType,
        district: String(stored.district || ''),
        town: String(stored.town || ''),
        locationDetails: String(stored.locationDetails || ''),
        specialties: Array.isArray(stored.specialties) ? stored.specialties : [],
        offersLegalAid: Boolean(stored.offersLegalAid),
        proBonoNotes: String(stored.proBonoNotes || ''),
        serviceDistricts: Array.isArray(stored.serviceDistricts) ? stored.serviceDistricts : [],
        languages: Array.isArray(stored.languages) ? stored.languages : ['English'],
        phone: String(stored.phone || ''),
        email: String(stored.email || ''),
        website: String(stored.website || ''),
        officeHours: String(stored.officeHours || ''),
        bio: String(stored.bio || ''),
        ulsRollNumber: String(stored.ulsRollNumber || ''),
        hasPrivateCertificate: Boolean(stored.hasPrivateCertificate),
        isDemo: Boolean(stored.isDemo),
        verificationStatus: stored.verificationStatus,
        verificationSourceNote: String(stored.verificationSourceNote || ''),
        lastVerifiedAt: String(stored.lastVerifiedAt || ''),
      } as LegalProvider;
      const existingIndex = db.providers.findIndex((provider) => provider.id === restoredProvider.id);
      if (existingIndex >= 0) {
        const privateStorageName = (db.providers[existingIndex] as LegalProvider & { certificateStorageName?: string }).certificateStorageName;
        db.providers[existingIndex] = {
          ...db.providers[existingIndex],
          ...restoredProvider,
          ...(privateStorageName ? { certificateStorageName: privateStorageName } : {}),
        } as LegalProvider;
      } else {
        db.providers.push(restoredProvider);
      }
    }
  } catch (error) {
    console.error('Persistent provider directory lookup unavailable:', error);
  }
}

function publicProviderForFirestore(provider: LegalProvider): Record<string, unknown> {
  return {
    id: provider.id,
    ownerUserId: provider.ownerUserId || '',
    parentProviderId: provider.parentProviderId || '',
    name: provider.name,
    providerType: provider.providerType,
    district: provider.district,
    town: provider.town,
    specialties: provider.specialties,
    offersLegalAid: provider.offersLegalAid,
    proBonoNotes: provider.proBonoNotes || '',
    serviceDistricts: provider.serviceDistricts || [],
    locationDetails: provider.locationDetails || '',
    phone: provider.phone || '',
    email: provider.email || '',
    website: provider.website || '',
    officeHours: provider.officeHours || '',
    bio: provider.bio || '',
    languages: provider.languages || [],
    ulsRollNumber: provider.ulsRollNumber || '',
    hasPrivateCertificate: Boolean(provider.hasPrivateCertificate),
    isDemo: Boolean(provider.isDemo),
    verificationStatus: provider.verificationStatus,
    verificationSourceNote: provider.verificationSourceNote || '',
    lastVerifiedAt: provider.lastVerifiedAt || '',
    updatedAt: new Date().toISOString(),
  };
}

const legalPromptCache = new Map<string, string>();

function getRelevantLegalTopics(question: string): LegalResourceTopic[] {
  const terms = new Set(question.toLowerCase().match(/[a-z]{4,}/g) || []);
  const ranked = LEGAL_LIBRARY.map((topic) => {
    const source = [
      topic.title,
      topic.actCitation,
      topic.summary,
      ...topic.keyProvisions.map((item) => `${item.section} ${item.plainEnglish}`),
    ].join(' ').toLowerCase();
    let score = 0;
    for (const term of terms) if (source.includes(term)) score += 1;
    return { topic, score };
  });
  const relevant = ranked
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  return (relevant.length ? relevant : ranked.slice(0, 3)).map(({ topic }) => topic);
}

function buildUgandanLegalSystemPrompt(language: string, question: string): string {
  let basePrompt = legalPromptCache.get(language);
  if (!basePrompt) {
    basePrompt = [
      'You are HakiConnect, a clear, empathetic Ugandan legal information assistant. Motto: "Justice closer to home."',
      `Respond exclusively in ${language}, using everyday language and explaining Ugandan legal terms simply.`,
      'Be fast, crisp, and scannable while staying legally accurate: open immediately with a direct 1-2 sentence answer, then give the relevant Ugandan legal rule (citing Act and section/article only when verified), realistic numbered next steps, key deadlines or risks, and what fact (if any) would change the advice. Aim for concise, high-signal clarity (around 180-350 words for standard questions; expand only for complex disputes or attached documents). Ask at most one focused clarifying question only when needed.',
      'Use only current, verified Ugandan law and the supplied legal references. Treat the supplied summaries as research aids, not as a substitute for the text of the Act or current Gazette amendments. Never invent statutes, section numbers, court cases, deadlines, penalties, or contact details. If a source is outdated, incomplete, or conflicts with another source, disclose that limitation and avoid stating the disputed point as settled law.',
      'Never confuse Police Bond and Court Bail: Police Bond is free and granted at a police station before court; Court Bail is granted by a court after charge. Never tell users to pay for Police Bond. Court payments must use official channels and receipts.',
      'For arrest or detention, prioritize the 48-hour court-production rule, reasons for arrest, access to a lawyer and family/doctor, free Police Bond, and how to seek Court Bail. Explain remand deadlines only when relevant to the question.',
      'For immediate danger, put emergency action first: Uganda Police 999 / 112; child-protection and GBV helpline 116; FIDA Uganda 0800 111 511.',
      'Cite relevant legal provisions only when supported by the supplied text or a current authoritative source. Distinguish binding law from practice directions, case law, and general guidance. Never invent an advocate, firm, assignment, phone number, or email; HakiConnect displays matching provider profiles separately and a recommendation is not confirmation that a lawyer has accepted the case. End with a brief note that this is general legal information, not formal advice from an advocate.',
    ].join('\n\n');
    legalPromptCache.set(language, basePrompt);
  }

  const selected = getRelevantLegalTopics(question);
  const corpusSummary = selected.map((topic) =>
    `- ${topic.title} (${topic.actCitation}): ${topic.keyProvisions.slice(0, 5).map((item) => `${item.section}: ${item.plainEnglish}`).join(' | ')}`
  ).join('\n');
  const selectedCases = getRelevantUgandanCases(question, 3);
  const caseSummary = selectedCases.length
    ? selectedCases.map((item) =>
        `- ${item.title} (${item.citation}; ${item.court}; ${item.date}; ${item.authority}): Principle: ${item.principle} How to use: ${item.howToUse} Limits: ${item.limits} Source: ${item.url}`
      ).join('\n')
    : 'No sufficiently matched case-law entry in the curated library. Do not invent or guess a judgment; answer from verified legislation and say when no case has been matched.';

  return `${basePrompt}\n\nRELEVANT UGANDAN LEGAL RESEARCH REFERENCES (check current source text before relying on a proposition):\n${corpusSummary}\n\nMATCHED UGANDAN CASE LAW (use only when genuinely relevant; accurately state court, date, citation, holding and limits; distinguish binding from persuasive authority; do not imply that similar facts guarantee the same outcome):\n${caseSummary}`;
}
function linkGuestCasesToUser(db: Database, guestToken: string | undefined, userId: string): boolean {
  if (!guestToken) return false;
  let updated = false;
  for (const c of db.cases) {
    if (!c.userId && c.guestToken === guestToken) {
      c.userId = userId;
      updated = true;
    }
  }
  return updated;
}

interface MapGroundingLink {
  title: string;
  uri: string;
  snippets?: string[];
}

function extractMapsGroundingLinks(response: unknown): MapGroundingLink[] {
  const chunks = (
    response as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{
            maps?: {
              uri?: string;
              title?: string;
              placeAnswerSources?: {
                reviewSnippets?: Array<{ title?: string; reviewSnippet?: string }>;
              };
            };
          }>;
        };
      }>;
    }
  )?.candidates?.[0]?.groundingMetadata?.groundingChunks;

  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const links: MapGroundingLink[] = [];
  for (const ch of chunks) {
    const uri = ch?.maps?.uri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const snippets = Array.isArray(ch.maps?.placeAnswerSources?.reviewSnippets)
      ? ch.maps!.placeAnswerSources!.reviewSnippets
          .map((s) => (s?.reviewSnippet || s?.title || '').trim())
          .filter(Boolean)
          .slice(0, 2)
      : undefined;
    links.push({
      title: ch.maps?.title || 'Open place in Google Maps',
      uri,
      ...(snippets && snippets.length > 0 ? { snippets } : {}),
    });
  }
  return links;
}

function buildAlternatingContents(
  history: Array<{ role: 'user' | 'bot'; text: string }>,
  currentParts: Array<Record<string, unknown>>
): Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> {
  const normalized: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
  // A compact recent window reduces prompt prefill latency without losing conversational context.
  for (const turn of history.slice(-4)) {
    const text = String(turn.text ?? '').trim().slice(0, 1800);
    if (!text) continue;
    const role: 'user' | 'model' = turn.role === 'user' ? 'user' : 'model';
    if (normalized.length === 0 && role === 'model') continue;
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push({ text });
    } else {
      normalized.push({ role, parts: [{ text }] });
    }
  }
  const prev = normalized[normalized.length - 1];
  if (prev && prev.role === 'user') {
    prev.parts.push(...currentParts);
  } else {
    normalized.push({ role: 'user', parts: currentParts });
  }
  return normalized;
}

function shouldUseMapsGrounding(question: string): boolean {
  // Maps grounding adds latency. Use it only for explicit place-finding or navigation requests,
  // not ordinary legal questions that happen to mention a court, police station, or district.
  return /\b(near me|nearby|closest|nearest|find (?:a|the|me)\s+(?:lawyer|advocate|legal aid|police station|police post|court|magistrate|hospital|shelter|clinic|office)|where can i find|where is the (?:nearest|closest|local)|directions? to|route to|navigate to|address of|phone number for|contact details for|map of)\b/i.test(question);
}

const modelCooldownUntil = new Map<string, number>();
const MODEL_COOLDOWN_MS = 120_000;
let mapsGroundingCooldownUntil = 0;

function markModelDegraded(model: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  const status = Number((err as { status?: unknown; code?: unknown })?.status ?? (err as { code?: unknown })?.code);
  if (
    status === 503 ||
    status === 429 ||
    /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|try again later|DEADLINE_EXCEEDED|timeout|timed out/i.test(msg)
  ) {
    modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
  }
}

function getPrioritizedModels(): Array<{ model: string; thinking: boolean }> {
  const now = Date.now();
  const liteCool = (modelCooldownUntil.get('gemini-3.5-flash-lite') || 0) > now;
  const hydrogenCool = (modelCooldownUntil.get('gemini-4-hydrogen') || 0) > now;
  // Default to gemini-3.5-flash-lite for sub-second TTFT streaming speed (~0.5-1.8s total);
  // automatically fail over to gemini-4-hydrogen when lite is in cooldown.
  if (liteCool && !hydrogenCool) {
    return [
      { model: 'gemini-4-hydrogen', thinking: true },
      { model: 'gemini-3.5-flash-lite', thinking: false },
    ];
  }
  return [
    { model: 'gemini-3.5-flash-lite', thinking: false },
    { model: 'gemini-4-hydrogen', thinking: true },
  ];
}

function withAttemptTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out (503 UNAVAILABLE)`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isPermanentGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = Number((err as { status?: unknown; code?: unknown })?.status ?? (err as { code?: unknown })?.code);
  if (/API_KEY_INVALID|PERMISSION_DENIED|API key not valid/i.test(msg)) {
    return true;
  }
  if (/UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|try again later|DEADLINE_EXCEEDED|timed out/i.test(msg)) {
    return false;
  }
  if (Number.isFinite(status) && [400, 401, 403].includes(status)) {
    return true;
  }
  return false;
}

function formatUserFriendlyAiError(err: unknown, context: 'assistant' | 'maps' = 'assistant'): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|API key not valid/i.test(msg)) {
    return 'HakiConnect AI is not authorised right now. Please ask an administrator to verify the Gemini API key in Settings > Secrets.';
  }
  if (/503|UNAVAILABLE|high demand|overloaded|try again later|RESOURCE_EXHAUSTED|429|DEADLINE_EXCEEDED|timeout|timed out|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg)) {
    return context === 'maps'
      ? 'The map guide is experiencing temporary high demand right now. Please try again in a few seconds.'
      : 'HakiConnect AI is experiencing temporary high demand right now. Your question is still ready below—please tap Retry in a few seconds.';
  }
  return context === 'maps'
    ? 'Could not load the map guide right now. Please try again shortly.'
    : 'Could not reach HakiConnect AI right now. Your question is still ready below—please tap Retry.';
}

async function waitWithKeepAlive(delayMs: number, onKeepAlive?: () => void): Promise<void> {
  if (delayMs <= 0) return;
  onKeepAlive?.();
  const jitter = Math.floor(Math.random() * 140);
  await new Promise((resolve) => setTimeout(resolve, delayMs + jitter));
  onKeepAlive?.();
}

async function tryGoogleMapsGrounding(params: {
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
  latLng?: { latitude: number; longitude: number };
}): Promise<{ text: string; mapLinks: MapGroundingLink[] } | null> {
  if (Date.now() < mapsGroundingCooldownUntil) {
    return null;
  }
  const { systemInstruction, contents, latLng } = params;
  try {
    const grounded = await withAttemptTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          tools: [{ googleMaps: {} }],
          ...(latLng ? { toolConfig: { retrievalConfig: { latLng } } } : {}),
        },
      }),
      6_000,
      'Maps grounding'
    );
    const text = grounded.text?.trim();
    if (text) {
      return { text, mapLinks: extractMapsGroundingLinks(grounded) };
    }
    return null;
  } catch (err) {
    if (isPermanentGeminiError(err)) {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|RESOURCE_EXHAUSTED|quota|not supported/i.test(msg)) {
      mapsGroundingCooldownUntil = Date.now() + 5 * 60_000;
    }
    return null;
  }
}

async function generateWithGeminiResilience(params: {
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
  latLng?: { latitude: number; longitude: number };
  useMapsGrounding: boolean;
  onKeepAlive?: () => void;
}): Promise<{ text: string; mapLinks: MapGroundingLink[] }> {
  const { systemInstruction, contents, latLng, useMapsGrounding, onKeepAlive } = params;

  if (useMapsGrounding) {
    const grounded = await tryGoogleMapsGrounding({ systemInstruction, contents, latLng });
    if (grounded) return grounded;
  }

  let lastErr: unknown;
  const [primary, secondary] = getPrioritizedModels();
  const attempts: Array<{ model: string; thinking: boolean; delayMs: number }> = [
    { ...primary, delayMs: 0 },
    { ...secondary, delayMs: 0 },
    { ...primary, delayMs: 500 },
    { ...secondary, delayMs: 1000 },
    { ...primary, delayMs: 1600 },
  ];

  for (const step of attempts) {
    await waitWithKeepAlive(step.delayMs, onKeepAlive);
    try {
      const res = await withAttemptTimeout(
        ai.models.generateContent({
          model: step.model,
          contents,
          config: {
            systemInstruction,
            ...(step.thinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        }),
        step.model === 'gemini-3.5-flash-lite' ? 9_000 : 14_000,
        step.model
      );
      const text = res.text?.trim();
      if (text) {
        modelCooldownUntil.delete(step.model);
        return { text, mapLinks: extractMapsGroundingLinks(res) };
      }
      lastErr = new Error('The AI model returned an empty response.');
    } catch (err) {
      lastErr = err;
      markModelDegraded(step.model, err);
      if (isPermanentGeminiError(err)) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('AI response unavailable.');
}

async function generateWithGeminiStreaming(params: {
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
  latLng?: { latitude: number; longitude: number };
  useMapsGrounding: boolean;
  onChunk: (chunk: string) => void;
  onReset?: () => void;
  onKeepAlive?: () => void;
}): Promise<{ text: string; mapLinks: MapGroundingLink[] }> {
  const { systemInstruction, contents, latLng, useMapsGrounding, onChunk, onReset, onKeepAlive } = params;

  if (useMapsGrounding) {
    const grounded = await tryGoogleMapsGrounding({ systemInstruction, contents, latLng });
    if (grounded) {
      onChunk(grounded.text);
      return grounded;
    }
    // If Maps grounding is unavailable or rate-limited, immediately stream a fast response below.
  }

  const [primary, secondary] = getPrioritizedModels();
  const streamAttempts: Array<{ model: string; thinking: boolean; delayMs: number }> = [
    { ...primary, delayMs: 0 },
    { ...secondary, delayMs: 0 },
    { ...primary, delayMs: 500 },
    { ...secondary, delayMs: 1000 },
  ];
  let lastErr: unknown;

  for (const step of streamAttempts) {
    await waitWithKeepAlive(step.delayMs, onKeepAlive);
    let text = '';
    try {
      const stream = await withAttemptTimeout(
        ai.models.generateContentStream({
          model: step.model,
          contents,
          config: {
            systemInstruction,
            ...(step.thinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        }),
        step.model === 'gemini-3.5-flash-lite' ? 8_000 : 12_000,
        `${step.model} stream`
      );
      for await (const chunk of stream) {
        const delta = chunk.text || '';
        if (!delta) continue;
        text += delta;
        onChunk(delta);
      }
      if (text.trim()) {
        modelCooldownUntil.delete(step.model);
        return { text: text.trim(), mapLinks: [] };
      }
      lastErr = new Error('The AI model returned an empty response.');
    } catch (err) {
      lastErr = err;
      markModelDegraded(step.model, err);
      if (isPermanentGeminiError(err)) {
        throw err;
      }
      if (text) {
        onReset?.();
      }
    }
  }

  await waitWithKeepAlive(1200, onKeepAlive);
  for (const step of [primary, secondary]) {
    try {
      const res = await withAttemptTimeout(
        ai.models.generateContent({
          model: step.model,
          contents,
          config: {
            systemInstruction,
            ...(step.thinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        }),
        step.model === 'gemini-3.5-flash-lite' ? 9_000 : 14_000,
        `${step.model} fallback`
      );
      const fallbackText = res.text?.trim();
      if (fallbackText) {
        modelCooldownUntil.delete(step.model);
        onReset?.();
        onChunk(fallbackText);
        return { text: fallbackText, mapLinks: extractMapsGroundingLinks(res) };
      }
    } catch (err) {
      lastErr = err;
      markModelDegraded(step.model, err);
      if (isPermanentGeminiError(err)) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('AI response unavailable.');
}

function getProviderRecommendations(
  question: string,
  district: string,
  providers: LegalProvider[]
): ProviderRecommendation[] {
  const q = question.toLowerCase();
  const isCaseHelp = /\b(my|our|i am|i'm|we are|help|need|dispute|claim|threat|evict|arrest|detain|case|inheritance|succession|widow|land|property|bail|violence)\b/i.test(q);
  if (!isCaseHelp) return [];

  const landFamily = /\b(land|property|inheritance|succession|widow|family land|evict|eviction|estate|children)\b/i.test(q);
  const criminal = /\b(arrest|detain|police|bail|charge|custody|remand)\b/i.test(q);
  const family = /\b(divorce|marriage|maintenance|children|custody|widow|succession|inheritance)\b/i.test(q);
  const humanRights = /\b(violence|abuse|threat|evict|eviction|discrimination|detention|torture)\b/i.test(q);
  const targetSpecialties = new Set<string>();
  if (landFamily) {
    targetSpecialties.add('Land and property law');
    targetSpecialties.add('Family law');
    targetSpecialties.add('Civil litigation');
  }
  if (criminal) targetSpecialties.add('Criminal law');
  if (family) {
    targetSpecialties.add('Family law');
    targetSpecialties.add("Children's rights");
  }
  if (humanRights) targetSpecialties.add('Human rights');

  const normalizedDistrict = district.trim().toLowerCase();
  const byId = new Map(providers.map((provider) => [provider.id, provider]));
  const ranked = providers
    .filter((provider) =>
      !provider.isDemo &&
      provider.verificationStatus === 'Verified' &&
      (provider.providerType === 'lawyer' || provider.providerType === 'law_firm' || provider.providerType === 'legal_aid_org')
    )
    .map((provider) => {
      const specialtyMatches = provider.specialties.filter((specialty) => targetSpecialties.has(specialty)).length;
      const serviceMatch = (provider.serviceDistricts || []).some((area) => area.toLowerCase() === normalizedDistrict);
      const exactDistrict = provider.district.toLowerCase() === normalizedDistrict;
      const northernReferral = normalizedDistrict === 'kitgum' && ['lira', 'gulu', 'pader', 'apac'].includes(provider.district.toLowerCase());
      let score = specialtyMatches * 4;
      if (provider.offersLegalAid) score += 3;
      if (serviceMatch) score += 8;
      if (exactDistrict) score += 7;
      if (northernReferral) score += 2;
      if (provider.providerType === 'lawyer') score += 2;
      if (provider.providerType === 'legal_aid_org') score += 1;
      return { provider, score, parent: provider.parentProviderId ? byId.get(provider.parentProviderId) : undefined };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const selected: typeof ranked = [];
  const seenParents = new Set<string>();
  for (const item of ranked) {
    const groupId = item.parent?.id || item.provider.id;
    if (seenParents.has(groupId)) continue;
    selected.push(item);
    seenParents.add(groupId);
    if (selected.length === 3) break;
  }

  return selected.map(({ provider, parent }) => {
    const contactProvider = parent || provider;
    return {
      id: provider.id,
      name: provider.name,
      providerType: provider.providerType,
      district: provider.district,
      town: provider.town,
      specialties: provider.specialties,
      offersLegalAid: provider.offersLegalAid || contactProvider.offersLegalAid,
      phone: provider.phone || contactProvider.phone,
      email: provider.email || contactProvider.email,
      ...((provider.website || contactProvider.website) &&
      /^https?:\/\//i.test(provider.website || contactProvider.website || '')
        ? { website: provider.website || contactProvider.website }
        : {}),
      ...(parent ? { parentProviderName: parent.name } : {}),
      ...(provider.contactPerson || contactProvider.contactPerson
        ? { contactPerson: provider.contactPerson || contactProvider.contactPerson }
        : {}),
      canReceivePlatformReferrals: Boolean(provider.ownerUserId || contactProvider.ownerUserId),
      ...(provider.referralNotes || contactProvider.referralNotes
        ? { referralNotes: provider.referralNotes || contactProvider.referralNotes }
        : {}),
      verificationStatus: provider.verificationStatus,
    };
  });
}

export async function createApp(options: { serverless?: boolean } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // ==================== AUTH ROUTES ====================
  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json({ user: user ? toPublicUser(user) : null });
  });

  app.post('/api/auth/firebase', rateLimit('auth', 30, 60000), async (req, res) => {
    try {
      const idToken = sanitizeText(req.body?.idToken, 4096);
      const requestedLang = sanitizeText(req.body?.preferredLanguage, 40) as AppLanguage;
      if (!idToken) {
        res.status(400).json({ error: 'Missing Firebase ID token.' });
        return;
      }
      const verified = await verifyFirebaseIdToken(idToken);
      if (!verified) {
        res.status(401).json({ error: 'Could not verify Google / Firebase sign-in token.' });
        return;
      }

      const db = readDb();
      let user = db.users.find(
        (u) =>
          u.firebaseUid === verified.uid ||
          (verified.email && u.email?.toLowerCase() === verified.email.toLowerCase())
      );

      const isRootAdmin =
        verified.email.toLowerCase() === ADMIN_EMAIL && verified.emailVerified;

      if (!user) {
        const baseName =
          verified.displayName ||
          (verified.email ? verified.email.split('@')[0] : `user_${verified.uid.slice(0, 6)}`);
        let username = baseName.replace(/[^a-zA-Z0-9_.\- ]/g, '').trim() || 'Citizen';
        if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
          username = `${username}_${verified.uid.slice(0, 4)}`;
        }
        user = {
          id: verified.uid,
          firebaseUid: verified.uid,
          username,
          fullName: verified.displayName || username,
          email: verified.email,
          emailVerified: verified.emailVerified,
          preferredLanguage:
            requestedLang === 'Luganda' || requestedLang === 'Kiswahili' ? requestedLang : 'English',
          role: isRootAdmin ? 'admin' : 'general_user',
          authProvider: verified.providerId.includes('google') ? 'google' : 'email',
          passwordHash: '',
          salt: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        db.users.push(user);
      } else {
        user.firebaseUid = verified.uid;
        if (verified.email) user.email = verified.email;
        user.emailVerified = verified.emailVerified || user.emailVerified;
        if (verified.displayName && !user.fullName) user.fullName = verified.displayName;
        if (isRootAdmin) user.role = 'admin';
        user.updatedAt = new Date().toISOString();
      }

      linkGuestCasesToUser(db, req.cookies?.haki_guest, user.id);
      await linkGuestFirestoreCases(req.cookies?.haki_guest, user.id).catch((error) =>
        console.error('Guest case linking to Firestore failed:', error)
      );
      writeDb(db);

      const sessionToken = signToken({ userId: user.id });
      res.cookie('haki_session', sessionToken, getCookieOptions(req));
      res.json({ user: toPublicUser(user), sessionToken });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Firebase auth sync failed.' });
    }
  });

  app.post('/api/auth/signup', rateLimit('auth', 20, 60000), async (req, res) => {
    const username = sanitizeText(req.body?.username, 80);
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const fullName = sanitizeText(req.body?.fullName, 120);
    const phoneRaw = sanitizeText(req.body?.phone, 32);
    const phone = phoneRaw ? normalizePhone(phoneRaw) : '';
    const district = sanitizeText(req.body?.district, 80);
    const town = sanitizeText(req.body?.town, 80);
    const village = sanitizeText(req.body?.village, 80);
    const preferredLanguage = (['English', 'Luganda', 'Kiswahili'].includes(req.body?.preferredLanguage)
      ? req.body.preferredLanguage
      : 'English') as AppLanguage;
    const requestedRole = sanitizeText(req.body?.role, 40) as UserRole;
    const allowedSelfRoles: UserRole[] = [
      'general_user',
      'lawyer',
      'law_firm',
      'legal_aid_org',
      'community_provider',
    ];
    const role: UserRole = allowedSelfRoles.includes(requestedRole) ? requestedRole : 'general_user';

    const password = String(req.body?.password1 ?? req.body?.password ?? '');
    const password2 = String(req.body?.password2 ?? '');

    if (!username || username.length < 2) {
      res.status(400).json({ error: 'Please enter a valid username or display name.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (/^\d+$/.test(password) || ['password', '12345678', 'qwertyui'].includes(password.toLowerCase())) {
      res.status(400).json({ error: 'That password is too simple. Please choose a stronger password.' });
      return;
    }
    if (password !== password2) {
      res.status(400).json({ error: 'The two password fields did not match.' });
      return;
    }

    const db = readDb();
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      res.status(400).json({ error: 'An account with that username already exists.' });
      return;
    }
    if (email && db.users.some((u) => u.email?.toLowerCase() === email)) {
      res.status(400).json({ error: 'An account with that email address already exists.' });
      return;
    }

    const { hash, salt } = hashSecret(password);
    const now = new Date().toISOString();
    const newUser: UserRecord = {
      id: crypto.randomUUID(),
      username,
      fullName: fullName || username,
      email: email || undefined,
      emailVerified: false,
      phone: phone || undefined,
      phoneVerified: false,
      district,
      town,
      village,
      preferredLanguage,
      role,
      authProvider: 'email',
      passwordHash: hash,
      salt,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(newUser);
    linkGuestCasesToUser(db, req.cookies?.haki_guest, newUser.id);
    await linkGuestFirestoreCases(req.cookies?.haki_guest, newUser.id).catch((error) =>
      console.error('Guest case linking to Firestore failed:', error)
    );
    addNotification(
      db,
      newUser.id,
      'Welcome to HakiConnect',
      'Your account is saved. You can switch languages, explore legal guides, request legal aid referrals, and save your family assessments securely.',
      '/account/cases/'
    );
    writeDb(db);

    const sessionToken = signToken({ userId: newUser.id });
    res.cookie('haki_session', sessionToken, getCookieOptions(req));
    res.json({ user: toPublicUser(newUser), sessionToken });
  });

  app.post('/api/auth/login', rateLimit('auth', 25, 60000), (req, res) => {
    const identifier = sanitizeText(req.body?.username ?? req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password ?? '');

    const db = readDb();
    const user = db.users.find(
      (u) =>
        u.username.toLowerCase() === identifier ||
        (u.email && u.email.toLowerCase() === identifier) ||
        (u.phone && normalizePhone(u.phone) === normalizePhone(identifier))
    );
    if (user && !user.passwordHash && user.authProvider === 'google') {
      res.status(400).json({
        error: 'This account uses Google Sign-In. Click "Continue with Google" above to sign in.',
      });
      return;
    }
    if (!user || !user.passwordHash || !verifySecret(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: 'Incorrect email/username or password.' });
      return;
    }

    if (linkGuestCasesToUser(db, req.cookies?.haki_guest, user.id)) {
      writeDb(db);
    }
    const sessionToken = signToken({ userId: user.id });
    res.cookie('haki_session', sessionToken, getCookieOptions(req));
    res.json({ user: toPublicUser(user), sessionToken });
  });

  app.post('/api/auth/otp/request', rateLimit('otp', 10, 60000), async (req, res) => {
    const rawPhone = sanitizeText(req.body?.phone, 32);
    const phone = normalizePhone(rawPhone);
    if (!phone || phone.length < 10) {
      res.status(400).json({ error: 'Please enter a valid Ugandan phone number (e.g. 0772 000 000 or +256772000000).' });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const { hash, salt } = hashSecret(code);
    const db = readDb();
    db.otpChallenges = db.otpChallenges.filter((c) => c.phone !== phone && c.expiresAt > Date.now());
    db.otpChallenges.push({
      phone,
      codeHash: hash,
      salt,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });
    writeDb(db);

    if (process.env.SMS_GATEWAY_URL && process.env.SMS_GATEWAY_API_KEY) {
      try {
        await fetch(process.env.SMS_GATEWAY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.SMS_GATEWAY_API_KEY}`,
          },
          body: JSON.stringify({
            to: phone,
            message: `Your HakiConnect verification code is ${code}. Valid for 10 minutes.`,
          }),
        });
        res.json({
          ok: true,
          phone,
          deliveryMode: 'sms_gateway',
          message: `Verification code sent via SMS to ${phone}.`,
        });
        return;
      } catch {
        // fallback below
      }
    }

    res.json({
      ok: true,
      phone,
      deliveryMode: 'sandbox_preview',
      previewCode: code,
      message:
        'Live SMS carrier gateway (SMS_GATEWAY_URL) is not configured in this environment. Use the verification code shown below to complete phone verification.',
    });
  });

  app.post('/api/auth/otp/verify', rateLimit('otp-verify', 15, 60000), async (req, res) => {
    const phone = normalizePhone(sanitizeText(req.body?.phone, 32));
    const code = sanitizeText(req.body?.code, 12);
    const fullName = sanitizeText(req.body?.fullName, 120);
    const district = sanitizeText(req.body?.district, 80);

    const db = readDb();
    const challenge = db.otpChallenges.find((c) => c.phone === phone);
    if (!challenge || challenge.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Verification code expired or not found. Please request a new code.' });
      return;
    }
    if (challenge.attempts >= 5) {
      res.status(429).json({ error: 'Too many failed verification attempts. Please request a new code.' });
      return;
    }
    challenge.attempts += 1;
    if (!verifySecret(code, challenge.codeHash, challenge.salt)) {
      writeDb(db);
      res.status(400).json({ error: 'Invalid verification code. Please check and try again.' });
      return;
    }

    db.otpChallenges = db.otpChallenges.filter((c) => c.phone !== phone);
    let user = db.users.find((u) => u.phone && normalizePhone(u.phone) === phone);
    if (!user) {
      const now = new Date().toISOString();
      user = {
        id: crypto.randomUUID(),
        username: fullName || `User_${phone.slice(-4)}`,
        fullName: fullName || `Phone User ${phone.slice(-4)}`,
        phone,
        phoneVerified: true,
        district,
        preferredLanguage: 'English',
        role: 'general_user',
        authProvider: 'phone',
        passwordHash: '',
        salt: '',
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
    } else {
      user.phoneVerified = true;
      user.updatedAt = new Date().toISOString();
    }
    linkGuestCasesToUser(db, req.cookies?.haki_guest, user.id);
    await linkGuestFirestoreCases(req.cookies?.haki_guest, user.id).catch((error) =>
      console.error('Guest case linking to Firestore failed:', error)
    );
    writeDb(db);

    const sessionToken = signToken({ userId: user.id });
    res.cookie('haki_session', sessionToken, getCookieOptions(req));
    res.json({ user: toPublicUser(user), sessionToken });
  });

  app.post('/api/auth/password-reset/request', rateLimit('reset', 10, 60000), (req, res) => {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const db = readDb();
    const user = db.users.find((u) => u.email?.toLowerCase() === email);
    if (!user) {
      // Do not leak user existence silently, yet allow clean messaging in UI
      res.json({
        ok: true,
        message: 'If an email-password account exists for that address, recovery instructions have been prepared.',
      });
      return;
    }
    if (user.authProvider === 'google' && !user.passwordHash) {
      res.json({
        ok: true,
        message: 'This account uses Google Sign-In. Please click "Continue with Google" to sign in.',
      });
      return;
    }

    const token = crypto.randomBytes(4).toString('hex').toUpperCase();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    db.resetChallenges = db.resetChallenges.filter((r) => r.email !== email && r.expiresAt > Date.now());
    db.resetChallenges.push({
      email,
      tokenHash,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    writeDb(db);

    res.json({
      ok: true,
      deliveryMode: 'sandbox_preview',
      previewToken: token,
      message:
        'Password reset token generated (outbound SMTP email server is not configured in preview). Use the recovery code below to set a new password.',
    });
  });

  app.post('/api/auth/password-reset/confirm', rateLimit('reset-confirm', 15, 60000), (req, res) => {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const token = sanitizeText(req.body?.token, 40).toUpperCase();
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    const db = readDb();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const challenge = db.resetChallenges.find(
      (r) => r.email === email && r.tokenHash === tokenHash && r.expiresAt > Date.now()
    );
    if (!challenge) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
    }
    const user = db.users.find((u) => u.email?.toLowerCase() === email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const { hash, salt } = hashSecret(newPassword);
    user.passwordHash = hash;
    user.salt = salt;
    user.updatedAt = new Date().toISOString();
    db.resetChallenges = db.resetChallenges.filter((r) => r.email !== email);
    writeDb(db);
    res.json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
  });

  app.patch('/api/auth/profile', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    const target = db.users.find((u) => u.id === user.id);
    if (!target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (req.body?.fullName !== undefined) target.fullName = sanitizeText(req.body.fullName, 120);
    if (req.body?.phone !== undefined) {
      const p = sanitizeText(req.body.phone, 32);
      target.phone = p ? normalizePhone(p) : '';
    }
    if (req.body?.district !== undefined) target.district = sanitizeText(req.body.district, 80);
    if (req.body?.town !== undefined) target.town = sanitizeText(req.body.town, 80);
    if (req.body?.village !== undefined) target.village = sanitizeText(req.body.village, 80);
    if (['English', 'Luganda', 'Kiswahili'].includes(req.body?.preferredLanguage)) {
      target.preferredLanguage = req.body.preferredLanguage;
    }
    target.updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ user: toPublicUser(target) });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('haki_session', getClearCookieOptions(req));
    res.json({ ok: true });
  });

  // ==================== CASES & REPORTING (PRESERVED + ENHANCED) ====================
  app.get('/api/cases', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    const cases = db.cases
      .filter((c) => c.userId === user.id || user.role === 'admin')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ cases });
  });

  app.post('/api/report', async (req, res) => {
    const lat = sanitizeText(req.body?.lat, 40);
    const lng = sanitizeText(req.body?.lng, 40);
    const place = sanitizeText(req.body?.place, 200);
    const disputeType = sanitizeText(req.body?.dispute_type, 80);
    const description = sanitizeText(req.body?.description, 4000);
    const phone = sanitizeText(req.body?.phone, 32);
    const consent = Boolean(req.body?.consent);

    const problems: string[] = [];
    if (!lat || !lng) problems.push('choose your location');
    if (!disputeType) problems.push('choose the type of problem');
    if (!consent) problems.push('tick the agreement box');

    if (problems.length > 0) {
      res.status(400).json({ error: `Please ${problems.join(', ')}.` });
      return;
    }

    const user = getAuthenticatedUser(req);
    const guestToken = getOrSetGuestToken(req, res);
    const db = readDb();

    const seq = String(db.cases.length + 1).padStart(4, '0');
    const year = new Date().getFullYear();
    const caseNumber = `HK-${year}-${seq}`;
    const councilLevel =
      disputeType === 'Violence' || disputeType === 'Theft' ? 'LC1 / Police' : 'LC1';

    const newCase: StoredCaseRecord = {
      id: crypto.randomUUID(),
      caseNumber,
      userId: user ? user.id : null,
      guestToken,
      lat,
      lng,
      place: place || `Location ${lat}, ${lng}`,
      disputeType,
      description,
      phone,
      councilLevel,
      status: 'Received by Local Council',
      createdAt: new Date().toISOString(),
    };

    const apiUser = await getFirebaseApiUser(req).catch(() => null);
    const caseOwnerId = apiUser?.id || user?.id || null;
    const district = Object.keys(UGANDA_DISTRICT_COORDS).find((name) =>
      place.toLowerCase().includes(name.toLowerCase())
    ) || user?.district || 'Not specified';
    const urgency = disputeType === 'Violence' ? 'Urgent' : 'Standard';
    const matchingSpecialties: string[] =
      disputeType === 'Land' ? ['Land and property law', 'Human rights'] :
      disputeType === 'Family' ? ['Family law', "Children's rights"] :
      disputeType === 'Violence' ? ['Domestic violence', 'Criminal law', 'Human rights'] :
      disputeType === 'Work' ? ['Employment law'] :
      disputeType === 'Theft' ? ['Criminal law'] : ['Civil litigation'];

    // Store the complete report privately and a separate, non-identifying summary for the lawyer pool.
    // Exact coordinates, phone number and narrative are never placed in the shared pool listing.
    try {
      await firestoreSetDocument('caseRecords', newCase.id, {
        id: newCase.id,
        caseNumber: newCase.caseNumber,
        userId: caseOwnerId || '',
        guestToken: caseOwnerId ? '' : guestToken,
        lat: newCase.lat,
        lng: newCase.lng,
        place: newCase.place,
        district,
        disputeType: newCase.disputeType,
        description: newCase.description,
        phone: newCase.phone,
        councilLevel: newCase.councilLevel,
        status: newCase.status,
        createdAt: newCase.createdAt,
        poolStatus: 'Open',
        urgency,
        poolSummary: 'A ' + disputeType.toLowerCase() + ' matter has been reported in ' + district +
          '. The submitter’s identity, contact details, exact location and full account remain private unless they separately consent to share them.',
        matchingSpecialties,
        claimedByProviderId: '',
        claimedByUserId: '',
        claimedAt: '',
      });
      if (caseOwnerId) {
        await firestoreSetDocument('cases', newCase.id, {
          id: newCase.id,
          userId: caseOwnerId,
          caseNumber: newCase.caseNumber,
          disputeType: newCase.disputeType,
          place: newCase.place,
          councilLevel: newCase.councilLevel,
          status: newCase.status,
          createdAt: newCase.createdAt,
        }).catch(() => undefined);
      }

      try {
        const allProviders = await firestoreQuery('providers', [], 500);
        const notifiedOwners = new Set<string>();
        for (const provider of allProviders) {
          if (
            provider.providerType !== 'lawyer' ||
            provider.verificationStatus !== 'Verified' ||
            provider.isDemo === true ||
            !provider.ownerUserId ||
            !Array.isArray(provider.specialties) ||
            !provider.specialties.some((item: string) => matchingSpecialties.includes(item))
          ) continue;
          const ownerIds = [provider.ownerUserId];
          if (provider.parentProviderId) {
            const parent = await firestoreGetDocument('providers', String(provider.parentProviderId));
            if (parent?.data?.ownerUserId) ownerIds.push(parent.data.ownerUserId);
          }
          for (const ownerId of ownerIds) {
            if (!ownerId || notifiedOwners.has(ownerId)) continue;
            notifiedOwners.add(ownerId);
            const notificationId = crypto.randomUUID();
            await firestoreSetDocument('users/' + ownerId + '/notifications', notificationId, {
              id: notificationId,
              userId: ownerId,
              title: 'New case matches your practice area',
              body: 'A new anonymised ' + disputeType.toLowerCase() + ' case is available in ' + district + '. Open the Case Pool to review it.',
              read: false,
              linkPath: '/portal/?tab=case-pool',
              createdAt: newCase.createdAt,
            });
          }
        }
      } catch (notificationError) {
        // A notification fan-out problem must not invalidate a report already saved durably.
        console.error('Lawyer case notification fan-out failed:', notificationError);
      }
    } catch (error) {
      console.error('Secure case-pool persistence failed:', error);
      res.status(503).json({
        error: 'We could not securely save your report to the case system. Please try again; your report has not been marked as submitted.',
      });
      return;
    }

    db.cases.push(newCase);
    if (user) {
      addNotification(
        db,
        user.id,
        `Case ${caseNumber} submitted`,
        `Your ${disputeType} report near ${newCase.place} was routed to ${councilLevel}.`,
        '/account/cases/'
      );
    }
    writeDb(db);

    res.json({ caseItem: newCase, addedToLawyerPool: true });
  });

  app.delete('/api/cases/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    const target = db.cases.find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Case not found' });
      return;
    }
    if (target.userId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    db.cases = db.cases.filter((c) => c.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });


  // ==================== PRIVATE CLIENT / PROFESSIONAL MESSAGING ====================
  app.get('/api/messages/recipients', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in to find and message legal support.' });
        return;
      }
      const [providers, chairpersons] = await Promise.all([
        firestoreQuery('providers', [], 500),
        firestoreQuery('communityContacts', [{ field: 'verificationStatus', value: 'Verified' }], 500),
      ]);
      const lawyers = providers
        .filter((p) => p.providerType === 'lawyer' && p.verificationStatus === 'Verified' && p.isDemo !== true && p.ownerUserId && p.ownerUserId !== user.id)
        .map((p) => ({
          id: String(p.id),
          recipientType: 'lawyer',
          name: String(p.name || 'Verified lawyer'),
          organisation: String(p.parentProviderName || ''),
          district: String(p.district || ''),
          specialties: Array.isArray(p.specialties) ? p.specialties : [],
          verificationStatus: 'Verified',
        }));
      const lcChairpersons = chairpersons
        .filter((p) => p.verificationStatus === 'Verified' && p.ownerUserId && p.ownerUserId !== user.id)
        .map((p) => ({
          id: String(p.id),
          recipientType: 'community_chairperson',
          name: String(p.name || 'Local Council Chairperson'),
          organisation: [p.village, p.parish, p.subCounty].filter(Boolean).join(', '),
          district: String(p.district || ''),
          specialties: ['Community mediation', 'Local Council guidance'],
          verificationStatus: 'Verified',
        }));
      res.json({ recipients: [...lawyers, ...lcChairpersons] });
    } catch (error) {
      console.error('Messaging recipient lookup failed:', error);
      res.status(503).json({ error: 'Could not load verified messaging contacts. Please try again.' });
    }
  });

  app.post('/api/community-contacts/register', rateLimit('community-contact-register', 8, 60000), async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in before registering a Local Council office.' });
        return;
      }
      const name = sanitizeText(req.body?.name, 140);
      const district = sanitizeText(req.body?.district, 80);
      const subCounty = sanitizeText(req.body?.subCounty, 100);
      const parish = sanitizeText(req.body?.parish, 100);
      const village = sanitizeText(req.body?.village, 100);
      const phone = sanitizeText(req.body?.phone, 40);
      const officeTitle = sanitizeText(req.body?.officeTitle, 60) || 'LC1 Chairperson';
      if (!name || !district || !subCounty || !parish || !village || !phone) {
        res.status(400).json({ error: 'Please provide your name, district, sub-county, parish, village and phone number.' });
        return;
      }
      const existing = await firestoreQuery('communityContacts', [{ field: 'ownerUserId', value: user.id }], 10);
      const existingPending = existing.find((item) => item.verificationStatus === 'Pending verification' || item.verificationStatus === 'Verified');
      if (existingPending) {
        res.status(409).json({ error: 'You already have a Local Council contact profile submitted or verified.' });
        return;
      }
      const id = 'lc-' + crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const contact = {
        id,
        ownerUserId: user.id,
        name,
        officeTitle,
        district,
        subCounty,
        parish,
        village,
        phone,
        email: user.email || '',
        verificationStatus: 'Pending verification',
        verificationNote: 'Submitted by the office holder; awaiting HakiConnect administrator confirmation.',
        createdAt,
        updatedAt: createdAt,
      };
      await firestoreSetDocument('communityContacts', id, contact);
      const db = readDb();
      const admin = db.users.find((item) => item.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase());
      if (admin) {
        const notificationId = crypto.randomUUID();
        await firestoreSetDocument('users/' + admin.id + '/notifications', notificationId, {
          id: notificationId, userId: admin.id, title: 'Local Council contact needs verification',
          body: name + ' submitted a ' + officeTitle + ' profile for ' + village + ', ' + parish + ', ' + district + '.',
          read: false, linkPath: '/admin/', createdAt,
        }).catch(() => undefined);
      }
      res.status(201).json({ contact: { id, name, officeTitle, district, subCounty, parish, village, verificationStatus: 'Pending verification' } });
    } catch (error) {
      console.error('Community contact registration failed:', error);
      res.status(503).json({ error: 'Could not securely submit the Local Council profile. Please try again.' });
    }
  });

  app.get('/api/messages/conversations', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in to view your messages.' });
        return;
      }
      const [asA, asB] = await Promise.all([
        firestoreQuery('chatConversations', [{ field: 'participantA', value: user.id }], 200),
        firestoreQuery('chatConversations', [{ field: 'participantB', value: user.id }], 200),
      ]);
      const unique = new Map([...asA, ...asB].map((item) => [String(item.id), item]));
      const conversations = [...unique.values()]
        .filter((item) => Array.isArray(item.participantIds) && item.participantIds.includes(user.id))
        .map((item) => ({
          id: String(item.id),
          recipientId: String(item.recipientId || ''),
          recipientType: String(item.recipientType || ''),
          recipientName: String(item.clientId === user.id ? item.professionalName : item.clientName),
          caseReference: String(item.caseReference || ''),
          lastMessage: String(item.lastMessage || ''),
          lastMessageAt: String(item.lastMessageAt || item.createdAt || ''),
          unreadCount: Number(item['unreadFor_' + user.id] || 0),
        }))
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
      res.json({ conversations });
    } catch (error) {
      console.error('Conversation list failed:', error);
      res.status(503).json({ error: 'Could not load your conversations.' });
    }
  });

  app.post('/api/messages/conversations', rateLimit('message-conversation', 30, 60000), async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in before starting a conversation.' });
        return;
      }
      const recipientId = sanitizeText(req.body?.recipientId, 128);
      const recipientType = req.body?.recipientType === 'community_chairperson' ? 'community_chairperson' : 'lawyer';
      const caseReference = sanitizeText(req.body?.caseReference, 40);
      if (!recipientId) {
        res.status(400).json({ error: 'Choose a verified lawyer or Local Council chairperson.' });
        return;
      }
      let professional: Record<string, any> | null = null;
      if (recipientType === 'lawyer') {
        const doc = await firestoreGetDocument('providers', recipientId);
        if (doc?.data.providerType === 'lawyer' && doc.data.verificationStatus === 'Verified' && doc.data.isDemo !== true && doc.data.ownerUserId) {
          professional = doc.data;
        }
      } else {
        const doc = await firestoreGetDocument('communityContacts', recipientId);
        if (doc?.data.verificationStatus === 'Verified' && doc.data.ownerUserId) professional = doc.data;
      }
      if (!professional) {
        res.status(404).json({ error: 'This contact is not currently verified or available for private messaging.' });
        return;
      }
      const professionalUserId = String(professional.ownerUserId);
      if (professionalUserId === user.id) {
        res.status(400).json({ error: 'You cannot start a conversation with your own profile.' });
        return;
      }
      const participantIds = [user.id, professionalUserId].sort();
      const conversationId = 'chat-' + crypto.createHash('sha256')
        .update([user.id, recipientType, recipientId].join(':')).digest('hex').slice(0, 40);
      const existing = await firestoreGetDocument('chatConversations', conversationId);
      const now = new Date().toISOString();
      const conversation = existing?.data || {
        id: conversationId,
        participantA: participantIds[0],
        participantB: participantIds[1],
        participantIds,
        clientId: user.id,
        clientName: 'HakiConnect client',
        professionalUserId,
        professionalName: String(professional.name || 'Legal support contact'),
        recipientId,
        recipientType,
        caseReference,
        lastMessage: '',
        lastMessageAt: now,
        createdAt: now,
        ['unreadFor_' + user.id]: 0,
        ['unreadFor_' + professionalUserId]: 0,
      };
      if (existing && (!Array.isArray(existing.data.participantIds) || !existing.data.participantIds.includes(user.id) || !existing.data.participantIds.includes(professionalUserId))) {
        res.status(403).json({ error: 'This conversation is not available to your account.' });
        return;
      }
      if (!existing) await firestoreSetDocument('chatConversations', conversationId, conversation);
      res.status(existing ? 200 : 201).json({
        conversation: {
          id: conversationId,
          recipientId,
          recipientType,
          recipientName: String(professional.name || 'Legal support contact'),
          caseReference,
          lastMessage: String(conversation.lastMessage || ''),
          lastMessageAt: String(conversation.lastMessageAt || now),
          unreadCount: 0,
        },
      });
    } catch (error) {
      console.error('Conversation creation failed:', error);
      res.status(503).json({ error: 'Could not start the conversation. Please try again.' });
    }
  });

  app.get('/api/messages/conversations/:id/messages', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in to read messages.' });
        return;
      }
      const conversation = await firestoreGetDocument('chatConversations', req.params.id);
      if (!conversation || !Array.isArray(conversation.data.participantIds) || !conversation.data.participantIds.includes(user.id)) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      const messages = await firestoreQuery('chatMessages', [{ field: 'conversationId', value: req.params.id }], 200);
      const ordered = messages
        .filter((item) => Array.isArray(item.participantIds) && item.participantIds.includes(user.id))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
        .map((item) => ({
          id: String(item.id),
          senderId: String(item.senderId),
          senderName: String(item.senderName || 'HakiConnect user'),
          body: String(item.body || ''),
          createdAt: String(item.createdAt),
        }));
      const updated = { ...conversation.data, ['unreadFor_' + user.id]: 0 };
      await firestoreSetDocument('chatConversations', req.params.id, updated, conversation.updateTime).catch(() => undefined);
      res.json({ messages: ordered });
    } catch (error) {
      console.error('Message history lookup failed:', error);
      res.status(503).json({ error: 'Could not load this conversation.' });
    }
  });

  app.post('/api/messages/conversations/:id/messages', rateLimit('send-message', 40, 60000), async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in before sending a message.' });
        return;
      }
      const body = sanitizeText(req.body?.body, 4000);
      if (!body) {
        res.status(400).json({ error: 'Write a message before sending.' });
        return;
      }
      const conversation = await firestoreGetDocument('chatConversations', req.params.id);
      if (!conversation || !Array.isArray(conversation.data.participantIds) || !conversation.data.participantIds.includes(user.id)) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      const recipientUserId = conversation.data.participantIds.find((id: string) => id !== user.id);
      if (!recipientUserId) {
        res.status(409).json({ error: 'This conversation has no other participant.' });
        return;
      }
      const professionalDoc = conversation.data.recipientType === 'lawyer'
        ? await firestoreGetDocument('providers', String(conversation.data.recipientId))
        : await firestoreGetDocument('communityContacts', String(conversation.data.recipientId));
      if (
        !professionalDoc ||
        professionalDoc.data.verificationStatus !== 'Verified' ||
        (conversation.data.recipientType === 'lawyer' &&
          (professionalDoc.data.providerType !== 'lawyer' || professionalDoc.data.isDemo === true)) ||
        professionalDoc.data.ownerUserId !== conversation.data.professionalUserId
      ) {
        res.status(403).json({ error: 'Messaging is paused because this professional profile is no longer verified.' });
        return;
      }
      const now = new Date().toISOString();
      const messageId = crypto.randomUUID();
      const senderName = 'HakiConnect member';
      const message = {
        id: messageId,
        conversationId: req.params.id,
        participantIds: conversation.data.participantIds,
        senderId: user.id,
        senderName,
        body,
        createdAt: now,
      };
      await firestoreSetDocument('chatMessages', messageId, message);
      const updatedConversation = {
        ...conversation.data,
        lastMessage: body.slice(0, 180),
        lastMessageAt: now,
        ['unreadFor_' + recipientUserId]: Number(conversation.data['unreadFor_' + recipientUserId] || 0) + 1,
      };
      await firestoreSetDocument('chatConversations', req.params.id, updatedConversation);
      const notificationId = crypto.randomUUID();
      await firestoreSetDocument('users/' + recipientUserId + '/notifications', notificationId, {
        id: notificationId,
        userId: recipientUserId,
        title: 'New HakiConnect message',
        body: body.slice(0, 140),
        read: false,
        linkPath: '/messages/?conversationId=' + encodeURIComponent(req.params.id),
        createdAt: now,
      }).catch((error) => console.error('Message notification failed:', error));
      res.status(201).json({ message: { id: messageId, senderId: user.id, senderName, body, createdAt: now } });
    } catch (error) {
      console.error('Message send failed:', error);
      res.status(503).json({ error: 'Message could not be sent. Please try again.' });
    }
  });

  // ==================== VERIFIED LAWYER CASE POOL ====================
  app.get('/api/case-pool', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in again to access the lawyer case pool.' });
        return;
      }
      const allProfiles = await firestoreQuery('providers', [], 500);
      const ownedProfiles = allProfiles.filter((provider) => provider.ownerUserId === user.id);
      const ownedOrganisationIds = new Set(ownedProfiles
        .filter((provider) => provider.providerType === 'law_firm' || provider.providerType === 'legal_aid_org')
        .map((provider) => provider.id));
      const verifiedLawyers = allProfiles.filter((provider) =>
        provider.providerType === 'lawyer' &&
        provider.verificationStatus === 'Verified' &&
        provider.isDemo !== true &&
        Array.isArray(provider.specialties) &&
        (provider.ownerUserId === user.id || ownedOrganisationIds.has(String(provider.parentProviderId || '')))
      );
      if (verifiedLawyers.length === 0) {
        res.status(403).json({ error: 'The Case Pool is available to lawyers with a verified HakiConnect profile and active account.' });
        return;
      }
      const specialties = new Set(verifiedLawyers.flatMap((provider) => provider.specialties as string[]));
      const cases = await firestoreQuery('caseRecords', [], 500);
      const visible = cases
        .filter((item) =>
          (item.poolStatus === 'Open' || item.claimedByUserId === user.id || item.claimedForUserId === user.id) &&
          Array.isArray(item.matchingSpecialties) &&
          item.matchingSpecialties.some((specialty: string) => specialties.has(specialty))
        )
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 100)
        .map((item) => ({
          id: item.id,
          caseNumber: item.caseNumber,
          disputeType: item.disputeType,
          district: item.district,
          urgency: item.urgency,
          summary: item.poolSummary,
          matchingSpecialties: item.matchingSpecialties || [],
          status: item.poolStatus,
          createdAt: item.createdAt,
          claimedByProviderId: item.claimedByProviderId || '',
          citizenConsent: item.citizenConsent === true,
          canRequest: Boolean(item.userId),
        }));
      res.json({ cases: visible, verifiedProfiles: verifiedLawyers.map((p) => ({ id: p.id, name: p.name, specialties: p.specialties, parentProviderId: p.parentProviderId || '' })) });
    } catch (error) {
      console.error('Case pool load failed:', error);
      res.status(503).json({ error: 'The secure case pool is temporarily unavailable. Please refresh shortly.' });
    }
  });

  app.post('/api/case-pool/:id/claim', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in again before requesting a case.' });
        return;
      }
      const providerId = sanitizeText(req.body?.providerId, 128);
      const providerDoc = await firestoreGetDocument('providers', providerId);
      const provider = providerDoc?.data;
      const parentProfile = provider?.parentProviderId
        ? await firestoreGetDocument('providers', String(provider.parentProviderId))
        : null;
      const managesProvider = provider && (
        provider.ownerUserId === user.id || parentProfile?.data?.ownerUserId === user.id
      );
      if (
        !provider ||
        !managesProvider ||
        provider.providerType !== 'lawyer' ||
        provider.verificationStatus !== 'Verified' ||
        provider.isDemo === true
      ) {
        res.status(403).json({ error: 'Only the owner or managing organisation of a verified, non-demo lawyer profile can request this case.' });
        return;
      }
      const caseDoc = await firestoreGetDocument('caseRecords', req.params.id);
      if (!caseDoc) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const record = caseDoc.data;
      if (!record.userId) {
        res.status(409).json({ error: 'This report must be linked to a HakiConnect account before a lawyer can request it. The citizen can sign in or create an account to link the report.' });
        return;
      }
      if (record.poolStatus !== 'Open') {
        res.status(409).json({ error: 'Another lawyer has already requested this case. It is no longer available.' });
        return;
      }
      if (!Array.isArray(record.matchingSpecialties) || !record.matchingSpecialties.some((s: string) => provider.specialties?.includes(s))) {
        res.status(403).json({ error: 'This case does not match the selected lawyer profile’s registered practice areas.' });
        return;
      }
      const now = new Date().toISOString();
      const updated = {
        ...record,
        poolStatus: 'Awaiting citizen consent',
        claimedByProviderId: provider.id,
        claimedByProviderName: provider.name,
        claimedByUserId: user.id,
        claimedForUserId: provider.ownerUserId || user.id,
        claimedAt: now,
      };
      try {
        await firestoreSetDocument('caseRecords', req.params.id, updated, caseDoc.updateTime);
      } catch {
        res.status(409).json({ error: 'Another lawyer has just requested this case. Refresh the Case Pool.' });
        return;
      }

      const notificationId = crypto.randomUUID();
      await firestoreSetDocument('users/' + user.id + '/notifications', notificationId, {
        id: notificationId,
        userId: user.id,
        title: 'Case request recorded',
        body: 'Your request for ' + record.caseNumber + ' is recorded. The submitter must consent before any identifying information is shared.',
        read: false,
        linkPath: '/portal/?tab=case-pool',
        createdAt: now,
      });
      if (provider.ownerUserId && provider.ownerUserId !== user.id) {
        const lawyerNotificationId = crypto.randomUUID();
        await firestoreSetDocument('users/' + provider.ownerUserId + '/notifications', lawyerNotificationId, {
          id: lawyerNotificationId,
          userId: provider.ownerUserId,
          title: 'Your profile has a case request',
          body: 'Your lawyer profile ' + provider.name + ' was selected by its managing organisation for ' + record.caseNumber + '. The citizen’s consent is pending.',
          read: false,
          linkPath: '/portal/?tab=case-pool',
          createdAt: now,
        });
      }
      if (record.userId) {
        const citizenNotificationId = crypto.randomUUID();
        await firestoreSetDocument('users/' + record.userId + '/notifications', citizenNotificationId, {
          id: citizenNotificationId,
          userId: record.userId,
          title: 'A verified lawyer is interested in your case',
          body: provider.name + ' has requested to assist with case ' + record.caseNumber + '. Your contact details and full report remain private until you approve sharing.',
          read: false,
          linkPath: '/account/cases/',
          createdAt: now,
        });
      }
      res.json({ ok: true, status: 'Awaiting citizen consent', caseNumber: record.caseNumber });
    } catch (error) {
      console.error('Case claim failed:', error);
      res.status(503).json({ error: 'We could not record this case request. Please try again.' });
    }
  });


  app.get('/api/case-pool/my-requests', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in to review case-assistance requests.' });
        return;
      }
      const reports = await firestoreQuery('caseRecords', [{ field: 'userId', value: user.id }], 200);
      const requests = reports
        .filter((item) => item.poolStatus === 'Awaiting citizen consent')
        .map((item) => ({
          id: item.id,
          caseNumber: item.caseNumber,
          disputeType: item.disputeType,
          district: item.district,
          lawyerName: item.claimedByProviderName || 'A verified HakiConnect lawyer',
          requestedAt: item.claimedAt,
        }));
      res.json({ requests });
    } catch (error) {
      console.error('Citizen case requests load failed:', error);
      res.status(503).json({ error: 'Could not load lawyer requests right now.' });
    }
  });

  app.patch('/api/case-pool/:id/consent', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in to respond to this request.' });
        return;
      }
      const caseDoc = await firestoreGetDocument('caseRecords', req.params.id);
      if (!caseDoc || caseDoc.data.userId !== user.id) {
        res.status(404).json({ error: 'Case request not found.' });
        return;
      }
      const record = caseDoc.data;
      if (record.poolStatus !== 'Awaiting citizen consent') {
        res.status(409).json({ error: 'This request is no longer awaiting your response.' });
        return;
      }
      const consent = req.body?.consent === true;
      const now = new Date().toISOString();
      const updated = consent
        ? { ...record, poolStatus: 'Assigned', citizenConsent: true, consentedAt: now }
        : {
            ...record,
            poolStatus: 'Open',
            claimedByProviderId: '',
            claimedByProviderName: '',
            claimedByUserId: '',
            claimedForUserId: '',
            claimedAt: '',
            citizenConsent: false,
            consentedAt: now,
          };
      try {
        await firestoreSetDocument('caseRecords', req.params.id, updated, caseDoc.updateTime);
      } catch {
        res.status(409).json({ error: 'This request changed while you were responding. Refresh and try again.' });
        return;
      }
      const lawyerUserIds = new Set([record.claimedByUserId, record.claimedForUserId].filter(Boolean));
      for (const lawyerUserId of lawyerUserIds) {
        const notificationId = crypto.randomUUID();
        await firestoreSetDocument('users/' + lawyerUserId + '/notifications', notificationId, {
          id: notificationId,
          userId: lawyerUserId,
          title: consent ? 'Citizen approved case contact' : 'Citizen declined case request',
          body: consent
            ? 'The citizen approved sharing the report and contact details for ' + record.caseNumber + '. Open the Case Pool to access the authorised details.'
            : 'The citizen declined the request for ' + record.caseNumber + '. The case has returned to the open pool.',
          read: false,
          linkPath: '/portal/?tab=case-pool',
          createdAt: now,
        });
      }
      res.json({ ok: true, status: consent ? 'Assigned' : 'Open' });
    } catch (error) {
      console.error('Citizen consent update failed:', error);
      res.status(503).json({ error: 'Could not save your decision. Please try again.' });
    }
  });

  app.get('/api/case-pool/:id/details', async (req, res) => {
    try {
      const user = await getFirebaseApiUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in again.' });
        return;
      }
      const caseDoc = await firestoreGetDocument('caseRecords', req.params.id);
      if (!caseDoc) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      const record = caseDoc.data;
      if (record.poolStatus !== 'Assigned' || record.claimedByUserId !== user.id || record.citizenConsent !== true) {
        res.status(403).json({ error: 'The citizen has not authorised access to the full report.' });
        return;
      }
      const providerDoc = await firestoreGetDocument('providers', String(record.claimedByProviderId));
      const parentDoc = providerDoc?.data?.parentProviderId
        ? await firestoreGetDocument('providers', String(providerDoc.data.parentProviderId))
        : null;
      const managesAssignedProfile = providerDoc && (
        providerDoc.data.ownerUserId === user.id || parentDoc?.data?.ownerUserId === user.id
      );
      if (!providerDoc || !managesAssignedProfile || providerDoc.data.verificationStatus !== 'Verified') {
        res.status(403).json({ error: 'The verified lawyer profile linked to this request could not be confirmed.' });
        return;
      }
      res.json({
        caseNumber: record.caseNumber,
        disputeType: record.disputeType,
        district: record.district,
        place: record.place,
        phone: record.phone,
        description: record.description,
        councilLevel: record.councilLevel,
        createdAt: record.createdAt,
      });
    } catch (error) {
      console.error('Authorised case detail load failed:', error);
      res.status(503).json({ error: 'Could not load the authorised report details.' });
    }
  });

  // ==================== LEGAL KNOWLEDGE & ARREST GUIDE ====================
  app.get('/api/legal-resources', (req, res) => {
    const q = sanitizeText(req.query?.q, 120).toLowerCase();
    const db = readDb();
    const topics = q
      ? db.legalTopics.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.summary.toLowerCase().includes(q) ||
            t.actCitation.toLowerCase().includes(q) ||
            t.keyProvisions.some(
              (p) =>
                p.section.toLowerCase().includes(q) ||
                p.plainEnglish.toLowerCase().includes(q)
            )
        )
      : db.legalTopics;

    res.json({
      topics,
      bondVsBail: POLICE_BOND_VS_COURT_BAIL,
      helplines: OFFICIAL_HELPLINES,
    });
  });

  app.get('/api/case-law', (req, res) => {
    const q = sanitizeText(req.query?.q, 160).toLowerCase();
    const category = sanitizeText(req.query?.category, 80);
    const cases = UGANDA_CASE_LAW.filter((item) => {
      const matchesCategory = !category || category === 'all' || item.category === category;
      const searchable = [item.title, item.citation, item.court, item.category, item.principle, item.tags.join(' ')].join(' ').toLowerCase();
      return matchesCategory && (!q || searchable.includes(q));
    });
    res.json({ cases, categories: [...new Set(UGANDA_CASE_LAW.map((item) => item.category))] });
  });

  // ==================== CONVERSATIONAL AI ASSISTANT ====================
  const handleAskUpload: express.RequestHandler = (req, res, next) => {
    upload.single('document')(req, res, (err) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Attached file is too large (max 10 MB).'
            : err instanceof Error
              ? err.message
              : 'Could not read attached document.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  };

  app.post('/api/ask', rateLimit('ask', 30, 60000), handleAskUpload, async (req, res) => {
    try {
      const question = sanitizeText(req.body?.question, 4000);
      const language = sanitizeText(req.body?.language || 'English', 40) || 'English';
      const conversationId = sanitizeText(req.body?.conversationId, 80) || crypto.randomUUID();
      const rawHistory = req.body?.history;
      const rawLat = req.body?.lat;
      const rawLng = req.body?.lng;
      const requestedDistrict = sanitizeText(req.body?.district, 80);
      const file = req.file;

      if (!question && !file) {
        res.status(400).json({ error: 'Please type a question or attach a document.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'AI service is temporarily unavailable because GEMINI_API_KEY is not configured.',
        });
        return;
      }

      let history: Array<{ role: 'user' | 'bot'; text: string; fileName?: string }> = [];
      if (typeof rawHistory === 'string' && rawHistory.trim()) {
        try {
          const parsed = JSON.parse(rawHistory);
          if (Array.isArray(parsed)) history = parsed;
        } catch {
          history = [];
        }
      }

      const currentParts: Array<Record<string, unknown>> = [];
      if (file) {
        if (file.size === 0 || file.buffer.length === 0) {
          res.status(400).json({ error: 'The attached file is empty. Please choose a valid document or image.' });
          return;
        }
        const ext = path.extname(file.originalname).toLowerCase();
        const isText =
          ['.txt', '.csv', '.md'].includes(ext) ||
          file.mimetype === 'text/plain' ||
          file.mimetype === 'text/csv';
        if (isText) {
          currentParts.push({
            text: `Attached document (${file.originalname}):\n${file.buffer.toString('utf8').slice(0, 60000)}`,
          });
        } else {
          const extMimeMap: Record<string, string> = {
            '.pdf': 'application/pdf',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.webp': 'image/webp',
          };
          const resolvedMime =
            file.mimetype && Object.values(extMimeMap).includes(file.mimetype)
              ? file.mimetype
              : extMimeMap[ext];
          if (!resolvedMime) {
            res.status(400).json({
              error: `Unsupported file format (${ext || file.mimetype || 'unknown'}). Please attach a PDF, PNG, JPG, or TXT file.`,
            });
            return;
          }
          currentParts.push({
            inlineData: {
              mimeType: resolvedMime,
              data: file.buffer.toString('base64'),
            },
          });
        }
      }

      currentParts.push({
        text: question || 'Please read and explain this document simply in plain language.',
      });

      const user = getAuthenticatedUser(req);
      const effectiveDistrict = requestedDistrict || user?.district || '';
      const userContext = effectiveDistrict
        ? `User residence context: District ${effectiveDistrict}${user?.town ? `, ${user.town}` : ''}. `
        : '';

      const systemInstruction = `${userContext}${buildUgandanLegalSystemPrompt(language, question)}`;
      const contents = buildAlternatingContents(history, currentParts);

      const parsedLat = rawLat !== undefined && rawLat !== '' ? Number(rawLat) : NaN;
      const parsedLng = rawLng !== undefined && rawLng !== '' ? Number(rawLng) : NaN;
      const districtCoords = effectiveDistrict ? UGANDA_DISTRICT_COORDS[effectiveDistrict] : undefined;
      const latLng =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        Math.abs(parsedLat) <= 90 &&
        Math.abs(parsedLng) <= 180
          ? { latitude: parsedLat, longitude: parsedLng }
          : districtCoords
            ? { latitude: districtCoords.lat, longitude: districtCoords.lng }
            : { latitude: 0.3136, longitude: 32.5811 };

      const useMaps =
        !file &&
        (req.body?.useMapsGrounding === 'true' || shouldUseMapsGrounding(question));

      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const { text: answer, mapLinks } = await generateWithGeminiStreaming({
        systemInstruction,
        contents,
        latLng,
        useMapsGrounding: useMaps,
        onChunk: (chunk) => {
          if (!res.destroyed) res.write(`event: delta\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
        },
        onReset: () => {
          if (!res.destroyed) res.write(`event: reset\ndata: ${JSON.stringify({ reset: true })}\n\n`);
        },
        onKeepAlive: () => {
          if (!res.destroyed) res.write(': keepalive\n\n');
        },
      });

      const lowerQuestion = question.toLowerCase();
      const questionDistrict = Object.keys(UGANDA_DISTRICT_COORDS).find((name) =>
        lowerQuestion.includes(name.toLowerCase())
      );
      const recommendationDistrict = questionDistrict || effectiveDistrict;
      const recommendationDb = readDb();
      const recommendedProviders = getProviderRecommendations(question, recommendationDistrict, recommendationDb.providers);

      const matchText = `${question}\n${answer}`.toLowerCase();
      const crisisAlert =
        /arrest|detain|police cell|beaten|torture|domestic violence|abused|rape|defilement|suicide|bleeding|danger|threat|okusibwa|okukubwa|okukwatibwa|kukamatwa|kupigwa|ubakaji|999|116/i.test(
          matchText
        );

      // Attach only the legal topics selected from the user's question. This avoids
      // manufacturing citations from words in the generated answer or linking a case
      // judgment where the actual instrument (e.g. the Bail Practice Directions) is needed.
      const citationTopics = question
        ? getRelevantLegalTopics(question).filter((topic) =>
            !['penal-criminal-procedure', 'children-trafficking-privacy'].includes(topic.id)
          )
        : [];
      const citations: Array<{ title: string; section: string; officialUrl?: string }> = [
        ...citationTopics.map((topic) => ({
          title: topic.shortTitle || topic.title,
          section: topic.keyProvisions.slice(0, 4).map((item) => item.section).join('; ') || 'Relevant provisions',
          ...(topic.officialUrl ? { officialUrl: topic.officialUrl } : {}),
        })),
        ...getRelevantUgandanCases(question, 3).map((item) => ({
          title: item.title,
          section: `${item.citation} · ${item.court} · ${item.date} · ${item.authority} precedent`,
          officialUrl: item.url,
        })),
      ];

      if (user) {
        const db = readDb();
        const updatedMsgs = [
          ...history.map((m, idx) => ({
            id: `${Date.now()}-${idx}`,
            role: m.role,
            text: m.text,
            fileName: m.fileName,
          })),
          {
            id: `${Date.now()}-u`,
            role: 'user' as const,
            text: question || `Document: ${file?.originalname || 'Attachment'}`,
            fileName: file?.originalname,
          },
          {
            id: `${Date.now()}-b`,
            role: 'bot' as const,
            text: answer,
            citations,
            mapLinks,
            crisisAlert,
            recommendedProviders,
          },
        ];
        const existingConv = db.conversations.find(
          (c) => c.id === conversationId && c.userId === user.id
        );
        if (existingConv) {
          existingConv.messages = updatedMsgs;
          existingConv.language = language;
          existingConv.updatedAt = new Date().toISOString();
        } else {
          db.conversations.unshift({
            id: conversationId,
            userId: user.id,
            title: (question || file?.originalname || 'Legal consultation').slice(0, 120),
            language,
            messages: updatedMsgs,
            updatedAt: new Date().toISOString(),
          });
        }
        db.conversations = db.conversations.slice(0, 400);
        writeDb(db);
      }

      if (!res.destroyed) {
        res.write(`event: done\ndata: ${JSON.stringify({ answer, citations, mapLinks, crisisAlert, conversationId, recommendedProviders })}\n\n`);
        res.end();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      try {
        const db = readDb();
        db.systemErrors.unshift({
          id: crypto.randomUUID(),
          route: '/api/ask',
          message,
          createdAt: new Date().toISOString(),
        });
        db.systemErrors = db.systemErrors.slice(0, 200);
        writeDb(db);
      } catch {
        // ignore log write failure
      }
      const errorMessage = formatUserFriendlyAiError(err, 'assistant');
      if (res.headersSent) {
        if (!res.destroyed) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: errorMessage })}\n\n`);
          res.end();
        }
      } else {
        res.status(503).json({ error: errorMessage });
      }
    }
  });

  // ==================== LEGAL DIRECTORY & PORTAL ====================
  app.get('/api/providers', async (req, res) => {
    const q = sanitizeText(req.query?.q, 120).toLowerCase();
    const district = sanitizeText(req.query?.district, 80).toLowerCase();
    const specialty = sanitizeText(req.query?.specialty, 80).toLowerCase();
    const legalAidOnly = req.query?.legalAid === 'true';
    const verifiedOnly = req.query?.verifiedOnly === 'true';

    const db = readDb();
    await hydrateProvidersFromFirestore(db);
    const liveProviders = db.providers.filter(
      (provider) => !provider.isDemo && !String(provider.id || '').startsWith('prov-demo-')
    );
    const providerById = new Map(liveProviders.map((provider) => [provider.id, provider]));
    let list = liveProviders.map((p) => ({
      ...p,
      ...(p.parentProviderId && providerById.has(p.parentProviderId)
        ? { parentProviderName: providerById.get(p.parentProviderId)?.name }
        : {}),
      canReceivePlatformReferrals: Boolean(
        p.ownerUserId || (p.parentProviderId && providerById.get(p.parentProviderId)?.ownerUserId)
      ),
      // Ensure private storage fields are never leaked
      certificateStorageName: undefined,
    }));

    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.district.toLowerCase().includes(q) ||
          p.town.toLowerCase().includes(q) ||
          p.bio.toLowerCase().includes(q) ||
          (p.parentProviderName || '').toLowerCase().includes(q) ||
          p.specialties.some((s) => s.toLowerCase().includes(q))
      );
    }
    if (district && district !== 'all') {
      list = list.filter((p) => p.district.toLowerCase().includes(district));
    }
    if (specialty && specialty !== 'all') {
      list = list.filter((p) => p.specialties.some((s) => s.toLowerCase() === specialty));
    }
    if (legalAidOnly) {
      list = list.filter((p) => p.offersLegalAid);
    }
    if (verifiedOnly) {
      list = list.filter((p) => p.verificationStatus === 'Verified');
    }

    res.json({ providers: list });
  });

  app.post('/api/providers/register', async (req, res) => {
    const sessionUser = getAuthenticatedUser(req);
    const firebaseUser = sessionUser ? null : await getFirebaseApiUser(req).catch(() => null);
    const user = sessionUser || (firebaseUser ? ({
      id: firebaseUser.id,
      username: firebaseUser.email ? firebaseUser.email.split('@')[0] : 'HakiConnect user',
      email: firebaseUser.email,
      preferredLanguage: 'English',
      role: 'general_user',
      authProvider: 'google',
      passwordHash: '',
      salt: '',
      createdAt: new Date().toISOString(),
    } as UserRecord) : null);
    if (!user) {
      res.status(401).json({ error: 'Please sign in before registering a lawyer, firm, or legal aid profile.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 160);
    const providerType = ['lawyer', 'law_firm', 'legal_aid_org'].includes(req.body?.providerType)
      ? req.body.providerType
      : 'lawyer';
    const district = sanitizeText(req.body?.district, 80);
    const town = sanitizeText(req.body?.town, 80);
    const locationDetails = sanitizeText(req.body?.locationDetails, 240);
    const specialties = Array.isArray(req.body?.specialties)
      ? req.body.specialties.slice(0, 10).map((s: unknown) => sanitizeText(s, 60))
      : [];
    const offersLegalAid = Boolean(req.body?.offersLegalAid);
    const proBonoNotes = sanitizeText(req.body?.proBonoNotes, 400);
    const languages = Array.isArray(req.body?.languages)
      ? req.body.languages.slice(0, 10).map((l: unknown) => sanitizeText(l, 40))
      : ['English'];
    const phone = sanitizeText(req.body?.phone, 40);
    const email = sanitizeText(req.body?.email, 160);
    const website = sanitizeText(req.body?.website, 200);
    const officeHours = sanitizeText(req.body?.officeHours, 120) || 'Mon–Fri 8:30 AM – 5:00 PM';
    const bio = sanitizeText(req.body?.bio, 1200);
    const ulsRollNumber = sanitizeText(req.body?.ulsRollNumber, 60);
    const parentProviderId = sanitizeText(req.body?.parentProviderId, 128);

    if (!name || !district || specialties.length === 0) {
      res.status(400).json({ error: 'Please provide name, district, and at least one legal specialty.' });
      return;
    }

    const db = readDb();
    let parentProvider: LegalProvider | undefined;
    if (parentProviderId) {
      parentProvider = db.providers.find(
        (p) => p.id === parentProviderId && p.ownerUserId === user.id &&
          (p.providerType === 'law_firm' || p.providerType === 'legal_aid_org')
      );
      if (!parentProvider) {
        const storedParent = await firestoreGetDocument('providers', parentProviderId).catch(() => null);
        if (
          storedParent?.data?.ownerUserId === user.id &&
          (storedParent.data.providerType === 'law_firm' || storedParent.data.providerType === 'legal_aid_org')
        ) {
          parentProvider = storedParent.data as LegalProvider;
        }
      }
      if (!parentProvider || providerType !== 'lawyer') {
        res.status(403).json({ error: 'A lawyer can only be added to a law firm or legal-aid organisation that you manage.' });
        return;
      }
    }
    // NEVER auto-verify upon registration!
    const provider: LegalProvider = {
      id: `prov-${crypto.randomUUID().slice(0, 8)}`,
      ownerUserId: user.id,
      ...(parentProvider ? { parentProviderId: parentProvider.id } : {}),
      name,
      providerType,
      district,
      town: town || district,
      locationDetails,
      specialties,
      offersLegalAid,
      proBonoNotes,
      languages,
      phone,
      email: email || user.email || '',
      website,
      officeHours,
      bio,
      ulsRollNumber,
      verificationStatus: 'Pending verification',
      verificationSourceNote:
        'Submitted via Lawyers & Firms Portal — awaiting Administrator & Practising Certificate review.',
      hasPrivateCertificate: false,
    };

    try {
      await firestoreSetDocument('providers', provider.id, publicProviderForFirestore(provider));
    } catch (error) {
      console.error('Provider profile persistence failed:', error);
      res.status(503).json({ error: 'Your profile could not be securely saved. Please try again.' });
      return;
    }

    db.providers.push(provider);
    const dbUser = db.users.find((u) => u.id === user.id);
    if (dbUser && dbUser.role === 'general_user') {
      dbUser.role = providerType;
    }
    addAuditLog(
      db,
      user,
      'PROVIDER_REGISTERED',
      'provider',
      provider.id,
      `${name} registered as ${providerType} with initial status Pending verification.`
    );
    addNotification(
      db,
      user.id,
      'Profile submitted for verification',
      `${name} was created with status "Pending verification". Upload your Practising Certificate so an administrator can review and verify your credentials.`,
      '/portal/'
    );
    writeDb(db);

    res.json({ provider });
  });

  const handleCertUpload: express.RequestHandler = (req, res, next) => {
    certUpload.single('certificate')(req, res, (err) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
            ? 'Certificate file is too large (max 5 MB).'
            : err instanceof Error
              ? err.message
              : 'Could not upload certificate file.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  };

  app.post('/api/providers/:id/certificate', handleCertUpload, async (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    await hydrateProvidersFromFirestore(db);
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Provider profile not found.' });
      return;
    }
    if (provider.ownerUserId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'You do not have permission to upload certificates for this profile.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a practising certificate file (PDF, JPG, or PNG).' });
      return;
    }
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.pdf', '.jpg', '.jpeg', '.png'].includes(ext)) {
      res.status(400).json({ error: 'Only PDF, JPG, or PNG certificate files are allowed.' });
      return;
    }

    const storageFilename = `${provider.id}-${crypto.randomUUID()}${ext}`;
    const safePath = path.resolve(PRIVATE_CERTS_DIR, storageFilename);
    if (!safePath.startsWith(PRIVATE_CERTS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }

    fs.writeFileSync(safePath, file.buffer);
    provider.hasPrivateCertificate = true;
    provider.certificateOriginalName = sanitizeText(file.originalname, 120);
    provider.certificateUploadedAt = new Date().toISOString();
    provider.certificateExpiryDate = sanitizeText(req.body?.expiryDate, 40) || undefined;
    if (provider.verificationStatus === 'Pending verification' || provider.verificationStatus === 'Rejected') {
      provider.verificationStatus = 'Under review';
    }
    // Store private filename strictly outside public JSON payloads
    (provider as LegalProvider & { certificateStorageName?: string }).certificateStorageName = storageFilename;

    addAuditLog(
      db,
      user,
      'CERTIFICATE_UPLOADED',
      'provider',
      provider.id,
      `Private practising certificate uploaded (${provider.certificateOriginalName}).`
    );
    writeDb(db);

    res.json({
      provider: {
        ...provider,
        certificateStorageName: undefined,
      },
    });
  });

  // Protected private certificate download: ONLY owning provider or admin!
  app.get('/api/providers/:id/certificate', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to access private practising certificates.' });
      return;
    }
    const db = readDb();
    const provider = db.providers.find((p) => p.id === req.params.id) as
      | (LegalProvider & { certificateStorageName?: string })
      | undefined;
    if (!provider) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    if (provider.ownerUserId !== user.id && user.role !== 'admin') {
      res.status(403).json({
        error: 'Access denied. Practising certificates are strictly confidential and accessible only to the submitting advocate or platform administrators.',
      });
      return;
    }
    if (!provider.certificateStorageName) {
      res.status(404).json({ error: 'No practising certificate file has been uploaded for this profile.' });
      return;
    }

    const safePath = path.resolve(PRIVATE_CERTS_DIR, provider.certificateStorageName);
    if (!safePath.startsWith(PRIVATE_CERTS_DIR + path.sep) || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Certificate file could not be located on secure storage.' });
      return;
    }

    addAuditLog(
      db,
      user,
      'PRIVATE_CERTIFICATE_VIEWED',
      'provider',
      provider.id,
      `Authorized download of ${provider.certificateOriginalName || 'certificate'}`
    );
    writeDb(db);

    res.download(safePath, provider.certificateOriginalName || 'practising-certificate.pdf');
  });

  // ==================== REFERRALS ====================
  app.get('/api/referrals', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    const myProviderIds = new Set(
      db.providers.filter((p) => p.ownerUserId === user.id).map((p) => p.id)
    );
    const referrals = db.referrals
      .filter((r) => r.userId === user.id || myProviderIds.has(r.providerId) || user.role === 'admin')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ referrals });
  });

  app.post('/api/referrals', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to request and track a legal referral.' });
      return;
    }
    const providerId = sanitizeText(req.body?.providerId, 128);
    const specialty = sanitizeText(req.body?.specialty, 80);
    const summary = sanitizeText(req.body?.summary, 2000);
    const contactPhone = sanitizeText(req.body?.contactPhone, 40) || user.phone || '';
    const district = sanitizeText(req.body?.district, 80) || user.district || 'Kampala';

    const db = readDb();
    const provider = db.providers.find((p) => p.id === providerId);
    if (!provider) {
      res.status(404).json({ error: 'Selected legal provider not found.' });
      return;
    }
    if (provider.isDemo) {
      res.status(400).json({ error: 'This is a demonstration profile and cannot receive real referrals. Please choose a live provider.' });
      return;
    }
    const providerOrganisation = provider.parentProviderId
      ? db.providers.find((p) => p.id === provider.parentProviderId)
      : undefined;
    if (!provider.ownerUserId && !providerOrganisation?.ownerUserId) {
      res.status(409).json({
        error: 'This provider is not yet receiving referrals through HakiConnect. Please contact them directly using the published contact details.',
      });
      return;
    }
    if (!summary || summary.length < 5) {
      res.status(400).json({ error: 'Please briefly describe the help you need.' });
      return;
    }

    const now = new Date().toISOString();
    const parentProvider = provider.parentProviderId
      ? db.providers.find((p) => p.id === provider.parentProviderId)
      : undefined;
    const contactProvider = parentProvider || provider;
    const contactDetails = [contactProvider.phone, contactProvider.email].filter(Boolean).join(' · ') ||
      contactProvider.website || 'Use the provider details in the HakiConnect directory';
    const instructions = [
      `1. Contact ${contactProvider.name} using: ${contactDetails}. Call first to confirm current intake and office hours.`,
      '2. Your request is now visible in the provider’s HakiConnect portal, but the provider has not yet accepted it or confirmed representation.',
      `3. Ask whether they can take a ${specialty || provider.specialties[0] || 'legal'} matter in ${district}, and whether an advocate is available.`,
      '4. Share copies of relevant documents only after confirming the provider and a safe contact channel. Keep your originals.',
      (provider.offersLegalAid || contactProvider.offersLegalAid)
        ? '5. Ask about legal-aid eligibility and whether representation is available for your matter.'
        : '5. Confirm consultation fees and terms before retaining private counsel.',
      ...(provider.referralNotes || contactProvider.referralNotes
        ? [`Important: ${provider.referralNotes || contactProvider.referralNotes}`]
        : []),
    ].join(' ');

    const referral: ReferralRequest = {
      id: `REF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      userId: user.id,
      providerId: provider.id,
      providerName: provider.name,
      specialty: specialty || provider.specialties[0] || 'General legal help',
      district,
      summary,
      contactPhone,
      status: 'Submitted',
      instructions,
      createdAt: now,
      updatedAt: now,
    };

    db.referrals.unshift(referral);
    addNotification(
      db,
      user.id,
      `Referral ${referral.id} recorded`,
      `Your request is now visible in the HakiConnect portal for ${parentProvider?.name || provider.name}. The provider must review it and confirm whether they can take the case.`,
      '/account/cases/'
    );
    const providerOwnerId = provider.ownerUserId || parentProvider?.ownerUserId;
    if (providerOwnerId && providerOwnerId !== user.id) {
      addNotification(
        db,
        providerOwnerId,
        'New legal referral request',
        `A user requested help with ${referral.specialty} in ${referral.district}. Review the request in your HakiConnect portal.`,
        '/portal/'
      );
    }
    writeDb(db);
    res.json({ referral });
  });

  app.patch('/api/referrals/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    const referral = db.referrals.find((r) => r.id === req.params.id);
    if (!referral) {
      res.status(404).json({ error: 'Referral not found.' });
      return;
    }
    const provider = db.providers.find((p) => p.id === referral.providerId);
    const isProviderOwner = provider?.ownerUserId === user.id;
    if (user.role !== 'admin' && !isProviderOwner && referral.userId !== user.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if ((user.role === 'admin' || isProviderOwner) && req.body?.status !== undefined) {
      const allowedStatuses: ReferralRequest['status'][] = [
        'Submitted',
        'Acknowledged',
        'Consultation Scheduled',
        'Completed',
        'Declined',
      ];
      const nextStatus = sanitizeText(req.body.status, 40) as ReferralRequest['status'];
      if (!allowedStatuses.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid referral status.' });
        return;
      }
      referral.status = nextStatus;
      addNotification(
        db,
        referral.userId,
        `Referral ${referral.id} updated`,
        `Status changed to "${referral.status}" by ${provider?.name || 'Administrator'}.`,
        '/account/cases/'
      );
    }
    referral.updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ referral });
  });

  // ==================== FAMILY NEEDS ASSESSMENT & PATHWAYS ====================
  app.get('/api/assessments', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    const assessments = db.assessments
      .filter((a) => a.userId === user.id || user.role === 'admin')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ assessments });
  });

  app.post('/api/assessments', (req, res) => {
    const user = getAuthenticatedUser(req);
    const input: FamilyAssessmentInput = {
      dependentChildren: Math.max(0, Math.min(50, Number(req.body?.dependentChildren) || 0)),
      childrenAgeRanges: sanitizeText(req.body?.childrenAgeRanges, 200),
      householdIncomeSituation: sanitizeText(req.body?.householdIncomeSituation, 200) || 'Not disclosed',
      primaryEarnerUnavailable: Boolean(req.body?.primaryEarnerUnavailable),
      lostPrimaryIncome: Boolean(req.body?.lostPrimaryIncome),
      immediateFoodNeeds: Boolean(req.body?.immediateFoodNeeds),
      housingInsecurity: Boolean(req.body?.housingInsecurity),
      schoolFeesNeeds: Boolean(req.body?.schoolFeesNeeds),
      medicalNeeds: Boolean(req.body?.medicalNeeds),
      disabilitySupportNeeds: Boolean(req.body?.disabilitySupportNeeds),
      urgentSafetyConcerns: Boolean(req.body?.urgentSafetyConcerns),
      hasCommunitySupport: Boolean(req.body?.hasCommunitySupport),
      district: sanitizeText(req.body?.district, 80) || user?.district || 'Kampala',
      town: sanitizeText(req.body?.town, 80) || user?.town || '',
      situationContext: sanitizeText(req.body?.situationContext, 200),
      optionalNotes: sanitizeText(req.body?.optionalNotes, 2000),
    };

    const pathways = evaluateFamilyPathways(input);
    const record: FamilyAssessmentRecord = {
      ...input,
      id: `FA-${crypto.randomUUID().slice(0, 8)}`,
      userId: user ? user.id : 'guest',
      pathways,
      createdAt: new Date().toISOString(),
    };

    if (user) {
      const db = readDb();
      db.assessments.unshift(record);
      addNotification(
        db,
        user.id,
        'Family support pathways identified',
        `Matched ${pathways.length} Ugandan welfare, community, economic, and legal support pathways in ${input.district}.`,
        '/support/'
      );
      writeDb(db);
    }

    res.json({ assessment: record });
  });

  app.delete('/api/assessments/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    const target = db.assessments.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }
    if (target.userId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    db.assessments = db.assessments.filter((a) => a.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // ==================== PERSONAL DASHBOARD SAVED ITEMS ====================
  app.get('/api/saved', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    res.json({
      savedGuidance: db.savedGuidance.filter((g) => g.userId === user.id),
      savedProviders: db.savedProviders.filter((p) => p.userId === user.id),
      conversations: db.conversations.filter((c) => c.userId === user.id),
      notifications: db.notifications.filter((n) => n.userId === user.id),
    });
  });

  app.post('/api/saved/guidance', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to save legal guidance.' });
      return;
    }
    const title = sanitizeText(req.body?.title, 200);
    const topicKey = sanitizeText(req.body?.topicKey, 80);
    const summary = sanitizeText(req.body?.summary, 12000);
    const language = sanitizeText(req.body?.language, 40) || user.preferredLanguage;
    if (!title || !summary) {
      res.status(400).json({ error: 'Missing guidance title or content.' });
      return;
    }
    const db = readDb();
    const item: StoredGuidanceRecord = {
      id: `SG-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      title,
      topicKey,
      summary,
      language,
      createdAt: new Date().toISOString(),
    };
    db.savedGuidance.unshift(item);
    writeDb(db);
    res.json({ item });
  });

  app.delete('/api/saved/guidance/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    db.savedGuidance = db.savedGuidance.filter(
      (g) => !(g.id === req.params.id && (g.userId === user.id || user.role === 'admin'))
    );
    writeDb(db);
    res.json({ ok: true });
  });

  app.post('/api/saved/providers', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to save legal providers.' });
      return;
    }
    const providerId = sanitizeText(req.body?.providerId, 128);
    const db = readDb();
    const provider = db.providers.find((p) => p.id === providerId);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    const existing = db.savedProviders.find(
      (s) => s.userId === user.id && s.providerId === providerId
    );
    if (existing) {
      res.json({ item: existing });
      return;
    }
    const item: SavedProviderBookmark = {
      id: `SP-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      providerId: provider.id,
      providerName: provider.name,
      district: provider.district,
      createdAt: new Date().toISOString(),
    };
    db.savedProviders.unshift(item);
    writeDb(db);
    res.json({ item });
  });

  app.delete('/api/saved/providers/:providerId', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    db.savedProviders = db.savedProviders.filter(
      (s) => !(s.userId === user.id && (s.providerId === req.params.providerId || s.id === req.params.providerId))
    );
    writeDb(db);
    res.json({ ok: true });
  });

  app.delete('/api/conversations/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    db.conversations = db.conversations.filter(
      (c) => !(c.id === req.params.id && (c.userId === user.id || user.role === 'admin'))
    );
    writeDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = readDb();
    const n = db.notifications.find((item) => item.id === req.params.id && item.userId === user.id);
    if (n) {
      n.read = true;
      writeDb(db);
    }
    res.json({ ok: true });
  });

  // ==================== PLACES / MAP PROXY & VERIFIED INSTITUTIONS ====================
  app.get('/api/institutions', (req, res) => {
    const district = sanitizeText(req.query?.district, 80).toLowerCase();
    const category = sanitizeText(req.query?.category, 60).toLowerCase();
    const db = readDb();
    let list = db.institutions;
    if (district && district !== 'all') {
      list = list.filter((i) => i.district.toLowerCase().includes(district));
    }
    if (category && category !== 'all') {
      list = list.filter((i) => i.category === category);
    }
    res.json({ institutions: list });
  });

  app.post('/api/places/nearby', rateLimit('places', 30, 60000), async (req, res) => {
    const rawLat = req.body?.lat;
    const rawLng = req.body?.lng;
    const lat = rawLat === '' || rawLat === null || rawLat === undefined ? NaN : Number(rawLat);
    const lng = rawLng === '' || rawLng === null || rawLng === undefined ? NaN : Number(rawLng);
    const queryText = sanitizeText(req.body?.queryText, 120);
    const category = sanitizeText(req.body?.category, 40) || 'all';
    const district = sanitizeText(req.body?.district, 80);
    const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY;

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }

    const db = readDb();
    const distKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
      const R = 6371;
      const dLat = ((bLat - aLat) * Math.PI) / 180;
      const dLng = ((bLng - aLng) * Math.PI) / 180;
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((aLat * Math.PI) / 180) *
          Math.cos((bLat * Math.PI) / 180) *
          Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    };

    const qLower = queryText.toLowerCase();
    const verifiedMatches = db.institutions
      .filter((inst) => (category === 'all' ? true : inst.category === category))
      .map((inst) => {
        const textScore =
          qLower &&
          (inst.name.toLowerCase().includes(qLower) ||
            inst.address.toLowerCase().includes(qLower) ||
            inst.district.toLowerCase().includes(qLower) ||
            inst.notes.toLowerCase().includes(qLower))
            ? 0
            : 1;
        return {
          id: inst.id,
          name: inst.name,
          type: inst.category.replace(/_/g, ' '),
          address: inst.address,
          lat: inst.lat,
          lng: inst.lng,
          phone: inst.phone,
          hours: inst.hours,
          distanceKm: distKm(lat, lng, inst.lat, inst.lng),
          source: 'Verified Public Institution' as const,
          notes: inst.notes,
          _textScore: textScore,
        };
      })
      .sort((a, b) => a._textScore - b._textScore || a.distanceKm - b.distanceKm)
      .slice(0, 12)
      .map(({ _textScore: _omit, ...rest }) => rest);

    let googlePlaces: Array<{
      id: string;
      name: string;
      type: string;
      address: string;
      lat: number;
      lng: number;
      phone?: string;
      distanceKm: number;
      source: 'Google Maps Places Result';
      googleMapsUri?: string;
    }> = [];
    let quotaExceeded = false;

    if (apiKey) {
      try {
        type RawGmpPlace = {
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          primaryTypeDisplayName?: { text?: string };
          nationalPhoneNumber?: string;
          googleMapsUri?: string;
        };

        const fieldMask =
          'places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName,places.nationalPhoneNumber,places.googleMapsUri';

        let rawPlaces: RawGmpPlace[] = [];

        if (!queryText) {
          const nearbyTypes =
            category === 'police_station'
              ? ['police']
              : category === 'court'
                ? ['courthouse']
                : category === 'legal_aid'
                  ? ['lawyer']
                  : category === 'community_office' || category === 'lc_office'
                    ? ['local_government_office', 'city_hall']
                    : ['police', 'courthouse', 'lawyer', 'local_government_office'];

          const nearbyRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': fieldMask,
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
            body: JSON.stringify({
              includedTypes: nearbyTypes,
              maxResultCount: 12,
              rankPreference: 'DISTANCE',
              regionCode: 'UG',
              languageCode: 'en',
              locationRestriction: {
                circle: {
                  center: { latitude: lat, longitude: lng },
                  radius: 25000.0,
                },
              },
            }),
          });

          if (nearbyRes.status === 429) {
            quotaExceeded = true;
          } else if (nearbyRes.ok) {
            const nearbyData = (await nearbyRes.json()) as { places?: RawGmpPlace[] };
            rawPlaces = nearbyData.places || [];
          }
        }

        if (!quotaExceeded && (queryText || rawPlaces.length === 0)) {
          const areaHint = district && district !== 'All' ? ` in ${district}, Uganda` : ' Uganda';
          const textQuery = queryText
            ? `${queryText}${district && district !== 'All' ? ` ${district}` : ''}`
            : category === 'police_station'
              ? `police station${areaHint}`
              : category === 'court'
                ? `magistrate court OR high court${areaHint}`
                : category === 'legal_aid'
                  ? `legal aid clinic OR advocate law firm${areaHint}`
                  : category === 'community_office' || category === 'lc_office'
                    ? `local council office OR probation social welfare office OR sub county headquarters${areaHint}`
                    : `police station OR courthouse OR local government office${areaHint}`;

          const gmpRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': fieldMask,
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
            body: JSON.stringify({
              textQuery,
              regionCode: 'UG',
              languageCode: 'en',
              pageSize: 12,
              locationBias: {
                circle: {
                  center: { latitude: lat, longitude: lng },
                  radius: 25000.0,
                },
              },
            }),
          });

          if (gmpRes.status === 429) {
            quotaExceeded = true;
          } else if (gmpRes.ok) {
            const gmpData = (await gmpRes.json()) as { places?: RawGmpPlace[] };
            rawPlaces = gmpData.places || [];
          }
        }

        googlePlaces = rawPlaces
          .filter((p) => typeof p.location?.latitude === 'number' && typeof p.location?.longitude === 'number')
          .map((p) => ({
            id: p.id || crypto.randomUUID(),
            name: p.displayName?.text || 'Nearby Office',
            type: p.primaryTypeDisplayName?.text || 'Public / Legal Service',
            address: p.formattedAddress || 'Uganda',
            lat: p.location!.latitude!,
            lng: p.location!.longitude!,
            phone: p.nationalPhoneNumber,
            distanceKm: distKm(lat, lng, p.location!.latitude!, p.location!.longitude!),
            source: 'Google Maps Places Result' as const,
            googleMapsUri: p.googleMapsUri,
          }))
          .sort((a, b) => a.distanceKm - b.distanceKm);
      } catch {
        // graceful fallback to verified institutions + client OSM
      }
    }

    res.json({ verifiedMatches, googlePlaces, quotaExceeded });
  });

  app.post('/api/places/grounded', rateLimit('places', 25, 60000), async (req, res) => {
    try {
      const query = sanitizeText(req.body?.query, 400);
      const district = sanitizeText(req.body?.district, 80);
      const rawLat = req.body?.lat;
      const rawLng = req.body?.lng;
      const lat = rawLat === '' || rawLat === null || rawLat === undefined ? NaN : Number(rawLat);
      const lng = rawLng === '' || rawLng === null || rawLng === undefined ? NaN : Number(rawLng);

      if (!query) {
        res.status(400).json({ error: 'Please describe the legal or public service office you are looking for.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'AI service is temporarily unavailable.' });
        return;
      }

      const latLng =
        Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
          ? { latitude: lat, longitude: lng }
          : district && UGANDA_DISTRICT_COORDS[district]
            ? { latitude: UGANDA_DISTRICT_COORDS[district].lat, longitude: UGANDA_DISTRICT_COORDS[district].lng }
            : { latitude: 0.3136, longitude: 32.5811 };

      const db = readDb();
      const nearbyInsts = db.institutions
        .slice(0, 8)
        .map((i) => `- ${i.name} (${i.district}, ${i.address}, phone: ${i.phone || 'N/A'})`)
        .join('\n');

      const prompt = `User location context: ${district && district !== 'All' ? `${district} District, ` : ''}Uganda (${latLng.latitude.toFixed(4)}, ${latLng.longitude.toFixed(4)}).\nVerified Ugandan registry entries near/around Uganda:\n${nearbyInsts}\n\nQuestion: ${query}\nGive a concise, helpful, actionable answer listing real offices, police stations, courts, or legal aid centres in this area, plus practical steps (e.g., bring National ID/LC1 letter; Police 999 / LASPNET +256 393 513733).`;

      const { text: summary, mapLinks } = await generateWithGeminiResilience({
        systemInstruction:
          'You are HakiConnect Map Guide for Uganda. Provide practical, accurate local guidance to police stations, courts, LC1/PSWO offices, and legal aid clinics in Uganda.',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        latLng,
        useMapsGrounding: true,
      });

      res.json({ summary, mapLinks });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch grounded map guide.';
      console.error('Grounded map guide failed:', msg);
      res.status(503).json({ error: formatUserFriendlyAiError(err, 'maps') });
    }
  });

  app.get('/api/geocode/reverse', rateLimit('places', 45, 60000), async (req, res) => {
    const rawLat = req.query?.lat;
    const rawLng = req.query?.lng;
    const lat = rawLat === '' || rawLat === undefined ? NaN : Number(rawLat);
    const lng = rawLng === '' || rawLng === undefined ? NaN : Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Valid coordinates required.' });
      return;
    }

    const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
    if (apiKey) {
      try {
        const gRes = await fetch(
          `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lng}`)}&region=ug&language=en&key=${encodeURIComponent(apiKey)}`
        );
        if (gRes.ok) {
          const gData = (await gRes.json()) as {
            status?: string;
            results?: Array<{ formatted_address?: string }>;
          };
          const addr = gData.results?.[0]?.formatted_address;
          if (addr) {
            res.json({ address: addr });
            return;
          }
        }
      } catch {
        // fallback below
      }
    }

    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14&accept-language=en`,
        { headers: { 'User-Agent': 'HakiConnect/1.0 (Ugandan Legal Aid Platform)' } }
      );
      if (nomRes.ok) {
        const nomData = (await nomRes.json()) as { display_name?: string };
        if (nomData.display_name) {
          res.json({ address: nomData.display_name.split(',').slice(0, 3).join(', ') });
          return;
        }
      }
    } catch {
      // ignore
    }

    res.json({ address: `Uganda (${lat.toFixed(4)}, ${lng.toFixed(4)})` });
  });

  // ==================== ERROR REPORTS ====================
  app.post('/api/error-reports', (req, res) => {
    const user = getAuthenticatedUser(req);
    const targetType = sanitizeText(req.body?.targetType, 60) || 'Legal Information';
    const targetId = sanitizeText(req.body?.targetId, 128);
    const description = sanitizeText(req.body?.description, 2000);
    if (!description || description.length < 5) {
      res.status(400).json({ error: 'Please describe the issue (at least 5 characters).' });
      return;
    }
    const db = readDb();
    const report: ErrorReportItem = {
      id: `ERR-${crypto.randomUUID().slice(0, 8)}`,
      userId: user ? user.id : 'anonymous',
      targetType,
      targetId,
      description,
      status: 'Open',
      createdAt: new Date().toISOString(),
    };
    db.errorReports.unshift(report);
    writeDb(db);
    res.json({ report });
  });

  // ==================== ADMIN CONSOLE ROUTES (STRICT RBAC) ====================
  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    (req as express.Request & { adminUser?: UserRecord }).adminUser = user;
    next();
  };

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const db = readDb();
    await hydrateProvidersFromFirestore(db);
    const communityContacts = await firestoreQuery('communityContacts', [], 500).catch(() => []);
    res.json({
      communityContacts,
      stats: {
        totalUsers: db.users.length,
        totalProviders: db.providers.length,
        pendingVerification: db.providers.filter(
          (p) => p.verificationStatus === 'Pending verification' || p.verificationStatus === 'Under review'
        ).length,
        verifiedProviders: db.providers.filter((p) => p.verificationStatus === 'Verified').length,
        totalCases: db.cases.length,
        totalReferrals: db.referrals.length,
        totalAssessments: db.assessments.length,
        openErrorReports: db.errorReports.filter((r) => r.status !== 'Resolved').length,
      },
      users: db.users.map(toPublicUser),
      providers: db.providers.map((p) => ({ ...p, certificateStorageName: undefined })),
      institutions: db.institutions,
      legalTopics: db.legalTopics,
      referrals: db.referrals,
      errorReports: db.errorReports,
      auditLogs: db.auditLogs.slice(0, 100),
      systemErrors: db.systemErrors.slice(0, 50),
    });
  });

  app.patch('/api/admin/community-contacts/:id/verify', requireAdmin, async (req, res) => {
    const adminUser = (req as express.Request & { adminUser: UserRecord }).adminUser;
    const status = req.body?.verificationStatus;
    if (!['Pending verification', 'Verified', 'Rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid Local Council verification status.' });
      return;
    }
    try {
      const doc = await firestoreGetDocument('communityContacts', req.params.id);
      if (!doc) {
        res.status(404).json({ error: 'Local Council contact not found.' });
        return;
      }
      const updated: Record<string, any> = {
        ...doc.data,
        verificationStatus: status,
        verificationNote: sanitizeText(req.body?.note, 400) || 'Reviewed by HakiConnect administrator.',
        updatedAt: new Date().toISOString(),
        ...(status === 'Verified' ? { lastVerifiedAt: new Date().toISOString() } : {}),
      };
      await firestoreSetDocument('communityContacts', req.params.id, updated, doc.updateTime);
      const notificationId = crypto.randomUUID();
      await firestoreSetDocument('users/' + updated.ownerUserId + '/notifications', notificationId, {
        id: notificationId, userId: updated.ownerUserId,
        title: 'Local Council profile: ' + status,
        body: 'Your ' + updated.officeTitle + ' profile for ' + updated.village + ' has been updated.',
        read: false, linkPath: '/messages/', createdAt: new Date().toISOString(),
      }).catch(() => undefined);
      addAuditLog(readDb(), adminUser, 'COMMUNITY_CONTACT_VERIFICATION_UPDATED', 'community_contact', req.params.id, 'Status: ' + status);
      res.json({ contact: { ...updated } });
    } catch (error) {
      console.error('Community contact verification failed:', error);
      res.status(503).json({ error: 'Could not update the Local Council verification status.' });
    }
  });

  app.patch('/api/admin/providers/:id/verify', requireAdmin, async (req, res) => {
    const adminUser = (req as express.Request & { adminUser: UserRecord }).adminUser;
    const status = req.body?.verificationStatus as VerificationStatus;
    const allowed: VerificationStatus[] = [
      'Pending verification',
      'Under review',
      'Verified',
      'Rejected',
      'Expired or renewal required',
    ];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    const db = readDb();
    await hydrateProvidersFromFirestore(db);
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }

    const prev = provider.verificationStatus;
    provider.verificationStatus = status;
    provider.verificationSourceNote =
      sanitizeText(req.body?.note, 400) ||
      `Reviewed by administrator (${adminUser.email || adminUser.username}).`;
    if (status === 'Verified') {
      provider.lastVerifiedAt = new Date().toISOString();
    }
    if (req.body?.expiryDate) {
      provider.certificateExpiryDate = sanitizeText(req.body.expiryDate, 40);
    }

    addAuditLog(
      db,
      adminUser,
      'PROVIDER_VERIFICATION_UPDATED',
      'provider',
      provider.id,
      `Changed status from "${prev}" to "${status}". Note: ${provider.verificationSourceNote}`
    );
    if (provider.ownerUserId) {
      addNotification(
        db,
        provider.ownerUserId,
        `Verification status: ${status}`,
        `Your legal profile "${provider.name}" was updated to "${status}".`,
        '/portal/'
      );
    }
    try {
      await firestoreSetDocument('providers', provider.id, publicProviderForFirestore(provider));
    } catch (error) {
      console.error('Verified provider profile sync failed:', error);
      res.status(503).json({ error: 'The verification change could not be synced to the secure lawyer pool. Please retry.' });
      return;
    }
    writeDb(db);
    res.json({ provider: { ...provider, certificateStorageName: undefined } });
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, (req, res) => {
    const adminUser = (req as express.Request & { adminUser: UserRecord }).adminUser;
    const role = req.body?.role as UserRole;
    const allowed: UserRole[] = [
      'general_user',
      'lawyer',
      'law_firm',
      'legal_aid_org',
      'admin',
      'community_provider',
    ];
    if (!allowed.includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const db = readDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const prev = target.role;
    target.role = role;
    addAuditLog(
      db,
      adminUser,
      'USER_ROLE_CHANGED',
      'user',
      target.id,
      `Role changed from ${prev} to ${role}`
    );
    writeDb(db);
    res.json({ user: toPublicUser(target) });
  });

  app.post('/api/admin/institutions', requireAdmin, (req, res) => {
    const adminUser = (req as express.Request & { adminUser: UserRecord }).adminUser;
    const name = sanitizeText(req.body?.name, 160);
    const district = sanitizeText(req.body?.district, 80);
    const allowedCats: PublicInstitution['category'][] = [
      'police_station',
      'lc_office',
      'court',
      'legal_aid',
      'community_office',
    ];
    const requestedCat = sanitizeText(req.body?.category || 'police_station', 40) as PublicInstitution['category'];
    if (!allowedCats.includes(requestedCat)) {
      res.status(400).json({ error: 'Invalid institution category.' });
      return;
    }
    const address = sanitizeText(req.body?.address, 200);
    const rawLat = req.body?.lat;
    const rawLng = req.body?.lng;
    const lat = rawLat === '' || rawLat === null || rawLat === undefined ? NaN : Number(rawLat);
    const lng = rawLng === '' || rawLng === null || rawLng === undefined ? NaN : Number(rawLng);
    if (
      !name ||
      !district ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      res.status(400).json({ error: 'Name, district, and valid latitude/longitude are required.' });
      return;
    }
    const db = readDb();
    const item: PublicInstitution = {
      id: `inst-${crypto.randomUUID().slice(0, 8)}`,
      name,
      category: requestedCat,
      district,
      town: sanitizeText(req.body?.town, 80) || district,
      address: address || `${district}, Uganda`,
      lat,
      lng,
      phone: sanitizeText(req.body?.phone, 40),
      hours: sanitizeText(req.body?.hours, 80) || 'Mon–Fri 8:00 AM – 5:00 PM',
      verificationLabel: 'Verified Public Institution',
      notes: sanitizeText(req.body?.notes, 400) || 'Added and verified by administrator.',
    };
    db.institutions.unshift(item);
    addAuditLog(db, adminUser, 'INSTITUTION_ADDED', 'institution', item.id, `Added ${name} (${district})`);
    writeDb(db);
    res.json({ institution: item });
  });

  app.patch('/api/admin/error-reports/:id', requireAdmin, (req, res) => {
    const adminUser = (req as express.Request & { adminUser: UserRecord }).adminUser;
    const db = readDb();
    const report = db.errorReports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (req.body?.status !== undefined) {
      const allowedStatuses: ErrorReportItem['status'][] = ['Open', 'Reviewing', 'Resolved'];
      const nextStatus = sanitizeText(req.body.status, 30) as ErrorReportItem['status'];
      if (!allowedStatuses.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid error report status.' });
        return;
      }
      report.status = nextStatus;
    }
    if (req.body?.adminNotes !== undefined) report.adminNotes = sanitizeText(req.body.adminNotes, 500);
    addAuditLog(db, adminUser, 'ERROR_REPORT_UPDATED', 'error_report', report.id, `Status: ${report.status}`);
    writeDb(db);
    res.json({ report });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unexpected server error.';
    if (req.path.startsWith('/api/')) {
      try {
        const db = readDb();
        db.systemErrors.unshift({
          id: crypto.randomUUID(),
          route: req.path,
          message: msg,
          createdAt: new Date().toISOString(),
        });
        db.systemErrors = db.systemErrors.slice(0, 200);
        writeDb(db);
      } catch {
        // ignore log write failure
      }
      res.status(500).json({ error: msg });
      return;
    }
    next(err);
  });

  if (!options.serverless) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

if (!process.env.VERCEL) {
  createApp().then((app) => {
    const PORT = 3000;
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`HakiConnect server running on http://0.0.0.0:${PORT}`);
    });
  });
}
