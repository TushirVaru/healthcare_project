import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Row, Screen } from '@/components/ui';
import { useAuth } from '@/store/AuthContext';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

export function AccountPanel() {
  const { currentUser, signOut, refreshProfile } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshProfile();
    setRefreshing(false);
  }, [refreshProfile]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void handleRefresh()}>
      <Text style={typography.title}>Account</Text>

      <Card>
        <View style={styles.headerRow}>
          <Text style={typography.heading}>{currentUser?.fullName ?? 'Signed-in user'}</Text>
          <Badge label={currentUser?.accessTitle ?? 'User'} variant="info" />
        </View>
        <Row label="Phone" value={currentUser?.phone ?? '—'} />
        <Row label="Email" value={currentUser?.email ?? 'Not set'} />
        <Row label="Role" value={currentUser?.accessTitle ?? '—'} />
        <Row label="Status" value={currentUser?.isActive ? 'Active' : 'Inactive'} />
      </Card>

      <View style={styles.footer}>
        <Button
          label="Sign out"
          variant="danger"
          loading={signingOut}
          onPress={() => void handleSignOut()}
        />
      </View>
      <Text style={styles.note}>Session refresh tokens are stored securely on this device.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  footer: {
    marginTop: spacing.md,
  },
  note: {
    textAlign: 'center',
    fontSize: 12,
    color: colors.textMuted,
  },
});
