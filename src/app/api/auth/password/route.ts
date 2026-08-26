import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { db } from '@/lib/db';
import { getEnvironment } from '@/lib/env';
import { hashPassword, verifyPasswordRecord } from '@/services/auth/password';
import {
  clearPersistedLoginFailures,
  createLoginThrottleKeys,
  reservePersistedLoginAttempt,
} from '@/services/auth/login-throttle';
import { getCookieName, sessionCookieOptions, signToken } from '@/services/auth/session';

function trustedClientAddress(request: NextRequest): string {
  return request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'loopback-or-unknown';
}

// PATCH /api/auth/password — Change user password
export async function PATCH(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Oturum açmanız gerekiyor.' },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { currentPassword, newPassword } = body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Mevcut şifre ve yeni şifre gereklidir.' },
        { status: 400 },
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: 'Yeni şifre en az 6 karakter olmalıdır.' },
        { status: 400 },
      );
    }

    if (newPassword.length > 100) {
      return NextResponse.json(
        { error: 'Şifre en fazla 100 karakter olabilir.' },
        { status: 400 },
      );
    }

    const environment = getEnvironment();
    const throttleKeys = createLoginThrottleKeys({
      username: user.username,
      clientAddress: trustedClientAddress(request),
      secret: environment.jwtSecret,
    });
    const throttle = await reservePersistedLoginAttempt(throttleKeys, {
      maxFailures: environment.authRateLimitMaxFailures,
      windowSeconds: environment.authRateLimitWindowSeconds,
      blockSeconds: environment.authRateLimitBlockSeconds,
    });
    if (!throttle.allowed) {
      return NextResponse.json(
        { error: 'Çok fazla parola denemesi. Lütfen daha sonra tekrar deneyin.' },
        { status: 429, headers: { 'Retry-After': String(throttle.retryAfterSeconds) } },
      );
    }

    // Verify current password
    const dbUser = await db.user.findUnique({ where: { id: user.userId } });
    if (!dbUser) {
      return NextResponse.json(
        { error: 'Kullanıcı bulunamadı.' },
        { status: 404 },
      );
    }

    const verification = await verifyPasswordRecord(currentPassword, {
      passwordScheme: dbUser.passwordScheme,
      passwordHash: dbUser.passwordHash,
    });
    if (!verification.valid) {
      return NextResponse.json(
        { error: 'Mevcut şifre hatalı.' },
        { status: 401 },
      );
    }

    // Hash and save new password
    const hashedPassword = await hashPassword(newPassword);
    const updatedUser = await db.user.update({
      where: { id: user.userId },
      data: {
        passwordHash: hashedPassword,
        passwordScheme: 'ARGON2ID',
        sessionVersion: { increment: 1 },
      },
      select: { id: true, username: true, sessionVersion: true },
    });
    await clearPersistedLoginFailures(throttleKeys);

    const response = NextResponse.json({ message: 'Şifre başarıyla değiştirildi.' });
    const token = await signToken({
      userId: updatedUser.id,
      username: updatedUser.username,
      sessionVersion: updatedUser.sessionVersion,
    });
    response.cookies.set(getCookieName(), token, sessionCookieOptions());
    return response;
  } catch (error) {
    console.error('[auth/password] PATCH error:', error);
    return NextResponse.json(
      { error: 'Şifre değiştirilemedi.' },
      { status: 500 },
    );
  }
}
