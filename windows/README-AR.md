# Super Manager لنظام ويندوز

## الطريقة 1: بناء تلقائي على GitHub (بدون برمجة)
1. افتح المستودع على GitHub ← تبويب **Actions** ← **Build Windows app** ← **Run workflow**.
2. بعد دقائق افتح التشغيلة المكتملة ← **Artifacts** ← حمّل `SuperManager-Windows`.
3. بداخله ملف التثبيت `Super Manager Setup.exe` ونسخة محمولة `Super Manager.exe`.

## الطريقة 2: البناء على جهاز ويندوز
تحتاج تثبيت Node.js 20 ثم:
```
cd windows
npm install
npm run dist
```
يظهر الناتج داخل `windows/dist`. للتجربة بدون بناء: `npm start`.

## الاختصارات
- F11: ملء الشاشة. Ctrl+R: إعادة تحميل.

## ملاحظات
- التطبيق يحتاج إنترنت (Supabase).
- الطباعة حاليا عبر نافذة طباعة ويندوز. الطباعة الصامتة على الطابعة الحرارية وفتح درج النقود خطوة لاحقة.
- ملف التثبيت غير موقّع رقميا، فقد يعرض ويندوز تحذير SmartScreen: اضغط "More info" ثم "Run anyway".
