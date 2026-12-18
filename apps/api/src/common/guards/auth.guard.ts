import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { StoreService } from '../../store/store.service';
import { config } from '../../config';
import type { UserRecord } from '../../store/records';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly store: StoreService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization as string | undefined;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Sign in to continue');
    const token = header.slice(7);
    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, config.jwtAccessSecret) as jwt.JwtPayload;
    } catch {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
    if (payload.type !== 'access' || !payload.sub) throw new UnauthorizedException('Invalid session');
    const user = await this.store.get<UserRecord>('users', String(payload.sub));
    if (!user) throw new UnauthorizedException('Account not found');
    if (user.banned) throw new ForbiddenException('This account has been suspended. Contact support.');
    request.user = {
      id: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      role: user.role,
    };
    return true;
  }
}
