export interface AppNotification {
  id: string;
  version: string;
  date: string;
  title: string;
  type: 'update' | 'fix' | 'security';
  items: string[];
}

export const APP_NOTIFICATIONS: AppNotification[] = [];

export const LATEST_NOTIFICATION_ID = '';
