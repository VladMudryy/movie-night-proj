import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { useCallback, useState, type ReactNode } from 'react';
import { NotifyContext, type NotifySeverity } from './notifyContext';

interface Message {
  key: number;
  text: string;
  severity: NotifySeverity;
}

/** One app-wide snackbar. Alert gives role="alert"/"status" so messages are announced. */
export function NotifyProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  const notify = useCallback((text: string, severity: NotifySeverity = 'success') => {
    setMessage({ key: Date.now(), text, severity });
  }, []);
  const close = () => setMessage(null);

  return (
    <NotifyContext value={notify}>
      {children}
      <Snackbar
        key={message?.key}
        open={message !== null}
        autoHideDuration={5000}
        onClose={(_e, reason) => reason !== 'clickaway' && close()}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {message ? (
          <Alert
            severity={message.severity}
            variant="filled"
            onClose={close}
            role={message.severity === 'error' ? 'alert' : 'status'}
            sx={{ fontSize: '1.05rem' }}
          >
            {message.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotifyContext>
  );
}
