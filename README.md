# Yalama Aqropark – Secret Santa 2027

Bu, yayımlanmağa hazır başlanğıc layihəsidir; canlı internet ünvanı deyil. Çoxistifadəçili işləməsi üçün Node.js dəstəkləyən hostingə yerləşdirilməlidir.

## Lokal işə salma
1. Node.js 20+ quraşdırın.
2. Layihə qovluğunda `npm install` icra edin.
3. `.env.example` faylını `.env` kimi köçürün və `ADMIN_PASSWORD` dəyərini güclü şifrə ilə dəyişin.
4. `npm start` icra edin.
5. Brauzerdə `http://localhost:3000` açın.

## İstifadə qaydası
- HR panelinə təsisçi şifrəsi ilə daxil olun.
- İşçilərin ad-soyadlarını hər sətirdə bir nəfər olmaqla əlavə edin.
- Sistem hər işçi üçün ayrıca şəxsi dəvət linki yaradır. Linkləri müvafiq işçilərə fərdi göndərin.
- Qeydiyyatdan keçənləri paneldə izləyin, sonra qeydiyyatı bağlayın.
- Püşkatmanı yalnız bir dəfə başladın. Paneldə bütün cütlüklər görünəcək.
- İşçilər öz şəxsi linklərinə qayıdaraq nəticəni aça bilərlər.

## Canlı yayımlamadan əvvəl
- HTTPS aktiv edin.
- `ADMIN_PASSWORD`-u hostingin secret/environment settings bölməsində saxlayın; kodda yazmayın.
- Davamlı disk (persistent volume) qoşun və SQLite faylının backup-ını qurun.
- Təsisçi girişinə əlavə autentifikasiya və audit log əlavə etməyi tövsiyə edirik.
- Bu starter şəxsi linkləri bearer-token kimi qoruyur: linki alan şəxs həmin iştirakçının nəticəsini görə bilər. Linkləri fərdi göndərin və başqaları ilə paylaşmayın.
- İştirakçı adları və nəticələri şəxsi məlumatdır; şirkətin daxili qaydalarına uyğun istifadə edin.
