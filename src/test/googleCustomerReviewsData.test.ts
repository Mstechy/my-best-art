import { describe, expect, it } from 'vitest';

import {
  isValidCustomerEmail,
  normalizeGoogleDeliveryCountry,
  normalizeGoogleDeliveryDate,
} from '@/lib/googleCustomerReviews';

describe('Google Customer Reviews data normalization', () => {
  it('normalizes supported country names and codes to ISO alpha-2 codes', () => {
    expect(normalizeGoogleDeliveryCountry(' Nigeria ')).toBe('NG');
    expect(normalizeGoogleDeliveryCountry('ng')).toBe('NG');
    expect(normalizeGoogleDeliveryCountry('not-a-country')).toBeNull();
  });

  it('returns a valid YYYY-MM-DD date without changing the calendar day', () => {
    expect(normalizeGoogleDeliveryDate('2026-10-12')).toBe('2026-10-12');
    expect(normalizeGoogleDeliveryDate('2026-10-12T23:30:00.000Z')).toBe('2026-10-12');
    expect(normalizeGoogleDeliveryDate('2027-02-30')).toBeNull();
    expect(normalizeGoogleDeliveryDate('not-a-date')).toBeNull();
  });

  it('accepts normal customer emails and rejects incomplete values', () => {
    expect(isValidCustomerEmail(' buyer@tradibu.com ')).toBe(true);
    expect(isValidCustomerEmail('buyer@tradibu')).toBe(false);
    expect(isValidCustomerEmail('')).toBe(false);
    expect(isValidCustomerEmail(null)).toBe(false);
  });
});
