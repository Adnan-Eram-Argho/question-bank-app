import { useState, useEffect, useCallback, useRef } from 'react';
import { courseData } from '../data';
import { supabase } from '../lib/supabaseClient';
import { useFaculty } from '../context/FacultyContext';

type UploadTab = 'question' | 'book' | 'note' | 'pdf';

const TAB_CONFIG: { id: UploadTab; label: string; emoji: string }[] = [
    { id: 'question', label: 'Upload Question', emoji: '🖼️' },
    { id: 'book', label: 'Upload Book', emoji: '📘' },
    { id: 'note', label: 'Upload Note', emoji: '📝' },
    { id: 'pdf', label: 'General PDF', emoji: '📄' },
];

const UploadQuestion = () => {
    const { activeFaculty } = useFaculty();
    const facultyData = courseData[activeFaculty] || {};

    const [activeTab, setActiveTab] = useState<UploadTab>('question');

    const [level, setLevel] = useState('');
    const [semester, setSemester] = useState('');
    const [courseName, setCourseName] = useState('');
    const [semesters, setSemesters] = useState<string[]>([]);
    const [courses, setCourses] = useState<string[]>([]);

    const [files, setFiles] = useState<File[]>([]);
    const [questionType, setQuestionType] = useState('Theory');
    const [examYear, setExamYear] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const dragCounterRef = useRef(0);

    const [materialTitle, setMaterialTitle] = useState('');
    const [driveLink, setDriveLink] = useState('');

    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    // Reset fields on tab switch so stale data doesn't bleed across tabs
    useEffect(() => {
        setMessage('');
        setMaterialTitle('');
        setDriveLink('');
        setFiles([]);
    }, [activeTab]);

    // Cascade: Level → Semesters
    useEffect(() => {
        setLevel('');
    }, [activeFaculty]);

    useEffect(() => {
        if (level && facultyData[level]) {
            setSemesters(Object.keys(facultyData[level] || {}));
            setSemester('');
            setCourseName('');
            setCourses([]);
        } else {
            setSemesters([]);
            setCourses([]);
        }
    }, [level]);

    // Cascade: Semester → Courses
    useEffect(() => {
        if (level && semester && facultyData[level]) {
            const semData = facultyData[level] || {};
            if (semData[semester]) {
                setCourses(semData[semester]);
                setCourseName('');
            }
        } else {
            setCourses([]);
        }
    }, [level, semester]);

    // ---- File / drag-drop / paste ----
    const processFiles = useCallback((incoming: File[]) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        const imageFiles = incoming.filter(f => allowedTypes.includes(f.type));
        const invalid = incoming.filter(f => !allowedTypes.includes(f.type));
        if (invalid.length > 0) { setMessage('Only JPG, PNG, and WebP files are allowed.'); return; }
        setFiles(prev => {
            const merged = [...prev, ...imageFiles].slice(0, 2);
            if (merged.length !== prev.length + imageFiles.length) { setMessage('Reached maximum of 2 images. Only the first 2 were kept.'); }
            else { setMessage(''); }
            return merged;
        });
    }, []);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) processFiles(Array.from(e.target.files));
    };

    const handleDragEnter = (e: React.DragEvent) => {
        e.preventDefault(); e.stopPropagation();
        dragCounterRef.current += 1;
        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) setIsDragging(true);
    };
    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault(); e.stopPropagation();
        dragCounterRef.current -= 1;
        if (dragCounterRef.current === 0) setIsDragging(false);
    };
    const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault(); e.stopPropagation();
        setIsDragging(false); dragCounterRef.current = 0;
        const dropped = Array.from(e.dataTransfer.files);
        if (dropped.length > 0) processFiles(dropped);
    };

    useEffect(() => {
        const handlePaste = (e: ClipboardEvent) => {
            if (activeTab !== 'question') return;
            const items = e.clipboardData?.items;
            if (!items) return;
            const pasted: File[] = [];
            for (const item of Array.from(items)) {
                if (item.kind === 'file') { const f = item.getAsFile(); if (f) pasted.push(f); }
            }
            if (pasted.length > 0) processFiles(pasted);
        };
        document.addEventListener('paste', handlePaste);
        return () => document.removeEventListener('paste', handlePaste);
    }, [processFiles, activeTab]);

    const removeFile = (index: number) => { setFiles(prev => prev.filter((_, i) => i !== index)); setMessage(''); };
    const getAccessToken = async (): Promise<string> => {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) {
            throw new Error('Missing auth session token');
        }
        return accessToken;
    };

    const handleQuestionSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (files.length === 0 || !level || !semester || !courseName || !questionType) {
            setMessage('Please fill in all fields and add at least one image.'); return;
        }
        setLoading(true); setMessage('');
        const formData = new FormData();
        files.forEach(f => formData.append('images', f));
        formData.append('level', level);
        formData.append('semester', semester);
        formData.append('course_name', courseName);
        formData.append('question_type', questionType);
        formData.append('faculty', activeFaculty);
        if (examYear) formData.append('exam_year', examYear);
        try {
            const accessToken = await getAccessToken();
            const res = await fetch(`${import.meta.env.VITE_API_URL || 'https://question-bank-app.onrender.com'}/api/upload`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${accessToken}` },
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Upload failed');
            setMessage('Question uploaded successfully!');
            setFiles([]); setLevel(''); setSemester(''); setCourseName(''); setQuestionType('Theory'); setExamYear('');
            const fi = document.getElementById('file-upload') as HTMLInputElement;
            if (fi) fi.value = '';
        } catch (err: unknown) {
            setMessage(err instanceof Error ? err.message : 'Upload failed');
        } finally {
            setLoading(false);
        }
    };

    const handleMaterialSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const isValidGoogleLink =
            driveLink.includes('drive.google.com') ||
            driveLink.includes('docs.google.com');
        if (!isValidGoogleLink) {
            setMessage('Please provide a valid Google Drive or Google Docs link.'); return;
        }

        if (activeTab === 'pdf') {
            if (!materialTitle || !driveLink || !level || !semester) {
                setMessage('Please fill in Level, Semester, Title, and Drive Link.'); return;
            }
        } else {
            if (!materialTitle || !driveLink || !level || !semester || !courseName) {
                setMessage('Please fill in all fields including Level, Semester, and Course.'); return;
            }
        }

        setLoading(true); setMessage('');
        try {
            const accessToken = await getAccessToken();
            const res = await fetch(`${import.meta.env.VITE_API_URL || 'https://question-bank-app.onrender.com'}/api/upload-material`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                    title: materialTitle,
                    type: activeTab,
                    level,
                    semester,
                    course_name: activeTab === 'pdf' ? null : courseName,
                    drive_link: driveLink,
                    faculty: activeFaculty,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Upload failed');
            setMessage(`${activeTab === 'pdf' ? 'PDF' : activeTab === 'book' ? 'Book' : 'Note'} uploaded successfully!`);
            setMaterialTitle(''); setDriveLink(''); setLevel(''); setSemester(''); setCourseName('');
        } catch (err: unknown) {
            setMessage(err instanceof Error ? err.message : 'Upload failed');
        } finally {
            setLoading(false);
        }
    };

    const currentTab = TAB_CONFIG.find(t => t.id === activeTab)!;

    return (
        <div className="max-w-3xl mx-auto p-2 sm:p-4 md:p-8 animate-fade-in">
            <div className="bg-surface-card rounded-lg  border border-border-subtle p-4 sm:p-6 md:p-10 transition-all">

                {/* Page header */}
                <div className="mb-6 sm:mb-8 text-center sm:text-left border-b border-border-subtle pb-4 sm:pb-6">
                    <h2 className="text-xl sm:text-2xl md:text-3xl font-semibold text-brand-primary  mb-2">
                        Upload Resource
                    </h2>
                    <p className="text-text-muted dark:text-text-muted text-xs sm:text-sm">Contribute questions, books, or notes to the repository.</p>
                </div>

                {/* ── Tab Toggle ── */}
                <div className="grid grid-cols-2 md:flex sm:flex-wrap gap-2 p-1.5 bg-surface-canvas/60 rounded-lg mb-6 sm:mb-8" role="tablist">
                    {TAB_CONFIG.map(tab => (
                        <button
                            key={tab.id}
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex flex-1 items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-200 focus:outline-none ${activeTab === tab.id
                                    ? 'bg-surface-card text-primary-600 dark:text-primary-400  border border-border-subtle/80 dark:border-border-subtle'
                                    : 'text-text-muted dark:text-text-muted hover:text-text-muted dark:hover:text-gray-200'
                                }`}
                        >
                            <span className="text-base sm:text-sm">{tab.emoji}</span>
                            <span className="hidden sm:inline whitespace-nowrap">{tab.label}</span>
                            <span className="sm:hidden">{tab.label.split(' ')[1]}</span>
                        </button>
                    ))}
                </div>

                <form onSubmit={activeTab === 'question' ? handleQuestionSubmit : handleMaterialSubmit} className="space-y-6">

                    {/* ══ QUESTION TAB: image upload ══ */}
                    {activeTab === 'question' && (
                        <div>
                            <label className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-2 ml-1">
                                Question Image (JPG/PNG)
                            </label>
                            <div
                                onDragEnter={handleDragEnter}
                                onDragLeave={handleDragLeave}
                                onDragOver={handleDragOver}
                                onDrop={handleDrop}
                                className={`mt-1 flex justify-center px-4 sm:px-6 pt-5 pb-5 sm:pt-6 sm:pb-6 border-2 border-dashed rounded-lg transition-all duration-200 ${isDragging
                                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20 ring-2 ring-primary-400/30'
                                        : 'border-gray-300 dark:border-border-subtle hover:bg-surface-canvas dark:hover:bg-gray-800/50 focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500'
                                    }`}
                            >
                                <div className="space-y-2 text-center flex flex-col items-center w-full">
                                    {isDragging ? (
                                        <svg className="mx-auto h-12 w-12 text-primary-500 mb-2 animate-bounce" stroke="currentColor" fill="none" viewBox="0 0 48 48">
                                            <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    ) : (
                                        <svg className="mx-auto h-12 w-12 text-text-muted dark:text-text-muted mb-2" stroke="currentColor" fill="none" viewBox="0 0 48 48">
                                            <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    )}
                                    <div className="flex flex-wrap text-sm text-text-muted dark:text-text-muted justify-center text-center px-2">
                                        <label htmlFor="file-upload" className="relative cursor-pointer bg-transparent rounded-md font-medium text-primary-600 dark:text-primary-400 hover:text-primary-500 dark:hover:text-primary-300 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-1 focus-within:ring-primary-500 dark:focus-within:ring-offset-gray-900">
                                            <span>Click to browse</span>
                                            <input id="file-upload" name="file-upload" type="file" multiple accept=".jpg,.jpeg,.png,.webp" onChange={handleFileChange} className="sr-only" />
                                        </label>
                                        <p className="pl-1 ">, drag &amp; drop,</p>
                                        <p className="w-full sm:w-auto mt-1 sm:mt-0 sm:pl-1">
                                            or <kbd className="px-1.5 py-0.5 text-xs bg-surface-canvas dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded font-mono mx-0.5">Ctrl+V</kbd> to paste
                                        </p>
                                    </div>
                                    <p className="text-xs text-text-muted dark:text-text-muted">
                                        {isDragging ? 'Release to drop your images here' : 'PNG, JPG, WebP up to 5MB — max 2 files'}
                                    </p>
                                    {files.length > 0 && (
                                        <div className="flex gap-3 mt-3 pt-3 border-t border-border-subtle w-full justify-center">
                                            {files.map((file, index) => {
                                                const url = URL.createObjectURL(file);
                                                return (
                                                    <div key={index} className="relative group/thumb flex-shrink-0">
                                                        <img src={url} alt={`Preview ${index + 1}`} className="h-20 w-20 object-cover rounded-lg border-2 border-primary-400 dark:border-primary-600 " onLoad={() => URL.revokeObjectURL(url)} />
                                                        <button type="button" onClick={() => removeFile(index)} className="absolute -top-2 -right-2 bg-red-500 hover:bg-red-600 text-white rounded-full h-5 w-5 flex items-center justify-center  opacity-0 group-hover/thumb:opacity-100 transition-opacity duration-200 z-10" title="Remove image">
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                                            </svg>
                                                        </button>
                                                        <span className="absolute bottom-0 left-0 right-0 text-center text-[9px] text-white bg-black/50 rounded-b-lg py-0.5 px-1 truncate">Page {index + 1}</span>
                                                    </div>
                                                );
                                            })}
                                            {files.length < 2 && (
                                                <label htmlFor="file-upload" className="h-20 w-20 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 text-text-muted hover:border-primary-400 hover:text-primary-500 cursor-pointer transition-colors flex-shrink-0" title="Add another image">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                                                </label>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ══ BOOK / NOTE / PDF TAB: Drive link form ══ */}
                    {(activeTab === 'book' || activeTab === 'note' || activeTab === 'pdf') && (
                        <div className="space-y-5">
                            {/* Warning banner */}
                            <div className="flex gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/50 rounded-lg">
                                <span className="text-xl flex-shrink-0">⚠️</span>
                                <div>
                                    <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Before you submit</p>
                                    <p className="text-sm text-amber-700 dark:text-amber-400 mt-0.5">
                                        Please make sure your Google Drive or Google Docs link is set to{' '}
                                        <span className="font-semibold">"Anyone with the link"</span> before submitting, otherwise students won't be able to open it.
                                    </p>
                                </div>
                            </div>

                            {/* Title */}
                            <div>
                                <label htmlFor="material-title" className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-2 ml-1">
                                    {activeTab === 'book' ? '📘 Book Title' : activeTab === 'note' ? '📝 Note Title' : '📄 PDF Title'}
                                </label>
                                <input
                                    id="material-title"
                                    type="text"
                                    value={materialTitle}
                                    onChange={(e) => setMaterialTitle(e.target.value)}
                                    placeholder={activeTab === 'book' ? 'e.g. Agricultural Economics by Halcrow' : 'e.g. Microeconomics Chapter 4 Notes'}
                                    required
                                    className="w-full px-4 py-3 bg-surface-canvas border border-border-subtle text-text-primary rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 transition-all placeholder:text-text-muted dark:placeholder:text-text-muted"
                                />
                            </div>

                            {/* Drive / Docs link */}
                            <div>
                                <label htmlFor="drive-link" className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-2 ml-1">
                                    Google Drive / Docs Link
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                        </svg>
                                    </span>
                                    <input
                                        id="drive-link"
                                        type="url"
                                        value={driveLink}
                                        onChange={(e) => setDriveLink(e.target.value)}
                                        placeholder="https://drive.google.com/... or https://docs.google.com/..."
                                        required
                                        className="w-full pl-12 pr-4 py-3 bg-surface-canvas border border-border-subtle text-text-primary rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 transition-all placeholder:text-text-muted dark:placeholder:text-text-muted"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ══ SHARED: Level + Semester ══ */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                            <label className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-2 ml-1">Level</label>
                            <select value={level} onChange={(e) => setLevel(e.target.value)} required
                                className="w-full px-4 py-3 bg-surface-canvas border border-border-subtle text-text-primary rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 transition-all">
                                <option value="" disabled>Select Level...</option>
                                {Object.keys(facultyData).map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-2 ml-1">Semester</label>
                            <select value={semester} onChange={(e) => setSemester(e.target.value)} disabled={!level} required
                                className="w-full px-4 py-3 bg-surface-canvas border border-border-subtle text-text-primary rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                                <option value="" disabled>Select Semester...</option>
                                {semesters.map((sem) => <option key={sem} value={sem}>{sem}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* ══ SHARED: Course ══ */}
                    {activeTab !== 'pdf' && (
                        <div>
                            <label className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-2 ml-1">Course</label>
                            <select value={courseName} onChange={(e) => setCourseName(e.target.value)} disabled={!semester} required
                                className="w-full px-4 py-3 bg-surface-canvas border border-border-subtle text-text-primary rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                                <option value="" disabled>Select Course...</option>
                                {courses.map((course) => <option key={course} value={course}>{course}</option>)}
                            </select>
                        </div>
                    )}

                    {/* ══ QUESTION TAB: Question Type ══ */}
                    {activeTab === 'question' && (
                        <div className="bg-surface-canvas/50 p-4 rounded-lg border border-border-subtle">
                            <label className="block text-sm font-semibold text-text-muted dark:text-text-muted mb-3 ml-1">Question Type</label>
                            <div className="flex flex-col sm:flex-row gap-4">
                                {['Theory', 'Practical'].map((qt) => (
                                    <label key={qt} className="flex items-center p-3 sm:p-0 bg-surface-card sm:bg-transparent bg-surface-canvas sm:dark:bg-transparent border sm:border-transparent border-border-subtle rounded-lg cursor-pointer hover:bg-surface-canvas sm:hover:bg-transparent transition-colors">
                                        <input type="radio" value={qt} checked={questionType === qt} onChange={(e) => setQuestionType(e.target.value)}
                                            className="h-4 w-4 text-primary-600 focus-visible:ring-brand-primary border-gray-300 dark:border-gray-600 bg-surface-card dark:bg-gray-700" />
                                        <span className="ml-3 text-sm font-medium text-text-muted dark:text-text-muted">
                                            {qt === 'Theory' ? 'Theory Question' : 'Practical Assessment'}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'question' && (
                        <div>
                            <label htmlFor="exam-year" className="block text-sm font-semibold text-text-muted mb-2 ml-1">Exam year (optional)</label>
                            <input
                                id="exam-year" type="number" inputMode="numeric" min={2001} max={new Date().getFullYear() + 1}
                                value={examYear} onChange={(e) => setExamYear(e.target.value)} placeholder="e.g. 2024"
                                className="w-full px-4 py-3 bg-surface-canvas border border-border-subtle text-text-primary placeholder:text-text-muted rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                            />
                        </div>
                    )}

                    {/* ══ Feedback Message ══ */}
                    {message && (
                        <div className={`p-3 sm:p-4 rounded-lg flex items-start sm:items-center gap-3 ${message.toLowerCase().includes('success')
                                ? 'bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800/50'
                                : 'bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800/50'
                            }`}>
                            {message.toLowerCase().includes('success') ? (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-500 flex-shrink-0 mt-0.5 sm:mt-0" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5 sm:mt-0" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                            )}
                            <p className={`text-sm font-medium ${message.toLowerCase().includes('success')
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}>{message}</p>
                        </div>
                    )}

                    {/* ══ Submit Button ══ */}
                    <div className="pt-2">
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full min-h-11 py-3.5 px-4 flex justify-center items-center text-on-brand bg-brand-primary hover:opacity-90 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {loading ? (
                                <>
                                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-on-brand" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                    </svg>
                                    Uploading...
                                </>
                            ) : (
                                `${currentTab.emoji} ${currentTab.label}`
                            )}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
};

export default UploadQuestion;
