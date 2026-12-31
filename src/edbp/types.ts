/**
 * MAHA-AGRI / ABF V5 — Exclusive District Business Partner (EDBP) Canonical Types
 */

export const EDBP_LIFECYCLE_STAGES = [
  'draft',
  'information_accepted',
  'submitted',
  'under_screening',
  'eligible_for_meeting',
  'meeting_scheduled',
  'meeting_completed',
  'under_evaluation',
  'provisionally_selected',
  'documents_pending',
  'documents_verified',
  'security_deposit_pending',
  'security_deposit_paid',
  'onboarding_in_progress',
  'official_district_partner',
  'rejected',
  'withdrawn',
] as const;

export type EdbpStage = (typeof EDBP_LIFECYCLE_STAGES)[number];

export type EdbpActorRole = 'applicant' | 'staff' | 'management' | 'service_role';

export const EDBP_REQUIRED_SUBMISSION_SECTIONS = [
  'section_1_personal',
  'section_2_location',
  'section_3_education',
  'section_4_business',
  'section_5_experience',
  'section_6_infrastructure',
  'section_7_financial_readiness',
  'section_8_declaration',
] as const;

export type EdbpSectionKey = (typeof EDBP_REQUIRED_SUBMISSION_SECTIONS)[number];

export interface EdbpApplicationRecord {
  id: string;
  user_id: string;
  application_number: string;
  district_id: string | null;
  district_name: string;
  taluka_name: string;
  full_name: string;
  mobile_number: string;
  email: string | null;
  status: EdbpStage;
  screening_status: 'pending' | 'approved' | 'rejected' | 'clarification_needed';
  form_sections: Record<string, unknown>;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EdbpMeetingSlot {
  id: string;
  district_id: string | null;
  slot_date: string;
  slot_time: string;
  mode: 'online' | 'in_person';
  meeting_link_or_venue: string | null;
  max_capacity: number;
  booked_count: number;
  status: 'open' | 'booked' | 'cancelled' | 'completed';
}

export interface EdbpBookSlotResult {
  success: boolean;
  code:
    | 'OK'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'APP_NOT_FOUND'
    | 'INVALID_STAGE'
    | 'SLOT_NOT_FOUND'
    | 'SLOT_FULL'
    | 'SLOT_CLOSED';
  idempotent?: boolean;
  booking_id?: string;
  slot_id?: string;
  booked_count?: number;
  status?: string;
  error?: string;
}

export interface EdbpPaymentRecord {
  id: string;
  application_id: string;
  user_id: string;
  provider: 'razorpay';
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  amount_inr: number;
  currency: 'INR';
  purpose: 'security_deposit' | 'registration_fee';
  status: 'created' | 'pending' | 'successful' | 'failed' | 'refunded';
  paid_at: string | null;
}

export interface EdbpWebhookProcessResult {
  success: boolean;
  code:
    | 'OK'
    | 'DUPLICATE_IGNORED'
    | 'EVENT_IGNORED'
    | 'ALREADY_PAID'
    | 'INVALID_EVENT_ID'
    | 'PAYMENT_NOT_FOUND'
    | 'INVALID_SIGNATURE';
  duplicate?: boolean;
  event_id?: string;
  payment_id?: string;
  application_id?: string;
  error?: string;
}
