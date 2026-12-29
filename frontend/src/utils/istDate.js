/**
 * Returns YYYY-MM-DD in Asia/Kolkata timezone (prevents UTC midnight off-by-one bugs between 00:00 and 05:30 IST).
 */
export function getISTDateString(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(target);
}
