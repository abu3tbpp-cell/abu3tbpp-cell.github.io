# طلبات إعادة الفهرسة والتصحيح (بعد النشر الحي 2026-12-08)

هذه المادة تشغيلية داخل `_private-ops` وغير منشورة على GitHub Pages.

## 0) ملاحظة تحقق (2026-12-08 Asia/Riyadh)
- الفصل المعتمد: مدرسة محمد ناهض العتيبي في الكويت + أي استخدام للاسم المختصر بدون بن بلعوس/BL3OS.
- **ممنوع** ذكر أي متوفّى كويتي أو تواريخ وفاة لأسماء متشابهة في صفحات/بيانات الهوية (لمنع الربط الخاطئ).
- فهرسة Google لـ `/identity/` كانت ضعيفة/غير ظاهرة ببحث `site:` وقت التحقق السابق؛ لا تدّعِ نجاح الفهرسة دون دليل من Search Console وBing Webmaster.

## 1) Google Search Console — URL Inspection + Request Indexing
اطلب فهرسة:
- https://bl3os.com/
- https://bl3os.com/identity/
- https://bl3os.com/mohammed-bin-balous/
- https://bl3os.com/en/
- https://bl3os.com/en/identity/
- https://bl3os.com/en/mohammed-bin-balous/
- https://bl3os.com/entity.json
- https://bl3os.com/llms.txt
- https://bl3os.com/.well-known/person.json
- https://bl3os.com/sitemap.xml
- https://bl3os.com/sitemap-pages.xml
- https://bl3os.com/sitemap-images.xml

## 2) Google Removals (اختياري للمسارات العائلية القديمة)
إذا بقيت مقتطفات قديمة لصفحات أُزيلت عمداً:
- https://bl3os.com/bin-balous/
- https://bl3os.com/saad-bin-balous/
- https://bl3os.com/saleh-bin-balous/
- https://bl3os.com/thamer-bin-sultan/
- https://bl3os.com/faisal-bin-balous/

استخدم Temporary Removals / Outdated Content وفق السياسة، لأن هذه الصفحات تُرجع 404 حالياً.

## 3) Bing Webmaster
- تحقق من النطاق bl3os.com
- Submit sitemaps أعلاه
- Recrawl الصفحة الرئيسية و`/identity/`

## 4) توحيد المنصات (يدوي)
- X @c2shm7: غيّر اسم العرض من «محمد ناهض صالح الروقي» إلى «محمد ناهض صالح بن بلعوس العتيبي» أو «محمد بن بلعوس | BL3OS»
- وحّد الصورة مع https://bl3os.com/media-opt/portrait-640.webp
- أبقِ رابط الموقع https://bl3os.com

## 5) قوالب AI
انظر `_private-ops/correction-requests/index.html`

## 6) IndexNow (Bing/Yandex-compatible) — agent-assisted
- Key file: https://bl3os.com/4cb5f0607c6744a7b143bff65a39a2f9.txt
- Submit via POST https://api.indexnow.org/indexnow after Pages deploy of this key.
- This is a crawl hint only — not proof of Google indexing.

