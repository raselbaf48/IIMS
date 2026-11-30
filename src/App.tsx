/**
 * Pocket Pilot - Supply Items Manager
 * Mobile-first, local-first with Google Drive auto-sync.
 */

import React, { useCallback, useState } from 'react';
import { AppProvider } from './context/AppContext';
import { Header } from './components/layout/Header';
import { SuppliesModule } from './components/supplies/SuppliesModule';
import { GoogleSignInModal } from './components/auth/GoogleSignInModal';
import { LoginGate } from './components/auth/LoginGate';
import { ConflictDialog } from './components/common/ConflictDialog';

export const AUTH_STORAGE_KEY = 'iims_auth_v1';

const MainShell: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {/* Top Header */}
      <Header />

      {/* Main Workspace — full width, no sidebar */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-6xl mx-auto w-full">
        <SuppliesModule />
      </main>

      {/* Modals & Dialogs */}
      <GoogleSignInModal />
      <ConflictDialog />
    </div>
  );
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    () => localStorage.getItem(AUTH_STORAGE_KEY) === '1'
  );

  const handleAuthenticated = useCallback(() => {
    localStorage.setItem(AUTH_STORAGE_KEY, '1');
    setIsAuthenticated(true);
  }, []);

  if (!isAuthenticated) {
    return <LoginGate onAuthenticated={handleAuthenticated} />;
  }

  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
