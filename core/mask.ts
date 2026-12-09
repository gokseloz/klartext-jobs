// Contact details are masked before a posting or a CV leaves the browser.
// Emails and phone numbers are personal data, and neither analysis needs them.

export const EMAIL_MASK = '[email]';
export const PHONE_MASK = '[phone]';

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;

// Starts with +, 00 or 0 and has at least 8 digits, separated only by spaces,
// "/", "-" or parentheses. Dots are not separators, so dates (01.01.2027) and
// German salaries (65.000) never match; salaries also don't start with 0.
const PHONE = /(?<![\p{L}\p{N}])(?:\+|0)[\d\s/()-]{7,}\d(?!\p{N})/gu;
const MIN_PHONE_DIGITS = 8;

// Month and year, "06/2023" or "06/23". CVs date their roles this way, and a
// range such as "06/2023 - 05/2025" has the shape and the digits of a phone
// number. A match made only of such dates is left alone.
const MONTH_YEAR = /(?<!\d)(?:0?[1-9]|1[0-2])\/(?:\d{4}|\d{2})(?!\d)/g;

const isPhone = (match: string) =>
  match.replace(/\D/g, '').length >= MIN_PHONE_DIGITS && /\d/.test(match.replace(MONTH_YEAR, ''));

export function maskContacts(text: string): string {
  return text.replace(EMAIL, EMAIL_MASK).replace(PHONE, (match) => (isPhone(match) ? PHONE_MASK : match));
}
