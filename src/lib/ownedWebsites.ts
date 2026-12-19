export type ServiceOfferKind = 'plan' | 'credits';

export interface ServiceOfferOption {
  id: string;
  kind: ServiceOfferKind;
  serviceName: string;
  planName: string;
  allowanceLabel: string;
  amountUsd: string;
  badgeEn: string;
}

export interface OwnedWebsiteCatalogItem {
  websiteId: string;
  name: string;
  domain: string;
  description: string;
  defaultServiceName: string;
  accountHintEn: string;
  workspaceHintEn: string;
  offers: ServiceOfferOption[];
}

export const OWNED_WEBSITES_CATALOG: readonly OwnedWebsiteCatalogItem[] = [
  {
    websiteId: 'site_hosting_saas',
    name: 'Cloud Hosting SaaS',
    domain: 'hosting.payoza-ecosystem.internal',
    description: 'Managed cloud servers, domains, and SSL subscriptions.',
    defaultServiceName: 'Managed Cloud Server Plan',
    accountHintEn: 'Account Email on Cloud Hosting SaaS',
    workspaceHintEn: 'Server Region or Domain (Optional)',
    offers: [
      {
        id: 'host_starter_plan',
        kind: 'plan',
        serviceName: 'Cloud Starter Node',
        planName: 'Monthly Plan',
        allowanceLabel: '1 vCPU · 2 GB RAM · SSL',
        amountUsd: '9.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'host_pro_plan',
        kind: 'plan',
        serviceName: 'Pro Hosting Monthly Plan',
        planName: 'Monthly Pro',
        allowanceLabel: '2 vCPU · 4 GB RAM · Daily Backup',
        amountUsd: '15.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'host_scale_plan',
        kind: 'plan',
        serviceName: 'Dedicated Cloud Cluster',
        planName: 'Business Scale',
        allowanceLabel: '4 vCPU · 8 GB RAM · Priority SLA',
        amountUsd: '49.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'host_credits_25',
        kind: 'credits',
        serviceName: 'Bandwidth & Compute Credits',
        planName: '25 Hosting Credits',
        allowanceLabel: 'Pay-as-you-go bandwidth & snapshots',
        amountUsd: '10.00',
        badgeEn: 'Credit Pack',
      },
      {
        id: 'host_credits_100',
        kind: 'credits',
        serviceName: 'Cloud Infrastructure Credit Pack',
        planName: '100 Hosting Credits',
        allowanceLabel: 'Never expires · Applies to any server',
        amountUsd: '35.00',
        badgeEn: 'Credit Pack',
      },
    ],
  },
  {
    websiteId: 'site_ai_workspace',
    name: 'AI Workspace Platform',
    domain: 'ai.payoza-ecosystem.internal',
    description: 'AI workspace seats, compute packs, and metered usage.',
    defaultServiceName: 'AI Compute Pack',
    accountHintEn: 'AI Workspace Email or Handle',
    workspaceHintEn: 'Workspace / Project Name (Optional)',
    offers: [
      {
        id: 'ai_pro_plan',
        kind: 'plan',
        serviceName: 'AI Workspace Pro Seat',
        planName: 'Monthly Pro Plan',
        allowanceLabel: 'All flagship models + team sync',
        amountUsd: '20.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'ai_team_plan',
        kind: 'plan',
        serviceName: 'AI Studio Team Plan',
        planName: '5 Seats Team',
        allowanceLabel: 'Shared prompts & priority queue',
        amountUsd: '55.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'ai_credits_100k',
        kind: 'credits',
        serviceName: 'AI Compute Credit Pack',
        planName: '100K Token Credits',
        allowanceLabel: 'Pay-as-you-go API & chat usage',
        amountUsd: '10.00',
        badgeEn: 'Credit Pack',
      },
      {
        id: 'ai_credits_500k',
        kind: 'credits',
        serviceName: 'AI Compute Credit Bundle',
        planName: '500K Token Credits',
        allowanceLabel: 'High-throughput API & image calls',
        amountUsd: '40.00',
        badgeEn: 'Credit Pack',
      },
    ],
  },
  {
    websiteId: 'site_digital_subs',
    name: 'Digital Subscription Hub',
    domain: 'subscriptions.payoza-ecosystem.internal',
    description: 'Licensed software tools and annual digital plans.',
    defaultServiceName: 'Annual Digital License',
    accountHintEn: 'License Account Email',
    workspaceHintEn: 'Organization or Device Label (Optional)',
    offers: [
      {
        id: 'sub_monthly_plan',
        kind: 'plan',
        serviceName: 'Creator Digital Toolkit',
        planName: 'Monthly License',
        allowanceLabel: 'All desktop & web utilities',
        amountUsd: '12.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'sub_annual_plan',
        kind: 'plan',
        serviceName: 'Annual Digital Suite',
        planName: '12-Month Pass',
        allowanceLabel: 'Save 35% on yearly billing',
        amountUsd: '89.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'sub_credits_pack',
        kind: 'credits',
        serviceName: 'Asset Download Credits',
        planName: '50 Download Credits',
        allowanceLabel: 'Templates, fonts & stock licenses',
        amountUsd: '15.00',
        badgeEn: 'Credit Pack',
      },
    ],
  },
  {
    websiteId: 'site_whatsapp_auto',
    name: 'WhatsApp Automation Suite',
    domain: 'automation.payoza-ecosystem.internal',
    description: 'Business messaging workflows and automation plans.',
    defaultServiceName: 'WhatsApp Workflow Plan',
    accountHintEn: 'WhatsApp Business Number or Account Email',
    workspaceHintEn: 'Bot / Business Name (Optional)',
    offers: [
      {
        id: 'wa_starter_plan',
        kind: 'plan',
        serviceName: 'WhatsApp Flow Starter',
        planName: 'Monthly Starter',
        allowanceLabel: 'Up to 5,000 automated replies',
        amountUsd: '14.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'wa_biz_plan',
        kind: 'plan',
        serviceName: 'WhatsApp Business API Pro',
        planName: 'Business Unlimited',
        allowanceLabel: 'Multi-agent inbox & webhooks',
        amountUsd: '35.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: 'wa_credits_2k',
        kind: 'credits',
        serviceName: 'WhatsApp Conversation Credits',
        planName: '2,000 Message Credits',
        allowanceLabel: 'Broadcast & template message credits',
        amountUsd: '18.00',
        badgeEn: 'Credit Pack',
      },
      {
        id: 'wa_credits_10k',
        kind: 'credits',
        serviceName: 'WhatsApp Scale Credit Pack',
        planName: '10,000 Message Credits',
        allowanceLabel: 'Bulk campaign & OTP relay credits',
        amountUsd: '65.00',
        badgeEn: 'Credit Pack',
      },
    ],
  },
] as const;

