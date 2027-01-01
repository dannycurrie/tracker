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
import { useMetrics } from '../../hooks/useMetrics';
import { useGoals } from '../../hooks/useGoals';
import { MetricCard } from '../../components/MetricCard/MetricCard';
import { OfflineBanner } from '../../components/OfflineBanner/OfflineBanner';
import { Metric } from '../../types';
import { GoalSection, groupByGoal } from '../../utils/goalSections';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

export function DashboardScreen({ navigation }: Props) {
  const { metrics, isLoading } = useMetrics();
  const goals = useGoals();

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

  const renderSectionHeader = ({ section }: { section: GoalSection }) =>
    section.title === null ? null : (
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {section.title}
      </Text>
    );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <OfflineBanner />

      <View style={styles.header}>
        <Text style={styles.title}>My Metrics</Text>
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
          sections={groupByGoal(metrics, goals)}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  title: { fontSize: 22, fontWeight: '700', color: '#111' },
  iconBtn: { padding: 6 },
  iconBtnText: { fontSize: 20, color: '#555' },
  loader: { flex: 1 },
  list: { paddingVertical: 8 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
  },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#555', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: '#888', textAlign: 'center', lineHeight: 20 },
});
