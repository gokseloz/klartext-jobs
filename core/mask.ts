// Contact details are masked before the posting leaves the browser. Recruiter
// emails and phone numbers are personal data, and the analysis doesn't need them.

export const EMAIL_MASK = '[email]';
export const PHONE_MASK = '[phone]';

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;

// Starts with +, 00 or 0 and has at least 8 digits, separated only by spaces,
// "/", "-" or parentheses. Dots are not separators, so dates (01.01.2027) and
// German salaries (65.000) never match; salaries also don't start with 0.
const PHONE = /(?<![\p{L}\p{N}])(?:\+|0)[\d\s/()-]{7,}\d(?!\p{N})/gu;
const MIN_PHONE_DIGITS = 8;

export function maskContacts(text: string): string {
  return text
    .replace(EMAIL, EMAIL_MASK)
    .replace(PHONE, (match) => (match.replace(/\D/g, '').length >= MIN_PHONE_DIGITS ? PHONE_MASK : match));
}
