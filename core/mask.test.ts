import { describe, expect, it } from 'vitest';
import { maskContacts } from './mask';

describe('maskContacts', () => {
  it.each([
    ['Mail an jobs@firma-gmbh.de bitte', 'Mail an [email] bitte'],
    ['anna.müller@beispiel.de', '[email]'],
    ['Tel. +49 911 1234567', 'Tel. [phone]'],
    ['Tel: 0911 / 123 45-67', 'Tel: [phone]'],
    ['call 0049 (89) 12345678 today', 'call [phone] today'],
    ['Mobil 0170-1234567.', 'Mobil [phone].'],
  ])('%s', (input, expected) => {
    expect(maskContacts(input)).toBe(expected);
  });

  it.each([
    '65.000 – 85.000 € brutto',
    '65-85k EUR',
    'Start: 01.01.2027',
    'Job ID 4498891475',
    '2020-2024 bei Siemens',
    'Gehalt 0 - 100',
    'Room 0.5',
  ])('leaves "%s" alone', (input) => {
    expect(maskContacts(input)).toBe(input);
  });
});
