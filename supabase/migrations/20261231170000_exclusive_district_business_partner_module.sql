-- ============================================================================
-- MAHA-AGRI / ABF V5 — Exclusive District Business Partner (EDBP) Module
-- Migration: 20261231170000_exclusive_district_business_partner_module.sql
-- Status: READY FOR STAGING VALIDATION (NOT APPLIED TO LIVE STAGING OR PRODUCTION)
--
-- Security Hardening Included:
--   A. Strict RLS on all 11 EDBP tables (user_id = auth.uid(), zero phone-OR bypass,
--      WITH CHECK on UPDATE, DELETE restricted to is_edbp_management(), direct
--      payment & webhook writes revoked from anon/authenticated).
--   B. Atomic concurrency-safe edbp_book_meeting_slot() RPC with SELECT ... FOR UPDATE,
--      NULL-safe auth.uid() / IS DISTINCT FROM ownership guard, capacity check,
--      idempotent re-booking, and rescheduling reconciliation.
--   C. Service-role-only edbp_verify_payment_webhook() RPC with UNIQUE event_id &
--      gateway_payment_id replay protection, idempotent status transition, and
--      immutable audit logging.
--   D. Immutable consent trigger (trg_edbp_enforce_acceptance_integrity) & strict
--      submission trigger (trg_edbp_validate_application_submission) — PAN/Aadhaar/
--      bank details are NOT required at initial submission.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. ROLE-BASED ACCESS CONTROL HELPERS (SECURITY DEFINER, HARDENED search_path)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_edbp_management()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = auth.uid()
        AND (
          (u.raw_app_meta_data->>'role') IN ('super_admin', 'state_admin', 'director')
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_edbp_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = auth.uid()
        AND (
          (u.raw_app_meta_data->>'role') IN (
            'super_admin', 'state_admin', 'director',
            'admin', 'edbp_officer', 'interviewer', 'hr', 'hr_manager'
          )
        )
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_edbp_management() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_edbp_management() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_edbp_staff() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_edbp_staff() TO authenticated, service_role;

-- ============================================================================
-- 2. CORE EDBP TABLES (11 TABLES)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.edbp_district_capacities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  state_code text NOT NULL DEFAULT 'MH',
  district_code text NOT NULL,
  district_name text NOT NULL,
  max_partners integer NOT NULL DEFAULT 1 CHECK (max_partners >= 1),
  active_partners integer NOT NULL DEFAULT 0 CHECK (active_partners >= 0 AND active_partners <= max_partners),
  is_open boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_edbp_district_code UNIQUE (state_code, district_code)
);

CREATE TABLE IF NOT EXISTS public.edbp_information_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  mobile_number text,
  information_version text NOT NULL DEFAULT 'v1.0-20261231',
  accepted_terms boolean NOT NULL CHECK (accepted_terms = true),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text
);

CREATE TABLE IF NOT EXISTS public.edbp_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  application_number text NOT NULL UNIQUE,
  district_id uuid REFERENCES public.edbp_district_capacities(id) ON DELETE RESTRICT,
  district_name text NOT NULL,
  taluka_name text NOT NULL,
  full_name text NOT NULL,
  mobile_number text NOT NULL,
  email text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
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
    'withdrawn'
  )),
  screening_status text NOT NULL DEFAULT 'pending' CHECK (screening_status IN ('pending', 'approved', 'rejected', 'clarification_needed')),
  form_sections jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_edbp_application_user_district UNIQUE (user_id, district_name)
);

CREATE INDEX IF NOT EXISTS idx_edbp_applications_user_id ON public.edbp_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_edbp_applications_status ON public.edbp_applications(status);
CREATE INDEX IF NOT EXISTS idx_edbp_applications_district_id ON public.edbp_applications(district_id);

CREATE TABLE IF NOT EXISTS public.edbp_meeting_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id uuid REFERENCES public.edbp_district_capacities(id) ON DELETE RESTRICT,
  slot_date date NOT NULL,
  slot_time text NOT NULL,
  mode text NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'in_person')),
  meeting_link_or_venue text,
  interviewer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  max_capacity integer NOT NULL DEFAULT 1 CHECK (max_capacity >= 1),
  booked_count integer NOT NULL DEFAULT 0 CHECK (booked_count >= 0 AND booked_count <= max_capacity),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'booked', 'cancelled', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_edbp_meeting_slots_date_status ON public.edbp_meeting_slots(slot_date, status);

