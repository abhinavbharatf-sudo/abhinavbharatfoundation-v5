/**
 * MAHA-AGRI / ABF V5 — EDBP Client API Layer
 *
 * Security Invariants:
 *   1. Requires an authenticated Supabase Auth session (auth.uid() != NULL).
 *      NEVER falls back to localStorage-based mobile identity spoofing.
 *   2. Slot booking delegates EXCLUSIVELY to the atomic PostgreSQL RPC
 *      `public.edbp_book_meeting_slot` (zero non-atomic upsert fallback).
 *   3. Payment status verification is strictly server-side (Razorpay webhook
 *      Edge Function -> service_role RPC). Client code NEVER marks payments paid.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  EdbpApplicationRecord,
  EdbpBookSlotResult,
  EdbpMeetingSlot,
  EdbpPaymentRecord,
} from './types';

async function requireSessionUserId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user?.id) {
    throw new Error('Authentication required: Active Supabase Auth session missing.');
  }
  return data.user.id;
}

export async function getMyEdbpApplications(
  client: SupabaseClient,
): Promise<EdbpApplicationRecord[]> {
  await requireSessionUserId(client);
  const { data, error } = await client
    .from('edbp_applications')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as EdbpApplicationRecord[];
}

export async function getOpenEdbpMeetingSlots(
  client: SupabaseClient,
  districtId?: string,
): Promise<EdbpMeetingSlot[]> {
  await requireSessionUserId(client);
  let query = client
    .from('edbp_meeting_slots')
    .select('*')
    .eq('status', 'open')
    .order('slot_date', { ascending: true })
    .order('slot_time', { ascending: true });

  if (districtId) {
    query = query.eq('district_id', districtId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as EdbpMeetingSlot[];
}

export async function bookEdbpMeetingSlotAtomic(
  client: SupabaseClient,
  params: { applicationId: string; slotId: string; notes?: string },
): Promise<EdbpBookSlotResult> {
  await requireSessionUserId(client);
  const { data, error } = await client.rpc('edbp_book_meeting_slot', {
    p_application_id: params.applicationId,
    p_slot_id: params.slotId,
    p_notes: params.notes ?? null,
  });

  if (error) {
    return { success: false, code: 'FORBIDDEN', error: error.message };
  }
  return data as EdbpBookSlotResult;
}

export async function getMyEdbpPayments(
  client: SupabaseClient,
  applicationId?: string,
): Promise<EdbpPaymentRecord[]> {
  await requireSessionUserId(client);
  let query = client
    .from('edbp_payments')
    .select('*')
    .order('created_at', { ascending: false });

  if (applicationId) {
    query = query.eq('application_id', applicationId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as EdbpPaymentRecord[];
}

export async function recordEdbpInformationAcceptance(
  client: SupabaseClient,
  params: { mobileNumber?: string; informationVersion: string },
): Promise<void> {
  const { error } = await client.from('edbp_information_acceptances').insert({
    mobile_number: params.mobileNumber ?? null,
    information_version: params.informationVersion,
    accepted_terms: true,
  });
  if (error) throw new Error(error.message);
}
