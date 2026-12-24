import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { supabase } from '../lib/supabase';

// ── Augmented request type ────────────────────────────────────────────────────

export type AuthenticatedRequest = Request & {
  userId: string;
  userRole: string;
  userEmail?: string;
};

// ── Multer instances ──────────────────────────────────────────────────────────

const imageFileFilter: multer.Options['fileFilter'] = (_req, file, cb) => {
  if (!file.mimetype.startsWith('image/')) {
    cb(new Error('Only image uploads are accepted.'));
    return;
  }
  cb(null, true);
};

const storage = multer.memoryStorage();

export const uploadQuestions = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
});

/** Student submissions: the browser shrinks photos before sending them. */
export const uploadSubmission = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
});

export const uploadAvatar = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});

// ── Rate limiter with memory protection ──────────────────────────────────────

const requestCounts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 120;
const MAX_MAP_SIZE = 10000; // Prevent memory exhaustion under DDoS
const CLEANUP_INTERVAL_MS = 60 * 1000; // Clean up every 1 minute (more aggressive)

/**
 * Prunes expired entries and enforces maximum map size.
 * Uses LRU-like eviction when map exceeds MAX_MAP_SIZE.
 */
const pruneRateLimitMap = (): void => {
  const now = Date.now();
  const entries = Array.from(requestCounts.entries());
  
  // First pass: remove expired entries
  for (const [ip, data] of entries) {
    if (now > data.resetAt) {
      requestCounts.delete(ip);
    }
  }
  
  // Second pass: enforce max size by removing oldest entries if still too large
  if (requestCounts.size > MAX_MAP_SIZE) {
    const sortedEntries = Array.from(requestCounts.entries())
      .sort((a, b) => a[1].resetAt - b[1].resetAt); // Sort by expiry time (oldest first)
    
    const excessCount = requestCounts.size - MAX_MAP_SIZE;
    for (let i = 0; i < excessCount; i++) {
      requestCounts.delete(sortedEntries[i][0]);
    }
    
    console.warn(`[RateLimiter] Evicted ${excessCount} entries to prevent memory exhaustion. Current size: ${requestCounts.size}`);
  }
};

// Run cleanup every minute
const cleanupInterval = setInterval(pruneRateLimitMap, CLEANUP_INTERVAL_MS);

// Prevent interval from keeping process alive
cleanupInterval.unref();

/**
 * Real client IP. Render sits behind Cloudflare, which always overwrites cf-connecting-ip, so a
 * client cannot forge it. x-forwarded-for can be forged and is only a fallback.
 */
const clientIp = (req: Request): string =>
  req.header('cf-connecting-ip')?.trim() ||
  req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
  req.ip ||
  'unknown';

/** Small per-IP limiter for expensive or write endpoints. */
const createLimiter = (max: number, windowMs: number, message: string) => {
  const hits = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [ip, hit] of hits) if (now > hit.resetAt) hits.delete(ip);
  }, 10 * 60 * 1000).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = clientIp(req);
    const now = Date.now();
    const hit = hits.get(ip);
    if (!hit || now > hit.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (hit.count >= max) {
      res.set('Retry-After', String(Math.ceil((hit.resetAt - now) / 1000)));
      res.status(429).json({ error: message });
      return;
    }
    hit.count += 1;
    next();
  };
};

// Hourly, not daily: students on campus Wi-Fi share one IP address.
export const aiRateLimit = createLimiter(20, 60 * 60 * 1000, 'Too many AI questions from this network. Please try again in a while.');
export const feedbackRateLimit = createLimiter(5, 60 * 60 * 1000, 'Too many messages. Please try again later.');

export const submissionRateLimit = createLimiter(10, 60 * 60 * 1000, 'Too many papers from this network. Please try again later.');

export const basicRateLimit = (req: Request, res: Response, next: NextFunction): void => {
  const ip = clientIp(req);
  const now = Date.now();
  const current = requestCounts.get(ip);

  // Safety check: if map is full, reject new IPs temporarily
  if (!current && requestCounts.size >= MAX_MAP_SIZE) {
    console.warn(`[RateLimiter] Map at capacity (${MAX_MAP_SIZE}). Rejecting request from ${ip}`);
    res.status(429).json({ error: 'Service temporarily unavailable due to high load. Try again later.' });
    return;
  }

  if (!current || now > current.resetAt) {
    requestCounts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    next();
    return;
  }

  if (current.count >= MAX_REQUESTS_PER_WINDOW) {
    const retryAfter = Math.ceil((current.resetAt - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({ error: 'Too many requests. Try again shortly.' });
    return;
  }

  current.count += 1;
  requestCounts.set(ip, current);
  next();
};

// ── Auth middleware ───────────────────────────────────────────────────────────

export const requireAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.header('authorization') || req.header('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing or invalid bearer token.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    const { data: authUser, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authUser.user) {
      res.status(401).json({ error: 'Unauthorized request.' });
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('id, role')
      .eq('id', authUser.user.id)
      .single();

    if (profileError || !profile?.id) {
      res.status(403).json({ error: 'Unable to resolve user role.' });
      return;
    }

    const typedReq = req as AuthenticatedRequest;
    typedReq.userId = profile.id;
    typedReq.userRole = profile.role || 'user';
    typedReq.userEmail = authUser.user.email;
    next();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Authentication middleware failed.';
    res.status(500).json({ error: msg });
  }
};

/** Uploading is for admins and collectors, matching the /upload route guard in the frontend. */
export const requireUploader = (req: Request, res: Response, next: NextFunction): void => {
  if (!['admin', 'collector'].includes((req as AuthenticatedRequest).userRole)) {
    res.status(403).json({ error: 'Collector privileges required.' });
    return;
  }
  next();
};

export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if ((req as AuthenticatedRequest).userRole !== 'admin') {
    res.status(403).json({ error: 'Admin privileges required.' });
    return;
  }
  next();
};