import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ApiError } from '@/api/client';
import { Button, Card, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/store/AuthContext';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export function LoginScreen() {
  const { signIn } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedPhone = phone.trim();
    if (!trimmedPhone || !password) {
      setErrorText('Enter both your phone number and password.');
      return;
    }

    setErrorText(null);
    setSubmitting(true);
    try {
      await signIn(trimmedPhone, password);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorText(err.message);
      } else {
        setErrorText('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.brandBlock}>
        <View style={styles.iconCircle}>
          <Ionicons name="medkit" size={32} color={colors.textOnPrimary} />
        </View>
        <Text style={typography.title}>Community Care Logger</Text>
        <Text style={typography.bodyMuted}>
          Sign in with your assigned phone number and password.
        </Text>
      </View>

      <Card>
        <Text style={typography.heading}>Sign in</Text>

        <TextField
          label="Phone number"
          value={phone}
          onChangeText={setPhone}
          placeholder="+919900000011"
          keyboardType="phone-pad"
          autoCapitalize="none"
          helperText="Include country code, e.g. +91..."
        />

        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter password"
          secureTextEntry
          autoCapitalize="none"
        />

        {errorText ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorText}</Text>
          </View>
        ) : null}

        <Button label="Sign in" loading={submitting} onPress={() => void handleSubmit()} />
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
  brandBlock: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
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
