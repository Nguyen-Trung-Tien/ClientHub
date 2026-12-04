import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { REFRESH_TOKEN_COOKIE } from '../../common/guards/jwt-auth.guard';
import {
  type AuthTokens,
  AuthService,
  type UserProfile,
  type UserSummary,
} from './auth.service';
import { LoginDto, LogoutDto } from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email & password (sets HttpOnly cookies)' })
  async login(
    @Body() dto: LoginDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ user: UserSummary }> {
    const userAgentHeader = request.headers['user-agent'];
    const result = await this.authService.login(dto.email, dto.password, {
      userAgent:
        typeof userAgentHeader === 'string'
          ? userAgentHeader.slice(0, 512)
          : null,
      ipAddress: request.ip ?? null,
    });

    this.setAuthCookies(reply, result.tokens);
    return { user: result.user };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate Refresh Token and issue new Access Token' })
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ refreshed: true }> {
    const rawRefreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE];
    const userAgentHeader = request.headers['user-agent'];

    try {
      const tokens = await this.authService.refresh(rawRefreshToken, {
        userAgent:
          typeof userAgentHeader === 'string'
            ? userAgentHeader.slice(0, 512)
            : null,
        ipAddress: request.ip ?? null,
      });

      this.setAuthCookies(reply, tokens);
      return { refreshed: true };
    } catch (err) {
      this.clearAuthCookies(reply);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout and revoke refresh token' })
  async logout(
    @CurrentUser() user: AuthUser,
    @Body() dto: LogoutDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ loggedOut: true }> {
    const rawRefreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE];
    await this.authService.logout(
      user.id,
      rawRefreshToken,
      dto.allDevices ?? false,
    );

    this.clearAuthCookies(reply);
    return { loggedOut: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  async getMe(
    @CurrentUser() user: AuthUser,
  ): Promise<{ user: UserProfile }> {
    const profile = await this.authService.getMe(user.id);
    return { user: profile };
  }

  private setAuthCookies(reply: FastifyReply, tokens: AuthTokens): void {
    const opts = this.authService.getCookieOptions();

    void reply.setCookie(opts.accessCookieName, tokens.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: opts.secure,
      path: '/',
      maxAge: opts.accessMaxAgeSeconds,
    });

    void reply.setCookie(opts.refreshCookieName, tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: opts.secure,
      path: '/api/v1/auth',
      maxAge: opts.refreshMaxAgeSeconds,
    });
  }

  private clearAuthCookies(reply: FastifyReply): void {
    const opts = this.authService.getCookieOptions();

    void reply.clearCookie(opts.accessCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: opts.secure,
      path: '/',
    });

    void reply.clearCookie(opts.refreshCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: opts.secure,
      path: '/api/v1/auth',
    });
  }
}
