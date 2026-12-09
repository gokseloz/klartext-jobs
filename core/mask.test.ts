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
    ['+49-1573-1234567', '[phone]'],
    ['Tel. 0911/1234567', 'Tel. [phone]'],
    ['Tel. 01/2345 6789', 'Tel. [phone]'], // starts like a month/year, but the rest is digits too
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
    // Role dates in CVs
    '06/2023 - 05/2025',
    '01/2020-12/2021',
    '06/21 - 09/23',
    '06/2023 – Present',
    '10/2018 - 12/2019 Working Student',
  ])('leaves "%s" alone', (input) => {
    expect(maskContacts(input)).toBe(input);
  });
});