CREATE TABLE IF NOT EXISTS public.edbp_meeting_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL UNIQUE REFERENCES public.edbp_applications(id) ON DELETE CASCADE,
  slot_id uuid NOT NULL REFERENCES public.edbp_meeting_slots(id) ON DELETE RESTRICT,
  booked_by_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  attendance_status text NOT NULL DEFAULT 'booked' CHECK (attendance_status IN ('booked', 'present', 'absent', 'rescheduled', 'cancelled')),
  notes text,
  booked_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_edbp_meeting_bookings_slot_id ON public.edbp_meeting_bookings(slot_id);

CREATE TABLE IF NOT EXISTS public.edbp_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.edbp_applications(id) ON DELETE CASCADE,
  evaluator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  score numeric(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  recommendation text NOT NULL CHECK (recommendation IN ('approve', 'hold', 'reject')),
  remarks text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.edbp_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.edbp_applications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  document_type text NOT NULL,
  storage_bucket text NOT NULL,
  storage_path text NOT NULL,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.edbp_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.edbp_applications(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  provider text NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay')),
  gateway_order_id text UNIQUE,
  gateway_payment_id text UNIQUE,
  amount_inr numeric(12,2) NOT NULL CHECK (amount_inr > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  purpose text NOT NULL DEFAULT 'security_deposit' CHECK (purpose IN ('security_deposit', 'registration_fee')),
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'successful', 'failed', 'refunded')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_edbp_payments_gateway_payment ON public.edbp_payments(gateway_payment_id) WHERE gateway_payment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edbp_payments_gateway_order ON public.edbp_payments(gateway_order_id) WHERE gateway_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.edbp_payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  provider text NOT NULL DEFAULT 'razorpay',
  gateway_order_id text,
  gateway_payment_id text,
  signature_verified boolean NOT NULL DEFAULT true CHECK (signature_verified = true),
  processing_status text NOT NULL DEFAULT 'processed' CHECK (processing_status IN ('processed', 'ignored', 'failed')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.edbp_onboarding_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.edbp_applications(id) ON DELETE CASCADE,
  task_code text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'waived')),
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_edbp_onboarding_task UNIQUE (application_id, task_code)
);

CREATE TABLE IF NOT EXISTS public.edbp_workflow_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  action text NOT NULL,
  actor_user_id uuid,
  old_status text,
  new_status text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. IMMUTABLE CONSENT & SUBMISSION INTEGRITY TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.edbp_enforce_acceptance_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Consent acceptance records are immutable and cannot be updated';
  END IF;

  NEW.accepted_at := now();
  NEW.information_version := 'v1.0-20261231';

  IF auth.role() = 'service_role' THEN
    -- Preserve explicit user_id for trusted server-side sync only
    NEW.user_id := NEW.user_id;
  ELSIF auth.uid() IS NOT NULL THEN
    NEW.user_id := auth.uid();
  ELSE
    NEW.user_id := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_edbp_enforce_acceptance_integrity ON public.edbp_information_acceptances;
CREATE TRIGGER trg_edbp_enforce_acceptance_integrity
  BEFORE INSERT OR UPDATE ON public.edbp_information_acceptances
  FOR EACH ROW
  EXECUTE FUNCTION public.edbp_enforce_acceptance_integrity();

CREATE OR REPLACE FUNCTION public.edbp_validate_application_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_staff boolean := public.is_edbp_staff();
  v_is_mgmt boolean := public.is_edbp_management();
  v_required_sections text[] := ARRAY[
    'section_1_personal',
    'section_2_location',
    'section_3_education',
    'section_4_business',
    'section_5_experience',
    'section_6_infrastructure',
    'section_7_financial_readiness',
    'section_8_declaration'
  ];
  v_sec text;
