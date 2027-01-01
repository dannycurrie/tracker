import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useCollapsedSections } from '../../store/collapsedSections';
import { useTimerStore } from '../../store/timerStore';
import { PeriodSection } from '../../utils/periodSections';

interface SectionHeaderProps {
  section: PeriodSection;
  /** False when every section has to stay open. */
  canCollapse: boolean;
}

/** Opens and closes its section. While closed, it says if a timer is running inside. */
export function SectionHeader({ section, canCollapse }: SectionHeaderProps) {
  const isCollapsed = useCollapsedSections((s) => canCollapse && !!s.collapsed[section.key]);
  const toggle = useCollapsedSections((s) => s.toggle);
  const hasTimer = useTimerStore((s) => section.metrics.some((m) => !!s.timers[m.id]));
  const note = isCollapsed && hasTimer ? 'Timer running' : null;

  return (
    <TouchableOpacity
      style={styles.header}
      onPress={() => toggle(section.key)}
      disabled={!canCollapse}
      accessibilityRole={canCollapse ? 'button' : 'header'}
      accessibilityState={canCollapse ? { expanded: !isCollapsed } : undefined}
      accessibilityLabel={[section.title, `${section.metrics.length} metrics`, note]
        .filter(Boolean)
        .join(', ')}
    >
      <Text style={styles.title}>{section.title}</Text>
      {note && <Text style={styles.note}>{note}</Text>}
      <Text style={styles.count}>{section.metrics.length}</Text>
      {canCollapse && (
        <Text style={[styles.chevron, !isCollapsed && styles.chevronOpen]}>›</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: '#111' },
  note: { fontSize: 13, fontWeight: '500', color: '#007AFF' },
  count: { fontSize: 15, color: '#888' },
  chevron: { width: 20, fontSize: 24, lineHeight: 26, color: '#888', textAlign: 'center' },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
});
