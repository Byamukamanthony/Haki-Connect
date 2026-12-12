import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SECRET_FILE = path.join(DATA_DIR, 'secret.txt');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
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
  username: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface CaseRecord {
  id: string;
  caseNumber: string;
  userId: string | null;
  guestToken: string | null;
  lat: string;
  lng: string;
  place: string;
  disputeType: string;
  description: string;
  phone: string;
  councilLevel: string;
  status: string;
  createdAt: string;
}

interface Database {
  users: UserRecord[];
  cases: CaseRecord[];
}

function readDb(): Database {
  if (!fs.existsSync(DB_FILE)) {
    return { users: [], cases: [] };
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<Database>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      cases: Array.isArray(parsed.cases) ? parsed.cases : [],
    };
  } catch {
    return { users: [], cases: [] };
  }
}

function writeDb(db: Database): void {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash, salt: actualSalt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 30 * 24 * 60 * 60 * 1000,
};

function getAuthenticatedUser(req: express.Request): UserRecord | null {
  const payload = verifyToken<{ userId: string }>(req.cookies?.haki_session);
  if (!payload?.userId) return null;
  const db = readDb();
  return db.users.find((u) => u.id === payload.userId) ?? null;
}

function getOrSetGuestToken(req: express.Request, res: express.Response): string {
  const existing = req.cookies?.haki_guest;
  if (typeof existing === 'string' && existing.length >= 16) {
    return existing;
  }
  const token = crypto.randomBytes(16).toString('hex');
  res.cookie('haki_guest', token, COOKIE_OPTIONS);
  return token;
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json({ user: user ? { id: user.id, username: user.username } : null });
  });

  app.post('/api/auth/signup', (req, res) => {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password1 ?? req.body?.password ?? '');
    const password2 = String(req.body?.password2 ?? '');

    if (!username || username.length < 2) {
      res.status(400).json({ error: 'Please enter a valid username.' });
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
      res.status(400).json({ error: 'A user with that username already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const newUser: UserRecord = {
      id: crypto.randomUUID(),
      username,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    const guestToken = req.cookies?.haki_guest;
    if (guestToken) {
      for (const c of db.cases) {
        if (!c.userId && c.guestToken === guestToken) {
          c.userId = newUser.id;
        }
      }
    }

    writeDb(db);
    res.cookie('haki_session', signToken({ userId: newUser.id }), COOKIE_OPTIONS);
    res.json({ user: { id: newUser.id, username: newUser.username } });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');

    const db = readDb();
    const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: 'Please enter a correct username and password.' });
      return;
    }

    const guestToken = req.cookies?.haki_guest;
    if (guestToken) {
      let updated = false;
      for (const c of db.cases) {
        if (!c.userId && c.guestToken === guestToken) {
          c.userId = user.id;
          updated = true;
        }
      }
      if (updated) writeDb(db);
    }

    res.cookie('haki_session', signToken({ userId: user.id }), COOKIE_OPTIONS);
    res.json({ user: { id: user.id, username: user.username } });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie('haki_session', { path: '/' });
    res.json({ ok: true });
  });

  app.get('/api/cases', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const db = readDb();
    const cases = db.cases
      .filter((c) => c.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ cases });
  });

  app.post('/api/report', (req, res) => {
    const lat = String(req.body?.lat ?? '').trim();
    const lng = String(req.body?.lng ?? '').trim();
    const place = String(req.body?.place ?? '').trim();
    const disputeType = String(req.body?.dispute_type ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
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

    const newCase: CaseRecord = {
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

    db.cases.push(newCase);
    writeDb(db);

    res.json({ caseItem: newCase });
  });

  app.post('/api/ask', upload.single('document'), async (req, res) => {
    try {
      const question = String(req.body?.question ?? '').trim();
      const language = String(req.body?.language ?? 'English').trim() || 'English';
      const rawHistory = req.body?.history;
      const file = req.file;

      if (!question && !file) {
        res.status(400).json({ error: 'Please type a question or attach a document.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please add it in the Secrets panel.',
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

      const systemInstruction = [
        'You are HakiConnect, a warm, clear, accessible legal information assistant built for communities in Uganda.',
        'Your motto is "Justice closer to home."',
        `Always respond in ${language}. If the selected language is Luganda, Runyankole, Acholi, Lusoga, or Swahili, write clearly and naturally in that language using everyday terms people understand.`,
        'Explain Ugandan laws, constitutional rights, Local Council (LC1, LC2, LC3) courts, police procedures, bail rights, land rights, family law, debt/contracts, emergency/accident steps, and patient rights in simple, plain language.',
        'Use short paragraphs or numbered steps so it is easy to read on a mobile phone.',
        'When appropriate, remind the user where they can get free or local help (such as their LC1 chairperson/court, the nearest police station, FIDA Uganda on 0800 111 511, LASPNET legal aid on 0800 100 155, or Sauti 116 for children/GBV).',
        'End with a brief one-sentence note that this is general information, not legal advice.',
      ].join(' ');

      const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
      for (const turn of history.slice(-10)) {
        const text = String(turn.text ?? '').trim();
        if (!text) continue;
        contents.push({
          role: turn.role === 'user' ? 'user' : 'model',
          parts: [{ text }],
        });
      }

      const currentParts: Array<Record<string, unknown>> = [];
      if (file) {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext === '.txt' || file.mimetype === 'text/plain') {
          currentParts.push({
            text: `Attached document (${file.originalname}):\n${file.buffer.toString('utf8')}`,
          });
        } else {
          const mimeType =
            file.mimetype ||
            (ext === '.pdf'
              ? 'application/pdf'
              : ext === '.png'
                ? 'image/png'
                : 'image/jpeg');
          currentParts.push({
            inlineData: {
              mimeType,
              data: file.buffer.toString('base64'),
            },
          });
        }
      }

      currentParts.push({
        text: question || 'Please read and explain this document simply in plain language.',
      });

      contents.push({ role: 'user', parts: currentParts });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
        },
      });

      const answer = response.text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Sorry, no answer was returned. Please try again.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      res.status(500).json({
        error: `Could not reach HakiConnect AI right now (${message}). Please try again.`,
      });
    }
  });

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

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HakiConnect server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
