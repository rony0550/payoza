import { handleSupabaseError, supabase } from '../lib/supabase.ts';
import type {
  SupportMessage,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
} from '../types/paynova.ts';

type Row = Record<string, unknown>;

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function mapTicketRow(row: Row): SupportTicket {
  return {
    ticketId: asString(row['ticket_id']),
    userId: asString(row['user_id']),
    category: asString(row['category'], 'general') as SupportTicketCategory,
    subject: asString(row['subject']),
    status: asString(row['status'], 'open') as SupportTicketStatus,
    ...(typeof row['assigned_admin_uid'] === 'string'
      ? { assignedAdminUid: row['assigned_admin_uid'] }
      : {}),
    createdAt: row['created_at'] ?? null,
    updatedAt: row['updated_at'] ?? null,
  };
}

function mapMessageRow(row: Row): SupportMessage {
  return {
    messageId: asString(row['message_id']),
    ticketId: asString(row['ticket_id']),
    senderUid: asString(row['sender_uid']),
    senderRole: (row['sender_role'] === 'admin' ? 'admin' : 'customer') as
      | 'customer'
      | 'admin',
    body: asString(row['body']),
    ...(typeof row['attachment_url'] === 'string'
      ? { attachmentUrl: row['attachment_url'] }
      : {}),
    createdAt: row['created_at'] ?? null,
  };
}

export async function createSupportTicket(
  _uid: string,
  input: {
    category: SupportTicketCategory;
    subject: string;
    body: string;
  }
): Promise<string> {
  const { data, error } = await supabase.rpc('create_support_ticket', {
    p_category: input.category,
    p_subject: input.subject,
    p_body: input.body,
  });
  if (error) {
    handleSupabaseError(error, 'create_support_ticket', 'support_tickets');
  }
  return String(data ?? '');
}

export async function fetchUserSupportTickets(
  uid: string
): Promise<SupportTicket[]> {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*')
    .eq('user_id', uid)
    .order('updated_at', { ascending: false })
    .limit(30);
  if (error) {
    handleSupabaseError(error, 'select support_tickets', 'support_tickets');
  }
  return (data ?? []).map((row) => mapTicketRow(row as Row));
}

export async function fetchAllSupportTicketsAdmin(): Promise<SupportTicket[]> {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(50);
  if (error) {
    handleSupabaseError(error, 'select support_tickets', 'support_tickets');
  }
  return (data ?? []).map((row) => mapTicketRow(row as Row));
}

export async function fetchTicketMessages(
  ticketId: string
): Promise<SupportMessage[]> {
  const { data, error } = await supabase
    .from('support_ticket_messages')
    .select('*')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) {
    handleSupabaseError(
      error,
      'select support_ticket_messages',
      `support_tickets/${ticketId}/messages`
    );
  }
  return (data ?? []).map((row) => mapMessageRow(row as Row));
}

export async function sendSupportMessage(input: {
  ticketId: string;
  senderUid: string;
  senderRole: 'customer' | 'admin';
  body: string;
  nextStatusForAdmin?: SupportTicketStatus;
}): Promise<string> {
  const { data, error } = await supabase.rpc('send_support_message', {
    p_ticket_id: input.ticketId,
    p_sender_role: input.senderRole,
    p_body: input.body,
    p_next_status_for_admin: input.nextStatusForAdmin ?? null,
  });
  if (error) {
    handleSupabaseError(
      error,
      'send_support_message',
      `support_tickets/${input.ticketId}/messages`
    );
  }
  return String(data ?? '');
}

export async function closeSupportTicketCustomer(
  ticketId: string
): Promise<void> {
  const { error } = await supabase.rpc('close_support_ticket_customer', {
    p_ticket_id: ticketId,
  });
  if (error) {
    handleSupabaseError(
      error,
      'close_support_ticket_customer',
      `support_tickets/${ticketId}`
    );
  }
}

export async function updateSupportTicketAdmin(
  _adminUid: string,
  ticketId: string,
  updates: {
    status: SupportTicketStatus;
    assignToSelf?: boolean;
  }
): Promise<void> {
  const { error } = await supabase.rpc('update_support_ticket_admin', {
    p_ticket_id: ticketId,
    p_status: updates.status,
    p_assign_to_self: updates.assignToSelf ?? false,
  });
  if (error) {
    handleSupabaseError(
      error,
      'update_support_ticket_admin',
      `support_tickets/${ticketId}`
    );
  }
}
