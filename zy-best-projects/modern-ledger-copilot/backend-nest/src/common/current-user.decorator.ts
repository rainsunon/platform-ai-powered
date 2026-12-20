import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Principal } from './principal';

/** Injects the JWT-authenticated principal into a handler parameter. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Principal =>
    ctx.switchToHttp().getRequest().principal,
);
