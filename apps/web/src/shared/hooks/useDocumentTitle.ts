import { useEffect } from 'react';

/** Per-page titles help screen-reader users and anyone with many tabs open. */
export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Movie Night` : 'Movie Night';
  }, [title]);
}
