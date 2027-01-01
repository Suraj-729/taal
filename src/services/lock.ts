import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from 'expo-local-authentication';

/** Whether this phone has a fingerprint, face, PIN, pattern or password to ask for. */
export async function canLock(): Promise<boolean> {
  return (await getEnrolledLevelAsync()) !== SecurityLevel.NONE;
}

/**
 * Asks for a fingerprint or face, or the phone's own PIN. Without any screen lock there is nothing to
 * ask for. Whoever took it off knew it, so the door stays open instead of shutting for good.
 */
export async function askToUnlock(reason: string): Promise<boolean> {
  if (!(await canLock())) return true;
  const result = await authenticateAsync({ promptMessage: reason, requireConfirmation: false });
  return result.success;
}
