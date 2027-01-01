import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PlanScreen } from './PlanScreen/PlanScreen';
import { DashboardScreen } from './DashboardScreen/DashboardScreen';
import { AddMetricScreen } from './AddMetricScreen/AddMetricScreen';
import { SettingsScreen } from './SettingsScreen/SettingsScreen';
import { MetricLogScreen } from './MetricLogScreen/MetricLogScreen';
import { ChecklistScreen } from './ChecklistScreen/ChecklistScreen';

export type RootStackParamList = {
  /** The plan view, pointing out one goal for a few seconds if given. */
  Plan: { goalId?: string } | undefined;
  /** The metrics screen: every metric, or only one goal's. */
  Dashboard: { goalId: string } | undefined;
  AddMetric: undefined;
  Settings: undefined;
  MetricLog: { metricId: string };
  Checklist: { metricId: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootStack() {
  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false }}
      initialRouteName="Plan"
    >
      <Stack.Screen name="Plan" component={PlanScreen} />
      <Stack.Screen name="Dashboard" component={DashboardScreen} />
      <Stack.Screen name="AddMetric" component={AddMetricScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="MetricLog" component={MetricLogScreen} />
      <Stack.Screen name="Checklist" component={ChecklistScreen} />
    </Stack.Navigator>
  );
}
