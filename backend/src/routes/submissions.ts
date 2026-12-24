import { randomUUID } from 'crypto';
import { Router, Request, Response } from 'express';
import { supabase } from '../lib/supabase';
import { deleteFromStorage, uploadToSupabase } from '../lib/storage';
import { parseSubmission } from '../lib/submission';
import { submissionRateLimit, uploadSubmission } from '../middleware';

const router = Router();

// The endpoint is public, so the waiting list is capped to protect the free 1 GB of storage.
const MAX_WAITING = 100;

/** Public: a student sends a question paper. It stays hidden until an admin approves it. */
router.post('/submissions', submissionRateLimit, uploadSubmission.array('images', 4), async (req: Request, res: Response): Promise<void> => {
  const files = (req.files ?? []) as Express.Multer.File[];
  const fields = parseSubmission((req.body ?? {}) as Record<string, unknown>);
  if (files.length === 0 || !fields) {
    res.status(400).json({ error: 'Please choose a course and add at least one photo.' });
    return;
  }

  const { count, error: countError } = await supabase.from('submissions').select('id', { count: 'exact', head: true });
  if (countError || count === null) {
    console.error('[Submissions] Not available:', countError?.message);
    res.status(503).json({ error: 'Sending papers is not available right now.' });
    return;
  }
  if (count >= MAX_WAITING) {
    res.status(503).json({ error: 'Many papers are waiting for review. Please try again in a few days.' });
    return;
  }

  const urls: string[] = [];
  try {
    // One at a time: decoding several phone photos together could exhaust the free server's memory.
    for (const file of files) urls.push(await uploadToSupabase(file.buffer, `submissions/${randomUUID()}.webp`, file.mimetype, 2000));
    const { error } = await supabase.from('submissions').insert([{ ...fields, image_urls: urls }]);
    if (error) throw new Error(error.message);
    res.status(201).json({ message: 'Thank you! An admin will check your paper.' });
  } catch (err: unknown) {
    console.error('[Submissions] Save:', err instanceof Error ? err.message : err);
    await Promise.all(urls.map((url) => deleteFromStorage(url)));
    res.status(500).json({ error: 'The paper could not be saved. Please check that the photos open correctly.' });
  }
});

export default router;
