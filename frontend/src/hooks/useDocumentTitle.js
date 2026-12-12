import { useEffect } from 'react';
import { config } from '../config';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${config.appName}` : `${config.appName} – ${config.tagline}`;
  }, [title]);
}
