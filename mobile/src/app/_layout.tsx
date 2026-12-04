import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { homeFor, isAdministrator, isHealthWorker } from '@/auth/roles';
import { routes } from '@/constants/routes';
import { AuthProvider, useAuth } from '@/store/AuthContext';
import { colors } from '@/theme/colors';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator() {
  const { session, isRestoring } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();

  useEffect(() => {
    if (rootNavigationState?.key && !isRestoring) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [rootNavigationState?.key, isRestoring]);

  useEffect(() => {
    if (!rootNavigationState?.key || isRestoring) {
      return;
    }

    const firstSegment: string | undefined = segments[0];

    if (!session) {
      if (firstSegment !== 'login') {
        router.replace(routes.login as never);
      }
      return;
    }

    if (session.user.mustChangePassword) {
      if (firstSegment !== 'change-password') {
        router.replace(routes.changePassword as never);
      }
      return;
    }

    if (!firstSegment || firstSegment === 'login' || firstSegment === 'change-password') {
      router.replace(homeFor(session.user.accessLevel) as never);
      return;
    }

    if (firstSegment === '(admin)' && isHealthWorker(session.user.accessLevel)) {
      router.replace(routes.patients() as never);
      return;
    }

    if (firstSegment === '(health)' && isAdministrator(session.user.accessLevel)) {
      router.replace(routes.adminHome as never);
    }
  }, [session, isRestoring, segments, rootNavigationState?.key, router]);

  if (isRestoring) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
