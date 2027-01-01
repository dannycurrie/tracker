import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useChecklistState } from '../../hooks/useChecklistState';
import { usePeriodValue } from '../../hooks/usePeriodValue';
import { Metric } from '../../types';
import { getProgress } from '../../utils/progress';

interface MetricProgressProps {
  metric: Metric;
}

/** One metric on a goal's card. */
export function MetricProgress({ metric }: MetricProgressProps) {
  return metric.type === 'checklist' ? (
    <ChecklistProgress metric={metric} />
  ) : (
    <ValueProgress metric={metric} />
  );
}

function ChecklistProgress({ metric }: MetricProgressProps) {
  const { checkedCount, totalCount, isLoading } = useChecklistState(metric);
  return <Figures name={metric.name} text={isLoading ? '…' : `${checkedCount} of ${totalCount}`} />;
}

function ValueProgress({ metric }: MetricProgressProps) {
  const { value, isLoading } = usePeriodValue(metric);
  const { text, filled, marker, note } = getProgress(metric, value);

  return (
    <View style={styles.metric}>
      <Figures name={metric.name} text={isLoading ? '…' : text} />
      {filled !== null && (
        <View style={styles.bar}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${filled * 100}%` }]} />
          </View>
          {marker !== null && <View style={[styles.marker, { left: `${marker * 100}%` }]} />}
        </View>
      )}
      {note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

function Figures({ name, text }: { name: string; text: string }) {
  return (
    <View style={styles.figures}>
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  metric: { gap: 3 },
  figures: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  name: { flexShrink: 1, fontSize: 14, color: '#333' },
  text: { fontSize: 14, color: '#555', fontVariant: ['tabular-nums'] },
  bar: { height: 10, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#e8e8e8', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#007AFF' },
  marker: {
    position: 'absolute',
    width: 2,
    height: 10,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: '#333',
  },
  note: { fontSize: 12, color: '#666' },
});