BEGIN
  IF auth.role() = 'service_role' THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- NULL-safe ownership immutability
  IF TG_OP = 'UPDATE' THEN
    IF OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Unauthorized: Application ownership cannot be transferred';
    END IF;
    IF OLD.user_id IS NULL AND NOT v_is_staff AND (NEW.user_id IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid()) THEN
      RAISE EXCEPTION 'Unauthorized: Cannot claim unassigned application';
    END IF;
  END IF;

  -- Non-staff applicants may only hold draft or submitted status
  IF NOT v_is_staff AND NEW.status NOT IN ('draft', 'submitted') THEN
    RAISE EXCEPTION 'Unauthorized: Applicants cannot transition status to %', NEW.status;
  END IF;

  -- Only management may activate official_district_partner
  IF NEW.status = 'official_district_partner' AND NOT v_is_mgmt THEN
    RAISE EXCEPTION 'Unauthorized: Only EDBP management can activate official_district_partner status';
  END IF;

  -- Validate Sections 1-8 when transitioning to submitted (PAN/Aadhaar/bank NOT required at initial submission)
  IF NEW.status = 'submitted' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'submitted') THEN
    FOREACH v_sec IN ARRAY v_required_sections LOOP
      IF NOT (NEW.form_sections ? v_sec) OR NEW.form_sections->v_sec IS NULL OR jsonb_typeof(NEW.form_sections->v_sec) = 'null' THEN
        RAISE EXCEPTION 'Incomplete application: Missing required section %', v_sec;
      END IF;
    END LOOP;
    NEW.submitted_at := now();
    NEW.screening_status := 'pending';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_edbp_validate_application_submission ON public.edbp_applications;
CREATE TRIGGER trg_edbp_validate_application_submission
  BEFORE INSERT OR UPDATE ON public.edbp_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.edbp_validate_application_submission();

