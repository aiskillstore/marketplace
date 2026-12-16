# Археология знаний · Inbox Autopsy

<a name="russian"></a>

**Русский** · [English](#english) · Автор — [Dugoiza](https://github.com/Dugoiza)

[**Открыть разрез почты**](https://dugoiza.github.io/inbox-autopsy/ru/) · [**Try the English demo**](https://dugoiza.github.io/inbox-autopsy/)

Каждый слой — одно письмо. Внутри 568 вымышленных писем и история длиной в четыре года. Откройте два письма и проверьте связь без установки и доступа к своей почте.

Я годами не разбирал свою почту. Подписки, спам, квитанции об оплате и простая лень мешали мне понять, что к чему. А может, всё дело было в СДВГ.

Однажды я увидел красивый камень. Когда я его расколол, внутри оказались удивительные слои. В них миллионы лет жизни нашей планеты.

И тут мне почему-то пришла в голову мысль (за это, пожалуй, снова можно поблагодарить СДВГ). А что, если посмотреть на свою почту в разрезе?

Так появилась «Археология знаний». Мне хотелось упростить разбор почты и сделать его немного красивее.

## Что меня удивило

Первым делом я увидел, сколько квитанций пропустил. Вот, наверное, почему мне теперь банки не доверяют)))

А если серьёзно, больше всего меня удивили связи между письмами. Открываешь старую переписку, а у неё, оказывается, есть продолжение через несколько лет. И сидишь с мыслью «Так вот с чего всё началось!»

## Как это выглядит

