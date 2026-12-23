import { strings } from '../i18n';

const formatter = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(strings.locale, options);

const longDay = formatter({ weekday: 'long', day: 'numeric', month: 'short' });
const shortDay = formatter({ weekday: 'short' });
const dayTime = formatter({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const wholeOrTenth = new Intl.NumberFormat(strings.locale, { maximumFractionDigits: 1, useGrouping: false });

export const formatLongDay = (day: Date) => longDay.format(day);
export const formatShortDay = (day: Date) => shortDay.format(day);
export const formatDayTime = (time: number) => dayTime.format(time);
export const formatMinutes = (minutes: number) => wholeOrTenth.format(minutes);