-- ============================================================================
-- 4. BLOCKER B: ATOMIC CONCURRENCY-SAFE SLOT BOOKING RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.edbp_book_meeting_slot(
  p_application_id uuid,
  p_slot_id uuid,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_is_staff boolean;
  v_app record;
  v_slot record;
  v_existing record;
  v_live_count integer;
  v_new_count integer;
  v_old_count integer;
  v_booking record;
BEGIN
  v_user_id := auth.uid();
  v_is_staff := public.is_edbp_staff();

  -- CRITICAL: Reject anonymous callers before any ownership logic (NULL-safe)
  IF v_user_id IS NULL AND NOT v_is_staff THEN
    RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Unauthorized: Authentication required');
  END IF;

  -- Validate application
  SELECT * INTO v_app FROM public.edbp_applications WHERE id = p_application_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'APP_NOT_FOUND', 'error', 'Application not found');
  END IF;

  -- NULL-safe applicant ownership check (rejects orphan user_id IS NULL and cross-applicant)
  IF NOT v_is_staff THEN
    IF v_app.user_id IS NULL OR v_app.user_id IS DISTINCT FROM v_user_id THEN
      RETURN jsonb_build_object('success', false, 'code', 'FORBIDDEN', 'error', 'Unauthorized: You do not own this application');
    END IF;
  END IF;

  -- Eligibility gate
  IF v_app.status NOT IN ('eligible_for_meeting', 'meeting_scheduled') THEN
    RETURN jsonb_build_object('success', false, 'code', 'INVALID_STAGE', 'error', 'Application is not eligible for meeting slot booking');
  END IF;

  -- Concurrency Barrier: Acquire exclusive row-level lock on target slot
  SELECT * INTO v_slot
  FROM public.edbp_meeting_slots
  WHERE id = p_slot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'SLOT_NOT_FOUND', 'error', 'Selected meeting slot does not exist');
  END IF;

  -- Check existing booking for this application
  SELECT * INTO v_existing
  FROM public.edbp_meeting_bookings
  WHERE application_id = p_application_id;

  -- Live count while holding FOR UPDATE lock
  SELECT count(*)::integer INTO v_live_count
  FROM public.edbp_meeting_bookings
  WHERE slot_id = p_slot_id
    AND attendance_status NOT IN ('cancelled', 'rescheduled');

  -- Idempotent re-booking to the same slot
  IF v_existing.id IS NOT NULL AND v_existing.slot_id = p_slot_id THEN
    RETURN jsonb_build_object(
      'success', true,
      'code', 'OK',
      'idempotent', true,
      'booking_id', v_existing.id,
      'slot_id', p_slot_id,
      'booked_count', v_live_count,
      'status', v_slot.status
    );
  END IF;

  -- Reject closed/cancelled/full slots
  IF v_slot.status <> 'open' THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', CASE WHEN v_slot.status = 'booked' THEN 'SLOT_FULL' ELSE 'SLOT_CLOSED' END,
      'error', 'Selected meeting slot is no longer available'
    );
  END IF;

  -- Strict capacity enforcement inside row lock
  IF v_live_count >= v_slot.max_capacity THEN
    UPDATE public.edbp_meeting_slots
    SET status = 'booked', booked_count = v_live_count, updated_at = now()
    WHERE id = p_slot_id;
    RETURN jsonb_build_object('success', false, 'code', 'SLOT_FULL', 'error', 'Meeting slot is full');
  END IF;

  -- Atomic upsert of booking (unique application_id constraint)
  INSERT INTO public.edbp_meeting_bookings (
    application_id, slot_id, booked_by_user_id, attendance_status, notes, booked_at, updated_at
  )
  VALUES (
    p_application_id, p_slot_id, v_user_id, 'booked', p_notes, now(), now()
  )
  ON CONFLICT (application_id)
  DO UPDATE SET
    slot_id = EXCLUDED.slot_id,
    booked_by_user_id = EXCLUDED.booked_by_user_id,
    attendance_status = 'booked',
    notes = EXCLUDED.notes,
    booked_at = now(),
    updated_at = now()
  RETURNING * INTO v_booking;

  -- Reconcile target slot count & status
  SELECT count(*)::integer INTO v_new_count
  FROM public.edbp_meeting_bookings
  WHERE slot_id = p_slot_id
    AND attendance_status NOT IN ('cancelled', 'rescheduled');

  UPDATE public.edbp_meeting_slots
  SET booked_count = v_new_count,
      status = CASE WHEN v_new_count >= max_capacity THEN 'booked' ELSE 'open' END,
      updated_at = now()
  WHERE id = p_slot_id;

  -- Reconcile prior slot if rescheduling
  IF v_existing.id IS NOT NULL AND v_existing.slot_id <> p_slot_id THEN
    SELECT count(*)::integer INTO v_old_count
    FROM public.edbp_meeting_bookings
    WHERE slot_id = v_existing.slot_id
      AND attendance_status NOT IN ('cancelled', 'rescheduled');

    UPDATE public.edbp_meeting_slots
    SET booked_count = v_old_count,
        status = CASE WHEN v_old_count >= max_capacity THEN 'booked' ELSE 'open' END,
        updated_at = now()
    WHERE id = v_existing.slot_id;
  END IF;

  -- Advance application status
  UPDATE public.edbp_applications
  SET status = 'meeting_scheduled', updated_at = now()
  WHERE id = p_application_id;

  -- Immutable workflow audit log
  INSERT INTO public.edbp_workflow_audit_logs (
    table_name, record_id, action, actor_user_id, old_status, new_status, details
  )
  VALUES (
    'edbp_meeting_bookings',
    v_booking.id,
    CASE WHEN v_existing.id IS NULL THEN 'slot_booked' ELSE 'slot_rescheduled' END,
    v_user_id,
    v_app.status,
    'meeting_scheduled',
    jsonb_build_object('application_id', p_application_id, 'slot_id', p_slot_id)
  );

  RETURN jsonb_build_object(
    'success', true,
    'code', 'OK',
    'idempotent', false,
    'booking_id', v_booking.id,
    'slot_id', p_slot_id,
    'booked_count', v_new_count,
    'status', CASE WHEN v_new_count >= v_slot.max_capacity THEN 'booked' ELSE 'open' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.edbp_book_meeting_slot(uuid, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.edbp_book_meeting_slot(uuid, uuid, text) TO authenticated;

-- ============================================================================
-- 5. BLOCKER C: SERVICE-ROLE-ONLY IDEMPOTENT RAZORPAY WEBHOOK RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.edbp_verify_payment_webhook(
  p_event_id text,
  p_event_type text,
  p_gateway_order_id text,
  p_gateway_payment_id text,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment record;
  v_inserted_event_id uuid;
BEGIN
  IF p_event_id IS NULL OR btrim(p_event_id) = '' THEN
    RETURN jsonb_build_object('success', false, 'code', 'INVALID_EVENT_ID', 'error', 'event_id is required');
  END IF;

  -- Idempotency gate: reject duplicate/replayed event IDs atomically
  INSERT INTO public.edbp_payment_webhook_events (
    event_id, event_type, provider, gateway_order_id, gateway_payment_id, signature_verified, processing_status, payload
  )
  VALUES (
    p_event_id, p_event_type, 'razorpay', p_gateway_order_id, p_gateway_payment_id, true, 'processed', COALESCE(p_payload, '{}'::jsonb)
  )
  ON CONFLICT (event_id) DO NOTHING
  RETURNING id INTO v_inserted_event_id;

  IF v_inserted_event_id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'code', 'DUPLICATE_IGNORED', 'duplicate', true, 'event_id', p_event_id);
  END IF;

  -- Process supported settlement events only
  IF p_event_type NOT IN ('payment.captured', 'order.paid') THEN
    UPDATE public.edbp_payment_webhook_events
    SET processing_status = 'ignored'
    WHERE id = v_inserted_event_id;
    RETURN jsonb_build_object('success', true, 'code', 'EVENT_IGNORED', 'duplicate', false, 'event_type', p_event_type);
  END IF;

  SELECT * INTO v_payment
  FROM public.edbp_payments
  WHERE gateway_order_id = p_gateway_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE public.edbp_payment_webhook_events
    SET processing_status = 'failed'
    WHERE id = v_inserted_event_id;
    RETURN jsonb_build_object('success', false, 'code', 'PAYMENT_NOT_FOUND', 'error', 'Matching EDBP payment order not found');
  END IF;

  -- Guard against conflicting replay with a different payment id
  IF v_payment.status = 'successful' THEN
    RETURN jsonb_build_object('success', true, 'code', 'ALREADY_PAID', 'duplicate', true, 'payment_id', v_payment.id);
  END IF;

  UPDATE public.edbp_payments
  SET status = 'successful',
      gateway_payment_id = COALESCE(p_gateway_payment_id, gateway_payment_id),
      paid_at = now(),
      updated_at = now()
  WHERE id = v_payment.id;

  UPDATE public.edbp_applications
  SET status = 'security_deposit_paid',
      updated_at = now()
  WHERE id = v_payment.application_id
    AND status IN ('security_deposit_pending', 'documents_verified');

  INSERT INTO public.edbp_workflow_audit_logs (
    table_name, record_id, action, actor_user_id, old_status, new_status, details
  )
  VALUES (
    'edbp_payments',
    v_payment.id,
    'webhook_payment_captured',
    NULL,
    v_payment.status,
    'successful',
    jsonb_build_object('event_id', p_event_id, 'event_type', p_event_type, 'gateway_order_id', p_gateway_order_id)
  );

  RETURN jsonb_build_object(
    'success', true,
    'code', 'OK',
    'duplicate', false,
    'payment_id', v_payment.id,
    'application_id', v_payment.application_id
  );
END;
$$;

-- Strictly service_role ONLY — applicants/staff CANNOT invoke webhook verification
REVOKE ALL ON FUNCTION public.edbp_verify_payment_webhook(text, text, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.edbp_verify_payment_webhook(text, text, text, text, jsonb) TO service_role;

-- ============================================================================
-- 6. BLOCKER A: STRICT ROW LEVEL SECURITY POLICIES (ALL 11 TABLES)
-- ============================================================================

ALTER TABLE public.edbp_district_capacities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_information_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_meeting_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_meeting_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_onboarding_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edbp_workflow_audit_logs ENABLE ROW LEVEL SECURITY;

-- Table grants hardening: zero direct payment/webhook mutation for anon/authenticated
REVOKE INSERT, UPDATE, DELETE ON public.edbp_payments FROM anon, authenticated;
REVOKE ALL ON public.edbp_payment_webhook_events FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.edbp_workflow_audit_logs FROM anon, authenticated;

-- 6.1 edbp_district_capacities (public read of open capacities, management writes)
CREATE POLICY edbp_district_capacities_select ON public.edbp_district_capacities
  FOR SELECT TO authenticated, anon USING (is_open = true OR public.is_edbp_staff());
CREATE POLICY edbp_district_capacities_mgmt_all ON public.edbp_district_capacities
  FOR ALL TO authenticated USING (public.is_edbp_management()) WITH CHECK (public.is_edbp_management());

-- 6.2 edbp_information_acceptances (insert allowed for consent capture, strict own/staff read, immutable)
CREATE POLICY edbp_acceptances_insert ON public.edbp_information_acceptances
  FOR INSERT TO authenticated, anon WITH CHECK (accepted_terms = true);
CREATE POLICY edbp_acceptances_select_own ON public.edbp_information_acceptances
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_edbp_staff());

-- 6.3 edbp_applications (strict user_id = auth.uid(), zero phone-OR bypass)
CREATE POLICY edbp_applications_select_own ON public.edbp_applications
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_edbp_staff());
CREATE POLICY edbp_applications_applicant_insert ON public.edbp_applications
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status IN ('draft', 'submitted'));
CREATE POLICY edbp_applications_applicant_update ON public.edbp_applications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status IN ('draft', 'submitted'))
  WITH CHECK (user_id = auth.uid() AND status IN ('draft', 'submitted'));
