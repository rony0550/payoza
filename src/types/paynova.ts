export type UserRole = 'customer' | 'admin';
export type AdminTier =
  | 'none'
  | 'super_admin'
  | 'finance_admin'
  | 'support_admin'
  | 'read_only_admin';

export type AccountStatus = 'active' | 'suspended';
export type WalletStatus = 'active' | 'suspended' | 'restricted';
export type SupportedLanguage = 'en' | 'bn';
export type SupportedTheme = 'light' | 'dark';

export interface PayNovaUser {
  uid: string;
  fullName: string;
  role: UserRole;
  adminTier: AdminTier;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  preferredLanguage: SupportedLanguage;
  preferredTheme: SupportedTheme;
  timezone: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  termsAcceptedAt?: unknown;
  updatedAt: unknown;
}

export interface CentralWallet {
  walletId: string;
  userId: string;
  currency: 'USD';
  availableBalanceMinor: number;
  totalAddedMinor: number;
  totalSpentMinor: number;
  status: WalletStatus;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WalletLedgerEntry {
  ledgerId: string;
  walletId: string;
  userId: string;
  transactionId: string;
  entryType: 'credit' | 'debit' | 'reversal';
  creditMinor: number;
  debitMinor: number;
  currency: 'USD';
  balanceAfterMinor: number;
  referenceType: 'topup' | 'payment' | 'refund' | 'adjustment';
  referenceId: string;
  description: string;
  actorId: string;
  createdAt: unknown;
}

export type TopUpStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export interface TopUpRequest {
  requestId: string;
  userId: string;
  walletId: string;
  amountMinor: number;
  currency: 'USD';
  paymentMethodCode: string;
  senderReference: string;
  externalTransactionId: string;
  paymentDate: string;
  payableCurrency?: string;
  ratePerUsd?: number;
  payableAmountMinor?: number;
  proofUrl?: string;
  note?: string;
  status: TopUpStatus;
  reviewedBy?: string;
  rejectionReason?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export type PaymentStatus =
  | 'created'
  | 'pending'
  | 'processing'
  | 'successful'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'partially_refunded';

export interface PaymentRecord {
  paymentId: string;
  transactionId: string;
  userId: string;
  walletId: string;
  websiteId: string;
  orderId: string;
  serviceName: string;
  subscriptionPlan?: string;
  amountMinor: number;
  refundedMinor: number;
  currency: 'USD';
  status: PaymentStatus;
  idempotencyKey: string;
  receiptNumber: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ConnectedWebsite {
  websiteId: string;
  name: string;
  domain: string;
  description: string;
  logoUrl?: string;
  status: 'active' | 'disabled' | 'suspended';
  webhookUrl?: string;
  ownershipVerified: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PaymentMethodConfig {
  methodId: string;
  code: string;
  displayName: string;
  isEnabled: boolean;
  legalVerified: boolean;
  minAmountMinor: number;
  maxAmountMinor: number;
  payableCurrency?: string;
  ratePerUsd?: number;
  accountTitle?: string;
  accountNumber?: string;
  instructions: string;
  updatedAt: unknown;
}

export interface NotificationItem {
  notificationId: string;
  userId: string;
  eventType: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: unknown;
}

export interface UserSessionRecord {
  sessionId: string;
  userId: string;
  userAgent: string;
  status: 'active' | 'revoked';
  createdAt: unknown;
}

export interface ServerVerifiedSession {
  verified: boolean;
  uid: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  adminTier: AdminTier;
  developmentMode: boolean;
  verifiedAtUtc: string;
}

export interface PlatformHealth {
  ok: boolean;
  service: string;
  defaultCurrency: 'USD';
  developmentMode: boolean;
  realMoneyOperationsEnabled: boolean;
  timestampUtc: string;
}

export interface SystemConfigRecord {
  configId: string;
  developmentMode: boolean;
  realMoneyEnabled: boolean;
  defaultCurrency: 'USD';
  defaultWalletBalanceMinor?: number;
  demoWebsitesSeeded?: boolean;
  complianceNotice?: string;
  updatedAt: unknown;
}

export type CheckoutRequestStatus =
  | 'awaiting_otp'
  | 'otp_generated'
  | 'otp_verified'
  | 'settled'
  | 'expired'
  | 'locked';

export interface CheckoutRequestSummary {
  requestId: string;
  websiteId: string;
  websiteName: string;
  websiteDomain: string;
  websiteLogoUrl?: string;
  customerEmail: string;
  amountMinor: number;
  currency: 'USD';
  serviceName: string;
  orderId: string;
  status: CheckoutRequestStatus;
  createdAtUtc: string;
  expiresAtUtc: string;
  otpExpiresAtUtc?: string;
  paymentId?: string;
  transactionId?: string;
  receiptNumber?: string;
  settledAtUtc?: string;
}

export interface WebsitePlan {
  id: string;
  name: string;
  description?: string;
  amountUsd: string;
  type: 'plan' | 'credits';
  allowance?: string;
  badge?: string;
}

export interface ExternalWebsiteSummary {
  websiteId: string;
  name: string;
  domain: string;
  description: string;
  logoUrl?: string;
  webhookUrl?: string;
  plansUrl?: string;
  webhookSecretPrefix?: string;
  defaultServiceName: string;
  status: 'active' | 'disabled';
  isCustom: boolean;
  requireApiKey: boolean;
  apiKeyPrefix?: string;
  createdAtUtc?: string;
}

export interface WebhookDispatchResult {
  dispatched: boolean;
  status: 'delivered' | 'failed' | 'no_webhook' | 'already_delivered';
  httpStatus?: number;
  deliveryId?: string;
  message: string;
}

export type SupportTicketCategory =
  | 'topup'
  | 'payment'
  | 'refund'
  | 'account_security'
  | 'general';

export type SupportTicketStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_for_user'
  | 'resolved'
  | 'closed';

export interface SupportTicket {
  ticketId: string;
  userId: string;
  category: SupportTicketCategory;
  subject: string;
  status: SupportTicketStatus;
  assignedAdminUid?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SupportMessage {
  messageId: string;
  ticketId: string;
  senderUid: string;
  senderRole: 'customer' | 'admin';
  body: string;
  attachmentUrl?: string;
  createdAt: unknown;
}

