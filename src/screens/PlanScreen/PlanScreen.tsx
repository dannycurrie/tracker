import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../index';
import { GoalCard } from '../../components/GoalCard/GoalCard';
import { OfflineBanner } from '../../components/OfflineBanner/OfflineBanner';
import { useGoals } from '../../hooks/useGoals';
import { useMetrics } from '../../hooks/useMetrics';
import { useRefreshOnForeground } from '../../hooks/useRefreshOnForeground';
import { getPlanGoals } from '../../utils/planGoals';

const HIGHLIGHT_MS = 4000;

type Props = NativeStackScreenProps<RootStackParamList, 'Plan'>;

/** The home screen: progress against each of the year's goals. Nothing is edited here. */
export function PlanScreen({ navigation, route }: Props) {
  useRefreshOnForeground();
  const highlightedId = route.params?.goalId;
  const list = useRef<ScrollView>(null);
  const cardTops = useRef<Record<string, number>>({});

  const scrollToGoal = (goalId: string) => {
    const y = cardTops.current[goalId];
    if (y !== undefined) list.current?.scrollTo({ y, animated: true });
  };

  useEffect(() => {
    if (!highlightedId) return;
    scrollToGoal(highlightedId); // does nothing if the cards aren't there yet; onLayout then does it
    const timer = setTimeout(() => navigation.setParams({ goalId: undefined }), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlightedId, navigation]);

  const { metrics, isLoading: isLoadingMetrics, error: metricsError } = useMetrics();
  const { goals, isLoading: isLoadingGoals, isError: isGoalsError } = useGoals();

  const year = new Date().getFullYear();
  const planGoals = getPlanGoals(goals, metrics, year);
  const hasFailed = (isGoalsError && goals.length === 0) || (!!metricsError && metrics.length === 0);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <OfflineBanner />

      <View style={styles.header}>
        <Text style={styles.title}>{year} plan</Text>
        <TouchableOpacity
          style={styles.metricsBtn}
          onPress={() => navigation.navigate('Dashboard')}
          accessibilityRole="button"
        >
          <Text style={styles.metricsBtnText}>Metrics ›</Text>
        </TouchableOpacity>
      </View>

      {isLoadingMetrics || isLoadingGoals ? (
        <ActivityIndicator style={styles.loader} size="large" color="#007AFF" />
      ) : hasFailed || planGoals.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>
            {hasFailed ? 'Couldn’t load your plan' : `No goals for ${year} yet`}
          </Text>
          <Text style={styles.emptySubtitle}>Your metrics are still there: tap Metrics.</Text>
        </View>
      ) : (
        <ScrollView
          ref={list}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        >
          {planGoals.map((planGoal) => (
            <GoalCard
              key={planGoal.goal.id}
              planGoal={planGoal}
              isHighlighted={planGoal.goal.id === highlightedId}
              onLayout={({ nativeEvent }) => {
                cardTops.current[planGoal.goal.id] = nativeEvent.layout.y;
                if (planGoal.goal.id === highlightedId) scrollToGoal(planGoal.goal.id);
              }}
              onPress={() => navigation.navigate('Dashboard', { goalId: planGoal.goal.id })}
            />
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  title: { fontSize: 22, fontWeight: '700', color: '#111' },
  metricsBtn: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  metricsBtnText: { fontSize: 16, fontWeight: '600', color: '#007AFF' },
  loader: { flex: 1 },
  list: { paddingVertical: 6 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#555', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: '#888', textAlign: 'center', lineHeight: 20 },
});
