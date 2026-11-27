import { createContext } from 'react';

export type NotifySeverity = 'success' | 'info' | 'warning' | 'error';
export type Notify = (message: string, severity?: NotifySeverity) => void;

export const NotifyContext = createContext<Notify>(() => undefined);
