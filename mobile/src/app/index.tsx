import React from 'react';
import { Redirect } from 'expo-router';
import { homeFor } from '@/auth/roles';
import { routes } from '@/constants/routes';
import { useAuth } from '@/store/AuthContext';

export default function IndexRoute() {
  const { session, isRestoring } = useAuth();

  if (isRestoring) {
    return null;
  }

  if (!session) {
    return <Redirect href={routes.login as never} />;
  }

  if (session.user.mustChangePassword) {
    return <Redirect href={routes.changePassword as never} />;
  }

  return <Redirect href={homeFor(session.user.accessLevel) as never} />;
}
