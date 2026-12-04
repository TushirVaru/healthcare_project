import React, { useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { createWorkerRequestSchema, type CreateWorkerData } from '@healthcare/contracts';
import { ApiError, apiRequest } from '@/api/client';
import { Button, Card, Row, Screen, TextField } from '@/components/ui';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export function NewWorkerScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [errors, setErrors] = useState<{
    fullName?: string;
    phone?: string;
    temporaryPassword?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<CreateWorkerData | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  const handleCreate = async () => {
    setSubmitError(null);
    const parsed = createWorkerRequestSchema.safeParse({
      fullName: fullName.trim(),
      phone: phone.trim(),
      temporaryPassword: temporaryPassword.trim() ? temporaryPassword.trim() : undefined,
    });

    if (!parsed.success) {
      const nextErrors: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key === 'fullName' || key === 'phone' || key === 'temporaryPassword') {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await apiRequest<CreateWorkerData>('/admin/workers', {
        method: 'POST',
        body: parsed.data,
      });
      setCreated(res);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Unable to create health worker.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!created) return;
    if (Platform.OS === 'web' && globalThis.navigator?.clipboard?.writeText) {
      await globalThis.navigator.clipboard
        .writeText(created.temporaryPassword)
        .catch(() => undefined);
      setCopiedNotice('Temporary password copied.');
      return;
    }
    await Share.share({
      message: `Phone: ${created.worker.phone}\nTemporary password: ${created.temporaryPassword}`,
    }).catch(() => undefined);
  };

  if (created) {
    return (
      <Screen scroll edges={['left', 'right']}>
        <Card>
          <Text style={typography.heading}>Health worker created</Text>
          <Text style={typography.caption}>
            Share this temporary password now. It cannot be retrieved again after leaving this
            screen.
          </Text>
          <Row label="Full name" value={created.worker.fullName} />
          <Row label="Phone" value={created.worker.phone} />
          <View style={styles.secretBox}>
            <Text style={typography.caption}>Temporary password</Text>
            <Text selectable style={styles.secretText}>
              {created.temporaryPassword}
            </Text>
          </View>
          {copiedNotice ? <Text style={styles.copiedText}>{copiedNotice}</Text> : null}
          <Button
            label={Platform.OS === 'web' ? 'Copy password' : 'Copy / Share password'}
            variant="secondary"
            onPress={() => void handleCopyPassword()}
          />
          <Button label="Done" onPress={() => router.back()} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['left', 'right']}>
      <Card>
        <Text style={typography.heading}>New health worker</Text>
        <Text style={typography.bodyMuted}>
          The worker will be prompted to set a personal password on first sign-in.
        </Text>

        <TextField
          label="Full name *"
          value={fullName}
          onChangeText={setFullName}
          placeholder="e.g. Sunita Kumari"
          errorText={errors.fullName}
        />

        <TextField
          label="Phone (E.164) *"
          value={phone}
          onChangeText={setPhone}
          placeholder="+919900000025"
          keyboardType="phone-pad"
          autoCapitalize="none"
          helperText="Must start with + and country code"
          errorText={errors.phone}
        />

        <TextField
          label="Temporary password (optional)"
          value={temporaryPassword}
          onChangeText={setTemporaryPassword}
          placeholder="Leave blank to auto-generate"
          secureTextEntry
          autoCapitalize="none"
          errorText={errors.temporaryPassword}
        />

        {submitError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{submitError}</Text>
          </View>
        ) : null}

        <Button label="Create worker" loading={submitting} onPress={() => void handleCreate()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  secretBox: {
    backgroundColor: colors.warningBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.warning,
    gap: spacing.xs,
  },
  secretText: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.textPrimary,
  },
  copiedText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.success,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});
