import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { ApiError, lastCallFailed } from './api';
import { onChange } from './stock';

/** Vrai quand le serveur n'a pas pu répondre : l'action se garde et se refait plus tard. */
export const unreachable = (e: unknown): boolean => e instanceof ApiError && (e.status === 0 || e.status >= 500);

/** Vrai quand le téléphone n'a pas Internet, wifi de bord sans liaison compris, ou que le dernier appel est resté sans réponse. */
export function useOffline(): boolean {
  const [cut, setCut] = useState(false), [silent, setSilent] = useState(lastCallFailed);
  useEffect(() => NetInfo.addEventListener((s) => setCut(s.isConnected === false || s.isInternetReachable === false)), []);
  useEffect(() => onChange(() => setSilent(lastCallFailed())), []);
  return cut || silent;
}
