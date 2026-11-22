# Oto Yıkama · Canlı

[English below](#english)

TikTok LIVE tarzı **etkileşimli canlı yayın** için açık kaynak bir demo oyun. İzleyici olayları (yorum, beğeni, takip, hediye) ekrandaki oto yıkamayı değiştirir: yorum yazan su püskürtür, hediye atan çamur fırlatır, büyük hediye arabayı altınla yıkar.

Oyun varsayılan olarak **sahte olaylarla** çalışır. TikTok bağlantısı yazılı ama test edilmedi (aşağıdaki uyarıya bakın).

> **Sorumluluk reddi**
>
> - Bu proje **açık kaynaktır** ve **olduğu gibi** sunulur; hiçbir garanti verilmez (bkz. [LICENSE](LICENSE)).
> - Kodu indiren herkes onu kendi bilgisayarında, **kendi sorumluluğunda** çalıştırır. Kodun kim tarafından, nerede ve nasıl kullanıldığı Sphyrex'e bağlı değildir; Sphyrex bunu izlemez ve bundan doğan sonuçlardan sorumlu değildir.
> - Sphyrex bu oyun için sunucu, hesap ya da hizmet sağlamaz. Oyun Sphyrex'e veya başka bir yere veri göndermez.
> - Proje TikTok ile bağlantılı değildir, TikTok tarafından onaylanmamıştır. Bir platformda kullanırken o platformun kurallarına uymak kullanıcının sorumluluğundadır.
> - Canlı yayında hediye ya da para toplarken bulunduğunuz ülkenin yasalarına (vergi, şans oyunu, reklam) uymak sizin sorumluluğunuzdadır.
> - Sphyrex adı ve maskotu MIT lisansına dahil değildir. Kendi sürümünüzü Sphyrex'in ürünüymüş ya da onayını almış gibi sunmayın.

![Ekran görüntüsü](docs/ekran.png)

- Dikey 1080x1920 sahne, OBS Browser Source'a hazır.
- Görseller depoda (`public/sanat/`, Google Flow ile üretildi); yoksa oyun araba, çamur ve köpüğü kodla çizer. Efektler kodla çizilir, sesler WebAudio ile sentezlenir. İnternetten dosya indirmez; uzak profil resmi bilerek yüklenmez.
- Arabanın üstünde bir **kir maskesi** var: yıkayınca lekeler gerçekten silinir, temizlik çubuğu bu maskeden ölçülür.

## Kurulum

Node 22.12+ gerekir (Node 23 ile denendi).

```bash
npm install
npm run dev
```

- Sahne: http://localhost:5173/
- Kontrol paneli: http://localhost:5173/panel
- Köprü sunucusu: `ws://127.0.0.1:5174` (yalnız bu bilgisayarı dinler)

`npm run build` tip kontrolü yapar ve `dist/` içine derler.

### Sahne adresindeki seçenekler

| Parametre | Ne yapar |
|---|---|
| `?demo=1` | Tarayıcı kendi sahte kalabalığını üretir; köprü sunucusu gerekmez. |
| `?durum=bos` / `camurlu` / `kutlama` / `azkaldi` | Hazır anlar (ekran görüntüsü ya da çekim için): akış ve liderler dolu başlar. |
| `?ses=0` | Sesi kapatır. |
| `?sanat=0` | `public/sanat/` görsellerini kullanmaz, kodla çizilen yer tutucuları gösterir. |
| `?kopru=ws://...` | Köprü adresini değiştirir. `?kopru=0` bağlanmaz. |

## OBS Browser Source

1. Kaynak ekle → **Tarayıcı** (Browser).
2. URL: `http://localhost:5173/` (deneme için `http://localhost:5173/?demo=1`).
3. Genişlik **1080**, yükseklik **1920**, FPS 60.
4. Sesi OBS'ten yönetmek isterseniz "Sesi OBS üzerinden kontrol et" kutusunu işaretleyin.

Tarayıcıda ses ilk tıklamaya kadar kapalıdır; OBS'te kendiliğinden açılır.

## Kontrol paneli (mock)

`http://localhost:5173/panel` düğmeleri sahte olay üretir ve bağlı bütün sahnelere yollar:
"Yorum: yıka", "Beğeni ×50", "Takip", "Paylaş", "Gül", "Gül ×5", "Kova çamur", "Altın yıkama", serbest yorum kutusu ve **kalabalık simülasyonu** (çoğu yorum ve beğeni, ara sıra hediye, bazen hediye patlaması).

Sahte kullanıcı adları uydurmadır (`shared/names.ts`); gerçek kişi verisi yoktur. Profil resmi yerine adın ilk harfiyle renkli daire çizilir (TikTok modunda da).

## Hediye eşlemesi nasıl değişir

Tek dosya: [`src/config/gifts.ts`](src/config/gifts.ts).

```ts
byName: { 'Gül': 'mud-ball', 'Rose': 'mud-ball' },   // ada göre sabit eylem
byCoins: [
  { minCoins: 100, action: 'golden-wash' },          // altın yıkama
  { minCoins: 10, action: 'mud-bucket' },            // kova çamur
  { minCoins: 1, action: 'mud-ball' },               // çamur topu
],
```

Diğer ayarlar (kaç beğenide köpük, tur süresi, kombo süresi, puanlar, "yıka" kelimeleri) [`src/config/game.ts`](src/config/game.ts) içinde.

## Mekanikler ve psikoloji

| Mekanik | İlke |
|---|---|
| Yorumda "yıka" yazan su püskürtür, adı ışının yanında görünür | Ücretsiz katılım, kontrol hissi |
| Her 30 beğenide köpük yağmuru | Anında geri bildirim |
| Takip edenin arabası sıraya girer, üstünde adı yazar | Beklenti, sıraya girme |
| Gül (1 coin): çamur topu, lekenin yanında atanın adı | Görünürlük, şakacı sabotaj |
| 10-99 coin: kova çamur; %90 üstündeyse "AZ KALMIŞTI!" | Yarım iş gerilimi (Zeigarnik etkisi) |
| 100+ coin: altın yıkama, anında %100, adı en üstte "SPONSOR" | Statü |
| Yıkayanlar ve Çamurcular, 3 dakikalık turlar | Rekabet |
| Kombo sayacı ve canlı akış | Sosyal kanıt |
| Liderlik tablosu (ilk 3) | Sosyal karşılaştırma |

## Görselleri değiştirmek

Kodla çizilen yer tutucuların yerine kendi görsellerinizi koyabilirsiniz. Dosya yoksa oyun kendi çizimini kullanır ([`src/config/art.ts`](src/config/art.ts)):

| Dosya | Boyut | Ne |
|---|---|---|
| `public/sanat/arkaplan.png` | 1080x1920 | Oto yıkama bölmesi. Asıl görünen bant y 372-1256; üstü ve altı cam panellerin arkasında kalır. |
| `public/sanat/araba-1.png` … `araba-4.png` | ~1600x700, şeffaf | Yandan araba, sağa bakar. Kir maskesi görselin alfa şekline oturur. |
| `public/sanat/yikayici.png` | ~800x800, şeffaf | Yıkayıcı karakter, arabanın solunda yerde durur, tabanca sağda. Suyun çıktığı nokta `art.ts`, boyu ve ayak hizası `src/game/layout.ts` (`WASHER_BOX`) içinde. |

`public/maskot.png` Sphyrex kanalının maskotudur ve **serbest lisanslı değildir**; kendi görselinizle değiştirin (`public/sanat/yikayici.png` koymanız yeterli).

`public/sanat/` içindeki görseller (arka plan, arabalar, yıkayıcı sfenks) Google Flow ile üretildi. Sfenks Sphyrex maskotudur; kendi projeniz için değiştirin.

## TikTok bağlantısı (test edilmedi)

```bash
TIKTOK_USERNAME=kullaniciadi npm run dev:tiktok
```

- **Bu adaptör test edilmedi.** Kodu yazıldı ve tip kontrolünden geçti, hiç çalıştırılmadı.
- TikTok kullanım şartları resmî olmayan erişime izin vermez. Kullanmak **kendi sorumluluğunuzdadır**.
- Yalnız herkese açık bir yayını okur; oturum çerezi, sessionId ya da giriş bilgisi istemez ve kullanmaz.
- [`tiktok-live-connector`](https://github.com/zerodytrash/TikTok-Live-Connector) kullanır. Bu paket **AGPL-3.0** lisanslıdır; bu yüzden projeye bağımlılık olarak girmez, TikTok modunu kullanacaksanız elle kurun: `npm install tiktok-live-connector`. Adaptör ayrı dosyadadır (`server/providers/tiktok.ts`).
- Kütüphane bağlanırken üçüncü taraf bir imza servisine (Euler Stream) gider; yayının kullanıcı adı oraya iletilir.
- Resmî olmayan erişim TikTok hesabınızın ya da IP adresinizin kısıtlanmasına yol açabilir.
- Oyun izleyicilerin görünen adlarını ve yorumlarını yalnız bu makinede, ekranda göstermek için işler; hiçbir yere kaydetmez.
- Hediye serileri (streak): TikTok aynı seriyi artan `repeatCount` ile tekrar tekrar yollar. Adaptör her kullanıcı ve hediye için son sayıyı tutar, yalnız artışı yayınlar; `repeatEnd` gelince sayacı siler.

## Güvenlik

- Köprü (`server/index.ts`) yalnız `127.0.0.1`'i dinler; yerel ağdan erişilemez.
- Tarayıcıda yalnız bu makinede açılan sahne ve panel sayfaları bağlanabilir (Origin kontrolü); tarayıcıda açık başka bir web sitesi köprüye sahte olay basamaz. Bu makinede çalışan programlar güvenilir sayılır. OBS'te sahneyi "yerel dosya" olarak değil URL ile ekleyin. Sahneyi başka bir adresten sunuyorsanız: `BRIDGE_ORIGINS="http://localhost:8080" npm run dev`.
- Mesaj boyutu, istemci sayısı ve mesaj hızı sınırlıdır; gelen her komut ve olay doğrulanır, ad, yorum ve sayılar kırpılır.
- `?kopru=` yalnız `ws://localhost` ya da `ws://127.0.0.1` adresini kabul eder.
- Bir açık bulursanız lütfen GitHub'da issue açın.

## Proje yapısı

```
shared/            olay şeması, sahte adlar, kalabalık simülasyonu
server/            köprü sunucusu (ws) ve sağlayıcılar (mock, tiktok)
src/config/        hediye eşlemesi, oyun ayarları, görsel dosyaları
src/game/          kurallar (Game), sahne (WashScene), kir maskesi, araba, parçacıklar
src/hud/           yayın arayüzü (DOM + CSS cam paneller)
src/audio/         WebAudio ses sentezi
panel/             kontrol paneli
```

## Lisans

Kod MIT ([LICENSE](LICENSE)), telif Sphyrex. Yazı tipleri Sora ve Anton: SIL Open Font License 1.1 (`public/fonts/`). Görseller (`public/maskot.png`, `public/sanat/`, `docs/ekran.png`) MIT'e dahil değildir: demo için depodadır, kendi projenizde kendi görsellerinizi kullanın.

---

<a id="english"></a>

# Car Wash · Live (English)

An open source demo game for TikTok LIVE style **interactive livestreams**. Viewer events (comments, likes, follows, gifts) change the car wash on screen: commenters spray water, gifters throw mud, big gifts give the car a golden wash.

It runs on **fake events** by default. A TikTok adapter is included but untested (see the warning below). The on-screen text is Turkish.

> **Disclaimer**
>
> - This project is **open source** and provided **as is**, without any warranty (see [LICENSE](LICENSE)).
> - Anyone who downloads the code runs it on their own machine, **at their own risk**. Who uses the code, where and how does not depend on Sphyrex; Sphyrex does not track it and is not responsible for any consequences.
> - Sphyrex provides no server, account or service for this game. The game sends no data to Sphyrex or anywhere else.
> - The project is not affiliated with or endorsed by TikTok. Following a platform's rules when you use it there is your responsibility.
> - If you collect gifts or money on a livestream, complying with the laws of your country (tax, games of chance, advertising) is your responsibility.
> - The Sphyrex name and mascot are not covered by the MIT license. Do not present your version as a Sphyrex product or as endorsed by Sphyrex.

![Screenshot](docs/ekran.png)

- Vertical 1080x1920 scene, ready for an OBS Browser Source.
- Images ship in the repo (`public/sanat/`, made with Google Flow); without them the game draws the car, mud and foam in code. Effects are drawn in code, sounds are synthesized with WebAudio. Nothing is downloaded from the internet; remote profile pictures are deliberately not loaded.
- The car has a **dirt mask**: washing really erases the stains, and the cleanliness bar is measured from that mask.

## Setup

Requires Node 22.12+ (tested with Node 23).

```bash
npm install
npm run dev
```

- Scene: http://localhost:5173/
- Control panel: http://localhost:5173/panel
- Bridge server: `ws://127.0.0.1:5174` (listens on this machine only)

`npm run build` type-checks and builds into `dist/`.

### Scene URL options

| Parameter | What it does |
|---|---|
| `?demo=1` | The browser generates its own fake crowd; no bridge server needed. |
| `?durum=bos` / `camurlu` / `kutlama` / `azkaldi` | Preset moments (empty, muddy, celebration, "almost done") for screenshots or recording. |
| `?ses=0` | Mutes sound. |
| `?sanat=0` | Ignores `public/sanat/` images and shows the code-drawn placeholders. |
| `?kopru=ws://...` | Bridge URL. `?kopru=0` does not connect. |

## OBS Browser Source

1. Add source → **Browser**.
2. URL: `http://localhost:5173/` (to try it: `http://localhost:5173/?demo=1`).
3. Width **1080**, height **1920**, FPS 60.
4. Tick "Control audio via OBS" if you want to mix the sound in OBS.

In a normal browser, sound starts after the first click; in OBS it starts by itself.

## Control panel (mock)

The buttons at `http://localhost:5173/panel` generate fake events and send them to every connected scene: comment "yıka" (wash), likes ×50, follow, share, Rose, Rose ×5, mud bucket, golden wash, a free comment box, and a **crowd simulation** (mostly comments and likes, occasional gifts, sometimes a gift burst).

Fake usernames are made up (`shared/names.ts`); there is no real personal data. Instead of profile pictures, a colored circle with the first letter is drawn (also in TikTok mode).

## Changing the gift mapping

One file: [`src/config/gifts.ts`](src/config/gifts.ts). Match by gift name first (`byName`), otherwise the first coin threshold that matches (`byCoins`). Other tunables (likes per foam shower, round length, combo window, points, wash keywords) live in [`src/config/game.ts`](src/config/game.ts).

## Mechanics and psychology

| Mechanic | Principle |
|---|---|
| Commenting "yıka" sprays water; the name shows next to the beam | Free participation, sense of control |
| Foam shower every 30 likes | Immediate feedback |
| A follower's car joins the queue with their name on it | Anticipation, queueing |
| Rose (1 coin): mud ball, thrower's name next to the stain | Visibility, playful sabotage |
| 10-99 coins: mud bucket; above 90% shows "AZ KALMIŞTI!" (so close!) | Unfinished-task tension (Zeigarnik effect) |
| 100+ coins: golden wash, instant 100%, name on top as "SPONSOR" | Status |
| Washers vs Mudders, 3-minute rounds | Competition |
| Combo counter and live feed | Social proof |
| Leaderboard (top 3) | Social comparison |

## Replacing the art

Drop your own images into `public/sanat/`; missing files fall back to the code-drawn placeholders ([`src/config/art.ts`](src/config/art.ts)): `arkaplan.png` (1080x1920 background), `araba-1.png` … `araba-4.png` (side-view car facing right, transparent; the dirt mask follows its alpha), `yikayici.png` (washer character, transparent, hose on the right).

`public/maskot.png` is the Sphyrex channel mascot and is **not freely licensed**; replace it with your own image (adding `public/sanat/yikayici.png` is enough).

The images in `public/sanat/` (background, cars, sphinx washer) were generated with Google Flow. The sphinx is the Sphyrex mascot; replace it for your own project.

## TikTok connection (untested)

```bash
TIKTOK_USERNAME=yourname npm run dev:tiktok
```

- **This adapter is untested.** It was written and type-checked, never run.
- TikTok's terms of service do not allow unofficial access. Use it **at your own risk**.
- It only reads a public livestream; it does not ask for or use session cookies, sessionId or login data.
- It uses [`tiktok-live-connector`](https://github.com/zerodytrash/TikTok-Live-Connector), which is licensed **AGPL-3.0**. That is why it is not a dependency of this project; install it yourself if you use TikTok mode: `npm install tiktok-live-connector`. The adapter lives in its own file (`server/providers/tiktok.ts`).
- The library contacts a third-party signing service (Euler Stream) when connecting; the stream's username is sent there.
- Unofficial access may get your TikTok account or IP address restricted.
- The game processes viewers' display names and comments only on this machine, to show them on screen; it stores nothing.
- Gift streaks: TikTok resends the same streak with an increasing `repeatCount`. The adapter keeps the last count per user and gift and emits only the increase; it clears the counter on `repeatEnd`.

## Security

- The bridge (`server/index.ts`) listens on `127.0.0.1` only; it is not reachable from your network.
- In a browser, only the scene and panel pages served on this machine can connect (Origin check); another website open in your browser cannot push fake events. Programs running on this machine are trusted. In OBS, add the scene by URL, not as a local file. If you serve the scene from another address: `BRIDGE_ORIGINS="http://localhost:8080" npm run dev`.
- Message size, client count and message rate are limited; every command and event is validated, and names, comments and numbers are clamped.
- `?kopru=` only accepts `ws://localhost` or `ws://127.0.0.1`.
- If you find a vulnerability, please open a GitHub issue.

## License

Code: MIT ([LICENSE](LICENSE)), copyright Sphyrex. Fonts Sora and Anton: SIL Open Font License 1.1 (`public/fonts/`). The images (`public/maskot.png`, `public/sanat/`, `docs/ekran.png`) are not covered by the MIT license: they are in the repo for the demo; use your own images in your own project.
