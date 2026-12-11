# NADA SOVEREIGN ∞ — V1000

نظام تشغيل تنفيذي شخصي خاص لـ **BL3OS** (محمد ناهض صالح بن بلعوس العتيبي).

> هذا المشروع منفصل بالكامل عن موقع الإنتاج `bl3os.com`. لا يستبدل ولا يحذف ملفات المستودع الجذرية لصفحات GitHub Pages.

## الحماية

- لا كتابة تلقائية على إنتاج bl3os.com.
- البيانات الشخصية خاصة افتراضياً.
- الأسرار عبر متغيرات بيئة الخادم فقط — لا تُعرض في الواجهة.
- التكاملات غير المصرح بها تظهر **معطّلة** مع متطلبات واضحة.
- المهام الحساسة (نشر، دفع، حذف، التزامات) تتطلب موافقة.

## التشغيل المحلي

```bash
cd nada-sovereign
npm install
env -u DATABASE_URL npm run dev
```

الهوية محاكاة محلياً عبر `cursor/identity.dev.ts` (ليست تسجيل دخول حقيقي).

## البناء

```bash
env -u DATABASE_URL npm run build
env -u DATABASE_URL npm test
```

## الأوامر الرئيسية

`/BUILD` `/EXECUTE` `/SCAN` `/AUDIT` `/REPAIR` `/VERIFY` `/RESEARCH` `/OPTIMIZE` `/BACKUP` `/ROLLBACK` `/MONITOR` `/REPORT` `/STOP`

## الأسرار الاختيارية

| المتغير | الاستخدام |
| --- | --- |
| `X_BEARER_TOKEN` | قراءة استخبارات X داخل التطبيق |
| `GITHUB_TOKEN` | قراءة حالة المستودع |
| `YOUTUBE_API_KEY` | تحليلات يوتيوب |
| `META_ACCESS_TOKEN` | إنستغرام/ميتا |
| `EMAIL_API_TOKEN` | البريد |
| `ADS_API_TOKEN` | الإعلانات |
| `GOOGLE_SEARCH_CONSOLE_TOKEN` | Google SEO |
| `BING_WEBMASTER_TOKEN` | Bing SEO |

`DATABASE_URL` يُوفَّر تلقائياً عند النشر مع Postgres على منصة التطبيق.

## النشر

يُنشر مجلد `nada-sovereign` كتطبيق خاص (Private) مع قاعدة Postgres وهوية Cursor. اختر **Private** عند التأكيد حتى تبقى البيانات التنفيذية غير عامة.
