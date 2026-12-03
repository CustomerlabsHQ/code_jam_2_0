import type { Context } from '../context.ts';
import { renderDashboardPage } from './page.ts';
import { loadDashboardData } from './queries.ts';
import { buildSummary } from './summary.ts';
import type { DashboardSummary } from './types.ts';

/** The organiser's dashboard as data. */
export function getDashboardSummary(ctx: Context, organiserId: string): DashboardSummary {
  const { events, bookings } = loadDashboardData(ctx.db, organiserId);
  return buildSummary(organiserId, events, bookings, ctx.clock.now().toISOString());
}

/** The organiser's dashboard as an HTML page. */
export function getDashboardPage(ctx: Context, organiserId: string): string {
  return renderDashboardPage(getDashboardSummary(ctx, organiserId));
}
