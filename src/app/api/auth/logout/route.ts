import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { db } from '@/lib/db';
import { expiredSessionCookieOptions, getCookieName } from '@/services/auth/session';
import { isSameOriginBrowserRequest } from '@/services/auth/request-security';

// POST /api/auth/logout — Logout user
export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginBrowserRequest(request)) {
      return NextResponse.json({ error: 'İstek kaynağı geçersiz.' }, { status: 403 });
    }
    const user = await getUserFromRequest(request);
    if (user) {
      await db.user.update({
        where: { id: user.userId },
        data: { sessionVersion: { increment: 1 } },
      });
    }
    const response = NextResponse.json({ success: true });

    response.cookies.set(getCookieName(), '', expiredSessionCookieOptions());

    return response;
  } catch (error) {
    console.error('[auth/logout] POST error:', error);
    return NextResponse.json(
      { error: 'Çıkış yapılamadı.' },
      { status: 500 },
    );
  }
}
