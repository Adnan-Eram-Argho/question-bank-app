import { createContext, useState, useContext, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import { courseData } from '../data';

// 🛡️ Whitelist of valid faculties to prevent injection attacks
const VALID_FACULTIES = Object.keys(courseData);

// Map short faculty codes to full names for URL convenience
const FACULTY_CODE_MAP: Record<string, string> = {
  'AEC': 'Agricultural Economics',
  'agri': 'Agriculture',
  'asvm': 'ASVM'
};

interface FacultyContextType {
  activeFaculty: string;
  setActiveFaculty: (faculty: string) => void;
}

const FacultyContext = createContext<FacultyContextType | undefined>(undefined);

export const FacultyProvider = ({ children }: { children: ReactNode }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Initialize faculty from localStorage or default (URL will be handled by useEffect)
  const [activeFaculty, setActiveFaculty] = useState<string>(() => {
    // Priority 1: localStorage
    const saved = localStorage.getItem('activeFaculty');
    if (saved && saved !== 'null' && saved !== 'undefined' && saved.trim() !== '') {
      const trimmed = saved.trim();
      if (VALID_FACULTIES.includes(trimmed)) {
        return trimmed;
      }
      console.warn(`[FacultyContext] Invalid faculty in localStorage: "${trimmed}". Defaulting to Agricultural Economics.`);
    }
    
    // Priority 2: Default
    return 'Agricultural Economics';
  });

  // Follow ?faculty= in the URL, but only when that value changes. Otherwise a link that carries a
  // faculty would keep overriding the faculty the student picks in the menu.
  const urlValue = searchParams.get('faculty')?.trim() ?? '';
  const mappedUrl = FACULTY_CODE_MAP[urlValue] ?? urlValue;
  const urlFaculty = VALID_FACULTIES.includes(mappedUrl) ? mappedUrl : null;
  const [seenUrlFaculty, setSeenUrlFaculty] = useState<string | null>(null);
  if (urlFaculty !== seenUrlFaculty) {
    setSeenUrlFaculty(urlFaculty);
    if (urlFaculty) setActiveFaculty(urlFaculty);
  }

  useEffect(() => {
    // Only save to localStorage if it's a validated faculty
    if (VALID_FACULTIES.includes(activeFaculty)) {
      localStorage.setItem('activeFaculty', activeFaculty);
    }
  }, [activeFaculty]);

  // 🛡️ Sanitize and validate incoming faculty strings against whitelist
  const handleSetFaculty = (faculty: string) => {
    if (typeof faculty === 'string') {
      const trimmed = faculty.trim();
      // Support both short codes and full names
      const mappedFaculty = FACULTY_CODE_MAP[trimmed] || trimmed;
      if (VALID_FACULTIES.includes(mappedFaculty)) {
        // Only update if different from current faculty to prevent unnecessary re-renders
        if (mappedFaculty !== activeFaculty) {
          setActiveFaculty(mappedFaculty);
        }
        if (searchParams.has('faculty')) {
          const next = new URLSearchParams(searchParams);
          next.set('faculty', mappedFaculty);
          setSearchParams(next, { replace: true });
        }
      } else {
        console.error(`[FacultyContext] Invalid faculty attempted: "${trimmed}". Must be one of: ${VALID_FACULTIES.join(', ')}`);
      }
    }
  };

  return (
    <FacultyContext.Provider value={{ activeFaculty, setActiveFaculty: handleSetFaculty }}>
      {children}
    </FacultyContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useFaculty = () => {
  const context = useContext(FacultyContext);
  if (context === undefined) {
    throw new Error('useFaculty must be used within a FacultyProvider');
  }
  return context;
};
