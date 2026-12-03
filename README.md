# Üretim İş Takip Sistemi

Davetle girilen, rol bazlı yetkilendirilen üretim iş takip ve kapalı devre mesajlaşma sistemi.
Ayrıntılı kapsam ve kararlar: [İnceleme ve Yeniden Yapım Raporu](https://claude.ai/artifact/HKaZELZoQ5VU3ZQzSHbGhP).

## Yapı

| Klasör | İçerik |
|---|---|
| `apps/api` | Sunucu (Node.js, TypeScript, Fastify, Drizzle ORM, PostgreSQL) |
| `apps/admin` | Web yönetim paneli (React + Vite): kullanıcılar, davetler, bölümler, roller ve yetkiler, kurallar, silinenler, denetim kaydı |
| `packages/shared` | Ortak tanımlar: roller, yetki kataloğu, kurallar |
| `apps/mobile` | Mobil uygulama (Aşama 2'de eklenecek) |

## Aşama 1'de olanlar

- **Davetsiz giriş yok.** Kullanıcılar yalnızca Gmail adreslerine gönderilen tek kullanımlık, süreli bağlantıyla katılır ve
  **Google ile giriş** yapar. Davet, yalnızca gönderildiği Gmail hesabıyla kabul edilebilir. Sistemde şifre tutulmaz.
- **Roller:** Admin → Yönetici → Kısım Şefi → Operatör.
  - Admin: kurallar, roller ve yetki tablosu, Admin tanımlama, "Silinenler" alanı.
  - Yönetici: davet eder, rol ve bölüm atar, kullanıcı pasifleştirir; Admin hesaplarını ve kuralları göremez.
  - Kısım Şefi: kendi kısmını görür. Operatör: yalnızca kendini görür.
- **Kurallar** (Admin): davet süresi, Yöneticinin atayabileceği roller, oturum süresi, mesaj dosya sınırları vb.
  Yetki tablosundaki her hücre Admin tarafından değiştirilebilir; Admin'e özel yetkiler başka role verilemez.
- **Kalıcı silme yok:** silinen kayıtlar gizlenir, yalnızca Admin görür ve geri getirir.
- **Denetim kaydı:** giriş, davet, rol ve kural değişiklikleri kim/ne zaman bilgisiyle tutulur.
- Web oturumu HttpOnly çerez, mobil oturumu `Authorization: Bearer` belirteci ile çalışır.

## Geliştirme

```bash
npm install
# Gömülü veritabanı (PGlite) ve geliştirme girişiyle API:
AUTH_DEV_LOGIN=1 BOOTSTRAP_ADMIN_EMAIL=admin@gmail.com npm run dev:api
npm run dev:admin        # http://localhost:5173
npm test                 # API testleri
```

`GMAIL_USER` boşsa davet e-postaları gönderilmez, sunucu günlüğüne yazılır ve panelde bağlantı gösterilir.

## Yayına alma (istakip.sakraerp.com.tr)

1. Google Cloud Console'da bir OAuth istemcisi oluşturun (Web; ileride Android ve iOS), yetkili kaynak olarak
   `https://istakip.sakraerp.com.tr` ekleyin. Kimlikleri `GOOGLE_CLIENT_IDS`'e yazın.
2. Davetleri gönderecek Gmail hesabında iki adımlı doğrulamayı açıp bir **uygulama şifresi** oluşturun
   (`GMAIL_USER`, `GMAIL_APP_PASSWORD`).
3. `.env.example` dosyasını `.env` olarak kopyalayıp doldurun, `BOOTSTRAP_ADMIN_EMAIL`'e ilk Admin'in Gmail adresini yazın.
4. `POSTGRES_PASSWORD=... docker compose up -d --build`
5. Önüne HTTPS sağlayan bir ters vekil (Caddy / Nginx) koyup `istakip.sakraerp.com.tr`'yi `127.0.0.1:8788`'e yönlendirin.
6. İlk Admin Google ile giriş yapar; diğer herkes panelden davet edilir.
