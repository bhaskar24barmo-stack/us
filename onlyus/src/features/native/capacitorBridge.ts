import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import { THEME_META } from '@/design-system/tokens';
import { realtimeManager } from '@/services/realtimeManager';

export const isNativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export interface AppVersionInfo {
  version: string;
  versionCode: number;
  apkUrl: string;
  notes: string;
  mandatory?: boolean;
}

export async function initNativeShell(onBackNavigate?: () => boolean): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => {};

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: THEME_META.dark.bgHex });
  } catch {
    // Ignore on unsupported devices
  }

  const stateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      void realtimeManager.resyncAndGapFill();
    }
  });

  const backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
    if (onBackNavigate?.()) return;
    if (canGoBack) {
      window.history.back();
    } else {
      void CapApp.minimizeApp();
    }
  });

  return () => {
    void stateHandle.remove();
    void backHandle.remove();
  };
}

let fcmListenersRegistered = false;

export async function registerAndroidFcmPush(
  onToken: (token: string) => void,
  onNotificationTap?: (route: string) => void
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return false;

    if (!fcmListenersRegistered) {
      fcmListenersRegistered = true;
      await PushNotifications.addListener('registration', (token) => {
        if (token?.value) {
          onToken(token.value);
        }
      });
      await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        const data = (action.notification?.data as { route?: string } | undefined) ?? {};
        const raw = data.route || '/chats';
        const route = raw === '/chat' ? '/chats' : raw;
        onNotificationTap?.(route);
      });
    }

    await PushNotifications.register();
    return true;
  } catch {
    return false;
  }
}

export async function checkForAppUpdate(
  currentVersionCode: number,
  versionUrl = '/version.json'
): Promise<AppVersionInfo | null> {
  try {
    const res = await fetch(versionUrl, { cache: 'no-store' });
    if (!res.ok) return null;
    const info = (await res.json()) as AppVersionInfo;
    if (info.versionCode > currentVersionCode) return info;
    return null;
  } catch {
    return null;
  }
}
