import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FacultyProvider } from './context/FacultyContext';
import Layout from './components/Layout';
import AnimatedBackground from './components/AnimatedBackground';
import AlumniBetaBanner from './components/AlumniBetaBanner';
import PageTransition from './components/PageTransition';
import Homepage from './components/Homepage';
import { FEEDBACK_ENABLED } from './components/FeedbackDialog';

// Analytics for production monitoring
import { Analytics } from '@vercel/analytics/react';
import { Toaster } from 'react-hot-toast';

// Each page is its own chunk, so a visitor downloads only what they open.
const Login = lazy(() => import('./components/Login'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const UploadQuestion = lazy(() => import('./components/UploadQuestion'));
const QuestionList = lazy(() => import('./components/QuestionList'));
const StudyMaterials = lazy(() => import('./components/StudyMaterials'));
const Developer = lazy(() => import('./components/Developer'));
const Contributors = lazy(() => import('./components/Contributors'));
const Profile = lazy(() => import('./components/Profile'));
const SAUQuestionBankPDF = lazy(() => import('./pages/SAUQuestionBankPDF'));
const SAUEconomicsQuestion = lazy(() => import('./pages/SAUEconomicsQuestion'));
const SAUAgricultureQuestion = lazy(() => import('./pages/SAUAgricultureQuestion'));
const SAUASVMQuestion = lazy(() => import('./pages/SAUASVMQuestion'));
const SAUNotes = lazy(() => import('./pages/SAUNotes'));
const SAUAdmissionPreparation = lazy(() => import('./pages/SAUAdmissionPreparation'));
const SAUCoverPageGenerator = lazy(() => import('./pages/SAUCoverPageGenerator'));
const SavedQuestions = lazy(() => import('./pages/SavedQuestions'));
const CgpaCalculator = lazy(() => import('./pages/CgpaCalculator'));
const StudyPlanner = lazy(() => import('./pages/StudyPlanner'));
const MockTest = lazy(() => import('./pages/MockTest'));
const SubmitPaper = lazy(() => import('./pages/SubmitPaper'));
const NotFound = lazy(() => import('./pages/NotFound'));

const PageLoader = () => <div role="status" className="p-10 text-center text-text-muted">Loading</div>;

const ProtectedRoute = ({ children, allowedRoles }: { children: ReactNode, allowedRoles: string[] }) => {
  const { user, role, loading } = useAuth();

  if (loading) return <div className="text-center p-10">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(role || '')) return <Navigate to="/" replace />;

  return children;
};

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <FacultyProvider>
            <AnimatedBackground />
            <AlumniBetaBanner />
            <Layout>
              <PageTransition>
                <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Homepage />} />
                  <Route path="/questions" element={<QuestionList />} />
                  <Route path="/ai-tutor" element={<Navigate to="/?ai-tutor=open" replace />} />
                  <Route path="/login" element={<Login />} />

                  {/* Protected Routes */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={['admin']}>
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/upload"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'collector']}>
                        <UploadQuestion />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'collector']}>
                        <Profile />
                      </ProtectedRoute>
                    }
                  />

                  {/* Public Info Routes */}
                  <Route path="/study-materials" element={<StudyMaterials />} />
                
                  {/* Landing Pages - All 6 Complete */}
                  <Route path="/sau-question-bank-pdf" element={<SAUQuestionBankPDF />} />
                  <Route path="/sau-economics-question" element={<SAUEconomicsQuestion />} />
                  <Route path="/sau-agriculture-question" element={<SAUAgricultureQuestion />} />
                  <Route path="/sau-asvm-question" element={<SAUASVMQuestion />} />
                  <Route path="/sau-notes" element={<SAUNotes />} />
                  <Route path="/sau-admission-preparation" element={<SAUAdmissionPreparation />} />
                  <Route path="/sau-assignment-cover-page" element={<SAUCoverPageGenerator />} />
                
                  <Route path="/developer" element={<Developer />} />
                  <Route path="/contributors" element={<Contributors />} />
                  <Route path="/saved" element={<SavedQuestions />} />
                  <Route path="/cgpa-calculator" element={<CgpaCalculator />} />
                  <Route path="/study-planner" element={<StudyPlanner />} />
                  <Route path="/mock-test" element={<MockTest />} />
                  {FEEDBACK_ENABLED && <Route path="/submit-paper" element={<SubmitPaper />} />}
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
              </PageTransition>
            </Layout>

            <Analytics />
            <Toaster
              position="bottom-center"
              toastOptions={{
                style: {
                  background: '#333',
                  color: '#fff',
                  borderRadius: '8px',
                  padding: '12px 16px',
                },
                success: {
                  iconTheme: {
                    primary: '#10B981',
                    secondary: '#fff',
                  },
                },
                error: {
                  iconTheme: {
                    primary: '#EF4444',
                    secondary: '#fff',
                  },
                },
              }}
            />
          </FacultyProvider>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;