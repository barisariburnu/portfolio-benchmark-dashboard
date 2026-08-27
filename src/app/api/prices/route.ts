import { NextRequest, NextResponse } from 'next/server';
import { getHistoricalPrices, getCurrentPrice } from '@/lib/yahoo-finance';
import { getUserFromRequest } from '@/lib/auth';

// GET /api/prices?symbols=VOO,QQQ — Get current prices
// GET /api/prices?symbol=VOO&date=2025-01-15 — Get historical price for a symbol on a specific date
// Note: All results are cached for 24 hours on disk. DRIP form allows manual price entry.
export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const symbolsParam = searchParams.get('symbols');
    const singleSymbol = searchParams.get('symbol');
    const dateParam = searchParams.get('date');

    // Historical price lookup for a single symbol on a specific date
    if (singleSymbol && dateParam) {
      const targetDate = new Date(`${dateParam}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)
        || Number.isNaN(targetDate.getTime())
        || targetDate.toISOString().slice(0, 10) !== dateParam) {
        return NextResponse.json(
          { error: 'date geçerli bir YYYY-MM-DD tarihi olmalıdır.' },
          { status: 422 },
        );
      }

      try {
        const startDate = new Date(targetDate);
        startDate.setUTCDate(startDate.getUTCDate());
        const endDate = new Date(targetDate);
        endDate.setUTCDate(endDate.getUTCDate() + 10);

        const histPrices = await getHistoricalPrices(singleSymbol.toUpperCase(), startDate, endDate);

        if (histPrices.length > 0) {
          const closest = histPrices.slice().sort((left, right) => left.date.localeCompare(right.date))[0];

          return NextResponse.json({
            symbol: singleSymbol.toUpperCase(),
            price: closest.close,
            date: closest.date,
            source: closest.source,
            fetchedAt: closest.fetchedAt,
            freshness: closest.freshness,
          });
        }
      } catch {
        // The strict endpoint returns unavailable below; it never substitutes today's quote.
      }

      return NextResponse.json(
        { error: `${singleSymbol.toUpperCase()} için izin verilen tarih aralığında fiyat bulunamadı.` },
        { status: 404 },
      );
    }

    // Multiple current prices
    if (symbolsParam) {
      const symbols = symbolsParam
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      if (symbols.length === 0) {
        return NextResponse.json(
          { error: 'No valid symbols provided' },
          { status: 400 },
        );
      }

      const result: Record<string, number | null> = {};
      for (const symbol of symbols) {
        try {
          result[symbol] = await getCurrentPrice(symbol);
        } catch {
          result[symbol] = null;
        }
      }
      return NextResponse.json(result);
    }

    return NextResponse.json(
      { error: 'Missing "symbols" or "symbol" + "date" query parameters' },
      { status: 400 },
    );
  } catch (error) {
    console.error('[prices] GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch prices' },
      { status: 500 },
    );
  }
}
