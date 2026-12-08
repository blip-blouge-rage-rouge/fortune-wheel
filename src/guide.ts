/**
 * Довідка «Як користуватися» — показується при запуску (поки користувач не вимкне) і за кнопкою «?».
 * Кожна сторінка: заголовок, іконка-символ і блоки: абзац, список або таблиця клавіш.
 */
import type { Lang } from './i18n';

export type Block =
  | { p: string }
  | { list: string[] }
  | { keys: [string, string][] };

export interface GuidePage { icon: string; title: string; blocks: Block[] }

const uk: GuidePage[] = [
  {
    icon: '🎡',
    title: 'Вітаємо в «Колесі фортуни»',
    blocks: [
      { p: 'Колесо для розіграшів, ігор, вечірок і рішень «що обрати». Працює на сайті, у Telegram і без інтернету.' },
      { p: 'Результат чесний: його обирає криптографічний генератор ще до початку анімації, а анімація лише показує його. Шанси всіх секторів однакові.' },
      { p: 'Гортайте довідку свайпом, стрілками ← → або кнопками внизу. Відкрити її знову можна кнопкою «?» угорі.' },
    ],
  },
  {
    icon: '🧭',
    title: 'Де що знаходиться',
    blocks: [
      { list: [
        'Колесо й кнопка «Крутити» — головний екран (на телефоні — угорі, на комп’ютері — ліворуч).',
        'Шапка: звук 🔊, тема ☾/☀, мова UA/EN і «?» — ця довідка.',
        '«Налаштування» — режим, тривалість, видалення сектору, музика.',
        '«Оформлення» — палітра, шрифт, стрілка, лого, фон, власні звуки.',
        '«Сектори» — що буде на колесі: додати, шаблони, імпорт, «Поділитися».',
        '«Історія сесії» — усі результати з часом і ID.',
        'Унизу сторінки — номер версії.',
      ] },
    ],
  },
  {
    icon: '✍️',
    title: 'Сектори',
    blocks: [
      { list: [
        'Додавайте по одному або «Вставити списком» — кожен рядок стає сектором.',
        '«✦ Шаблони» — готові набори (див. окрему сторінку).',
        '«Імпорт з файлу» — CSV, Excel (.xlsx) або збережене колесо (.json). Стовпець з іменами визначається сам.',
        '«▦ Google Таблиці» — вставте посилання на таблицю з доступом «усі, хто має посилання» (або опубліковану в інтернеті).',
        '«Зберегти у файл» — колесо з налаштуваннями, щоб відкрити на іншому пристрої.',
        '«Поділитися» — посилання й QR-код: хто відкриє, побачить таке саме колесо.',
        'У кожного сектору — свій колір і видалення ×. Порядок — потягніть за ⋮⋮ або кнопками ↑↓. Є «Перемішати» й «Очистити».',
        'Максимум — 100 секторів на колесі.',
      ] },
    ],
  },
  {
    icon: '🌀',
    title: 'Обертання',
    blocks: [
      { list: [
        '«Крутити», Пробіл або Enter — запуск.',
        '«Крутити струшуванням» — на телефоні колесо запускається, якщо добре струснути. Чутливість — низька / середня / висока.',
        '«■ Стоп» або Esc — екстрена зупинка. Результат не зараховується, нічого не видаляється.',
        'Тривалість — від 3 до 20 секунд (за замовчуванням 10).',
        'Інтрига: колесо до останнього тримає швидкість, а фінал щоразу інший — плавна зупинка, зупинка на самому краю або доворот із сусіднього сектору.',
        '«Видаляти сектор, що випав» — переможець зникає з колеса після закриття вікна. «↺ Повернути» — відновити.',
      ] },
    ],
  },
  {
    icon: '🎯',
    title: 'Режими: один результат',
    blocks: [
      { list: [
        'Класичне — одне обертання, один результат.',
        'Так / Ні — колесо з двох секторів для швидких рішень.',
        'Кілька переможців → «Перший обраний»: 1-ше обертання — 1 місце, 2-ге — 2 місце… Кількість задаєте самі.',
        'Кілька переможців → «До останнього»: сектори вибувають по одному, хто лишився — переміг. Записуються всі місця.',
        '«⏩ Прискорити» — проміжні обертання за секунди, інтрига лишається на фінал.',
      ] },
    ],
  },
  {
    icon: '👥',
    title: 'Режими: команди й кілька коліс',
    blocks: [
      { list: [
        'Команди — від 2 до 10 команд, розміри відрізняються не більше ніж на одного. «Обертаннями» — колесо обирає по одному й роздає по колу; «Миттєво» — усі одразу.',
        'Кілька коліс — до 4 коліс зі своїми секторами й назвами (наприклад «Хто / Що робить / Скільки»).',
        '«Крутити всі» — разом, або кожне окремо кнопкою під ним.',
        'Колеса редагуються на вкладках у картці «Сектори»: перейменувати, додати «+ Колесо», видалити.',
      ] },
    ],
  },
  {
    icon: '✦',
    title: 'Шаблони',
    blocks: [
      { p: 'Готові набори секторів. Їх можна додати до поточних або замінити ними все, а потім редагувати.' },
      { list: [
        'Числа від 1 до N — номерки для розіграшу.',
        'Монетка · Кубик (1–6).',
        'Правда чи дія · Фанти — для вечірки.',
        'Що поїсти · Що подивитися.',
        'Дні тижня · Літери абетки.',
      ] },
      { p: 'Поки сектори збігаються з шаблоном, у картці «Сектори» видно його назву.' },
    ],
  },
  {
    icon: '🏆',
    title: 'Результат і картинки',
    blocks: [
      { list: [
        'Після обертання — вікно з переможцем (або таблицею місць, командами, результатами коліс).',
        '«Картинка: допис» (1080×1350) і «Картинка: сторіс» (1080×1920) — з колесом, результатом, датою й ID. На телефоні відкриється меню «Поділитися».',
        '«Історія сесії» зберігає всі результати до закриття застосунку.',
        'Позначка «без серверної перевірки» означає, що результат обрано на цьому пристрої. Перевірка через сервер з’явиться згодом.',
      ] },
    ],
  },
  {
    icon: '🎨',
    title: 'Оформлення і звук',
    blocks: [
      { list: [
        'Палітри або власний колір кожного сектору.',
        'Шрифт — змінює колесо, увесь сайт і картинки.',
        'Стрілка — 5 форм. Лого в центрі колеса. Фон — колір або зображення.',
        'Фонова музика: «Вимк.», «Під час обертання» або «Завжди»; окремо гучність музики й ефектів.',
        'Власні звуки: музика, клацання, фанфари (MP3, OGG, WAV, M4A).',
        'Лого, фон і звуки зберігаються лише на цьому пристрої.',
      ] },
    ],
  },
  {
    icon: '⌨️',
    title: 'Гарячі клавіші',
    blocks: [
      { keys: [
        ['Пробіл / Enter', 'Крутити (усі колеса)'],
        ['Esc', 'Екстрена зупинка або закрити вікно'],
        ['Tab', 'Перехід між кнопками й полями'],
        ['← / →', 'Гортати цю довідку'],
      ] },
      { p: 'На телефоні все те саме робиться кнопками.' },
    ],
  },
  {
    icon: '📱',
    title: 'Telegram і робота без інтернету',
    blocks: [
      { list: [
        'У Telegram колесо відкривається через бота @fortune_wheel_bot — кнопка «Колесо» біля поля вводу.',
        'Telegram на телефоні не дає зберігати картинки із застосунків: після «Картинка: допис / сторіс» натисніть «Відкрити в Safari» (або в браузері) — там картинку можна зберегти чи поділитися нею.',
        'На телефоні сайт можна «Додати на головний екран» — він відкриватиметься як застосунок.',
        'Після першого відкриття колесо працює й без інтернету.',
        'Нова версія застосовується сама при відкритті або кнопкою «Оновити» внизу.',
        'Сектори й налаштування зберігаються на вашому пристрої.',
      ] },
      { p: 'Готово! Гарних розіграшів 🎉' },
    ],
  },
];

