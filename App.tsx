import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from './src/services/queryClient';
import { RootStack } from './src/screens';
import { SignInScreen } from './src/screens/SignInScreen/SignInScreen';
import { useSession } from './src/hooks/useSession';
import { useHealthSync } from './src/hooks/useHealthSync';
import { usePulseCheck } from './src/hooks/usePulseCheck';
import { navigationRef, onNavigationReady } from './src/navigation/navigationRef';
import { requestRecalculation } from './src/services/pulseCheck';
import { configureTimerNotifications } from './src/services/timerNotifications';
import { configurePulseCheckNotifications } from './src/services/pulseCheckNotifications';

configureTimerNotifications();
configurePulseCheckNotifications();

export default function App() {
  const session = useSession();
  useHealthSync(requestRecalculation);
  usePulseCheck();

  if (session === 'loading') return null;
  if (session === 'signed_out') return <SignInScreen />;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <NavigationContainer ref={navigationRef} onReady={onNavigationReady}>
          <RootStack />
        </NavigationContainer>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
