export const MEMBERSHIP_TYPES = ['basic', 'premium', 'elite'] as const;
export type MembershipType = (typeof MEMBERSHIP_TYPES)[number];

/** The caller, as seen by the domain. Independent of any token format or identity provider. */
export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly membershipType: MembershipType;
  /** Epoch milliseconds. Caches must never outlive it. */
  readonly expiresAt: number;
}
