import { describe, expect, it } from 'vitest';
import { escapeIcsText, foldIcsLine, generateIcs } from '../ics';

describe('ics generator', () => {
  it('escapes RFC 5545 special characters', () => {
    expect(escapeIcsText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
  });

  it('folds long UTF-8 lines at 75 bytes without corrupting multibyte chars', () => {
    const longChinese = `DESCRIPTION:${'宁波地铁通勤省钱提醒'.repeat(8)}`;
    const folded = foldIcsLine(longChinese);
    const lines = folded.split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    const encoder = new TextEncoder();
    for (const line of lines) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    const unfolded = lines.map((l, i) => (i === 0 ? l : l.slice(1))).join('');
    expect(unfolded).toBe(longChinese);
  });

  it('generates valid CRLF VCALENDAR with Asia/Shanghai VTIMEZONE and VALARM', () => {
    const ics = generateIcs(
      [
        {
          id: 'test-1',
          title: '领券提醒; U惠甬城',
          description: '云闪付 -> 搜索, U惠甬城\n早 7:30',
          timeHHMM: '07:30',
          rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
          alarmMinutesBefore: 5,
        },
      ],
      new Date(2026, 11, 29, 9, 0, 0)
    );
    expect(ics.includes('\r\n')).toBe(true);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('TZID:Asia/Shanghai');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
    expect(ics).toContain('SUMMARY:领券提醒\\; U惠甬城');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-PT5M');
    expect(ics).toContain('END:VCALENDAR');
  });
});
