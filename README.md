# Set Defteri

Salonda hangi harekette kaç kilo, kaç set, kaç tekrar yaptığını hatırlatan uygulama.
Herkesin kendi hesabı vardır ve herkes sadece kendi kayıtlarını görür.

- **Bugün:** Programdaki günün hareketlerini ve her hareketin geçen seferki setlerini gösterir.
- **Set kaydı:** Kiloyu ve tekrarı girip seti kaydedersin. Geçen seferin aynı setiyle yan yana görürsün, dinlenme sayacı da kendiliğinden başlar.
- **Geçmiş:** Her hareketin en ağır setini, son antrenmanlarını ve hacmini gösterir.
- **Program:** Günlerini oluşturursun ve uygulamadaki hazır listeden hareket eklersin. Listede olmayan bir hareketi kendin de ekleyebilirsin.

## Klasörler

```
app.py              Vercel bu dosyadaki "app"i çalıştırır
backend/
  main.py           FastAPI'yi kurar, açılışta tabloları ve hazır hareketleri oluşturur
  api.py            Bütün /api uçları (giriş, program, set, geçmiş)
  models.py         Tablolar: User, Exercise, Day, DayExercise, SetLog
  security.py       Şifre saklama (pbkdf2) ve JWT
  db.py             Veritabanı bağlantısı (yerelde SQLite, canlıda Postgres)
  seed.py           Uygulamayla gelen hareket listesi
public/             Arayüz: index.html, style.css, app.js (+ telefona eklenebilir PWA)
tests/test_api.py   Testler
```

## Kendi bilgisayarında çalıştırma

```bash
pip install -r requirements.txt uvicorn pytest httpx
uvicorn app:app --reload
```

Sonra tarayıcıda http://localhost:8000 adresini aç. Veriler `setdefteri.db` dosyasına yazılır.
API'nin otomatik dokümantasyonu http://localhost:8000/docs adresinde.

Testler için: `pytest -q`

## Vercel'e kurma

1. Bu klasörü bir GitHub reposuna yükle. Vercel'de **Add New → Project** ile bu repoyu seç. FastAPI kendiliğinden tanınır, ayar yapmana gerek yok.
2. Veritabanı için projenin **Storage** sekmesinden **Neon (Postgres)** ekle. `DATABASE_URL` değişkeni kendiliğinden gelir.
3. **Settings → Environment Variables** bölümüne `JWT_SECRET` ekle. Değeri uzun ve rastgele olsun; örneğin `python -c "import secrets; print(secrets.token_urlsafe(48))"` komutunun çıktısını kullanabilirsin. Bu değişken yoksa uygulama canlıda açılmaz. Bunun sebebi, sabit bir anahtarla herkesin başkasının hesabına girebilecek olması.
4. Değişkenleri ekledikten sonra **Redeploy** yap.
5. Telefonunda siteyi aç. iPhone'da Paylaş → **Ana Ekrana Ekle**, Android'de Chrome menüsü → **Uygulamayı yükle**. Uygulama böylece normal bir uygulama gibi açılır.

Arkadaşların aynı adrese girip **Kayıt ol** ile kendi hesaplarını açar.

## Notlar

- "Bugün" Türkiye saatine göre hesaplanır.
- Vücut ağırlığıyla yapılan hareketlerde kiloyu 0 bırakırsan kayıtlarda "vücut" yazar.
- Programdan bir günü silsen de o güne yazdığın setler geçmişte kalır.
- Şifre unutulursa sıfırlama yok. Şimdilik bu, eklenebilecek bir sonraki özellik.