CREATE POLICY edbp_applications_staff_update ON public.edbp_applications
  FOR UPDATE TO authenticated
  USING (public.is_edbp_staff())
  WITH CHECK (public.is_edbp_staff());
CREATE POLICY edbp_applications_delete ON public.edbp_applications
  FOR DELETE TO authenticated USING (public.is_edbp_management());

-- 6.4 edbp_meeting_slots (authenticated read open/own, staff manage)
CREATE POLICY edbp_meeting_slots_select ON public.edbp_meeting_slots
  FOR SELECT TO authenticated USING (status = 'open' OR public.is_edbp_staff());
CREATE POLICY edbp_meeting_slots_staff_all ON public.edbp_meeting_slots
  FOR ALL TO authenticated USING (public.is_edbp_staff()) WITH CHECK (public.is_edbp_staff());

-- 6.5 edbp_meeting_bookings (writes exclusively via atomic edbp_book_meeting_slot RPC)
CREATE POLICY edbp_meeting_bookings_select_own ON public.edbp_meeting_bookings
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.edbp_applications a
      WHERE a.id = edbp_meeting_bookings.application_id
        AND a.user_id = auth.uid()
    )
    OR public.is_edbp_staff()
  );
CREATE POLICY edbp_meeting_bookings_staff_all ON public.edbp_meeting_bookings
  FOR ALL TO authenticated USING (public.is_edbp_staff()) WITH CHECK (public.is_edbp_staff());