export function findOwnedWebsiteById(
  websiteId: string
): OwnedWebsiteCatalogItem | undefined {
  return OWNED_WEBSITES_CATALOG.find((w) => w.websiteId === websiteId);
}

export function getServiceOffersForWebsite(
  websiteId: string,
  siteName?: string,
  siteDescription?: string
): {
  offers: ServiceOfferOption[];
  accountHintEn: string;
  workspaceHintEn: string;
} {
  const curated = findOwnedWebsiteById(websiteId);
  if (curated) {
    return {
      offers: curated.offers,
      accountHintEn: curated.accountHintEn,
      workspaceHintEn: curated.workspaceHintEn,
    };
  }
  const cleanName = siteName?.trim() || 'Service';
  return {
    offers: [
      {
        id: `${websiteId}_plan_std`,
        kind: 'plan',
        serviceName: `${cleanName} Monthly Plan`,
        planName: 'Standard Monthly',
        allowanceLabel: siteDescription || 'Full service access & dashboard sync',
        amountUsd: '15.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: `${websiteId}_plan_pro`,
        kind: 'plan',
        serviceName: `${cleanName} Pro Plan`,
        planName: 'Monthly Pro',
        allowanceLabel: 'Priority tier with higher monthly quota',
        amountUsd: '29.00',
        badgeEn: 'Subscription Plan',
      },
      {
        id: `${websiteId}_credits_pack`,
        kind: 'credits',
        serviceName: `${cleanName} Credit Pack`,
        planName: '500 Usage Credits',
        allowanceLabel: 'Flexible balance for metered features',
        amountUsd: '10.00',
        badgeEn: 'Credit Pack',
      },
    ],
    accountHintEn: `Account Email or Username on ${cleanName}`,
    workspaceHintEn: 'Workspace, Project, or Label (Optional)',
  };
}
