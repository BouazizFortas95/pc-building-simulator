[English](README.md) | **العربية**

<div dir="rtl">

# محاكي تجميع الحاسوب

لعبة ثلاثية الأبعاد تعمل في المتصفح، وتعلّمك تجميع الحاسوب من صندوق فارغ حتى الإقلاع الأول. متاحة بالعربية والإنجليزية.

**[العب الآن في متصفحك](https://bouazizfortas95.github.io/pc-building-simulator/)**

لتغيير لغة اللعبة، افتح «الإعدادات» (Settings) ثم «اللغة» (Language).

## لقطات من اللعبة

![حاسوب ATX مكتمل التجميع](docs/screenshots/finished-build.jpg)

| | |
| --- | --- |
| ![تركيب الذاكرة](docs/screenshots/install-memory.jpg) تركيب الذاكرة | ![شرح خطأ في التركيب](docs/screenshots/error-explanation.jpg) شرح لكل خطأ |
| ![العرض المفكّك](docs/screenshots/exploded-view.jpg) عرض مفكّك | ![حاسوب Mini-ITX بتبريد مائي](docs/screenshots/mini-itx-liquid-cooling.jpg) حاسوب Mini-ITX بتبريد مائي |
| ![شاشة BIOS](docs/screenshots/bios.jpg) شاشة BIOS | ![الإقلاع الأول](docs/screenshots/first-boot.jpg) الإقلاع الأول |
| ![وضع كشف الأعطال](docs/screenshots/troubleshooting.jpg) كشف الأعطال | ![نتيجة الامتحان](docs/screenshots/examination.jpg) الامتحان |

![أكاديمية القطع](docs/screenshots/academy.jpg)

<img src="docs/screenshots/mobile-arabic.jpg" width="280" alt="واجهة الهاتف بالعربية"> <img src="docs/screenshots/mobile.jpg" width="280" alt="واجهة الهاتف بالإنجليزية">

## التشغيل

ثبّت الحزم أولًا، ثم شغّل خادم التطوير:

</div>

```
npm install
npm run dev
```

<div dir="rtl">

| الأمر | الوظيفة |
| --- | --- |
| `npm run dev` | خادم التطوير |
| `npm run build` | إنشاء ملفات الإنتاج في مجلد `dist` |
| `npm run preview` | عرض نسخة الإنتاج عبر خادم محلي |
| `npm test` | اختبارات القواعد والإقلاع والأعطال والترجمة |

يجب فتح نسخة الإنتاج عبر خادم ويب، لا كملف محلي.

## بنية المشروع

| المجلد | المحتوى |
| --- | --- |
| `src/data` | قاعدة بيانات القطع: المواصفات والمقابس والأبعاد والموصلات والحواسيب الجاهزة للتجميع |
| `src/engine` | منطق اللعبة الخالص: `rules.ts` (التركيب)، `validate.ts` (الفحص)، `boot.ts` (اختبار الإقلاع POST)، `steps.ts` (المهام)، `modes.ts` (الطلبات والأعطال)، `score.ts` (النتيجة)، `layout.ts` (المواضع) |
| `src/scene` | النماذج ثلاثية الأبعاد والكاميرا والكابلات والسحب |
| `src/ui` | القوائم والمخزون ولوحة المهمة وشاشات الإقلاع والأكاديمية |
| `src/i18n` | كل النصوص، في `en.ts` و`ar.ts` |
| `src/store` | حالة اللعبة، وتُحفظ في المتصفح |
| `src/audio` | أصوات وموسيقى مولّدة برمجيًّا |

لا تغيّر الدالة `apply(build, action)` مدخلاتها أبدًا. وتعتمد عليها معاينة الألوان والتركيب الفعلي والعروض التوضيحية والاختبارات.

## إضافة قطعة جديدة

أضف القطعة إلى `src/data/parts.ts`. يُحدَّد التوافق من مواصفاتها: المقبس ونوع الذاكرة والطول والموصلات.

## الترخيص

اللعبة منشورة بموجب [ترخيص MIT](LICENSE).

</div>
