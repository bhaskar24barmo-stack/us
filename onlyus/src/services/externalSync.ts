import { Preferences } from '@capacitor/preferences';
import { daysTogetherCount } from '@/lib/dates';
import type { ConnectionStatus } from '@/types/models';

/**
 * Syncs couple metadata to Android shared preferences (`CapacitorStorage`),
 * keeping the DaysTogether home-screen widget and external surfaces up to date.
 * Note: Never writes auth tokens, raw message bodies, or media paths.
 */
export async function syncExternalSurfaces(params: {
  anniversaryDate: string;
  partnerName: string;
  partnerMood: string;
  streakDays: number;
  pairCode: string;
  connectionStatus: ConnectionStatus;
}): Promise<void> {
  try {
    const days = daysTogetherCount(params.anniversaryDate);
    await Promise.all([
      Preferences.set({ key: 'onlyus_started_on', value: params.anniversaryDate || '' }),
      Preferences.set({ key: 'onlyus_partner_name', value: params.partnerName || 'Partner' }),
      Preferences.set({ key: 'onlyus_partner_mood', value: params.partnerMood || 'Connected' }),
      Preferences.set({
        key: 'onlyus_widget_state',
        value: JSON.stringify({
          daysTogether: days,
          streakDays: params.streakDays,
          partnerName: params.partnerName || 'Partner',
          partnerMood: params.partnerMood || 'Connected',
          pairCode: params.pairCode || '',
          connectionStatus: params.connectionStatus,
          updatedAt: new Date().toISOString(),
        }),
      }),
    ]);
  } catch {
    // Non-native or storage restricted environment
  }
}
