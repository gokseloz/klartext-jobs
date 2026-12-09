import { describe, expect, it } from 'vitest';
import { agencyVerdict, knownAgency } from './agencies';

describe('knownAgency', () => {
  it.each([
    ['Hays', 'Hays'],
    ['Hays AG', 'Hays'],
    ['Hays – Talent Solutions', 'Hays'],
    ['Michael Page Germany', 'Michael Page'],
    ['Robert Half Deutschland GmbH & Co. KG', 'Robert Half'],
    ['Templeton & Partners', 'Templeton & Partners'],
    ['GULP – experts united', 'GULP'],
    ['SOLCOM GmbH', 'SOLCOM'],
  ])('%s → %s', (company, agency) => {
    expect(knownAgency(company)).toBe(agency);
  });

  it.each([null, 'Brightwave SE', 'Haystack Software', 'Page Group Holding', 'PageUp', 'Half Moon Bay Labs', 'Nordlicht Logistics GmbH'])(
    '%s → null',
    (company) => {
      expect(knownAgency(company)).toBeNull();
    },
  );
});

describe('agencyVerdict', () => {
  const found = (quote: string | null) => quote === 'Für unseren Kunden';

  it('trusts the list over the model', () => {
    expect(agencyVerdict({ value: 'direct_employer', quote: 'We are Hays' }, ['Hays AG', null], found)).toEqual({
      value: 'recruitment_agency',
      source: 'known_list',
      name: 'Hays',
      quote: null,
      verified: true,
    });
  });

  it("checks the model's company name too", () => {
    expect(agencyVerdict({ value: 'unspecified', quote: null }, [null, 'Michael Page'], found)).toMatchObject({ value: 'recruitment_agency', name: 'Michael Page' });
  });

  it("keeps the model's quote when both agree", () => {
    expect(agencyVerdict({ value: 'recruitment_agency', quote: 'Für unseren Kunden' }, ['Hays'], found).quote).toBe('Für unseren Kunden');
  });

  it("uses the model's answer for unknown companies and checks its quote", () => {
    expect(agencyVerdict({ value: 'recruitment_agency', quote: 'Für unseren Kunden' }, ['Brightpath Personal GmbH'], found)).toEqual({
      value: 'recruitment_agency',
      source: 'model',
      name: null,
      quote: 'Für unseren Kunden',
      verified: true,
    });
    expect(agencyVerdict({ value: 'recruitment_agency', quote: 'made up' }, ['Brightpath'], found).verified).toBe(false);
    expect(agencyVerdict({ value: 'recruitment_agency', quote: null }, ['Brightpath'], found).verified).toBe(false);
  });

  it('needs no quote for a direct employer', () => {
    expect(agencyVerdict({ value: 'direct_employer', quote: null }, ['Brightwave SE'], found).verified).toBe(true);
    expect(agencyVerdict({ value: 'direct_employer', quote: 'made up' }, ['Brightwave SE'], found).verified).toBe(false);
  });
});
