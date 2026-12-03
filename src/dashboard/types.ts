// The shapes the organiser dashboard works with.

export type DashboardBookingStatus = 'held' | 'confirmed';

export const STATUS_LABELS: Record<DashboardBookingStatus, string> = {
  held: 'On hold',
  confirmed: 'Confirmed',
};

export interface DashboardEvent {
  id: string;
  name: string;
  startsAt: string;
  capacity: number;
  currency: string;
}

export interface DashboardBooking {
  id: string;
  eventId: string;
  buyerEmail: string;
  seats: number;
  status: DashboardBookingStatus;
  amountMinor: number;
  currency: string;
  createdAt: string;
}

export interface EventSummary {
  id: string;
  name: string;
  startsAt: string;
  capacity: number;
  sold: number;
  held: number;
  available: number;
  revenueMinor: number;
  currency: string;
}

export interface RecentBooking {
  id: string;
  eventId: string;
  eventName: string;
  buyerEmail: string;
  seats: number;
  status: DashboardBookingStatus;
  statusLabel: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
}

export interface DashboardSummary {
  organiserId: string;
  generatedAt: string;
  events: EventSummary[];
  recent: RecentBooking[];
}
