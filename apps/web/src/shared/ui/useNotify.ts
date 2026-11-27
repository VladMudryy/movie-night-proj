import { useContext } from 'react';
import { NotifyContext } from './notifyContext';

/** Show a short, screen-reader-announced message. */
export const useNotify = () => useContext(NotifyContext);
