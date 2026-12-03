/**
 * Telegram-бот «Колеса фортуни» (ФВ-44) — базова версія етапу Е1.
 *
 * Що робить:
 *  - /start — привітання й кнопка, що відкриває колесо як Mini App;
 *  - /help  — коротка довідка;
 *  - ставить кнопку меню «Колесо» та список команд (uk + en).
 *
 * Працює в режимі long polling: достатньо запустити на будь-якому комп'ютері з інтернетом.
 * Сервер для цього не потрібен. Токен береться лише зі змінної середовища BOT_TOKEN (файл .env),
 * у коді й у репозиторії його немає.
 */
import { Bot, InlineKeyboard, type Context } from 'grammy';

const token = process.env.BOT_TOKEN;
const webAppUrl = process.env.WEBAPP_URL ?? 'https://blip-blouge-rage-rouge.github.io/fortune-wheel/';

if (!token) {
  console.error('Не задано BOT_TOKEN. Створіть файл bot/.env за зразком bot/.env.example.');
  process.exit(1);
}

type Lang = 'uk' | 'en';
const langOf = (ctx: Context): Lang => (ctx.from?.language_code?.startsWith('en') ? 'en' : 'uk');

const TEXT = {
  uk: {
    start: (name: string) =>
      `Привіт, ${name}! 🎡\n\nЦе колесо фортуни для розіграшів, ігор і вечірок.\n` +
      `Додай учасників — вручну, списком або з файлу — і крути. Результат чесний: його обирає криптографічний генератор ще до початку анімації.`,
    open: '🎡 Відкрити колесо',
    help:
      'Як користуватися:\n' +
      '• Натисни «Відкрити колесо» або кнопку «Колесо» внизу.\n' +
      '• Додай сектори: по одному, списком або з CSV / Excel.\n' +
      '• Крути кнопкою або пробілом; «Стоп» — екстрена зупинка без результату.\n' +
      '• Після результату можна зберегти картинку для допису чи сторіс.',
    menu: 'Колесо',
    cmdStart: 'Відкрити колесо',
    cmdHelp: 'Як користуватися',
  },
  en: {
    start: (name: string) =>
      `Hi, ${name}! 🎡\n\nThis is a fortune wheel for giveaways, games and parties.\n` +
      `Add participants — one by one, as a list or from a file — and spin. The result is fair: a cryptographic generator picks it before the animation starts.`,
    open: '🎡 Open the wheel',
    help:
      'How to use:\n' +
      '• Tap “Open the wheel” or the “Wheel” button below.\n' +
      '• Add sectors one by one, as a list, or from CSV / Excel.\n' +
      '• Spin with the button or Space; “Stop” is an emergency stop with no result.\n' +
      '• After the result you can save an image for a post or a story.',
    menu: 'Wheel',
    cmdStart: 'Open the wheel',
    cmdHelp: 'How to use',
  },
} as const;

const bot = new Bot(token);

bot.command('start', async (ctx) => {
  const t = TEXT[langOf(ctx)];
  await ctx.reply(t.start(ctx.from?.first_name ?? ''), {
    reply_markup: new InlineKeyboard().webApp(t.open, webAppUrl),
  });
});

bot.command('help', async (ctx) => {
  const t = TEXT[langOf(ctx)];
  await ctx.reply(t.help, { reply_markup: new InlineKeyboard().webApp(t.open, webAppUrl) });
});

bot.catch((err) => console.error('Помилка бота:', err.error));

async function setup() {
  // Кнопка меню біля поля вводу відкриває колесо.
  await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: TEXT.uk.menu, web_app: { url: webAppUrl } } });
  // Команди: українською для uk, англійською для решти.
  await bot.api.setMyCommands([
    { command: 'start', description: TEXT.en.cmdStart },
    { command: 'help', description: TEXT.en.cmdHelp },
  ]);
  await bot.api.setMyCommands(
    [
      { command: 'start', description: TEXT.uk.cmdStart },
      { command: 'help', description: TEXT.uk.cmdHelp },
    ],
    { language_code: 'uk' },
  );
}

await setup();
const me = await bot.api.getMe();
console.log(`Бот @${me.username} запущено. Колесо: ${webAppUrl}`);
console.log('Щоб зупинити — Ctrl+C.');
void bot.start({ drop_pending_updates: true });
