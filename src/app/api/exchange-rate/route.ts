import { NextRequest, NextResponse } from 'next/server';
import { getExchangeRate } from '@/lib/yahoo-finance';
import { getUserFromRequest } from '@/lib/auth';

// GET /api/exchange-rate?date=2024-01-15 — Get USD/TRY exchange rate
export async function GET(request: NextRequest) {
  try {
    if (!await getUserFromRequest(request)) {
      return NextResponse.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get('date');

    let result;

    if (dateParam) {
      // Historical rate
      const date = new Date(`${dateParam}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)
        || Number.isNaN(date.getTime())
        || date.toISOString().slice(0, 10) !== dateParam) {
        return NextResponse.json(
          { error: 'date geçerli bir YYYY-MM-DD tarihi olmalıdır.' },
          { status: 422 },
        );
      }
      result = await getExchangeRate(date);
    } else {
      // Current rate
      result = await getExchangeRate();
    }

    if (!result
      || !result.source
      || !result.fetchedAt
      || !['FRESH', 'STALE'].includes(result.freshness)) {
      return NextResponse.json(
        { error: 'Failed to fetch exchange rate' },
        { status: 502 },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('[exchange-rate] GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch exchange rate' },
      { status: 500 },
    );
  }
}
