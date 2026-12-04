import type { UserProfile } from '@healthcare/contracts';

export interface AuthSessionState {
  accessToken: string;
  user: UserProfile;
}

export interface AuthState {
  session: AuthSessionState | null;
  isRestoring: boolean;
}

export type AuthAction =
  | { type: 'RESTORE_COMPLETE'; session: AuthSessionState | null }
  | { type: 'SIGN_IN'; session: AuthSessionState }
  | { type: 'UPDATE_USER'; user: UserProfile }
  | { type: 'SIGN_OUT' };

export const INITIAL_AUTH_STATE: AuthState = {
  session: null,
  isRestoring: true,
};

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'RESTORE_COMPLETE':
      return {
        session: action.session,
        isRestoring: false,
      };
    case 'SIGN_IN':
      return {
        session: action.session,
        isRestoring: false,
      };
    case 'UPDATE_USER':
      if (!state.session) {
        return state;
      }
      return {
        ...state,
        session: {
          ...state.session,
          user: action.user,
        },
      };
    case 'SIGN_OUT':
      return {
        session: null,
        isRestoring: false,
      };
    default:
      return state;
  }
}
