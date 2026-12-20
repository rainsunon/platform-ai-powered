import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'required_roles';
/** Route guard metadata: any of the given roles grants access. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export const IS_PUBLIC_KEY = 'is_public';
/** Marks a route as skipping JWT authentication (e.g. /health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
