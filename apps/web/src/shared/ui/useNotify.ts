import { useContext } from 'react';
import { NotifyContext } from './notifyContext';

export const useNotify = () => useContext(NotifyContext);
