import { Router, Request, Response } from 'express';
import { supabase } from '../lib/supabase';
import { feedbackRateLimit } from '../middleware';

const router = Router();

/** Public: a student reports a wrong question or asks for a missing one. */
router.post('/feedback', feedbackRateLimit, async (req: Request, res: Response): Promise<void> => {
  const { kind, message, context } = (req.body ?? {}) as Record<string, unknown>;
  if (kind !== 'report' && kind !== 'request') {
    res.status(400).json({ error: 'Invalid feedback type.' });
    return;
  }
  if (typeof message !== 'string' || message.trim().length < 5 || message.length > 500) {
    res.status(400).json({ error: 'Please write between 5 and 500 characters.' });
    return;
  }

  const { error } = await supabase.from('feedback').insert([{
    kind,
    message: message.trim(),
    context: typeof context === 'string' ? context.slice(0, 300) : null,
  }]);
  if (error) {
    console.error('[Feedback] Insert:', error.message);
    res.status(503).json({ error: 'Feedback could not be saved. Please try again later.' });
    return;
  }
  res.status(201).json({ message: 'Thank you! Your message was sent.' });
});

export default router;
