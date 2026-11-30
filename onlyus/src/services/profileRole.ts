import type { UserRole } from '@/types/models';

/** Resolve the local couple profile without embedding a real partner identity in the client. */
export function resolveProfileRole(email?: string | null, metadata?: Record<string, unknown>): UserRole {
  const metadataRole = metadata?.onlyus_role;
  if (metadataRole === 'me' || metadataRole === 'partner') return metadataRole;

  const primaryEmail = import.meta.env.VITE_PRIMARY_USER_EMAIL?.trim().toLowerCase();
  if (!primaryEmail) return 'me';

  return email?.trim().toLowerCase() === primaryEmail ? 'me' : 'partner';
}
