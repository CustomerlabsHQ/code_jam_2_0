// Small runtime checks for data crossing the API boundary.
// Each reader adds a line to `issues` instead of throwing, so a caller sees every problem at once.

import { AppError } from './errors.ts';

export type Fields = Record<string, unknown>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CURRENCY = /^[A-Z]{3}$/;

export function asFields(value: unknown): Fields | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Fields;
}

/** Runs `read` over a JSON body and throws `invalid_request` listing every issue found. */
export function parseBody<T>(body: unknown, read: (fields: Fields, issues: string[]) => T): T {
  const fields = asFields(body);
  if (!fields) throw new AppError('invalid_request', 'The request body is not valid', ['body must be a JSON object']);
  const issues: string[] = [];
  const parsed = read(fields, issues);
  if (issues.length > 0) throw new AppError('invalid_request', 'The request body is not valid', issues);
  return parsed;
}

export function readText(fields: Fields, name: string, issues: string[], maxLength = 200): string {
  const value = fields[name];
  if (typeof value !== 'string' || value.trim() === '') {
    issues.push(`${name} must be a non-empty string`);
    return '';
  }
  if (value.trim().length > maxLength) {
    issues.push(`${name} must be at most ${maxLength} characters`);
    return '';
  }
  return value.trim();
}

export function readInteger(fields: Fields, name: string, issues: string[], min: number, max: number): number {
  const value = fields[name];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    issues.push(`${name} must be a whole number from ${min} to ${max}`);
    return min;
  }
  return value;
}

export function readEmail(fields: Fields, name: string, issues: string[]): string {
  const value = fields[name];
  if (typeof value !== 'string' || !EMAIL.test(value.trim()) || value.trim().length > 254) {
    issues.push(`${name} must be an email address`);
    return '';
  }
  return value.trim().toLowerCase();
}

export function readCurrency(fields: Fields, name: string, issues: string[]): string {
  const value = fields[name];
  if (typeof value !== 'string' || !CURRENCY.test(value)) {
    issues.push(`${name} must be a three-letter currency code such as INR`);
    return '';
  }
  return value;
}

/** Reads an ISO 8601 date-time and returns it normalised to UTC. */
export function readTimestamp(fields: Fields, name: string, issues: string[]): string {
  const value = fields[name];
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(Date.parse(value))) {
    issues.push(`${name} must be an ISO 8601 date and time`);
    return '';
  }
  return new Date(value).toISOString();
}

export function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function isMinorUnits(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
