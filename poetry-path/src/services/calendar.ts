/** A daily calendar event with an alert. The time has no zone, so it follows the phone's clock. */
export function reminderIcs(time: string, url: string, now = new Date()): string {
  const [h = '06', m = '00'] = time.split(':');
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Poetry Path//Daily reminder//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:daily-reminder@poetry-path', `DTSTAMP:${stamp}`, `DTSTART:${date}T${h}${m}00`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY',
    'SUMMARY:5 new words are waiting', `DESCRIPTION:Open Poetry Path: ${url}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:5 new words are waiting', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
