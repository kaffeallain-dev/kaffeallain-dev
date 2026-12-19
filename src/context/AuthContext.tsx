import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { 
  User, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  deleteUser,
  onAuthStateChanged 
} from 'firebase/auth';
import { auth } from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  deleteAccount?: () => Promise<{ ok: boolean; requiresRecentLogin?: boolean; error?: string }>;
  clearError: () => void;
  isOnline: boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        setUser(currentUser);
        setLoading(false);
      },
      (authErr) => {
        console.error('Auth state error:', authErr);
        setError(authErr.message || 'Authentication error');
        setLoading(false);
      }
    );

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async (): Promise<boolean> => {
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      return Boolean(cred?.user);
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        return false;
      }
      console.warn('Google sign in error:', err);
      setError(err?.message || 'Failed to sign in with Google');
      return false;
    }
  };

  const signOutUser = async () => {
    setError(null);
    try {
      await signOut(auth);
    } catch (err: any) {
      console.error('Sign out error:', err);
      setError(err.message || 'Failed to sign out');
    }
  };

  const deleteAccount = async (): Promise<{ ok: boolean; requiresRecentLogin?: boolean; error?: string }> => {
    setError(null);
    const current = auth.currentUser;
    if (!current) {
      return { ok: true };
    }
    try {
      await deleteUser(current);
      return { ok: true };
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        return {
          ok: false,
          requiresRecentLogin: true,
          error: 'For security, please sign in again with Google before deleting your account.'
        };
      }
      return {
        ok: false,
        error: err?.message || 'Failed to delete authentication account.'
      };
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      error,
      signInWithGoogle,
      signOutUser,
      deleteAccount,
      clearError,
      isOnline
    }}>
      {children}
    </AuthContext.Provider>
  );
};
