export const USER_ROLES = ['ADMIN', 'MEMBER', 'CLIENT'] as const

export type UserRole = (typeof USER_ROLES)[number]

export interface UserAddress {
  street: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  country: string | null
}

export interface User {
  id: string
  username: string
  displayName: string | null
  email: string | null
  mobileNumber: string | null
  address: UserAddress | null
  roles: UserRole[]
  clientId: string | null
  createdAt: string
}

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value)
}

export function parseRoles(raw: string): UserRole[] {
  return [
    ...new Set(
      raw
        .split(',')
        .map((role) => role.trim().toUpperCase())
        .filter(isUserRole),
    ),
  ]
}

export function getDisplayName(user: Pick<User, 'username' | 'displayName'>): string {
  return user.displayName?.trim() || user.username
}

export function formatAddress(address: UserAddress | null): string {
  if (!address) return ''
  return [address.street, address.city, address.state, address.postalCode, address.country]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ')
}
