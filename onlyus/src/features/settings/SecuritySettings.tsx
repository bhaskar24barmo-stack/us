import { Smartphone, Lock, Fingerprint, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { Card } from '@/design-system/Card';
import { Input, Select } from '@/design-system/Input';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { Sheet } from '@/design-system/Sheet';
import { COPY } from '@/copy';
import { isValidPin, normalizePinInput } from '@/lib/pin';
import { deleteMyAccountAndLocalData } from '@/services/account';
import { useAuth } from '@/features/auth/authStore';
import { useLock } from '@/features/lock/lockStore';
import { currentDeviceId, listDevices, revokeDevice } from '@/services/devices';

type Device = Awaited<ReturnType<typeof listDevices>>[number];
const TIMEOUTS = [
  [30_000, '30 seconds'],
  [60_000, '1 minute'],
  [300_000, '5 minutes'],
  [900_000, '15 minutes'],
] as const;

export default function SecuritySettings() {
  const navigate = useNavigate();
  const { signOut, signOutEverywhere } = useAuth();
  const lock = useLock();
  const [pin, setPin] = useState('');
  const [note, setNote] = useState('');
  const [devices, setDevices] = useState<Device[]>([]);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const refresh = () =>
    listDevices()
      .then(setDevices)
      .catch(() => setNote(COPY.errors.devicesLoad));

  useEffect(() => {
    void refresh();
  }, []);

  async function togglePin() {
    if (!isValidPin(pin)) return setNote(COPY.security.pinDigitsError);
    if (lock.enabled) setNote((await lock.removePin(pin)) ? COPY.security.pinRemovedStatus : COPY.security.wrongPinStatus);
    else {
      await lock.setPin(pin);
      setNote(COPY.security.pinSetStatus);
    }
    setPin('');
  }

  async function handleConfirmDeleteAccount() {
    if (deleteConfirmText.trim().toUpperCase() !== COPY.account.deleteKeyword) return;
    setDeletingAccount(true);
    const res = await deleteMyAccountAndLocalData();
    setDeletingAccount(false);
    if (!res.ok) {
      setNote(res.error ?? COPY.errors.accountDelete);
      return;
    }
    setDeleteSheetOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">Security &amp; App Lock</span>}
        subtitle="Local device lock & session controls"
        onBack={() => navigate(-1)}
      />

      <div className="max-w-xl mx-auto px-4 md:px-8 pt-4 space-y-5 text-left">
        <Card variant="elevated" className="space-y-3.5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="font-semibold text-sm text-[var(--text-primary)]">App PIN Protection</h2>
          </div>
          <Input
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(normalizePinInput(e.target.value))}
            placeholder={lock.enabled ? 'Enter 6-digit PIN to remove' : 'Choose 6-digit PIN'}
            hint="The app lock protects against someone opening ONLYUS on an unlocked phone."
          />
          <Button
            variant={lock.enabled ? 'secondary' : 'primary'}
            size="md"
            onClick={togglePin}
            className="w-full text-xs"
          >
            {lock.enabled ? 'Remove PIN' : 'Set PIN'}
          </Button>

          {lock.enabled && (
            <div className="space-y-3 pt-1">
              <Select
                label="Auto-lock timeout"
                value={lock.timeoutMs}
                onChange={(e) => lock.setTimeoutMs(Number(e.target.value))}
              >
                {TIMEOUTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    Auto-lock after {l}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                size="md"
                onClick={async () =>
                  setNote(
                    (await lock.enableBiometric())
                      ? 'Local device biometric enabled'
                      : 'Biometrics not available on this device'
                  )
                }
                className="w-full text-xs"
              >
                <Fingerprint className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{lock.biometric ? 'Biometric Unlock: Active' : 'Enable Biometric Unlock'}</span>
              </Button>
            </div>
          )}
        </Card>

        <Card variant="surface" className="space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--semantic-success)]" />
            <h2 className="font-semibold text-sm text-[var(--text-primary)]">Active Devices</h2>
          </div>
          {devices.length === 0 ? (
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] py-1.5">
              <span>This Device (Active Session)</span>
              <Badge tone="success">Active</Badge>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {devices.map((d) => (
                <div key={d.id} className="flex items-center justify-between text-xs py-2.5 text-[var(--text-primary)]">
                  <span>
                    {d.label}
                    {d.id === currentDeviceId() && ' (this device)'}
                    {d.revoked_at && ' · revoked'}
                  </span>
                  {d.id !== currentDeviceId() && !d.revoked_at && (
                    <button
                      type="button"
                      className="min-h-[36px] px-3 py-1 text-xs font-medium text-[var(--text-danger)] hover:underline"
                      onClick={async () => {
                        await revokeDevice(d.id);
                        await refresh();
                      }}
                    >
                      {COPY.actions.revoke}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-2.5">
          <Button variant="secondary" size="md" onClick={signOut} className="w-full text-xs">
            {COPY.actions.signOut}
          </Button>
          <Button variant="danger" size="md" onClick={signOutEverywhere} className="w-full text-xs">
            {COPY.actions.signOutAll}
          </Button>
        </div>

        <Card variant="outline" className="space-y-3 border-[var(--semantic-danger)]/35">
          <div className="flex items-center gap-2 text-[var(--text-danger)]">
            <Trash2 className="h-4 w-4 shrink-0" />
            <h2 className="font-semibold text-sm">{COPY.account.deleteTitle}</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{COPY.account.deleteDesc}</p>
          <Button
            variant="danger"
            size="md"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteSheetOpen(true);
            }}
            className="w-full text-xs"
          >
            {COPY.account.deleteAction}
          </Button>
        </Card>

        {note && (
          <p role="status" className="text-center text-xs text-[var(--text-secondary)] py-2">
            {note}
          </p>
        )}

        <Sheet
          open={deleteSheetOpen}
          onClose={() => {
            if (!deletingAccount) setDeleteSheetOpen(false);
          }}
          title={COPY.account.deleteTitle}
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {COPY.account.deleteConfirmPrompt}
            </p>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={COPY.account.deleteKeyword}
              autoCapitalize="characters"
            />
            <div className="flex gap-2.5">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setDeleteSheetOpen(false)}
                disabled={deletingAccount}
                className="flex-1 text-xs"
              >
                {COPY.actions.cancel}
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={handleConfirmDeleteAccount}
                disabled={
                  deletingAccount ||
                  deleteConfirmText.trim().toUpperCase() !== COPY.account.deleteKeyword
                }
                className="flex-1 text-xs"
              >
                {deletingAccount ? COPY.account.deleting : COPY.account.deleteAction}
              </Button>
            </div>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
