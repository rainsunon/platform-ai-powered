import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginRequestDto, RegisterRequestDto } from './auth.dto';
import { CurrentUser } from '../../common/current-user.decorator';
import { Principal } from '../../common/principal';

@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('token')
  @HttpCode(200)
  issueToken(@Body() body: LoginRequestDto) {
    return this.authService.issueToken(body);
  }

  @Post('register')
  register(@Body() body: RegisterRequestDto) {
    return this.authService.register(body);
  }

  @Get('me')
  me(@CurrentUser() principal: Principal) {
    return {
      username: principal.username,
      roles: principal.roles,
      clientId: principal.clientId ?? null,
    };
  }
}
