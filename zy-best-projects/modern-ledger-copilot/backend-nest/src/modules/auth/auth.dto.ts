import { IsArray, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class LoginRequestDto {
  @IsString()
  username: string;

  @IsString()
  @MinLength(1)
  password: string;
}

const ALLOWED_ROLES = ['ADMIN', 'MEMBER', 'CLIENT'];

export class RegisterRequestDto {
  @IsString()
  username: string;

  @IsString()
  @MinLength(1)
  password: string;

  @IsOptional()
  @IsArray()
  @IsIn(ALLOWED_ROLES, { each: true })
  roles?: string[];

  @IsOptional()
  @IsString()
  displayName?: string;
}
