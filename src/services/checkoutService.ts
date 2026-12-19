import { authFetch } from '../lib/supabase.ts';
import type {
  CheckoutRequestSummary,
  ExternalWebsiteSummary,
  WebhookDispatchResult,
} from '../types/paynova.ts';

export interface CreateWebsiteRequestPayload {
  websiteId: string;
  customerEmail: string;
  amountUsd: string;
  serviceName?: string;
  orderId?: string;
}

export interface GeneratedOtpPayload {
  otpCode: string;
  otpExpiresAtUtc: string;
  request: CheckoutRequestSummary;
}

export async function createWebsiteCheckoutRequest(
  payload: CreateWebsiteRequestPayload
): Promise<CheckoutRequestSummary> {
  const response = await fetch('/api/v1/checkout/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to create transaction request.'
    );
  }
  return json.request as CheckoutRequestSummary;
}

export async function fetchPublicCheckoutRequestStatus(
  requestId: string
): Promise<CheckoutRequestSummary> {
  const response = await fetch(
    `/api/v1/checkout/requests/${encodeURIComponent(requestId)}`
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Checkout request not found.'
    );
  }
  return json.request as CheckoutRequestSummary;
}

export async function verifyWebsiteCheckoutOtp(
  requestId: string,
  otp: string
): Promise<CheckoutRequestSummary> {
  const response = await fetch(
    `/api/v1/checkout/requests/${encodeURIComponent(requestId)}/verify-otp`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otp }),
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'One-Time OTP verification failed.'
    );
  }
  return json.request as CheckoutRequestSummary;
}

export async function fetchMyCheckoutRequests(): Promise<
  CheckoutRequestSummary[]
> {
  const response = await authFetch('/api/v1/checkout/my-requests');
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to fetch incoming payment requests.'
    );
  }
  return (json.requests ?? []) as CheckoutRequestSummary[];
}

export async function generateOtpForCheckoutRequest(
  requestId: string
): Promise<GeneratedOtpPayload> {
  const response = await authFetch(
    `/api/v1/checkout/requests/${encodeURIComponent(requestId)}/generate-otp`,
    {
      method: 'POST',
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to generate One-Time OTP.'
    );
  }
  return json as GeneratedOtpPayload;
}

export async function resendOtpForCheckoutRequest(
  requestId: string
): Promise<GeneratedOtpPayload> {
  const response = await authFetch(
    `/api/v1/checkout/requests/${encodeURIComponent(requestId)}/resend-otp`,
    {
      method: 'POST',
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to resend One-Time OTP.'
    );
  }
  return json as GeneratedOtpPayload;
}

export async function confirmCheckoutRequestSettled(
  requestId: string,
  receipt: {
    paymentId: string;
    transactionId: string;
    receiptNumber: string;
  }
): Promise<CheckoutRequestSummary> {
  const response = await authFetch(
    `/api/v1/checkout/requests/${encodeURIComponent(requestId)}/confirm-settled`,
    {
      method: 'POST',
      body: JSON.stringify(receipt),
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to confirm settlement status.'
    );
  }
  return json.request as CheckoutRequestSummary;
}

export async function fetchConnectedWebsitesList(): Promise<
  ExternalWebsiteSummary[]
> {
  // Admin-only endpoint: includes webhook targets and secret/key prefixes,
  // which the public /websites listing deliberately omits.
  const response = await authFetch('/api/v1/checkout/websites/admin');
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to load connected websites.'
    );
  }
  return (json.websites ?? []) as ExternalWebsiteSummary[];
}

export async function registerConnectedWebsiteBackend(payload: {
  websiteId: string;
  name: string;
  domain: string;
  description?: string;
  logoUrl?: string;
  webhookUrl?: string;
  plansUrl?: string;
  defaultServiceName?: string;
  requireApiKey?: boolean;
}): Promise<{
  website: ExternalWebsiteSummary;
  apiKey: string;
  webhookSecret: string;
}> {
  const response = await authFetch('/api/v1/checkout/websites', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to register external website.'
    );
  }
  return json as {
    website: ExternalWebsiteSummary;
    apiKey: string;
    webhookSecret: string;
  };
}

export async function updateConnectedWebsiteStatusBackend(
  websiteId: string,
  status: 'active' | 'disabled'
): Promise<void> {
  await authFetch(
    `/api/v1/checkout/websites/${encodeURIComponent(websiteId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  ).catch(() => {});
}

export async function deleteConnectedWebsiteBackend(
  websiteId: string
): Promise<void> {
  const response = await authFetch(
    `/api/v1/checkout/websites/${encodeURIComponent(websiteId)}`,
    {
      method: 'DELETE',
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to delete website from backend registry.'
    );
  }
}

export async function updateConnectedWebsiteLogoBackend(
  websiteId: string,
  logoUrl?: string
): Promise<void> {
  await authFetch(
    `/api/v1/checkout/websites/${encodeURIComponent(websiteId)}/logo`,
    {
      method: 'PATCH',
      body: JSON.stringify({ logoUrl: logoUrl ?? '' }),
    }
  ).catch(() => {});
}

export async function updateConnectedWebsiteWebhookBackend(
  websiteId: string,
  webhookUrl?: string
): Promise<ExternalWebsiteSummary> {
  const response = await authFetch(
    `/api/v1/checkout/websites/${encodeURIComponent(websiteId)}/webhook`,
    {
      method: 'PATCH',
      body: JSON.stringify({ webhookUrl: webhookUrl ?? '' }),
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to update webhook URL.'
    );
  }
  return json.website as ExternalWebsiteSummary;
}

export async function rotateWebsiteWebhookSecretBackend(
  websiteId: string
): Promise<{ website: ExternalWebsiteSummary; webhookSecret: string }> {
  const response = await authFetch(
    `/api/v1/checkout/websites/${encodeURIComponent(
      websiteId
    )}/rotate-webhook-secret`,
    {
      method: 'POST',
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to rotate webhook secret.'
    );
  }
  return json as { website: ExternalWebsiteSummary; webhookSecret: string };
}

export async function testConnectedWebsiteWebhookBackend(
  websiteId: string
): Promise<WebhookDispatchResult> {
  const response = await authFetch(
    `/api/v1/checkout/websites/${encodeURIComponent(websiteId)}/test-webhook`,
    {
      method: 'POST',
    }
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok && typeof json.message !== 'string') {
    throw new Error(
      typeof json.error === 'string' ? json.error : 'Webhook test failed.'
    );
  }
  return json as WebhookDispatchResult;
}

export async function dispatchPaymentFulfillment(payload: {
  paymentId: string;
  customerAccount: string;
  workspaceLabel?: string;
  orderKind: 'plan' | 'credits';
}): Promise<WebhookDispatchResult> {
  const response = await authFetch('/api/v1/checkout/dispatch-fulfillment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok && typeof json.message !== 'string') {
    return {
      dispatched: false,
      status: 'failed',
      message:
        typeof json.error === 'string'
          ? json.error
          : 'Unable to trigger fulfillment webhook.',
    };
  }
  return json as WebhookDispatchResult;
}

export async function connectDemoWebsitesBackend(): Promise<
  ExternalWebsiteSummary[]
> {
  const response = await authFetch('/api/v1/checkout/websites/demo', {
    method: 'POST',
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof json.error === 'string'
        ? json.error
        : 'Unable to connect demo websites.'
    );
  }
  return (json.websites ?? []) as ExternalWebsiteSummary[];
}

