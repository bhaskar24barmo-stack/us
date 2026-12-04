import { Capacitor } from '@capacitor/core';
import { ExternalLink, Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/design-system/Button';
import {
  buildAndroidIntentOAuthUrl,
  buildNativeAppOAuthUrl,
  hasOAuthCallbackParams,
  isAndroidUserAgent,
} from '@/lib/oauthReturn';

/**
 * Shown on the mobile website ONLY when Chrome Custom Tabs / Android browser receives
 * Google OAuth callback tokens and Supabase redirected to web instead of the APK scheme.
 */
export default function NativeOAuthReturnOverlay() {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return false;
    const isAndroid = isAndroidUserAgent(navigator.userAgent);
    const hasTokens = hasOAuthCallbackParams(window.location.search, window.location.hash);
    return isAndroid && hasTokens;
  });

  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    const appUri = buildNativeAppOAuthUrl(window.location.search, window.location.hash);
    // Attempt automatic deep-link bounce back into the installed Android APK
    const timer = setTimeout(() => {
      window.location.href = appUri;
    }, 150);
    return () => clearTimeout(timer);
  }, [visible]);

  if (!visible || typeof window === 'undefined') return null;

  const appUri = buildNativeAppOAuthUrl(window.location.search, window.location.hash);
  const intentUri = buildAndroidIntentOAuthUrl(window.location.search, window.location.hash);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-4">
      <div className="pro-frame-card rounded-[28px] p-6 max-w-sm w-full text-center space-y-4">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-love-gradient flex items-center justify-center shadow-glow-pink">
          <Heart className="h-7 w-7 text-white fill-white" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-serif-love text-2xl text-[var(--text-primary)]">
            Returning to ONLYUS
          </h2>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Your Google sign-in succeeded. Tap below if the ONLYUS app does not open automatically.
          </p>
        </div>
        <div className="space-y-2.5 pt-1">
          <a
            href={intentUri}
            onClick={() => {
              setTimeout(() => {
                window.location.href = appUri;
              }, 200);
            }}
            className="min-h-[44px] w-full rounded-full bg-love-gradient text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-glow-pink"
          >
            <ExternalLink className="h-4 w-4" /> Open ONLYUS App
          </a>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setVisible(false)}
            className="w-full"
          >
            Continue in Web Browser
          </Button>
        </div>
      </div>
    </div>
  );
}
