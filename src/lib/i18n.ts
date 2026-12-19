import type { SupportedLanguage } from '../types/paynova.ts';

export const copy = {
  en: {
    brand: 'Payoza',
    tagline: 'One Wallet. All Your Services.',
    navOverview: 'Overview',
    navEcosystem: 'Ecosystem',
    navSecurity: 'Security',
    navSupport: 'Support',
    signIn: 'Sign In',
    openDashboard: 'Open Dashboard',
    getStarted: 'Create Wallet Account',
    heroKicker: 'Private Multi-Website Wallet Ecosystem · USD Central Accounting',
    heroTitle: 'One Wallet. All Your Services.',
    heroSubtitle:
      'Payoza is the private centralized USD wallet connecting your single customer account across our hosting, AI, automation, and digital subscription platforms.',
    heroMeta1: 'Email & Google Sign-In',
    heroMeta2: 'One Central USD Wallet',
    heroMeta3: 'Append-Only Financial Ledger',
    archKicker: 'Central Wallet Architecture',
    archTitle: 'Single USD Source of Truth',
    archStep1Title: '1. Manual Add Money Request',
    archStep1Desc:
      'Customers submit USD funding references and payment proof. Credits post only after explicit admin verification.',
    archStep2Title: '2. Atomic Service Checkout',
    archStep2Desc:
      'Verified owned websites initiate server-authenticated payment orders against your single USD balance.',
    archStep3Title: '3. Immutable Ledger & Receipts',
    archStep3Desc:
      'Every debit and approved credit creates an append-only ledger entry with a unique transaction ID and receipt.',
    archFooterLeft: 'Strictly Closed-Loop Ecosystem',
    archFooterRight: 'Minor Unit: USD Cents',
    ecoKicker: 'Connected Owned Websites',
    ecoTitle: 'One USD balance across every platform we operate',
    ecoSubtitle:
      'Customers never manage separate wallets across websites. Every verified owned service reads and settles from the same central Payoza account.',
    secKicker: 'Financial Integrity & Rules',
    secTitle: 'Built for atomic accuracy and strict scope control',
    secSubtitle:
      'Payoza supports only Add Money and Service Payments. Peer-to-peer transfers, cash withdrawals, external merchant onboarding, and crypto exchange are permanently excluded by design.',
    secCard1Title: 'Integer Minor-Unit Accounting',
    secCard1Desc:
      'All USD balances and ledger mutations execute in exact integer cents inside atomic transactions, preventing rounding drift or negative balances.',
    secCard2Title: 'Idempotent Ledger Protection',
    secCard2Desc:
      'Every top-up approval, payment capture, and refund enforces unique transaction IDs and append-only reversal entries.',
    // Auth pages
    loginKicker: 'Payoza Account Access',
    loginTitle: 'Sign in to your USD wallet',
    loginSubtitle:
      'Sign in using your verified email & password or your Google account.',
    emailLabel: 'Email Address',
    passwordLabel: 'Password',
    forgotPassword: 'Forgot password?',
    signInEmailBtn: 'Sign In with Email',
    signingInBtn: 'Signing in...',
    orDivider: 'or',
    continueGoogleBtn: 'Continue with Google',
    newToPayoza: 'New to Payoza?',
    createUsdAccountLink: 'Create your USD wallet account',
    regKicker: 'Central USD Wallet Onboarding',
    regTitle: 'Create your Payoza account',
    regSubtitle:
      'Sign up with Email & Password or Google to provision your single central USD wallet.',
    tabEmailPass: 'Email & Password',
    tabGoogleAcc: 'Google Account',
    fullNameLabel: 'Full Name',
    phoneLabel: 'Phone Number',
    confirmPasswordLabel: 'Confirm Password',
    acceptTermsText:
      'I accept the Payoza Terms of Service and Privacy Policy.',
    createAccountEmailBtn: 'Create Account with Email',
    creatingAccountBtn: 'Creating Account...',
    createAccountGoogleBtn: 'Verify & Create Wallet with Google',
    alreadyHaveAccount: 'Already have a Payoza account?',
    // Dashboard
    overviewTab: 'Overview',
    walletBalance: 'Available Wallet Balance',
    totalAdded: 'Total Added',
    totalSpent: 'Total Payments',
    walletStatus: 'Wallet Status',
    pendingAddMoney: 'Pending Add Money',
    notificationsTitle: 'Notifications',
    signOut: 'Sign Out',
    serverVerified: 'Server Session Verified',
    addMoney: 'Add Money',
    transactions: 'Transactions',
    profileSecurity: 'Profile & Security',
    adminReview: 'Admin Console',
    otpRequestsTab: 'OTP Requests',
    backToWallet: 'Back to Wallet',
    adminSidebarTitle: 'Admin Sidebar',
    adminTopUpsTab: 'Top-Up Approvals',
    adminUsersTab: 'User Management',
    adminMethodsTab: 'Payment Methods',
    adminRatesTab: 'USD Exchange Rates',
    adminWebsitesTab: 'Connected Websites',
    adminSettingsTab: 'Wallet Settings',
    otpFilterAll: 'All',
    otpFilterActive: 'Active',
    otpFilterSettled: 'Settled',
    viewOtpRequestsBtn: 'Open OTP Requests',
    syncBtn: 'Sync',
    languageLabel: 'Language',
    // Website Email + OTP Checkout
    otpInboxTitle: 'Incoming Website Payment Requests (One-Time OTP)',
    otpInboxSubtitle:
      'Requests created with your Payoza Gmail on any connected website generate a single-use 6-digit OTP here. Paste that OTP back on the website to complete the payment automatically.',
    otpNoRequests:
      'No active website payment requests for your Gmail right now.',
    otpGenerateBtn: 'Generate One-Time OTP',
    otpRegenerateBtn: 'Resend OTP',
    otpResendBtn: 'Resend OTP',
    otpExpiresIn: 'Expires in',
    otpExpiredNotice:
      'OTP expired after 1 minute and was deleted from the database. Resend to get a new code.',
    otpCopyBtn: 'Copy OTP',
    otpCopied: 'Copied',
    otpInsufficient: 'Insufficient USD balance. Add Money first to authorize.',
    otpReadyHint: 'Paste this 6-digit code on the website checkout to pay automatically.',
    otpAutoSettled: 'Transaction completed automatically',
    openWebsiteCheckout: 'Open Website Checkout',
    websitePayTitle: 'Pay with Payoza (Gmail + One-Time OTP)',
    websitePaySubtitle:
      'Enter your Payoza Gmail and the USD amount to create a transaction request. Payoza will generate a one-time 6-digit OTP (valid for 1 minute) — paste it here to pay automatically.',
    supportTab: 'Support',
    adminSupportTab: 'Support Desk',
    openSupportPage: 'Open Support Page',
    supportPageTitle: 'Payoza Support Center',
    supportPageSubtitle:
      'Submit a support ticket for Add Money verification, website OTP checkout, refunds, or account security.',
  },
} as const;

export function t(_lang?: SupportedLanguage) {
  return copy.en;
}
