import { dayOf, partsOf } from './data';
import type { DateField, Words } from './data';

type Found = { number: number; why?: undefined } | { number?: undefined; why: string };

/** Turns what somebody typed into a day or a time, or says what to write instead. */
export function read(field: DateField, text: string, words: Words, page: number, near: number): Found {
  const clean = text.trim().toLocaleLowerCase(words.locale);
  return field === 'time' ? readTime(clean, words, page) : readDay(clean, words, page, near);
}

/* 14:07, 1615, 9, 2:30 pm */
function readTime(text: string, { labels, fill, time, isHalfDay }: Words, page: number): Found {
  const match = text.match(/^(\d{1,2})(?:[:. h]?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/);
  const minutes = Number(match?.[2] ?? 0);
  const half = match?.[3];
  let hours = Number(match?.[1] ?? 24);
  const isTwelve = hours > 0 && hours < 13;
  // Where a day has two halves, 2:30 is in the half that the calendar shows
  if (half ? isTwelve : isHalfDay && isTwelve) hours = (hours % 12) + (half === 'p' || (!half && page > 1) ? 12 : 0);
  else if (half) hours = 24;
  return hours < 24 && minutes < 60 ? { number: hours * 60 + minutes } : { why: fill(labels.writeTime, { example: time(14 * 60) }) };
}

/* 9 jan, Jan 9, Sat 9 January 2027, 2027-01-09, 24, tomorrow */
function readDay(text: string, words: Words, page: number, near: number): Found {
  const { labels, fill, short, today } = words;
  const example = short(dayOf(2026, 0, 9));
  const known = { today: 0, tomorrow: 1, yesterday: -1 }[text] ?? [0, 1, -1].find((away) => isWord(text, words, away));
  if (known !== undefined && today !== undefined) return check(today + known, words);

  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return build(Number(iso[3]), Number(iso[2]) - 1, Number(iso[1]), words, near);

  if (/^\d{1,2}$/.test(text)) return build(Number(text), page % 12, Math.floor(page / 12), words, near);

  const figures = text.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?\.?$/);
  if (figures) {
    const [first, second, year] = figures.slice(1).map(Number) as [number, number, number];
    // 1/9 is 9 January for one reader and 1 September for another. 24/12 can only be read in one way
    if (first < 13 && second < 13 && first !== second) return { why: fill(labels.writeMonth, { example }) };
    return build(Math.max(first, second), Math.min(first, second) - 1, year || undefined, words, near);
  }

  const dayFirst = text.match(/^(?:\p{L}+[.,]*\s+)?(\d{1,2})[.\s]*(?:de\s+)?(\p{L}+)\.?,?\s*(?:de\s+)?(\d{4}|[’']?\d{2})?(?:\s+\p{L}+\.?)?$/u);
  const monthFirst = text.match(/^(?:\p{L}+[.,]*\s+)?(\p{L}+)\.?\s*(\d{1,2})(?:,?\s+(\d{4}|[’']?\d{2}))?$/u);
  const [date, name = '', year] = dayFirst ? dayFirst.slice(1) : monthFirst ? [monthFirst[2], monthFirst[1], monthFirst[3]] : [];
  const month = monthOf(name, words);
  if (month < 0) return { why: fill(labels.writeDay, { example }) };
  const digits = Number(year?.replace(/\D/g, ''));
  return build(Number(date), month, year ? (digits < 100 ? 2000 + digits : digits) : undefined, words, near);
}

const english = 'january february march april may june july august september october november december'.split(' ');

function monthOf(name: string, { monthNames, locale }: Words) {
  if (name.length < 3) return -1;
  const start = name === 'sept' ? 'sep' : name;
  const own = english.findIndex((_, index) => (monthNames(index).toLocaleLowerCase(locale).match(/\p{L}+/gu) ?? []).some((word) => word.startsWith(start)));
  return own < 0 ? english.findIndex((month) => month.startsWith(start)) : own;
}

const isWord = (text: string, { locale }: Words, away: number) => new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(away, 'day') === text;

/** Without a year it is the nearest day that can be chosen. A closed day stays where it is and says so. */
function build(date: number, month: number, year: number | undefined, words: Words, near: number): Found {
  const { labels, fill, first, last, month: write, daysText, short } = words;
  if (month < 0 || month > 11 || !date) return { why: fill(labels.writeDay, { example: short(dayOf(2026, 0, 9)) }) };

  const dayIn = (candidate: number) => dayOf(candidate, month, date);
  const thisYear = partsOf(near).year;
  const nearest = [thisYear - 1, thisYear, thisYear + 1].sort((a, b) => Math.abs(dayIn(a) - near) - Math.abs(dayIn(b) - near));
  const best = year ?? nearest.find((candidate) => dayIn(candidate) >= first && dayIn(candidate) <= last) ?? nearest[0] ?? thisYear;

  const days = dayOf(best, month + 1, 1) - dayOf(best, month, 1);
  if (date > days) return { why: fill(labels.tooLong, { month: write(dayOf(best, month, 1)), days: daysText(days) }) };
  return check(dayIn(best), words);
}

function check(number: number, { whyNot }: Words): Found {
  const why = whyNot(number);
  return why ? { why } : { number };
}
