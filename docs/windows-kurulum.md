# Ofis bilgisayarında geçici kurulum (Windows)

Bu paket, sistemi tek bir Windows bilgisayarda çalıştırır. Ayrı bir veritabanı kurmanız gerekmez:
veriler paket klasöründeki `veri\veritabani` içinde tutulur, `veri\yedekler` klasörüne açılışta ve
her 24 saatte bir otomatik yedek alınır (son 30 yedek saklanır). İnternetten erişim Cloudflare Tunnel
ile sağlanır; modeminizde port açmanız gerekmez.

Bilgisayar kapalıyken sisteme kimse erişemez. Bilgisayarın uyku moduna geçmemesi gerekir
(Ayarlar > Sistem > Güç > Uyku: Hiçbir zaman).

## 1. Hazırlık (bir kez)

1. **Node.js** kurun: https://nodejs.org adresinden **LTS** sürümünü (22 veya üzeri) indirip varsayılan ayarlarla kurun.
2. `IsTakip-Windows.zip` dosyasını kalıcı bir klasöre açın, örneğin `C:\IsTakip`.
   (Masaüstü veya İndirilenler yerine sabit bir klasör seçin.)

## 2. Google ile giriş için istemci kimliği

1. https://console.cloud.google.com adresinde bir proje oluşturun.
2. **API'ler ve Hizmetler > OAuth izin ekranı**: uygulama adı "Üretim İş Takip", kullanıcı türü **Harici**.
3. **Kimlik bilgileri > Kimlik bilgisi oluştur > OAuth istemci kimliği**, tür **Web uygulaması**.
   - Yetkili JavaScript kaynakları: `https://istakip.sakraerp.com.tr` ve `http://localhost:8788`
4. Oluşan istemci kimliğini (`...apps.googleusercontent.com`) not edin.

## 3. Davet e-postalarını gönderecek Gmail hesabı

1. Davetleri gönderecek Gmail hesabında **2 Adımlı Doğrulama**'yı açın.
2. https://myaccount.google.com/apppasswords adresinden bir **uygulama şifresi** oluşturun (16 karakter).

## 4. Ayarlar

`Baslat.cmd` dosyasına çift tıklayın. İlk seferde `ayarlar.env` dosyası Not Defteri'nde açılır. Şunları doldurup kaydedin:

| Ayar | Değer |
|---|---|
| `GOOGLE_CLIENT_IDS` | 2. adımdaki istemci kimliği |
| `BOOTSTRAP_ADMIN_EMAIL` | İlk Admin olacak kişinin Gmail adresi |
| `GMAIL_USER` | Davetleri gönderecek Gmail adresi |
| `GMAIL_APP_PASSWORD` | 3. adımdaki uygulama şifresi (boşluksuz) |

Sonra `Baslat.cmd`'yi tekrar çalıştırın ve bu bilgisayarda http://localhost:8788 adresini açın.
İlk Admin, Google ile giriş yaptığında Admin olur. Diğer herkes panelden davet edilir.

## 5. İnternetten erişim: Cloudflare Tunnel

Ön koşul: `sakraerp.com.tr` alan adının DNS'i Cloudflare'de (ücretsiz plan yeterli) yönetiliyor olmalı.
Değilse alan adını Cloudflare'e eklemeniz ve alan adı sağlayıcınızda ad sunucularını Cloudflare'inkilerle değiştirmeniz gerekir.

1. https://one.dash.cloudflare.com adresinde **Networks > Tunnels > Create a tunnel** seçin, tür **Cloudflared**, ad `istakip`.
2. Ortam olarak **Windows**'u seçin. Ekranda gösterilen kurulum komutunu (cloudflared'i indirip
   `cloudflared.exe service install <belirteç>` çalıştıran) **yönetici olarak açılmış** bir komut isteminde çalıştırın.
   Böylece tünel Windows hizmeti olarak kurulur ve bilgisayar açıldığında kendiliğinden başlar.
3. **Public hostname** ekleyin:
   - Subdomain: `istakip`, Domain: `sakraerp.com.tr`
   - Service: `HTTP`, URL: `localhost:8788`
4. Kaydettikten birkaç dakika sonra https://istakip.sakraerp.com.tr adresi açılır.

## 6. Otomatik başlatma

Deneme tamamsa `Baslat.cmd` penceresini kapatın, ardından `Otomatik_Baslat_Kur.cmd` dosyasına sağ tıklayıp
**Yönetici olarak çalıştır** deyin. Sistem arka planda başlar ve bilgisayar her açıldığında kendiliğinden çalışır.
Kayıtlar `veri\gunluk.log` dosyasına yazılır.

| Dosya | Ne yapar |
|---|---|
| `Baslat.cmd` | Sistemi bu pencerede çalıştırır (deneme için) |
| `Durdur.cmd` | Çalışan sistemi durdurur |
| `Otomatik_Baslat_Kur.cmd` | Açılışta otomatik başlatmayı kurar (yönetici olarak) |
| `Otomatik_Baslat_Kaldir.cmd` | Otomatik başlatmayı kaldırır (yönetici olarak) |
| `Yedekler.cmd` | Yedek klasörünü açar |

## Yedekten geri yükleme

1. `Durdur.cmd` ile sistemi durdurun.
2. `veri\veritabani` klasörünün adını değiştirin (ör. `veritabani-eski`) ve yeni boş bir `veri\veritabani` klasörü oluşturun.
3. İstediğiniz yedeği (`istakip-yedek-....tar.gz`) bu klasöre açın. Windows 10/11'de komut isteminde:
   `tar -xzf C:\IsTakip\veri\yedekler\istakip-yedek-....tar.gz -C C:\IsTakip\veri\veritabani`
4. Sistemi yeniden başlatın.

Yedeklerin bu bilgisayarın dışında da durması için **Google Drive masaüstü uygulamasını** kurup `ayarlar.env`
içindeki `BACKUP_COPY_DIR` satırına Drive klasörünüzü yazabilirsiniz (ör. `BACKUP_COPY_DIR=G:\Drive'ım\IsTakip-Yedekler`).
Her yedek otomatik olarak oraya da kopyalanır.

## Güncelleme

Yeni paket geldiğinde: `Durdur.cmd` ile durdurun, yeni paketin `app` klasörünü eskisinin üzerine kopyalayın
(`veri` klasörüne ve `ayarlar.env` dosyasına dokunmayın), sonra yeniden başlatın.

## Kalıcı sunucuya geçiş

Bu kurulum geçicidir. Kalıcı sunucuya geçerken veriler yeni sunucuya taşınır; kullanıcılar, davetler ve kayıtlar korunur.
