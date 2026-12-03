export interface MailMessage {
  to: string;
  template: string;
  bookingId: string;
}

export interface MailProvider {
  send(message: MailMessage): Promise<void>;
}
