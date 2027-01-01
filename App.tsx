import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from './src/services/supabase';
import { queryClient } from './src/services/queryClient';
import { isLocalMode } from './src/config/mode';
import { logger } from './src/services/logger';
import { RootStack } from './src/screens';
import { useHealthSync } from './src/hooks/useHealthSync';
import { usePulseCheck } from './src/hooks/usePulseCheck';
import { navigationRef, onNavigationReady } from './src/navigation/navigationRef';
import { requestRecalculation } from './src/services/pulseCheck';
import { configureTimerNotifications } from './src/services/timerNotifications';
import { configurePulseCheckNotifications } from './src/services/pulseCheckNotifications';

configureTimerNotifications();
configurePulseCheckNotifications();

export default function App() {
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    if (isLocalMode) {
      setSessionReady(true);
      return;
    }
    supabase!.auth.getSession().then(({ error }) => {
      if (error) logger.error('Failed to restore session', error);
    }).finally(() => setSessionReady(true));
  }, []);

  useHealthSync(requestRecalculation);
  usePulseCheck();

  if (!sessionReady) return null;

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
