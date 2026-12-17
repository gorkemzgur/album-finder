# Album Finder

Spotify kataloğunda albüm ve sanatçı arayan, saf HTML / CSS / JavaScript ile yazılmış küçük bir web uygulaması. Sunucu veya derleme adımı yok; tarayıcıda çalışır.

## Özellikler

- **Editör seçkisi:** Giriş yapmadan 4 albümlük sabit bir seçkide arama (Türkçe karakterlerden bağımsız, ör. `ı` ↔ `i`).
- **Spotify araması:** Bağlandıktan sonra tüm Spotify kataloğunda albüm/sanatçı araması (her seferde 10 sonuç).
- **Filtreler:** Arama kapsamı (hepsi / sanatçı / albüm), yıl aralığı ve sıralama (yıl yeni → eski, yıl eski → yeni, ad A → Z).
- **Sayfalama:** "Daha fazla göster" düğmesiyle 10'ar albüm daha yüklenir.
- **Albüm detayı:** Karta tıklayınca kapak, sanatçı, yıl ve parça listesi (süreleriyle) açılır. Parça listesi için Spotify bağlantısı gerekir.
- Kartlar ve detay penceresi albümü Spotify'da açan bağlantı içerir; sayfa altında Spotify atıf ibaresi vardır.

## Çalıştırma

Dosyalar ES modülü kullandığı için `file://` ile açılmaz; yerel bir sunucudan aç:

```powershell
python -m http.server 5174 --bind 127.0.0.1
```

Sonra `http://127.0.0.1:5174/` adresine git. Spotify girişi için sayfa HTTPS ya da `127.0.0.1` üzerinden açılmalıdır (Web Crypto API gereği).

### Spotify'a bağlanma

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)'da bir uygulama oluştur.
2. Uygulama ayarlarındaki **Redirect URI** alanına, "Spotify'a bağlan" penceresinde gösterilen adresi ekle (örn. `http://127.0.0.1:5174/`).
3. Uygulamanın **Client ID** değerini (32 karakter) pencereye gir. Client secret gerekmez.

## Çalışma mantığı

| Dosya | Görev |
| --- | --- |
| `index.html` | Sayfa iskeleti: arama formu, albüm listesi, detay ve bağlantı pencereleri (`<dialog>`) |
| `style.css` | Koyu zemin / yeşil vurgulu tema, mobil uyum |
| `app.js` | Arayüz mantığı: seçki, arama, kart çizimi, detay penceresi |
| `spotify.js` | Spotify girişi (PKCE) ve API çağrıları |

### Arama akışı

1. Sorgu boşsa seçki gösterilir.
2. Bağlı değilsen sorgu, seçkideki albüm ve sanatçı adlarında yerelde aranır.
3. Bağlıysan `GET /v1/search?type=album` ile Spotify kataloğunda aranır; sonuçlar kart biçimine çevrilir.
4. "Daha fazla göster" `offset` ile sıradaki 10 sonucu ister ve listeye ekler; Spotify sonraki sayfa olmadığını bildirince düğme gizlenir.
5. Arka arkaya yapılan aramalarda yalnızca en son isteğin sonucu çizilir (`revision` sayacı), böylece geç gelen eski cevap ekranı bozmaz.

### Filtreler

- **Kapsam ve yıl** Spotify'ın arama sözdizimiyle sorguya eklenir: `artist:"..."` / `album:"..."` ve `year:1990-1995`. Yıl alanlarından biri boşsa 1900 ya da içinde bulunulan yıl kullanılır. Seçkide (giriş yokken) aynı filtreler yerelde uygulanır.
- **Sıralama** Spotify tarafında yapılamadığı için istemcide, yüklenmiş sonuçlar arasında yapılır; yeni bir sayfa yüklenince tüm liste yeniden sıralanır.
- Kapsam veya yıl değişince arama otomatik yenilenir, sıralama değişince yeniden istek atılmaz. "Seçkiye dön" filtreleri sıfırlar.

### Spotify girişi (PKCE)

Sunucu olmadığı için istemci sırrı kullanılmaz; **Authorization Code + PKCE** akışı uygulanır:

1. `connect()` rastgele bir `code_verifier` ve `state` üretir, SHA-256 ile `code_challenge` hesaplar ve kullanıcıyı Spotify'ın yetkilendirme sayfasına yönlendirir.
2. Spotify, kullanıcıyı `?code=...&state=...` ile geri gönderir. `finishLogin()` `state` değerini doğrular, adresi temizler ve kodu `code_verifier` ile token'a çevirir.
3. Token `sessionStorage`'da tutulur (sekme kapanınca silinir). Süresi dolmadan 30 saniye önce ya da `401` cevabında `refresh_token` ile yenilenir.
4. "Bağlantıyı kes" token'ı siler. Spotify `400/401` dönerse oturum otomatik kapatılır.

Giriş sayfasına gitmeden önce arama kutusundaki metin saklanır; geri dönünce aynı arama otomatik yapılır.

### Albüm detayı

Karta tıklayınca (Ctrl/Cmd/Shift ile tıklamak hariç) `getAlbum()` `GET /v1/albums/{id}` ile parça listesini çeker ve pencerede gösterir. Bağlı değilsen pencere yalnızca kapak, başlık ve "Spotify'da aç" bağlantısını gösterir.

Tüm API çağrıları `spotify.js` içindeki tek `api()` fonksiyonundan geçer; token yenileme ve `401/403/429` hata mesajları orada merkezidir.

## Bilinen sınırlar

- Seçki kapakları Wikipedia'dan alınır; adres değişirse kapak yerine albüm adının baş harfi görünür.
- Parça listesi ve katalog araması Spotify bağlantısı gerektirir.
- Spotify [Geliştirici Politikası](https://developer.spotify.com/policy) gereği katalog verisi tek başına bir ürün olarak sunulamaz; herkese açık yayın öncesinde şartları kontrol et.
