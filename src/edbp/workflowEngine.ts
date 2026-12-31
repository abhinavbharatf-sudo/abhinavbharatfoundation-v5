/**
 * MAHA-AGRI / ABF V5 — Canonical EDBP 16-Step Lifecycle Workflow Engine
 * Enforces exact state transitions, role authorization, and prerequisite gates.
 */

import {
  EDBP_REQUIRED_SUBMISSION_SECTIONS,
  type EdbpActorRole,
  type EdbpStage,
} from './types';

export interface TransitionRule {
  from: EdbpStage;
  to: EdbpStage;
  allowedRoles: ReadonlyArray<EdbpActorRole>;
}

const TRANSITIONS: ReadonlyArray<TransitionRule> = [
  { from: 'draft', to: 'information_accepted', allowedRoles: ['applicant', 'staff', 'management'] },
  { from: 'information_accepted', to: 'submitted', allowedRoles: ['applicant', 'staff', 'management'] },
  { from: 'draft', to: 'submitted', allowedRoles: ['applicant', 'staff', 'management'] },
  { from: 'submitted', to: 'under_screening', allowedRoles: ['staff', 'management'] },
  { from: 'under_screening', to: 'eligible_for_meeting', allowedRoles: ['staff', 'management'] },
  { from: 'under_screening', to: 'rejected', allowedRoles: ['staff', 'management'] },
  { from: 'eligible_for_meeting', to: 'meeting_scheduled', allowedRoles: ['applicant', 'staff', 'management'] },
  { from: 'meeting_scheduled', to: 'meeting_scheduled', allowedRoles: ['applicant', 'staff', 'management'] },
  { from: 'meeting_scheduled', to: 'meeting_completed', allowedRoles: ['staff', 'management'] },
  { from: 'meeting_completed', to: 'under_evaluation', allowedRoles: ['staff', 'management'] },
  { from: 'under_evaluation', to: 'provisionally_selected', allowedRoles: ['management'] },
  { from: 'under_evaluation', to: 'rejected', allowedRoles: ['staff', 'management'] },
  { from: 'provisionally_selected', to: 'documents_pending', allowedRoles: ['staff', 'management'] },
  { from: 'documents_pending', to: 'documents_verified', allowedRoles: ['staff', 'management'] },
  { from: 'documents_verified', to: 'security_deposit_pending', allowedRoles: ['staff', 'management'] },
  { from: 'security_deposit_pending', to: 'security_deposit_paid', allowedRoles: ['service_role'] },
  { from: 'documents_verified', to: 'security_deposit_paid', allowedRoles: ['service_role'] },
  { from: 'security_deposit_paid', to: 'onboarding_in_progress', allowedRoles: ['staff', 'management'] },
  { from: 'onboarding_in_progress', to: 'official_district_partner', allowedRoles: ['management'] },
  // Applicant withdrawal from non-terminal stages
  { from: 'draft', to: 'withdrawn', allowedRoles: ['applicant', 'management'] },
  { from: 'submitted', to: 'withdrawn', allowedRoles: ['applicant', 'management'] },
  { from: 'under_screening', to: 'withdrawn', allowedRoles: ['applicant', 'management'] },
  { from: 'eligible_for_meeting', to: 'withdrawn', allowedRoles: ['applicant', 'management'] },
  { from: 'meeting_scheduled', to: 'withdrawn', allowedRoles: ['applicant', 'management'] },
];

export function validateSubmissionSections(
  formSections: Record<string, unknown>,
): { valid: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const key of EDBP_REQUIRED_SUBMISSION_SECTIONS) {
    const val = formSections[key];
    if (val === undefined || val === null) {
      missing.push(key);
    }
  }
  return { valid: missing.length === 0, missing };
}

export function canTransitionStage(params: {
  from: EdbpStage;
  to: EdbpStage;
  actorRole: EdbpActorRole;
  formSections?: Record<string, unknown>;
}): { allowed: boolean; reason?: string } {
  const rule = TRANSITIONS.find((t) => t.from === params.from && t.to === params.to);
  if (!rule) {
    return {
      allowed: false,
      reason: `Invalid transition from "${params.from}" to "${params.to}"`,
    };
  }

  if (!rule.allowedRoles.includes(params.actorRole)) {
    return {
      allowed: false,
      reason: `Role "${params.actorRole}" is not authorized to transition "${params.from}" -> "${params.to}"`,
    };
  }

  if (params.to === 'submitted' && params.formSections) {
    const check = validateSubmissionSections(params.formSections);
    if (!check.valid) {
      return {
        allowed: false,
        reason: `Incomplete application: missing ${check.missing.join(', ')}`,
      };
    }
  }

  return { allowed: true };
}
