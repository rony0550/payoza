import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  consumePendingRegistration,
  isSupabaseConfigured,
  logOut,
  mapSupabaseUser,
  registerWithEmail as supabaseRegisterWithEmail,
  signInWithEmail as supabaseSignInWithEmail,
  signInWithGoogle as supabaseSignInWithGoogle,
  stashPendingRegistration,
  supabase,
  type AuthUser,
} from '../lib/supabase.ts';
import {
  ensureCustomerAccountAndWallet,
  fetchCustomerWorkspace,
  recordUserSession,
  verifySessionWithServer,
} from '../services/accountService.ts';
import type {
  CentralWallet,
  PayNovaUser,
  ServerVerifiedSession,
  UserPrivateInfo,
  UserSessionRecord,
} from '../types/paynova.ts';
import { useTheme } from './ThemeContext.tsx';

interface AuthContextValue {
  authReady: boolean;
  authUser: AuthUser | null;
  account: PayNovaUser | null;
  privateInfo: UserPrivateInfo | null;
  wallet: CentralWallet | null;
  sessions: UserSessionRecord[];
  serverVerification: ServerVerifiedSession | null;
  loadingWorkspace: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithGoogle: (profile: {
    fullName: string;
    phone: string;
    acceptTerms: boolean;
  }) => Promise<void>;
  registerWithEmail: (profile: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    acceptTerms: boolean;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in. Check your inbox for the confirmation link.';
  }
  if (
    lower.includes('already registered') ||
    lower.includes('already been registered') ||
    lower.includes('user already exists')
  ) {
    return 'An account already exists with this email address. Please sign in instead.';
  }
  if (
    lower.includes('password should be at least') ||
    lower.includes('weak password')
  ) {
    return 'Choose a stronger password with at least 8 characters, including letters and numbers.';
  }
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (lower.includes('not configured')) {
    return 'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.';
  }
  return raw;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { theme, setTheme } = useTheme();

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [account, setAccount] = useState<PayNovaUser | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [wallet, setWallet] = useState<CentralWallet | null>(null);
  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [serverVerification, setServerVerification] =
    useState<ServerVerifiedSession | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const themeRef = useRef(theme);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  const sessionRecordedUid = useRef<string | null>(null);
  const pendingRegistrationRef = useRef<{
    fullName: string;
    phone: string;
    acceptTerms: boolean;
  } | null>(null);

  const hydrateWorkspace = useCallback(
    async (user: AuthUser) => {
      setLoadingWorkspace(true);
      setAuthError(null);
      try {
        const regProfile =
          pendingRegistrationRef.current ?? consumePendingRegistration();
        pendingRegistrationRef.current = null;

        await ensureCustomerAccountAndWallet(user, {
          fullName: regProfile?.fullName,
          phone: regProfile?.phone,
          acceptTerms: regProfile?.acceptTerms,
          preferredLanguage: 'en',
          preferredTheme: themeRef.current,
        });

        if (sessionRecordedUid.current !== user.uid) {
          sessionRecordedUid.current = user.uid;
          await recordUserSession(user.uid);
        }

        const [bundle, verified] = await Promise.all([
          fetchCustomerWorkspace(user.uid),
          verifySessionWithServer(),
        ]);

        setAccount(bundle.account);
        setPrivateInfo(bundle.privateInfo);
        setWallet(bundle.wallet);
        setSessions(bundle.sessions);
        setServerVerification(verified);

        if (bundle.account.preferredTheme) {
          setTheme(bundle.account.preferredTheme);
        }
      } catch (err) {
        setAuthError(formatAuthError(err));
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [setTheme]
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }

    let active = true;
    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        const user = mapSupabaseUser(session?.user ?? null);
        setAuthUser(user);
        setAuthReady(true);

        if (event === 'SIGNED_OUT' || !user) {
          sessionRecordedUid.current = null;
          setAccount(null);
          setPrivateInfo(null);
          setWallet(null);
          setSessions([]);
          setServerVerification(null);
          return;
        }

        if (event === 'TOKEN_REFRESHED') return;

        // Defer async hydration out of the auth callback to avoid lock contention.
        setTimeout(() => {
          if (active) void hydrateWorkspace(user);
        }, 0);
      }
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [hydrateWorkspace]);

  const handleSignInWithGoogle = async () => {
    setAuthError(null);
    try {
      await supabaseSignInWithGoogle();
    } catch (err) {
      setAuthError(formatAuthError(err));
      throw err;
    }
  };

  const handleSignInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await supabaseSignInWithEmail(email, password);
    } catch (err) {
      setAuthError(formatAuthError(err));
      throw err;
    }
  };

  const handleRegisterWithGoogle = async (profile: {
    fullName: string;
    phone: string;
    acceptTerms: boolean;
  }) => {
    setAuthError(null);
    pendingRegistrationRef.current = profile;
    stashPendingRegistration(profile);
    try {
      await supabaseSignInWithGoogle();
    } catch (err) {
      pendingRegistrationRef.current = null;
      setAuthError(formatAuthError(err));
      throw err;
    }
  };

  const handleRegisterWithEmail = async (profile: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    acceptTerms: boolean;
  }) => {
    setAuthError(null);
    pendingRegistrationRef.current = {
      fullName: profile.fullName,
      phone: profile.phone,
      acceptTerms: profile.acceptTerms,
    };
    stashPendingRegistration(pendingRegistrationRef.current);
    try {
      await supabaseRegisterWithEmail(
        profile.email,
        profile.password,
        profile.fullName
      );
    } catch (err) {
      pendingRegistrationRef.current = null;
      setAuthError(formatAuthError(err));
      throw err;
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    sessionRecordedUid.current = null;
    await logOut();
  };

  const refreshWorkspace = async () => {
    if (!authUser) return;
    await hydrateWorkspace(authUser);
  };

  return (
    <AuthContext.Provider
      value={{
        authReady,
        authUser,
        account,
        privateInfo,
        wallet,
        sessions,
        serverVerification,
        loadingWorkspace,
        authError,
        signInWithGoogle: handleSignInWithGoogle,
        signInWithEmail: handleSignInWithEmail,
        registerWithGoogle: handleRegisterWithGoogle,
        registerWithEmail: handleRegisterWithEmail,
        signOut: handleSignOut,
        refreshWorkspace,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
