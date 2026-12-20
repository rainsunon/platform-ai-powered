import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { Principal } from './principal';

/** Global guard: enforces @Roles(...) metadata against the principal. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const principal: Principal | undefined =
      context.switchToHttp().getRequest().principal;
    if (!principal) throw new UnauthorizedException();
    if (!required.some((role) => principal.roles.includes(role))) {
      throw new ForbiddenException('Insufficient privileges for this operation');
    }
    return true;
  }
}
