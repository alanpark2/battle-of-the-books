import { Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell.tsx'
import { useStoreReady } from './lib/hooks.ts'
import { StudentSessionProvider } from './lib/studentSession.tsx'
import { DisplayPage } from './pages/DisplayPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { HostPage } from './pages/HostPage.tsx'
import { OptOutPage } from './pages/OptOutPage.tsx'
import { PlayPage } from './pages/PlayPage.tsx'
import { TeacherBookPage } from './pages/TeacherBookPage.tsx'
import { TeacherQuestionBankPage } from './pages/TeacherQuestionBankPage.tsx'
import { TeacherSettingsPage } from './pages/TeacherSettingsPage.tsx'
import { TeachersPage } from './pages/TeachersPage.tsx'
import { TestTriviaPage } from './pages/TestTriviaPage.tsx'

export default function App() {
  const { ready, error } = useStoreReady()
  if (error) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper px-6 text-ink">
        <div className="max-w-md">
          <h1 className="font-display text-4xl">The card catalog didn’t open.</h1>
          <p className="mt-3 text-sm">{error}</p>
        </div>
      </div>
    )
  }
  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#56007f] text-white">
        <p className="font-display text-4xl">Opening the library…</p>
      </div>
    )
  }
  return (
    <Routes>
      <Route path="/" element={<StudentSessionProvider><Shell><HomePage /></Shell></StudentSessionProvider>} />
      <Route path="/teachers" element={<Shell><TeachersPage /></Shell>} />
      <Route path="/teachers/book/:bookId" element={<Shell><TeacherBookPage /></Shell>} />
      <Route path="/test-trivia" element={<Shell><TestTriviaPage /></Shell>} />
      <Route path="/test-trivia/settings" element={<Shell><TeacherSettingsPage /></Shell>} />
      <Route path="/test-trivia/question-bank" element={<Shell><TeacherQuestionBankPage /></Shell>} />
      {/* Old bookmarks */}
      <Route path="/teachers/settings" element={<Navigate to="/test-trivia/settings" replace />} />
      <Route path="/teachers/question-bank" element={<Navigate to="/test-trivia/question-bank" replace />} />
      <Route path="/test-submit" element={<Navigate to="/test-trivia" replace />} />
      <Route path="/opt-out" element={<Shell><OptOutPage /></Shell>} />
      <Route path="/host" element={<HostPage />} />
      <Route path="/display" element={<DisplayPage />} />
      <Route path="/play" element={<StudentSessionProvider><PlayPage /></StudentSessionProvider>} />
      <Route path="*" element={<StudentSessionProvider><Shell><HomePage /></Shell></StudentSessionProvider>} />
    </Routes>
  )
}
