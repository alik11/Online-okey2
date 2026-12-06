# 101 Okey Online

## Render ile yayınlama

Bu ZIP'in içindeki dosyaları GitHub deposunun **ana dizinine** yükleyin. `server.js`, `package.json`, `render.yaml` ve `public` klasörü aynı seviyede bulunmalıdır.

Render'da **New + → Blueprint** ile GitHub deposunu seçin. Render `render.yaml` dosyasını okuyarak servisi oluşturur. Blueprint kullanmıyorsanız **New + → Web Service** seçin ve şu ayarları girin:

- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`

Deploy tamamlandığında Render'ın verdiği `https://...onrender.com` adresini açın. Ana sayfada 101 Okey lobisi görünmelidir. `/health` adresi servis kontrolü için `status: ok` döndürür.

## Yerel çalıştırma

Node.js 18 veya üzeri gerekir:

```bash
npm install
npm start
```

Tarayıcıdan `http://localhost:3000` adresini açın.

## Oyun özellikleri ve sınırlar

Bu sürüm oda oluşturma/oda koduyla katılma, dört oyuncu koltuğu, boş koltukları botlarla tamamlama, ortak taş dağıtımı, oyuncuya özel el, sıra yönetimi, taş çekme ve taş atma özelliklerini içerir. Klasik 101'in açma, per işleme, çift açma, ceza/puan ve bitiş kuralları bu çevrimiçi prototipte henüz tamamlanmış değildir. Sunucu yeniden başlarsa açık odalar sıfırlanır.
