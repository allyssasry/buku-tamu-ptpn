export const getWibDateString = (date = new Date()) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
    const wib = new Date(utcMs + 7 * 60 * 60 * 1000);
    return wib.toISOString().slice(0, 10);
  }
};

export const getWibDateDaysAgo = (days = 0) => {
  const target = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return getWibDateString(target);
};
