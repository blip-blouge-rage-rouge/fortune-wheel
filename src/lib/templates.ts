/** Готові шаблони колеса (ФВ-05). Після вибору їх можна редагувати як звичайні сектори. */
import type { Lang } from '../i18n';
import { MAX_SECTORS } from './wheel';

export interface Template {
  id: string;
  name: Record<Lang, string>;
  description: Record<Lang, string>;
  /** Сектори; для «Числа» — генеруються з параметром n. */
  items: (lang: Lang, n: number) => string[];
  /** Чи має шаблон параметр кількості (2…100). */
  hasCount?: boolean;
}

/** Числа від 1 до n (2 ≤ n ≤ 100). */
export function numbers(n: number): string[] {
  const k = Math.max(2, Math.min(MAX_SECTORS, Math.floor(n) || 2));
  return Array.from({ length: k }, (_, i) => String(i + 1));
}

const L = (uk: string[], en: string[]) => (lang: Lang) => (lang === 'uk' ? uk : en);

export const TEMPLATES: Template[] = [
  {
    id: 'numbers',
    name: { uk: 'Числа від 1 до N', en: 'Numbers 1 to N' },
    description: { uk: 'Номерки для розіграшу за квитками чи коментарями', en: 'Numbers for ticket or comment giveaways' },
    items: (_lang, n) => numbers(n),
    hasCount: true,
  },
  {
    id: 'coin',
    name: { uk: 'Монетка', en: 'Coin flip' },
    description: { uk: 'Орел чи решка', en: 'Heads or tails' },
    items: (lang) => L(['Орел', 'Решка'], ['Heads', 'Tails'])(lang),
  },
  {
    id: 'dice',
    name: { uk: 'Кубик', en: 'Dice' },
    description: { uk: 'Від 1 до 6', en: '1 to 6' },
    items: () => numbers(6),
  },
  {
    id: 'truth-dare',
    name: { uk: 'Правда чи дія', en: 'Truth or dare' },
    description: { uk: 'Для вечірки', en: 'For a party' },
    items: (lang) => L(['Правда', 'Дія', 'Правда', 'Дія', 'Вибір гравця', 'Пропуск'], ['Truth', 'Dare', 'Truth', 'Dare', "Player's choice", 'Skip'])(lang),
  },
  {
    id: 'forfeits',
    name: { uk: 'Фанти', en: 'Party forfeits' },
    description: { uk: 'Веселі завдання для компанії', en: 'Fun tasks for a group' },
    items: (lang) => L([
      'Заспівай приспів улюбленої пісні',
      'Станцюй 15 секунд без музики',
      'Розкажи смішну історію з дитинства',
      'Зроби комплімент кожному',
      'Покажи пантоміму — інші вгадують',
      'Говори пошепки до наступного ходу',
      'Розкажи анекдот',
      'Зроби 10 присідань',
      'Покажи свою найкращу гримасу',
      'Назви 5 міст на одну літеру за 10 секунд',
      'Зобрази відому людину',
      'Придумай тост для компанії',
      'Розкажи скоромовку тричі без помилки',
      'Говори з акцентом до наступного ходу',
    ], [
      'Sing the chorus of your favourite song',
      'Dance for 15 seconds with no music',
      'Tell a funny childhood story',
      'Compliment everyone',
      'Mime something — others guess',
      'Whisper until your next turn',
      'Tell a joke',
      'Do 10 squats',
      'Show your best funny face',
      'Name 5 cities starting with one letter in 10 seconds',
      'Impersonate a famous person',
      'Make a toast for the group',
      'Say a tongue twister three times without a mistake',
      'Speak with an accent until your next turn',
    ])(lang),
  },
  {
    id: 'food',
    name: { uk: 'Що поїсти', en: 'What to eat' },
    description: { uk: 'Коли ніхто не може вирішити', en: 'When nobody can decide' },
    items: (lang) => L(['Піца', 'Суші', 'Бургери', 'Вареники', 'Борщ', 'Шаурма', 'Паста', 'Салат', 'Рамен', 'Готую сам(а)'], ['Pizza', 'Sushi', 'Burgers', 'Dumplings', 'Soup', 'Shawarma', 'Pasta', 'Salad', 'Ramen', 'Cook at home'])(lang),
  },
  {
    id: 'movie',
    name: { uk: 'Що подивитися', en: 'What to watch' },
    description: { uk: 'Жанр на вечір', en: 'A genre for tonight' },
    items: (lang) => L(['Комедія', 'Жахи', 'Фантастика', 'Драма', 'Бойовик', 'Мультфільм', 'Документальний', 'Детектив', 'Романтика', 'Серіал'], ['Comedy', 'Horror', 'Sci-fi', 'Drama', 'Action', 'Animation', 'Documentary', 'Mystery', 'Romance', 'A series'])(lang),
  },
  {
    id: 'weekdays',
    name: { uk: 'Дні тижня', en: 'Days of the week' },
    description: { uk: 'Коли зустрічаємося', en: 'When do we meet' },
    items: (lang) => L(['Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота', 'Неділя'], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])(lang),
  },
  {
    id: 'letters',
    name: { uk: 'Літери абетки', en: 'Alphabet letters' },
    description: { uk: 'Для ігор у слова', en: 'For word games' },
    // Українська абетка без Ь (на нього не починаються слова).
    items: (lang) => (lang === 'uk' ? 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЮЯ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').split(''),
  },
];

/**
 * Який шаблон зараз на колесі: сектори точно збігаються з шаблоном (будь-якою мовою).
 * Якщо сектори змінили — повертає null, тож позначка зникає сама.
 */
export function detectTemplate(labels: readonly string[]): { template: Template; n: number } | null {
  if (labels.length < 2) return null;
  // Конкретні шаблони перевіряємо раніше за «Числа від 1 до N» (щоб 1–6 був «Кубиком»).
  const ordered = [...TEMPLATES.filter((x) => !x.hasCount), ...TEMPLATES.filter((x) => x.hasCount)];
  for (const template of ordered) {
    for (const lang of ['uk', 'en'] as const) {
      const items = template.items(lang, labels.length);
      if (items.length === labels.length && items.every((v, i) => v === labels[i])) return { template, n: labels.length };
    }
  }
  return null;
}
