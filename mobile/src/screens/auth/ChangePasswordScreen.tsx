import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PASSWORD_MIN_LENGTH } from '@healthcare/contracts';
import { ApiError } from '@/api/client';
import { Button, Card, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/store/AuthContext';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export function ChangePasswordScreen() {
  const { currentUser, changePassword, signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!currentPassword) {
      setErrorText('Enter your temporary or current password.');
      return;
    }
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setErrorText(`New password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorText('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorText('Choose a different password from your current password.');
      return;
    }

    setErrorText(null);
    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorText(err.message);
      } else {
        setErrorText('Unable to update password. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.headerBlock}>
        <Text style={typography.title}>Change password</Text>
        <Text style={typography.bodyMuted}>
          {currentUser?.fullName ? `Welcome, ${currentUser.fullName}. ` : ''}
          You must set a new password before continuing.
        </Text>
      </View>

      <Card>
        <TextField
          label="Current password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="Enter current password"
          secureTextEntry
          autoCapitalize="none"
        />

        <TextField
          label="New password"
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
          secureTextEntry
          autoCapitalize="none"
        />

        <TextField
          label="Confirm new password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter new password"
          secureTextEntry
          autoCapitalize="none"
        />

        {errorText ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorText}</Text>
          </View>
        ) : null}

        <Button label="Update password" loading={submitting} onPress={() => void handleSubmit()} />

        <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.xl,
  },
  headerBlock: {
    gap: spacing.xs,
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