const en: GuidePage[] = [
  {
    icon: '🎡',
    title: 'Welcome to Fortune Wheel',
    blocks: [
      { p: 'A wheel for giveaways, games, parties and “what should I pick” decisions. Works on the web, in Telegram and offline.' },
      { p: 'The result is fair: a cryptographic generator picks it before the animation starts; the animation only shows it. All sectors have equal chances.' },
      { p: 'Swipe, use ← → or the buttons below to page through this guide. Reopen it any time with “?” at the top.' },
    ],
  },
  {
    icon: '🧭',
    title: 'Where things are',
    blocks: [
      { list: [
        'The wheel and the “Spin” button — main area (top on phones, left on computers).',
        'Header: sound 🔊, theme ☾/☀, language UA/EN and “?” — this guide.',
        '“Settings” — mode, duration, removing the winner, music.',
        '“Appearance” — palette, font, pointer, logo, background, custom sounds.',
        '“Sectors” — what is on the wheel: add, templates, import, “Share”.',
        '“Session history” — all results with time and ID.',
        'The version number is at the bottom of the page.',
      ] },
    ],
  },
  {
    icon: '✍️',
    title: 'Sectors',
    blocks: [
      { list: [
        'Add one by one or “Paste a list” — each line becomes a sector.',
        '“✦ Templates” — ready-made sets (see the templates page).',
        '“Import from file” — CSV, Excel (.xlsx) or a saved wheel (.json). The names column is detected automatically.',
        '“▦ Google Sheets” — paste a link to a sheet shared with “anyone with the link” (or published to the web).',
        '“Save to file” — the wheel with settings, to open on another device.',
        '“Share” — a link and QR code: whoever opens it sees the same wheel.',
        'Each sector has its own colour and delete ×. Reorder by dragging ⋮⋮ or with ↑↓. There are “Shuffle” and “Clear”.',
        'Up to 100 sectors per wheel.',
      ] },
    ],
  },
  {
    icon: '🌀',
    title: 'Spinning',
    blocks: [
      { list: [
        '“Spin”, Space or Enter — start.',
        '“Shake to spin” — on a phone, a good shake starts the wheel. Sensitivity — low / medium / high.',
        '“■ Stop” or Esc — emergency stop. The result does not count, nothing is removed.',
        'Duration — 3 to 20 seconds (10 by default).',
        'Suspense: the wheel keeps its speed till the end, and the finish varies — a smooth stop, a stop right at the edge, or a slow creep from the neighbouring sector.',
        '“Remove the winning sector” — the winner disappears after you close the result. “↺ Restore” brings it back.',
      ] },
    ],
  },
  {
    icon: '🎯',
    title: 'Modes: one result',
    blocks: [
      { list: [
        'Classic — one spin, one result.',
        'Yes / No — a two-sector wheel for quick decisions.',
        'Several winners → “First picked”: 1st spin — 1st place, 2nd — 2nd place… You set how many.',
        'Several winners → “Last standing”: sectors are knocked out one by one; the last one left wins. All places are recorded.',
        '“⏩ Speed up” — intermediate spins in seconds, suspense kept for the final.',
      ] },
    ],
  },
  {
    icon: '👥',
    title: 'Modes: teams and several wheels',
    blocks: [
      { list: [
        'Teams — 2 to 10 teams, sizes differ by at most one. “By spinning” — the wheel picks one by one and deals in turn; “Instantly” — everyone at once.',
        'Several wheels — up to 4 wheels with their own sectors and names (e.g. “Who / Does what / How many”).',
        '“Spin all” together, or each one with the button under it.',
        'Wheels are edited on tabs in the “Sectors” card: rename, “+ Wheel”, delete.',
      ] },
    ],
  },
  {
    icon: '✦',
    title: 'Templates',
    blocks: [
      { p: 'Ready-made sets of sectors. Add them to the current ones or replace everything, then edit freely.' },
      { list: [
        'Numbers 1 to N — numbers for a giveaway.',
        'Coin flip · Dice (1–6).',
        'Truth or dare · Party forfeits.',
        'What to eat · What to watch.',
        'Days of the week · Alphabet letters.',
      ] },
      { p: 'While the sectors match a template, its name is shown in the “Sectors” card.' },
    ],
  },
  {
    icon: '🏆',
    title: 'Results and images',
    blocks: [
      { list: [
        'After a spin — a window with the winner (or standings, teams, wheel results).',
        '“Image: post” (1080×1350) and “Image: story” (1080×1920) — with the wheel, result, date and ID. On phones the Share menu opens.',
        '“Session history” keeps all results until you close the app.',
        '“Not server-verified” means the result was picked on this device. Server verification will come later.',
      ] },
    ],
  },
  {
    icon: '🎨',
    title: 'Appearance and sound',
    blocks: [
      { list: [
        'Palettes or a custom colour for each sector.',
        'Font — changes the wheel, the whole site and the images.',
        'Pointer — 5 shapes. Logo in the centre. Background — a colour or an image.',
        'Background music: “Off”, “While spinning” or “Always”; separate music and effects volume.',
        'Custom sounds: music, click, fanfare (MP3, OGG, WAV, M4A).',
        'Logo, background and sounds are stored on this device only.',
      ] },
    ],
  },
  {
    icon: '⌨️',
    title: 'Keyboard shortcuts',
    blocks: [
      { keys: [
        ['Space / Enter', 'Spin (all wheels)'],
        ['Esc', 'Emergency stop or close a window'],
        ['Tab', 'Move between buttons and fields'],
        ['← / →', 'Page through this guide'],
      ] },
      { p: 'On phones everything is done with buttons.' },
    ],
  },
  {
    icon: '📱',
    title: 'Telegram and offline',
    blocks: [
      { list: [
        'In Telegram the wheel opens via the @fortune_wheel_bot bot — the “Wheel” button next to the message field.',
        'Telegram on a phone doesn’t let mini apps save images: after “Image: post / story” tap “Open in Safari” (or in browser) — there you can save or share it.',
        'On a phone you can “Add to Home Screen” — it opens like an app.',
        'After the first visit the wheel works offline too.',
        'A new version applies itself on opening, or via the “Update” button at the bottom.',
        'Sectors and settings are stored on your device.',
      ] },
      { p: 'All set! Happy spinning 🎉' },
    ],
  },
];

export const GUIDE: Record<Lang, GuidePage[]> = { uk, en };
