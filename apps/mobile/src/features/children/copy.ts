import { formatAge, isMonthiversary, todayIsoDate } from '@little-moments/shared';

export function greetingFor(date: Date = new Date()): string {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 22) return 'Good evening';
  return 'Hello, night owl';
}

export function ageSentence(name: string, dateOfBirth: string, today = new Date()): string {
  const age = formatAge(dateOfBirth, todayIsoDate(today));
  if (age === 'born today') return `${name} was born today.`;
  if (age === 'arriving soon') return `${name} is arriving soon.`;
  return isMonthiversary(dateOfBirth, todayIsoDate(today)) ? `${name} is ${age} today.` : `${name} is ${age}.`;
}
