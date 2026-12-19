import {
  createContext,
  useContext,
  useEffect,
  type ReactNode,
} from 'react';
import type { SupportedLanguage } from '../types/paynova.ts';

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language: SupportedLanguage = 'en';

  useEffect(() => {
    document.documentElement.lang = 'en';
    window.localStorage.setItem('paynova_lang', 'en');
  }, []);

  const setLanguage = () => {
    // Platform is locked to English for all international users.
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
