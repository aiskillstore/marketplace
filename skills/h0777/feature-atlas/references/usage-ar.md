# دليل Feature Atlas 0.3.2

ابدأ من مجلد المشروع المصرّح لك بفحصه. خريطة Markdown تسجل قرارات المنتج، والفهرس يصف علاقات الكود داخل النطاق المحدد. تبقى نتائج الاختبار المستوردة منفصلة عن الاثنين. وجود علاقة بين دالتين لا يثبت أن التطبيق يعمل.

## تحقق من المحرّك قبل تشغيله

حزمة المهارة من دليل المهارات تتضمن التعليمات والدليل والترخيص فقط. يحتاج التحليل إلى محرّك منفصل. إذا كنت تملك نسخة موثوقة سبق التحقق منها، استخدم المسار المطلق لمشغّلها خارج المشروع. يُقصد بالأمر `feature-atlas` في الأمثلة هذا المشغّل. تجنّب تشغيل أي نسخة من داخل المشروع الذي تفحصه.

للتثبيت الأول اختر حزمة نظامك من [إصدار 0.3.2](https://github.com/H0777/feature-atlas/releases/tag/v0.3.2). قبل فكّها أو تشغيل أي ملف منها، نفّذ أمر نظامك في مجلد الحزمة باستخدام أداة GitHub CLI الموثوقة.

على macOS وLinux

```sh
gh attestation verify feature-atlas-0.3.2.tar.gz --repo H0777/feature-atlas --source-ref refs/tags/v0.3.2 --signer-workflow H0777/feature-atlas/.github/workflows/release.yml
```

على Windows

```powershell
gh attestation verify feature-atlas-0.3.2-windows.zip --repo H0777/feature-atlas --source-ref refs/tags/v0.3.2 --signer-workflow H0777/feature-atlas/.github/workflows/release.yml
if ($LASTEXITCODE -ne 0) { throw 'Release verification failed' }
```

توقّف إذا فشل التحقق. يطابق الأمر بصمة الحزمة مع إثبات منشئها الموقّع ووسم الإصدار ومسار البناء. للتحقق من نسخة محدّدة أضف `--source-digest` متبوعاً بمعرّف الالتزام الكامل الذي حصلت عليه من مصدر موثوق. يتطلب التحقق عبر GitHub اتصالاً بالشبكة. إذا كان جهاز التحليل معزولاً، تحقّق على جهاز موثوق ثم قارن بصمة SHA-256 بعد النقل. احفظ المحرّك في مجلد خاص مستقل. عند الشك بتغيّر ملفاته أعد التثبيت من حزمة تم التحقق منها.

## التثبيت على جهاز جديد

نفّذ الأوامر من جذر الحزمة بعد التحقق منها وفكّها. إذا أضفت المهارة من دليل خارجي، احذف `--register` وحدّد للمساعد المسار المطلق للمشغّل الموثوق.

| النظام | متطلبات المحرّك |
| --- | --- |
| macOS على Apple Silicon أو Intel | CPython 3.14 بمعمارية 64 بت مع GIL وvenv وensurepip وعزل macOS |
| Linux على ARM64 أو x86_64 | نسخة Python نفسها مع glibc 2.17 أو أحدث وlibseccomp.so.2 وتفعيل [Landlock ABI 3 أو أحدث](https://docs.kernel.org/userspace-api/landlock.html) |
| Windows 10 أو 11 | Python 3.9 أو أحدث على Windows وتوزيعة [WSL 2](https://learn.microsoft.com/windows/wsl/install) بحساب عادي تستوفي متطلبات Linux |

### macOS وLinux

فكّ حزمة `tar.gz` مع حفظ الروابط الرمزية وصلاحيات التشغيل. تتيح حزمة `libseccomp2` المكتبة المطلوبة على Debian وUbuntu. استخدم حسابك العادي.

```sh
python3.14 -IB feature-atlas/run.py install --check
python3.14 -IB feature-atlas/run.py install --register
python3.14 -IB feature-atlas/run.py doctor
```

خيار `--register` اختياري. يربط الأمر في `~/.local/bin` وملفات المهارة الثلاثة من `skills/feature-atlas` في `~/.agents/skills/feature-atlas`، ويرفض استبدال ملفات مختلفة موجودة مسبقاً. إذا لم تستخدم هذا الخيار، شغّل `./feature-atlas/bin/feature-atlas` من جذر الحزمة. إذا فعّلته، تأكد من وجود `~/.local/bin` في PATH.

### Windows عبر PowerShell

فكّ حزمة ZIP على Windows. استخدم `wsl.exe --list --verbose` لمعرفة اسم التوزيعة وإصدارها. استبدل Ubuntu باسم توزيعتك أو احذف `--distro Ubuntu` لاستخدام التوزيعة الافتراضية. يحتاج الضيف إلى `/usr/bin/python3` من الإصدار 3.9 فأحدث وإلى `python3.14` في `/usr/bin` أو `/usr/local/bin`.

```powershell
py -3 -IB .\feature-atlas\run.py --distro Ubuntu install --check
py -3 -IB .\feature-atlas\run.py --distro Ubuntu install
py -3 -IB .\feature-atlas\run.py --distro Ubuntu doctor
py -3 -IB .\feature-atlas\run.py --distro Ubuntu trace --root '.\examples\booking' --scope src --feature confirm-booking
```

يشغّل Windows المحرّك في مجلد خاص داخل WSL 2. يمكنك تحديد المشروع بمسار مثل `C:\Projects\Booking` أو مسار Linux مطلق. إذا رفض نظام ملفات القرص المشترك عمليات القفل أو التحقّق من المسارات، استخدم نسخة المشروع داخل نظام ملفات Linux. مرّر المسارات التابعة للمشروع بصيغة `src/notices.py`. يظل تسجيل المهارة في أدوات Windows يدوياً. استخدم المجلد `skills/feature-atlas` كاملاً بما فيه ملف الترخيص وحدّد للمساعد المسار الموثوق للمشغّل.

### التحقق والتشغيل دون إنترنت

يختار المثبّت ملف الاعتماد وفق النظام والمعالج ويتحقق من بصمات الحزم ويجرّب تتبّع الحجز. يحتاج التثبيت الأول إلى PyPI، أو مرّر `--wheelhouse DIR` بعد `install` إذا كانت لديك الحزم الموافقة لملف القفل. يحتاج Windows حزم Linux الخاصة بمعمارية التوزيعة. لا يتطلب التحليل اتصالاً بالشبكة. تحتاج مقارنة التغييرات إلى Git، ويُبنى محلّل Dart الدلالي الاختياري على نظام تشغيل المحرّك نفسه.

بعد التثبيت تأكد من تطابق إصدار المهارة والمحرك مع `0.3.2` ومن أن `ok` تساوي `true`. يفحص `doctor` بيئة التشغيل دون فحص المشروع ولا يثبت أصالة الحزمة. يعرض في `target` النظام والمعالج، وفي `sandbox_detail` نتيجة اختبار العزل داخل عملية مؤقتة. إذا فشل الاختبار، استخدم نظاماً يوفّر العزل المطلوب. تعمل أداة Markdown المستقلة `scripts/map.py` مع Python 3.9 أو أحدث دون محرّك التحليل.

## مثال الحجز على جهاز التثبيت

ابدأ من جذر الحزمة الموثوقة.

```sh
DEMO="$(pwd -P)/examples/booking"
feature-atlas check --root "$DEMO"
feature-atlas trace --root "$DEMO" --feature confirm-booking --scope src --bindings feature-atlas-symbols.json --mermaid
feature-atlas impact --root "$DEMO" --file src/notices.py --scope src --depth 3
feature-atlas health --root "$DEMO" --scope src --bindings feature-atlas-symbols.json --format html
```

في نسخة المستودع استخدم `examples/booking` مكان متغير `DEMO` ومشغّل `./feature-atlas/bin/feature-atlas` من جذرها. يتتبّع المثال استدعاء `confirm_booking()` لدالة `send_notice()`. يظهر `notice-delivery` مباشرة، ثم `confirm-booking` على بعد علاقة واحدة. يبقى `reminder-plan` مقترحاً مرتبطاً بالحجز في الخريطة فقط. لا يرسل المثال أي إشعار حقيقي.

## مشروعك

راجع دليل المشروع أولاً. حدّد `--root` كمسار فعلي بلا روابط رمزية. اختر ملفات أو مجلدات الكود المسموح بها عبر `--scope`، وكرّر الخيار عند الحاجة. استبعد مجلد المستخدم وبيانات العملاء والنسخ الاحتياطية وملفات الأسرار. لا تُنشئ خريطة إضافية لمشروع عنده خريطة بالفعل.

```sh
feature-atlas index --root "$PWD" --scope src
feature-atlas read --root "$PWD" --project demo --map FEATURES.md
feature-atlas search --root "$PWD" --project demo --map FEATURES.md --query 'حجز' --scope src
```

يمكن استعمال `index` دون خريطة. لو كان عندكم ملف `feature-atlas.json` معتمد في جذر المشروع، مثلاً `{"version":1,"project":"demo","map":"FEATURES.md"}`، لا تحتاج تكرار `--project` و`--map`. الأمثلة التالية تفترض وجود هذا الملف. البحث والتتبّع دون نطاق يقرآن الخريطة فقط.

## فحص الروابط ومقارنة التغييرات

```sh
feature-atlas health --root "$PWD" --scope src --bindings feature-atlas-symbols.json
feature-atlas health --root "$PWD" --scope src --limit 20 --offset 0
```

افحص `counts` لجميع الميزات و`features` للصفحة الحالية. يعني `missing_source` أن الملف الأساسي مفقود. يعني `outside_scope` أن الملف خارج النطاق، و`unindexed_target` أن المحلّل لم يفهرسه. يشير `line_changed` إلى تطابق الاسم والنوع في موضع آخر. افحص `suggested_line` يدوياً قبل تعديل الربط. عند التباس الأسماء لا تعتمد أي ربط تلقائي. `unmatched_bindings` يبيّن تعارض ملف الرموز مع الخريطة.

لحفظ حالة سابقة في ملف جديد داخل المشروع بموافقة صاحبه، ثم مقارنتها بعد التعديل، استخدم نفس المجلد ومحرك التحليل والملفات المختارة وخيارات الربط. لا ترفع ملف المقارنة إلى المستودع تلقائياً.

```sh
( set -C; umask 077; feature-atlas health --root "$PWD" --scope src --snapshot > before.json )
feature-atlas health --root "$PWD" --scope src --baseline before.json
```

تضم اللقطة معرّفات الميزات والبصمات والحالات دون نص المصدر أو رمز الكتابة. يبين `comparison` الميزات المضافة والمحذوفة وتغييرات السجلات والمصادر والاختبارات. تبقى اللقطة معلومة محلية يقدّمها المستخدم. غياب تقرير حديث لا يثبت زوال فشل سابق.

## ربط الميزة بملفات ودوال

يظل الإصدار 1 مقبولاً لربط رمز بالملف الأساسي. الإصدار 2 يسمح بتكرار معرّف الميزة لعدة دوال أو ملفات. ضع ملف الربط في جذر المشروع ومرّره صراحةً عبر `--bindings`. يبقى المصدر الأساسي مشمولاً إن لم يرد في القائمة. يخضع الملف لحد 500 صف و64 KiB.

```json
{"version":2,"bindings":[
  {"feature":"confirm-booking","file":"src/booking.py","label":"confirm_booking()","kind":"callable","line":3},
  {"feature":"confirm-booking","file":"src/checkout.py"}
]}
```

راجع الأسماء والنوع والسطر من فهرس مشروعك. ملف `src/checkout.py` توضيحي. للاستعلام عن دالة محددة استخدم `impact --file src/booking.py --symbol 'confirm_booking()' --line 3` مع النطاق وملف الربط. تظل الميزات ذات الروابط القديمة ضمن الاحتمالات باسم `stale_binding_features`. لا تُعدّ مطابقة دقيقة. احتفظ بأعداد المرشّحات الكاملة عند اختصار العرض.

## تحليل الأثر واقتراح الاختبارات

```sh
feature-atlas impact --root "$PWD" --file src/notices.py --scope src --depth 3
feature-atlas impact --root "$PWD" --diff main..HEAD --scope src --depth 2 --limit 20 --offset 0
```

- يتراوح `--depth` من 1 إلى 5. تعرض `impact_paths` مساراً قصيراً لكل ميزة مع اتجاه العلاقات ودرجة الثقة المستخرجة. يبحث المحرّك في الاتجاهين. افصل هذا الأثر المحتمل عن روابط المنتج وعن نتائج التنفيذ.
- فرق Git يحتاج جذر المستودع ونسختين محفوظتين محلياً ونطاقاً مطابقاً لملفات `HEAD`. لا تعدّل النسخة أثناء الاستعلام. لا يسترجع الرسم الحالي علاقات الكود المحذوف. تابع `next_offset` للصفحات وراجع أعداد الملفات المستثناة والمحجوبة.
- يرتّب `test_plan` الاختبارات الفاشلة أولاً، ثم يقترح مراجعة الاختبارات المرتبطة أو إنشاء اختبار يمنع عودة الخلل. `no_imported_results` يعني أن التقرير لا يوفّر نتائج لهذه الميزة. يمكن أن تكون الاختبارات موجودة خارج النطاق.
- أضف `--test-results report.json` إلى `trace` أو `impact` أو `health`. استخدم `graph.fingerprint` و`map.checkout_id` من `index` لنفس النسخة والنطاق والمحلّل. الملف المحدد صراحةً يقبل 500 نتيجة بحد أقصى. لا تختصر `--limit` نتائج الاختبارات ذات الصلة حتى عندما يكون الملف خارج الصفحة الحالية. الحالات المقبولة `passed` و`failed` و`skipped`. الأداة لا تشغّل الاختبارات ولا تصادق عليها.

```json
{"version":1,"scope_fingerprint":"<fingerprint>","checkout_id":"<checkout_id>","runs":[{"feature":"confirm-booking","test":"test_confirmation","file":"src/test_booking.py","status":"failed"}]}
```

استبدل القيم المؤقتة بالبصمات الفعلية. يُطبع التقرير على المخرج القياسي بصيغة JSON أو HTML محلي بلا سكربتات عبر `--format html`. لا تشارك أسماء المشاريع ومسارات الملفات ونتائج الاختبارات خارج نطاق الصلاحية.

## Dart وFlutter والفهرسة التدريجية

```sh
feature-atlas index --root "$PWD" --scope lib --dart-analyzer --dart-package booking_app
feature-atlas impact --root "$PWD" --scope lib --file lib/app.dart --depth 2 --dart-analyzer --dart-package booking_app
```

استخدم اسم الحزمة الحقيقي عند استيراد ملفاتها بصيغة `package:booking_app/`. يمكن حذف `--dart-package` عند استخدام مسارات نسبية. محلّل Dart المحلي يربط تعريفات واستدعاءات ضمن المصادر المحددة ومكتبات SDK. قد تغيب الاستدعاءات الديناميكية أو التابعة لحزم Flutter الخارجية. من دون `--dart-analyzer` يستخدم Graphify تعابير نمطية محدودة. احتفظ بتحذيرات التحليل في كل الحالات.

تتوفر الفهرسة البنيوية أيضاً لـ Python وJavaScript وTypeScript وGo وRust وSwift وKotlin. افحص `files_reused` و`files_reparsed` و`rebuild_strategy`. يعيد المحرك استخدام معلومات الملفات المؤهلة غير المتغيّرة ثم يربط النطاق من جديد. قد يحتاج إلى إعادة تحليل كاملة عند تغيّر قائمة الملفات أو ظهور تحذيرات. يعيد تحليل JavaScript وTypeScript وملفات Dart الدلالية بعد تغيّر النطاق. الحد 64 نطاقاً و1000 ملف و1 MiB للملف و16 MiB للإجمالي.

## حماية الملفات المؤقتة

يحتفظ المحرّك بالفهرس المحلي في `~/.cache/feature-atlas/v1/`. يقيّد مجلدات الفهرس بالحساب الحالي (0700) وملفات الفهرس بصلاحية 0600. تكون ملفات المصدر المنسوخة للقراءة فقط (0400). استخدم حسابات نظام منفصلة للمشاريع التي تختلف صلاحياتها، فبرامج الحساب الواحد تتشارك صلاحيات الملفات.

عند توقف الفهرسة المفاجئ تحذف عملية مستقلة نسخة المصدر المؤقتة. إذا انقطع التيار أو توقفت العمليتان معاً، شغّل `feature-atlas cleanup` بعد موافقة المستخدم. يفحص الأمر مجلدات التخزين المؤقت الخاصة بهذا الحساب دون فتح أي مشروع. يحذف بقايا التحليل والكتابة المؤقتة فقط ويحتفظ بالفهارس المحفوظة والخرائط. يبيّن `removed` عدد العناصر المحذوفة و`busy` عدد الفهارس المشغولة و`failed` عدد حالات الفشل. أعد المحاولة بعد انتهاء العمليات المشغولة، ولا تحذف ملفات القفل يدوياً.

## إصلاح خريطة بعد نقل ملفات

يواصل `read` و`trace` العمل عند فقدان ملف، ويظل `check` صارماً. راجع الاقتراحات يدوياً. يوضّح المثال معاينة نقل ملف الإشعارات إلى `src/dispatch.py` بعد التأكد من المسار.

```sh
printf '%s\n' '{"notice-delivery":"src/dispatch.py"}' | feature-atlas repair --root "$PWD" --scope src
```

لا تحفظ المعاينة شيئاً في الخريطة. مرّر معرّف كل ميزة فقدت مصدرها ومسارها البديل المفهرس. عند موافقة الكاتب المخوّل، كرّر الأمر بنفس المدخلات مع `--writer-approved --expect TOKEN` مستخدماً قيمة `token` من قراءة حديثة. يضيف المحرك مراجعة لكل سجل في عملية حفظ واحدة، ويحافظ على التاريخ والروابط. راجع ملف الرموز بشكل منفصل، ثم شغّل `check` و`health`.

## كتابة السجلات

اقرأ تعليمات الكاتب والخريطة الفعلية قبل `init` أو `apply` أو `sync`. كل كتابة تحتاج تفويضاً مسبقاً و`--writer-approved --expect TOKEN` من نفس أمر `read` ونفس المسار حتى عند غياب الملف. لا تستخدم `missing` أو `map_digest` أو رمز أداة الخارطة الأصلية.

مرّر السجل الكامل مع الروابط المحتفظ بها على stdin. يستعمل الكاتب `sync` مع نطاق يضم ملف الدليل لحالة `source`. استعمل `apply` لسجل المنتج فقط. لا تتجاوز فشل الفهرسة. عند `scope_changed_after_write` تم حفظ الخريطة وتعذّر تأكيد الكود بعدها. افحص المسار وشغّل `trace` مجدداً دون تكرار الحفظ. راجع أي تعارض ولا تمسح قفل كاتب آخر.
