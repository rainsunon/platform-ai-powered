import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserEntity } from '../../entities';
import { LoginRequestDto, RegisterRequestDto } from './auth.dto';

const ALLOWED_ROLES = new Set(['ADMIN', 'MEMBER', 'CLIENT']);
const ACCESS_TTL_SECONDS = 86_400;

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: { username: string; displayName: string | null; roles: string[] };
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  private sign(payload: Record<string, unknown>, ttlSeconds: number): string {
    return this.jwtService.sign(payload, {
      secret: this.config.get<string>('jwt.secret'),
      expiresIn: ttlSeconds,
    });
  }

  private buildTokens(user: UserEntity): TokenResponse {
    const roles = user.roleList();
    const claims: Record<string, unknown> = {
      sub: user.username,
      roles,
    };
    if (user.clientId) claims['client_id'] = user.clientId;
    return {
      access_token: this.sign(claims, ACCESS_TTL_SECONDS),
      refresh_token: this.sign(
        claims,
        this.config.get<number>('jwt.refreshTtlSeconds', 604_800),
      ),
      token_type: 'Bearer',
      expires_in_seconds: ACCESS_TTL_SECONDS,
      user: {
        username: user.username,
        displayName: user.displayName,
        roles,
      },
    };
  }

  async issueToken(body: LoginRequestDto): Promise<TokenResponse> {
    const user = await this.users.findOneBy({ username: body.username });
    if (!user || !bcrypt.compareSync(body.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.buildTokens(user);
  }

  async register(body: RegisterRequestDto): Promise<TokenResponse> {
    const existing = await this.users.findOneBy({ username: body.username });
    if (existing) {
      throw new BadRequestException(
        `Username already registered: ${body.username}`,
      );
    }

    const requested = (body.roles ?? ['CLIENT']).map((r) => r.toUpperCase());
    const invalid = requested.filter((r) => !ALLOWED_ROLES.has(r));
    if (invalid.length > 0) {
      throw new BadRequestException(`Unsupported role(s): ${invalid.join(', ')}`);
    }

    const user = await this.users.save(
      Object.assign(new UserEntity(), {
        id: randomUUID(),
        username: body.username,
        passwordHash: bcrypt.hashSync(body.password, 12),
        displayName: body.displayName ?? null,
        roles: requested.join(','),
        clientId: null,
        createdAt: new Date(),
      }),
    );
    return this.buildTokens(user);
  }
}
