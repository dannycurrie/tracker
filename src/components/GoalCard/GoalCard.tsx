import React from 'react';
import { LayoutChangeEvent, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { PlanGoal } from '../../utils/planGoals';
import { MetricProgress } from './MetricProgress';

interface GoalCardProps {
  planGoal: PlanGoal;
  isHighlighted: boolean;
  onPress: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}

export function GoalCard({
  planGoal: { goal, metrics },
  isHighlighted,
  onPress,
  onLayout,
}: GoalCardProps) {
  return (
    <TouchableOpacity
      style={[styles.card, isHighlighted && styles.highlighted]}
      onPress={onPress}
      onLayout={onLayout}
      disabled={metrics.length === 0}
      accessibilityRole="button"
      accessibilityHint="Shows this goal's metrics"
    >
      <Text style={styles.name}>{goal.name}</Text>
      {metrics.length === 0 && <Text style={styles.empty}>No metrics yet</Text>}
      {metrics.map((metric) => (
        <MetricProgress key={metric.id} metric={metric} />
      ))}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 16,
    marginVertical: 4,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  highlighted: { borderColor: '#007AFF' },
  name: { fontSize: 16, fontWeight: '700', color: '#111' },
  empty: { fontSize: 14, color: '#888' },
});
