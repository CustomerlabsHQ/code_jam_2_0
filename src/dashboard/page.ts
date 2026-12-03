// The organiser dashboard as a plain HTML page. No scripts, no build step.

import type { DashboardSummary } from './types.ts';

export function escapeHtml(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** 123456 minor units of INR becomes "INR 1,234.56". Integer arithmetic only. */
export function formatMoney(amountMinor: number, currency: string): string {
  const sign = amountMinor < 0 ? '-' : '';
  const absolute = Math.abs(amountMinor);
  const major = String(Math.trunc(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  const minor = String(absolute % 100).padStart(2, '0');
  return `${currency} ${sign}${major}.${minor}`;
}

function formatWhen(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ') + ' UTC';
}

const STYLE = `
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 60rem; padding: 0 1rem; color: #1c1c1c; }
  h1 { margin-bottom: 0.25rem; }
  p.meta { color: #666; margin-top: 0; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0 2rem; }
  th, td { text-align: left; padding: 0.5rem 0.75rem; border-bottom: 1px solid #ddd; }
  th { font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; color: #555; }
  td.number, th.number { text-align: right; font-variant-numeric: tabular-nums; }
  p.empty { color: #666; font-style: italic; }
`;

export function renderDashboardPage(summary: DashboardSummary): string {
  const eventRows = summary.events
    .map(
      (event) => `
        <tr>
          <td>${escapeHtml(event.name)}</td>
          <td>${escapeHtml(formatWhen(event.startsAt))}</td>
          <td class="number">${event.capacity}</td>
          <td class="number">${event.sold}</td>
          <td class="number">${event.held}</td>
          <td class="number">${event.available}</td>
          <td class="number">${escapeHtml(formatMoney(event.revenueMinor, event.currency))}</td>
        </tr>`,
    )
    .join('');

  const bookingRows = summary.recent
    .map(
      (booking) => `
        <tr>
          <td>${escapeHtml(formatWhen(booking.createdAt))}</td>
          <td>${escapeHtml(booking.eventName)}</td>
          <td>${escapeHtml(booking.buyerEmail)}</td>
          <td class="number">${booking.seats}</td>
          <td>${escapeHtml(booking.statusLabel)}</td>
          <td class="number">${escapeHtml(formatMoney(booking.amountMinor, booking.currency))}</td>
        </tr>`,
    )
    .join('');

  const eventsTable =
    summary.events.length === 0
      ? '<p class="empty">No events yet.</p>'
      : `<table>
      <thead><tr><th>Event</th><th>Starts</th><th class="number">Capacity</th><th class="number">Sold</th>
        <th class="number">Held</th><th class="number">Available</th><th class="number">Revenue</th></tr></thead>
      <tbody>${eventRows}
      </tbody>
    </table>`;

  const bookingsTable =
    summary.recent.length === 0
      ? '<p class="empty">No bookings yet.</p>'
      : `<table>
      <thead><tr><th>When</th><th>Event</th><th>Buyer</th><th class="number">Seats</th><th>Status</th>
        <th class="number">Amount</th></tr></thead>
      <tbody>${bookingRows}
      </tbody>
    </table>`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Boxoffice dashboard</title>
    <style>${STYLE}</style>
  </head>
  <body>
    <h1>Boxoffice dashboard</h1>
    <p class="meta">Organiser ${escapeHtml(summary.organiserId)} &middot; as of ${escapeHtml(formatWhen(summary.generatedAt))}</p>
    <h2>Events</h2>
    ${eventsTable}
    <h2>Recent bookings</h2>
    ${bookingsTable}
  </body>
</html>
`;
}
