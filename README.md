# Portföy Benchmark Dashboard

ETF yatırımlarınızı benchmark enstrümanlarıyla karşılaştırmalı analiz edin. USD ve TRY cinsinden portföy takibi sağlayan modern ve açık kaynaklı bir finansal araçtır.

## 🚀 Özellikler

- **Kesin Portföy Muhasebesi**: USD katkı, komisyon, FIFO lot, satış, nakit ve DRIP temettülerini sabit ondalık hassasiyetle izleyin.
- **Saf Benchmark Karşılaştırması**: Aynı dış USD nakit akışlarını alternatif aracın düzeltilmiş kapanışına yatırarak toplam-getiri benchmarkı oluşturun; gerçek portföyün satış ve temettülerini benchmarka kopyalamayın.
- **Otomatik TRY İstatistikleri**: Kullanıcı yalnızca USD tutarını girer; tarihsel TRY karşılığı olay gününün saklanmış USD/TRY verisinden hesaplanır.
- **Temettü Mutabakatı**: Ömür boyu ve yıl başından bugüne net, bilinen brüt/stopaj, sembol ve nakit/DRIP kırılımlarını USD ve tarihsel TRY ile görüntüleyin.
- **Görsel Analiz**: Recharts kullanarak hazırlanan etkileşimli grafiklerle verilerinizi görselleştirin.
- **Modern Arayüz**: Tailwind CSS ve shadcn/ui ile tasarlanmış, karanlık mod destekli premium kullanıcı deneyimi.

## 🛠 Teknoloji Yığını

- **Frontend**: Next.js 16 (App Router), React 19, Tailwind CSS
- **UI Bileşenleri**: shadcn/ui, Lucide Icons, Framer Motion
- **Veri Görselleştirme**: Recharts
- **Backend**: Next.js API Routes
- **Veritabanı**: Prisma ORM ile PostgreSQL 17
- **Kimlik Doğrulama**: Argon2id ve sürümlenmiş, güvenli HTTP-only oturum çerezi
- **Paket Yöneticisi**: npm

## ⚙️ Kurulum

### Gereksinimler

- Node.js 22, npm ve Docker Compose yüklü olmalıdır.

### Adımlar

1. Depoyu klonlayın:
   ```bash
   git clone https://github.com/kullaniciadi/portfolio.git
   cd portfolio
   ```

2. Bağımlılıkları yükleyin:
   ```bash
   npm ci
   ```

3. `.env.example` dosyasını `.env` olarak kopyalayın ve yer tutucuların tamamını benzersiz, güçlü değerlerle doldurun.

4. PostgreSQL'i başlatın ve sürümlü şemayı uygulayın:
   ```bash
   docker compose up -d postgres
   npm run db:migrate:deploy
   ```

5. Uygulamayı başlatın:
   ```bash
   npm run dev
   ```

## 🐳 Docker ile Çalıştırma

Uygulamayı Docker kullanarak kolayca ayağa kaldırabilirsiniz:

```bash
docker-compose up --build -d
```

Uygulama varsayılan olarak yalnızca `127.0.0.1:7505`, PostgreSQL ise yalnızca
`127.0.0.1:55437` üzerinde yayınlanır. DBeaver ile uzaktan erişim için doğrudan veritabanı
portunu internete açmak yerine `docs/runbooks/postgres-dbeaver.md` içindeki SSH tünelini kullanın.

## Hesaplama sözleşmesi

- Finansal API istek ve yanıtlarındaki para, fiyat ve adetler JSON number değil ondalık metindir.
- Normal BUY için dış katkı `fiyat × adet + komisyon` ile tam mutabık olmalı ve katkı ile işlem atomik kaydedilmelidir.
- DRIP temettüsü gerçek portföyde gelir ve yeni lot oluşturur; dış katkı değildir ve komisyon taşımaz.
- Saf benchmark yalnızca DEPOSIT/WITHDRAWAL akışlarını izler. Alternatif aracın kendi dağıtımları düzeltilmiş kapanış fiyatına dahildir.
- Piyasa ve kur gözlemleri PostgreSQL'de saklanır; eksik veri sessizce sıfır veya güncel fiyatla değiştirilmez.

API sözleşmesi: `specs/001-correct-portfolio-benchmark/contracts/portfolio-v2.openapi.yaml`.

## 📝 Lisans

Bu proje MIT Lisansı ile lisanslanmıştır. Detaylar için [LICENSE](LICENSE) dosyasına bakabilirsiniz.
