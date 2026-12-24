import { Router, Request, Response } from 'express';
import { supabase } from '../lib/supabase';
import { deleteFromStorage, uploadToSupabase } from '../lib/storage';
import { requireAuth, requireUploader, uploadQuestions, AuthenticatedRequest } from '../middleware';
import { isGoogleDriveLink, parseExamYear } from '../lib/aiInput';

const router = Router();

router.post('/upload', requireAuth, requireUploader, uploadQuestions.array('images', 10), async (req: Request, res: Response): Promise<void> => {
  const files = req.files as Express.Multer.File[];
  if (!files || files.length === 0) {
    res.status(400).json({ error: 'Missing required image payload.' });
    return;
  }

  const { userId, userEmail } = req as AuthenticatedRequest;
  const { level, semester, course_name, question_type, faculty } = req.body;
  if (!level || !semester || !course_name || !question_type) {
    res.status(400).json({ error: 'Required fields are missing for question upload.' });
    return;
  }
  const examYear = parseExamYear(req.body.exam_year);
  if (examYear === null) {
    res.status(400).json({ error: 'Exam year is not valid.' });
    return;
  }

  try {
    // Upload all pages in parallel; order is preserved by Promise.all
    const imageUrls = await Promise.all(files.map((f) => {
      const fileName = `questions/${Date.now()}_${Math.random().toString(36).substring(7)}.jpg`;
      return uploadToSupabase(f.buffer, fileName, 'image/jpeg');
    }));

    const row = {
      image_url: imageUrls[0],
      image_urls: imageUrls,
      faculty: faculty || 'Agricultural Economics',
      level,
      semester,
      course_name,
      question_type,
      uploaded_by: userEmail || userId,
    };
    let { data, error } = await supabase
      .from('questions')
      .insert([examYear === undefined ? row : { ...row, exam_year: examYear }])
      .select();

    // exam_year needs db/001_free_features.sql. Until it is run, save the question without the year.
    if (error?.code === 'PGRST204' && examYear !== undefined) {
      console.warn('[Uploads] exam_year column missing; run backend/db/001_free_features.sql');
      ({ data, error } = await supabase.from('questions').insert([row]).select());
    }

    if (error) {
      // Clean up orphaned Supabase images if DB insert fails
      for (const url of imageUrls) {
        await deleteFromStorage(url).catch(() => {});
      }
      throw error;
    }
    res.status(201).json({ message: 'Resource stored successfully', data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to upload resource';
    console.error('[Uploads] Question upload:', msg);
    res.status(500).json({ error: msg });
  }
});

router.post('/upload-material', requireAuth, requireUploader, async (req: Request, res: Response): Promise<void> => {
  const { userId } = req as AuthenticatedRequest;
  const { title, type, level, semester, course_name, drive_link, faculty } = req.body;

  if (!title || !type || !level || !drive_link) {
    res.status(400).json({ error: 'Fields (title, type, level, drive_link) are always required.' });
    return;
  }
  if (!isGoogleDriveLink(drive_link)) {
    res.status(400).json({ error: 'Please provide a valid Google Drive or Google Docs link.' });
    return;
  }
  if (!['book', 'note', 'pdf'].includes(type)) {
    res.status(400).json({ error: 'Invalid type. Must be "book", "note", or "pdf".' });
    return;
  }
  if ((type === 'book' || type === 'note') && (!semester || !course_name)) {
    res.status(400).json({ error: 'Semester and Course Name are required for Books and Notes.' });
    return;
  }
  if (type === 'pdf' && !semester) {
    res.status(400).json({ error: 'Semester is required for Gen. PDFs.' });
    return;
  }

  try {
    const { data, error } = await supabase
      .from('study_materials')
      .insert([{
        title,
        type,
        faculty: faculty || 'Agricultural Economics',
        level,
        semester,
        course_name: type === 'pdf' ? null : course_name,
        drive_link,
        uploader_id: userId ?? null,
      }])
      .select();

    if (error) throw error;
    res.status(201).json({ message: 'Study material uploaded successfully', data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to upload study material';
    console.error('[Uploads] Material upload:', msg);
    res.status(500).json({ error: msg });
  }
});

export default router;
