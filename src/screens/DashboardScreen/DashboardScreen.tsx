import React from 'react';
import {
  View,
  SectionList,
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../index';
import { useGoals } from '../../hooks/useGoals';
import { useMetrics } from '../../hooks/useMetrics';
import { useRefreshOnForeground } from '../../hooks/useRefreshOnForeground';
import { MetricCard } from '../../components/MetricCard/MetricCard';
import { SectionHeader } from '../../components/SectionHeader/SectionHeader';
import { OfflineBanner } from '../../components/OfflineBanner/OfflineBanner';
import { useCollapsedSections } from '../../store/collapsedSections';
import { Metric } from '../../types';
import { groupByPeriod } from '../../utils/periodSections';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

export function DashboardScreen({ navigation, route }: Props) {
  useRefreshOnForeground();
  const { metrics, isLoading } = useMetrics();
  const { goals } = useGoals();
  const goal = goals.find((g) => g.id === route.params?.goalId);
  const shown = goal ? metrics.filter((m) => m.goal_id === goal.id) : metrics;
  const collapsed = useCollapsedSections((s) => s.collapsed);
  const sections = groupByPeriod(shown).map((section) => ({
    ...section,
    data: !goal && collapsed[section.key] ? [] : section.metrics,
  }));

  const renderItem = ({ item }: { item: Metric }) => (
    <TouchableOpacity
      activeOpacity={1}
      onPress={() =>
        item.type === 'checklist'
          ? navigation.navigate('Checklist', { metricId: item.id })
          : navigation.navigate('MetricLog', { metricId: item.id })
      }
    >
      <MetricCard metric={item} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <OfflineBanner />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.navigate('Plan')}
          accessibilityRole="button"
          accessibilityLabel="Back to plan"
        >
          <Text style={styles.backBtnText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>
          {goal ? goal.name : 'My Metrics'}
        </Text>
        {goal && (
          <TouchableOpacity
            style={styles.showAllBtn}
            onPress={() => navigation.navigate('Dashboard')}
            accessibilityRole="button"
          >
            <Text style={styles.showAllBtnText}>Show all</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.navigate('Settings')}
        >
          <Text style={styles.iconBtnText}>⚙</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} size="large" color="#007AFF" />
      ) : metrics.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>No metrics yet</Text>
          <Text style={styles.emptySubtitle}>
            Track your first habit — tap ⚙ for Settings, then Add metric.
          </Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => <SectionHeader section={section} canCollapse={!goal} />}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  backBtn: { minWidth: 32, minHeight: 32, justifyContent: 'center' },
  backBtnText: { fontSize: 32, lineHeight: 34, color: '#007AFF' },
  showAllBtn: { padding: 6 },
  showAllBtnText: { fontSize: 16, color: '#007AFF' },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: '#111' },
  iconBtn: { padding: 6 },
  iconBtnText: { fontSize: 20, color: '#555' },
  loader: { flex: 1 },
  list: { paddingVertical: 8 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#555', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: '#888', textAlign: 'center', lineHeight: 20 },
});
