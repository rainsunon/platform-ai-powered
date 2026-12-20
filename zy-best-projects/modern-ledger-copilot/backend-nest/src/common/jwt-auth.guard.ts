import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from './roles.decorator';
import { Principal } from './principal';

/** Global guard: verifies the bearer token and attaches the principal. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers['authorization'];
    if (!header || !header.toLowerCase().startsWith('bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const token = header.slice(7).trim();

    let claims: Record<string, unknown>;
    try {
      claims = this.jwtService.verify(token);
    } catch (err) {
      if (err instanceof TokenExpiredError) {
        throw new UnauthorizedException('Token expired');
      }
      throw new UnauthorizedException('Invalid token');
    }

    const roles = Array.isArray(claims.roles)
      ? claims.roles.map((r) => String(r).toUpperCase())
      : [];
    const clientId =
      typeof claims['client_id'] === 'string' ? claims['client_id'] : undefined;
    request.principal = {
      username: String(claims['sub'] ?? ''),
      roles,
      clientId,
    } satisfies Principal;
    return true;
  }
}
