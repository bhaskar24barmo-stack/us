import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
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

export async function registerAndroidFcmPush(
  _onToken: (token: string) => void
): Promise<boolean> {
  return false;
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