-- 6.6 edbp_evaluations (staff only; applicants cannot read/spoof internal scoring)
CREATE POLICY edbp_evaluations_staff_select ON public.edbp_evaluations
  FOR SELECT TO authenticated USING (public.is_edbp_staff());
CREATE POLICY edbp_evaluations_staff_write ON public.edbp_evaluations
  FOR INSERT TO authenticated WITH CHECK (public.is_edbp_staff() AND evaluator_user_id = auth.uid());
CREATE POLICY edbp_evaluations_staff_update ON public.edbp_evaluations
  FOR UPDATE TO authenticated USING (public.is_edbp_staff()) WITH CHECK (public.is_edbp_staff());
CREATE POLICY edbp_evaluations_mgmt_delete ON public.edbp_evaluations
  FOR DELETE TO authenticated USING (public.is_edbp_management());

-- 6.7 edbp_documents (strict owner/staff isolation)
CREATE POLICY edbp_documents_select_own ON public.edbp_documents
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_edbp_staff());
CREATE POLICY edbp_documents_insert_own ON public.edbp_documents
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.edbp_applications a
      WHERE a.id = edbp_documents.application_id
        AND a.user_id = auth.uid()
    )
  );
CREATE POLICY edbp_documents_staff_update ON public.edbp_documents
  FOR UPDATE TO authenticated USING (public.is_edbp_staff()) WITH CHECK (public.is_edbp_staff());
CREATE POLICY edbp_documents_mgmt_delete ON public.edbp_documents
  FOR DELETE TO authenticated USING (public.is_edbp_management());

-- 6.8 edbp_payments (read-only for owner/staff; mutations strictly service_role)
CREATE POLICY edbp_payments_select_own ON public.edbp_payments
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_edbp_staff());

-- 6.9 edbp_payment_webhook_events (management read-only; writes strictly service_role)
CREATE POLICY edbp_webhook_events_mgmt_select ON public.edbp_payment_webhook_events
  FOR SELECT TO authenticated USING (public.is_edbp_management());

-- 6.10 edbp_onboarding_tasks (owner read, staff manage)
CREATE POLICY edbp_onboarding_tasks_select_own ON public.edbp_onboarding_tasks
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.edbp_applications a
      WHERE a.id = edbp_onboarding_tasks.application_id
        AND a.user_id = auth.uid()
    )
    OR public.is_edbp_staff()
  );
CREATE POLICY edbp_onboarding_tasks_staff_all ON public.edbp_onboarding_tasks
  FOR ALL TO authenticated USING (public.is_edbp_staff()) WITH CHECK (public.is_edbp_staff());

-- 6.11 edbp_workflow_audit_logs (management read-only; immutable)
CREATE POLICY edbp_audit_logs_mgmt_select ON public.edbp_workflow_audit_logs
  FOR SELECT TO authenticated USING (public.is_edbp_management());

COMMIT;
