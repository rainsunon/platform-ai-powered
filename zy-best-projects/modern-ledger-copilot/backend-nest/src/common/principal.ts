/** Authenticated principal carried on the request by the JWT guard. */
export interface Principal {
  username: string;
  roles: string[];
  clientId?: string;
}

export const ROLE_ADMIN = 'ADMIN';
export const ROLE_MEMBER = 'MEMBER';
export const ROLE_CLIENT = 'CLIENT';

/** CLIENT principals see only their own records; ADMIN/MEMBER see all. */
export function isClientScoped(principal: Principal): boolean {
  return (
    principal.roles.includes(ROLE_CLIENT) && !principal.roles.includes(ROLE_ADMIN)
  );
}

/** The client scope for the current request; null means unrestricted. */
export function clientScope(principal: Principal): string | null {
  return isClientScoped(principal) ? principal.clientId ?? null : null;
}