[![Открыть разрез архива. Связь между семинаром 2022 года и предложением 2026 года](docs/atlas.png)](https://dugoiza.github.io/inbox-autopsy/ru/)

[Смотреть короткое видео](https://github.com/Dugoiza/inbox-autopsy/releases/download/v8.1.0/walkthrough.mp4) · [Скачать скилл для Codex](https://github.com/Dugoiza/inbox-autopsy/releases/download/v8.1.1/inbox-autopsy-v8.1.1.zip)

### Как из семинара вырос проект

В демо все письма вымышлены. **9 декабря 2026 года** Krypton Lab предлагает совместный проект. Откуда они о вас узнали?

Нажмите **«Почему связаны»** у находки «Спустя четыре года». Линия ведёт к письму от **14 мая 2022 года**. В нём предлагают организовать открытый семинар. Позже Игорь передал его материалы в Krypton Lab. Теперь можно открыть оба письма и проверить, что именно в них сказано.

## Разобрать свой архив

Скачайте [ZIP со скиллом](https://github.com/Dugoiza/inbox-autopsy/releases/download/v8.1.1/inbox-autopsy-v8.1.1.zip) и распакуйте его так, чтобы получился файл `~/.codex/skills/inbox-autopsy/SKILL.md`. Откройте новый чат в Codex. Вызовите `$inbox-autopsy` и укажите путь к разрешённому экспорту почты. Например, «Найди, как из наших семинаров выросли проекты. Покажи связанные письма за разные годы и укажи, чем подтверждается связь».

Для самостоятельного запуска из папки скилла используйте Python 3.10+ с SQLite FTS5.

```sh
python scripts/autopsy.py --path "/path/to/mail.mbox" --workdir "/path/to/private/archive" --open
```

Пример запроса для агента

> Используй $inbox-autopsy. В MBOX по указанному пути найди, как менялся проект за разные годы. Сопоставь формулировки и участников, проверь оба письма каждой пары и добавь подтверждённые темы в локальную карту. Приведи даты, ключи и короткие цитаты. Отметь, чего установить нельзя. Ничего не отправляй.

Новые письма расположены выше старых. Нажмите диапазон лет вверху, чтобы открыть любой год, в том числе отсутствующий на шкале. В плотном участке разреза увеличивается выбранное письмо и до двух соседей с каждой стороны. Номер между стрелками показывает положение письма в выбранном периоде. Нажмите его, чтобы увидеть ближайшие темы, время и отправителей.

Масштаб «Месяцы» раскрывает выбранный год, «Письма» раскрывает месяц. Щелчок по дате выделяет все письма периода с учётом фильтра. Если выбран период, колесо над разрезом переключает периоды. Если выбрано письмо, колесо переходит к соседнему письму.

Ромб на торце отмечает выбранное письмо. Под датой видно его место среди писем периода. Чем длиннее текст, тем дальше выдвигается край. Для плавного перехода между короткими и длинными письмами учитываются до двух соседей с каждой стороны. Объём свыше 600 слов на выступ не влияет. Нажмите на ромб, повторно щёлкните по слою или потяните его вправо, чтобы открыть письмо.

В поисковой карточке видно до 280 знаков отрывка. Для чтения в HTML встраивается и сам текст из индекса, до 12 000 знаков на письмо. Храните этот файл так же бережно, как саму почту. Центральная строка ищет сразу по отправителю, теме, дате, фрагменту и названиям связей. Enter открывает первое совпадение. Для поиска по полным текстам скопируйте команду под результатами.

Край пласта изгибается к дате связанного письма. Сплошная линия соединяет прямой ответ, пару, проверенную агентом, или пример из демо. Пунктир показывает возможную связь по словам или смыслу. Нажмите дату связи для перехода или «Почему связаны», чтобы сравнить отрывки. Если другая дата за пределами текущего месяца или года, выберите связанную запись в описании.

При первом импорте через $inbox-autopsy агент сам находит и сверяет пары по ключам, затем обновляет отчёт. На первом экране открывается ведущая находка со связью, если в данных есть надёжная пара. Кнопка «Находки» открывает подборку, сгруппированную по темам. Готовый HTML работает автономно. Автоматическое сравнение по словам работает локально. Поддерживается дополнительная модель эмбеддингов из локальной папки. Подробности в [инструкциях скилла](SKILL.md).

## Как устроен разрез

В разрезе глубина показывает дату, цвет — тему письма. На выступ влияет объём текста. Изгиб выбранной жилы направлен к связанному письму, а его величина зависит от промежутка между датами. Наиболее плотные участки раздвигаются для выбора. При выделении периода появляются две тонкие кромки. На ПК выдвиньте письмо вправо, чтобы открыть его.

В «Настроить породы» можно добавить свои темы, назначить камень, цвет и отделку, отобрать письма по отправителю, словам и датам. Правила по словам проверяют заголовок, видимый фрагмент и резюме. Для анализа полного текста и смысловой перегруппировки передайте агенту свою задачу и профиль. Вкладка запоминает настройки архива в локальном хранилище браузера, когда оно доступно. Чтобы перенести настройки в другую копию, используйте «Сохранить JSON» и «Загрузить JSON». Команда с `--profile` описана в [инструкции](SKILL.md).

Проверенный разбор содержит заголовок, резюме и цитату, а для пары — пояснение и выдержку из связанного письма. Личный профиль и разбор исключаются из обезличенного экспорта. Встроены русский и английский интерфейсы. Для других языков подписи готовит агент. Текст оригинала сохраняется. Старые отчёты v6 можно пересобрать из findings.json. Для отбора по адресу при наличии отображаемого имени в старом каталоге потребуется заново проиндексировать MBOX.

## Проверить на 568 синтетических письмах

Нужны Python 3.10+ с SQLite FTS5 и полная папка проекта. Запустите из её корня. Демо работает без учётной записи, сети и установки пакетов через pip.

```sh
python scripts/autopsy.py --demo --workdir output/v7/demo
```

Откройте `output/v7/demo/inbox-autopsy-report.html` в браузере или добавьте `--open` к команде. В разделе **Находки** выберите **Финансы** и найдите счёт №48. Письмо от 17 ноября 2026 года подтверждает выставление счёта на 145 000 ₽. Поступление платежа нужно сверить отдельно.

Выберите письма, откройте **Задание для ИИ** и скопируйте команду. Отчёт помещает её в буфер по вашему нажатию. Запустите команду отдельно из папки проекта или передайте её агенту, которому разрешено читать выборку. Пример для того же счёта приведён ниже.

```sh
python scripts/query_archive.py --db output/v7/demo/index.sqlite --selection 11fa3329adc23276
```

`--selection` принимает от 1 до 64 разных ключей через запятую без пробелов. JSON сохраняет порядок выборки. Если в `missing_keys` есть значения, проверьте, что `--db` указывает на индекс именно этого отчёта. Правила работы агента и остальные режимы запросов описаны в [SKILL.md](SKILL.md).

## О чём попросить агента

- «Разбери выбранные письма. Для каждого счёта выпиши дату, сумму, валюту и ключ письма. Какие платежи нужно сверить с бухгалтерией?»
- «Кому в этой переписке мы обещали ответить? Покажи фразу с обещанием, срок, если он назван, и ключ письма. Подготовь черновик напоминания здесь».
- «Найди письма про AZIMUT без массовых рассылок. Собери историю брони по датам и укажи, чем подтверждается её последний известный статус».

## Другие варианты импорта

Для каждого импорта выберите новую закрытую рабочую папку. Локальный экспорт MBOX можно обработать офлайн. Gmail CLI требует настроенной команды `gmail readonly read`. Для IMAP укажите `INBOX_AUTOPSY_IMAP_USER` и `INBOX_AUTOPSY_IMAP_APP_PASSWORD` в окружении. При чтении IMAP используются `EXAMINE` и `BODY.PEEK[]`.

```sh
python scripts/autopsy.py --source mbox --path "/path/to/mail.mbox" --workdir private/mbox --open
python scripts/autopsy.py --source gmail-cli --workdir private/gmail --open
python scripts/autopsy.py --source imap --imap-host imap.gmail.com --workdir private/imap --open
```

Для полного разбора подключённого Gmail попросите скилл обработать все письма. Он сверяет перечень идентификаторов с индексом. Черновики, корзина и спам видны при поиске и исключены из выводов о переписке. Вложения не загружаются через отдельные запросы. В локальный индекс попадает до 12 000 символов очищенного текста. При недоступности основного текста возможна короткая выдержка Gmail.

Используйте отдельную рабочую папку для каждого ящика. Если в MBOX нельзя определить ваш адрес, укажите его через `--me`. Параметр `--max` ограничивает весь импорт. Пустая папка и нераспакованный ZIP не заменят предыдущий индекс.

В меню архива проверьте охват и письма без даты. Поисковая выборка Gmail CLI или импорт с лимитом может пропустить ответ. **Ctrl/Cmd + K** ищет по выдержкам в отчёте. Для полнотекстового поиска в демоиндексе выполните следующую команду.

```sh
python scripts/query_archive.py --db output/v7/demo/index.sqlite --fts "AZIMUT OR Мюнхен" --exclude-bulk
```

Индекс, JSON и исходный HTML содержат переписку. **Скрыть личное** маскирует экран. В меню архива **Сохранить обезличенную копию** создаёт отдельный HTML. Перед передачей проверьте оставшиеся даты и связи. Передача выборки облачному агенту раскрывает ему её содержимое.

## Для небольшой команды

[Условия пилота по аудиту обязательств](PILOT.md) описывают объём настройки, совместный разбор и способ оценить пользу по выполненным действиям. Код распространяется по [лицензии MIT](LICENSE).

## Проверка проекта

Отдельную веб-версию можно собрать командой `python tools/build_demo.py` и проверить командой `python tests/public_demo.py`. Для сборки понадобится Pillow, для проверки — Playwright и Microsoft Edge. Сборщик принимает только встроенный вымышленный архив. Онлайн-демо не содержит моделей перевода, а оригиналы писем остаются на исходном языке.

```sh
python -m unittest discover -s tests -v
```

Для проверки геометрии запустите `node tests/ridge_geometry.cjs`. Для браузерных проверок нужны Playwright для Python и Microsoft Edge. После сборки демо можно проверить холодный запуск и записать прохождение. Для записи требуется FFmpeg.

```sh
python tests/startup_browser.py output/v7/demo/inbox-autopsy-report.html
python tests/walkthrough.py
```

## Материалы и шрифты

[Скан Rock 051](https://ambientcg.com/view?id=Rock051) распространяется по [CC0](https://docs.ambientcg.com/license/). Пять встроенных карт 2K передают цвет и микрорельеф породы. Фактура общая, цвет и характер бликов для разных тем задаёт WebGL2. При отсутствии WebGL2 доступен упрощённый вид Canvas 2D.

Для перевода между русским и английским в HTML встроены [Bergamot и модели Mozilla](templates/translation/SOURCES.md). Другой язык можно запросить у агента. Изображения и происхождение материалов описаны в [списке источников](templates/materials/SOURCES.md).

В заголовках используется [Tenor Sans](https://github.com/google/fonts/tree/main/ofl/tenorsans), лицензия и авторство приведены в [OFL.txt](templates/fonts/OFL.txt). В отчёт также встроен [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope). Текст лицензии SIL OFL 1.1 включён в `templates/studio/manrope.css`.

---

## English

[Русский](#russian) · **English** · By [Dugoiza](https://github.com/Dugoiza)

[**Explore 568 fictional emails in your browser**](https://dugoiza.github.io/inbox-autopsy/) · No installation or inbox access required.

**Inbox Autopsy** is a Codex skill that turns your email archive into an interactive geological cross-section. Each layer is a message. Follow a connection across years, then open the original emails to see how the story unfolded.

[Watch the 32-second demo](https://github.com/Dugoiza/inbox-autopsy/releases/download/v8.1.0/walkthrough.mp4) · [Download the Codex skill](https://github.com/Dugoiza/inbox-autopsy/releases/download/v8.1.1/inbox-autopsy-v8.1.1.zip)

### How it started

For years, I let my inbox pile up. Between the newsletters, spam, payment receipts and my own laziness, I’d lost track of what was what. Or maybe it was just my ADHD.

One day I found a beautiful rock. I split it open, and there they were, these incredible layers with millions of years of Earth’s history packed into them.

And for some reason (I guess I can thank my ADHD again), that got me thinking. What would my inbox look like if I could cut it open like that?

That’s how Inbox Autopsy came about. I wanted to make going through my mail a little easier and a little more beautiful.

### What surprised me

The first thing I noticed was how many bills I’d missed. I guess that explains why the banks don’t trust me anymore. :)

Seriously, though, what surprised me most was how the messages fit together. You open an old conversation and discover that it picked up again years later. And there you sit, thinking, “Oh, so *that’s* how it all started!”

### How a workshop led to a project

All the emails in the demo are fictional. On **December 9, 2026**, Krypton Lab invites you to work on a project together. How did they hear about you?

Open the connections under **Four years later**. In the Russian-language video, the button reads **«Почему связаны»**. Follow the line back to **May 14, 2022**, when someone proposed a workshop. Igor later shared the workshop materials with Krypton Lab. Open both messages to see what each one actually says.

### Explore your archive

[Download the ZIP](https://github.com/Dugoiza/inbox-autopsy/releases/download/v8.1.1/inbox-autopsy-v8.1.1.zip) and extract it so the skill file is at `~/.codex/skills/inbox-autopsy/SKILL.md`. Open a new Codex chat, invoke `$inbox-autopsy` and point it to a mail export you have permission to use. Try asking, “Which of our workshops led to projects? Show me messages from different years and the evidence connecting them.”

To run the tool yourself, open the skill directory and use Python 3.10 or later with SQLite FTS5.

```sh
python scripts/autopsy.py --path "/path/to/mail.mbox" --workdir "/path/to/private/archive" --open
```

Here’s a more detailed prompt for the agent.

> Use $inbox-autopsy to trace how the project changed over the years in the MBOX file I specified. Compare the wording and the people involved. Check both messages in each pair and add verified topics to the local map. Include dates, message keys and short quotes. Tell me what you couldn’t establish. Don’t send anything.

#### Navigate the layers

Newer messages sit above older ones. Click the year range at the top to open any year, including years that don’t fit on the timeline. In dense sections, the selected message and up to two neighbors on either side spread apart. The number between the arrows shows your position in the current period. Click it to see nearby subjects, times and senders.

Choose **Months** to explore a year or **Messages** to explore a month. Click a date to select every message in that period that matches the current filter. Scroll over the cross-section to move between periods. Select an individual message and the same gesture moves between messages.

The diamond on the edge marks your selection. The counter below the date shows where it falls in the period. Longer messages extend farther out. The shape takes up to two neighboring messages on each side into account to smooth out abrupt changes. Length stops affecting the shape after 600 words. To open a message, click the diamond, click the selected layer again or drag it to the right.

#### Search and follow connections

Search results show excerpts of up to 280 characters. For reading, the HTML file also embeds up to 12,000 characters of indexed text per message. **Protect this file as carefully as your inbox.**

The search bar looks through senders, subjects, dates, excerpts and connection labels as you type. Press Enter to open the first match. For full-text search, copy the command below the results.

The edge bends toward the date of a related message. A solid line marks a direct reply, a pair verified by the agent or a demo example. A dotted line suggests a possible connection based on wording or meaning. Click the date to jump to the other message, or open the connection details to compare excerpts. If the other date falls outside the current month or year, select the related message in the description.

On the first import through `$inbox-autopsy`, the agent finds pairs, checks them against their message keys and updates the report. When there’s a reliable match, the report opens on a featured finding. **Findings** groups the rest by topic. The finished HTML works offline. Keyword matching runs locally, and you can also use an embedding model from a local directory. See the [skill instructions](SKILL.md).

### How to read the cross-section

Depth represents the date, color represents the topic, and the length of the protruding edge reflects the length of the message. The selected layer bends toward its related message. The farther apart the dates are, the greater the bend. Dense areas spread apart to help you pick one message. Two thin edges mark a selected period. On desktop, drag a message to the right to open it.

In **Customize minerals**, add topics, choose a mineral, color and finish, and filter by sender, keyword or date. Keyword rules check the subject, visible excerpt and summary. To analyze full messages or regroup them by meaning, give the agent your instructions and profile. The browser remembers settings for each archive when local storage is available. Use **Save JSON** and **Load JSON** to move settings between copies. The [skill instructions](SKILL.md) cover the `--profile` option.

A verified review includes a title, summary and quote. For a pair, it also explains the connection and quotes the related message. The anonymized export excludes your personal profile and reviews. Russian and English are built in. The agent can prepare interface labels for other languages. Messages keep their original wording. You can rebuild v6 reports from `findings.json`. If an older index stores a sender’s display name without a separate address, reindex the MBOX to filter by address.

### Try the demo with 568 synthetic emails

You’ll need the full project directory and Python 3.10 or later with SQLite FTS5. Run this command from the project root. The demo works offline without an account or additional pip packages.

```sh
python scripts/autopsy.py --demo --workdir output/v7/demo
```

Open `output/v7/demo/inbox-autopsy-report.html` in your browser or add `--open` to the command. Under **Findings**, choose **Finance** and look for invoice #48. The email dated November 17, 2026 confirms that an invoice for ₽145,000 was issued. Whether the payment arrived still needs to be checked.

Select messages, open **AI task** and click to copy the command. Run it from the project directory or give it to an agent authorized to read the selection. Here’s the command for that invoice.

```sh
python scripts/query_archive.py --db output/v7/demo/index.sqlite --selection 11fa3329adc23276
```

`--selection` accepts 1 to 64 distinct keys separated by commas without spaces. The JSON output preserves your selection order. If `missing_keys` contains entries, make sure `--db` points to the index for this report. See [SKILL.md](SKILL.md) for agent instructions and other query modes.

### What to ask the agent

- “Review the selected messages. For each invoice, list the date, amount, currency and message key. Which payments should I check with accounting?”
- “Who did we promise to get back to? Quote each promise, include any deadline and give me the message key. Draft a reminder here in the chat.”
- “Find messages about AZIMUT, excluding bulk mail. Reconstruct the booking history in date order and show the evidence for its last known status.”

### Other import options

Use a new private working directory for each import. A local MBOX export works offline. Gmail CLI requires a configured `gmail readonly read` command. For IMAP, set the `INBOX_AUTOPSY_IMAP_USER` and `INBOX_AUTOPSY_IMAP_APP_PASSWORD` environment variables. The IMAP reader uses `EXAMINE` and `BODY.PEEK[]`.

```sh
python scripts/autopsy.py --source mbox --path "/path/to/mail.mbox" --workdir private/mbox --open
python scripts/autopsy.py --source gmail-cli --workdir private/gmail --open
python scripts/autopsy.py --source imap --imap-host imap.gmail.com --workdir private/imap --open
```

To review an entire connected Gmail account, ask the skill to process all messages. It checks the list of message IDs against the index. Drafts, trash and spam remain searchable but are excluded from findings. The tool makes no separate requests for attachments. The local index stores up to 12,000 characters of cleaned text per message. When the body is unavailable, Gmail may provide only a short snippet.

Keep each mailbox in its own working directory. If your address can’t be inferred from the MBOX, specify it with `--me`. The `--max` option limits the entire import. An empty folder or an unextracted ZIP won’t replace your previous index.

Open the archive menu to check coverage and undated messages. A filtered Gmail CLI search or a limited import may miss a reply. **Ctrl/Cmd + K** searches excerpts in the report. To search the full demo index, run the following command. The sample uses the Russian spelling of Munich found in the demo.

```sh
python scripts/query_archive.py --db output/v7/demo/index.sqlite --fts "AZIMUT OR Мюнхен" --exclude-bulk
```

**Privacy.** The index, JSON files and original HTML contain email content. **Hide personal details** masks the screen only. Choose **Save anonymized copy** in the archive menu to create a separate HTML file. Check the remaining dates and connections before sharing it. Sending a selection to a cloud agent gives that agent access to its contents.

### For small teams

The [pilot guide in Russian](PILOT.md) describes setup, a joint review of outstanding commitments and how to measure the value of the review by tracking actions taken. The code is available under the [MIT License](LICENSE).

### Run the tests

Build the standalone web demo with `python tools/build_demo.py` and test it with `python tests/public_demo.py`. The build needs Pillow and accepts only the bundled fictional mailbox. Browser tests use Playwright and Microsoft Edge. The web demo omits the translation models and preserves the original language of the messages.

```sh
python -m unittest discover -s tests -v
```

Run `node tests/ridge_geometry.cjs` to check the geometry. Browser tests require Playwright for Python and Microsoft Edge. Once you’ve built the demo, you can measure cold startup and record a walkthrough. Recording requires FFmpeg.

```sh
python tests/startup_browser.py output/v7/demo/inbox-autopsy-report.html
python tests/walkthrough.py
```

### Materials and fonts

The [Rock 051 scan](https://ambientcg.com/view?id=Rock051) is available under [CC0](https://docs.ambientcg.com/license/). Five embedded 2K maps capture the rock’s color and surface detail. WebGL2 uses a shared texture and varies the tint and highlights by topic. A simplified Canvas 2D view is available when WebGL2 is unavailable.

The report embeds [Bergamot and Mozilla models](templates/translation/SOURCES.md) for translation between Russian and English. Ask the agent for other languages. See the [material credits](templates/materials/SOURCES.md) for image sources.

Headings use [Tenor Sans](https://github.com/google/fonts/tree/main/ofl/tenorsans). See [OFL.txt](templates/fonts/OFL.txt) for credits and licensing. The report also embeds [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope). Its SIL Open Font License 1.1 is included in `templates/studio/manrope.css`.

[Вернуться к русской версии](#russian)
