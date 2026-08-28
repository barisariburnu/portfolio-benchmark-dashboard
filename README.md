# Portföy Benchmark Dashboard

Portföy işlemlerini USD muhasebesiyle izleyen ve kullanıcının yönettiği benchmark sembolleriyle
karşılaştıran Next.js tabanlı bir finansal analiz uygulamasıdır.

## Özellikler

- USD katkı, çekim, alış, satış, komisyon, nakit temettü ve DRIP olaylarını değişmez kaynak
  kayıtlarından hesaplar.
- Ömür boyu ve yıl başından bugüne temettü toplamlarını; sembol, nakit ve DRIP kırılımlarını
  gösterir.
- Her kullanıcı kendi benchmark sembollerini ekleyebilir, kaldırabilir ve sıralayabilir; boş liste
  geçerlidir ve varsayılan semboller yeniden oluşturulmaz.
- Benchmark karşılaştırması yalnızca aynı dış USD sermaye akışlarını alternatif enstrümana uygular.
  Gerçek portföyün alış, satış, nakit temettü ve DRIP olayları benchmarka kopyalanmaz.
- Benchmark toplam getirisi düzeltilmiş kapanış fiyatını ve
  `pure-adjusted-close` metodolojisini kullanır.
- Eksik benchmark verisini gerçek portföyü devre dışı bırakmadan ilgili KPI, tablo ve grafik
  bölgesinde sembol/tarih bağlamıyla gösterir.
- Masaüstü, mobil ve klavye erişimine uygun benchmark yönetimi ve etkileşimli performans grafikleri
  sunar.

## Teknoloji

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS, shadcn/ui, Recharts
- Prisma ORM ve PostgreSQL 17
- Argon2id ve güvenli HTTP-only oturum çerezi
- Vitest ve Playwright

## Yerel kurulum

Gereksinimler: Node.js 22, npm ve Docker Compose.

```powershell
npm ci
Copy-Item .env.example .env
docker compose up -d postgres
npm run db:migrate:deploy
npm run dev
```

`.env` içindeki yer tutucuları benzersiz ve güçlü değerlerle değiştirin. Gerçek kimlik bilgilerini,
oturum çerezlerini veya portföy verilerini depoya eklemeyin.

## Veritabanı erişimi

Uygulama varsayılan olarak `127.0.0.1:7505`, PostgreSQL ise yalnızca
`127.0.0.1:55437` üzerinde yayınlanır. Uzak DBeaver erişiminde veritabanı portunu internete
açmayın; [PostgreSQL/DBeaver runbook](docs/runbooks/postgres-dbeaver.md) içindeki SSH tüneli
modelini kullanın. Yedekleme, geri yükleme ve kesinti adımları
[production cutover runbook](docs/runbooks/production-cutover.md) içinde tanımlıdır.

## Hesaplama ve API sözleşmeleri

- Finansal para, fiyat ve adet alanları API'de ondalık metin olarak taşınır.
- Normal BUY katkısı `fiyat × adet + komisyon` ile tam mutabık ve atomiktir.
- DRIP gerçek portföyde gelir ve yeni lot oluşturur; dış katkı veya benchmark akışı değildir.
- Eksik piyasa verisi sıfırla ya da güncel fiyatla sessizce değiştirilmez.

Etkin USD-only çalışma zamanı sınırı
[`src/lib/api/portfolio-contract.ts`](src/lib/api/portfolio-contract.ts) ile
[`src/app/api/portfolio`](src/app/api/portfolio) Route Handler'larıdır. Güncel benchmark yönetimi
sözleşmesi:
[benchmarks.openapi.yaml](specs/005-usd-only-benchmark-management/contracts/benchmarks.openapi.yaml).

[portfolio-v2.openapi.yaml](specs/001-correct-portfolio-benchmark/contracts/portfolio-v2.openapi.yaml)
USD-only geçişinden önceki, yerini güncel çalışma zamanı ve benchmark sözleşmesine bırakmış tarihsel
bir belgedir; etkin API sözleşmesi değildir.
USD-only doğrulama akışı:
[quickstart.md](specs/005-usd-only-benchmark-management/quickstart.md).

## Doğrulama

```powershell
npm test
npm run test:postgres
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
