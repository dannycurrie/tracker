import React, { useState } from 'react';
import { Keyboard, View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Metric } from '../../types';
import { insertLogEntry } from '../../services/logEntries';
import { parseAmount } from '../../utils/parseAmount';

interface AmountInputProps {
  metric: Metric;
}

export function AmountInput({ metric }: AmountInputProps) {
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const amount = parseAmount(text, { allowZero: metric.type === 'latest' });
  const isDisabled = amount === null || isSubmitting;

  const handleSubmit = async () => {
    if (amount === null || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await insertLogEntry({
        id: Crypto.randomUUID(),
        metricId: metric.id,
        value: amount,
      });
      setText('');
      Keyboard.dismiss();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.field}>
        {metric.unit === '£' && <Text style={styles.unit}>£</Text>}
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          editable={!isSubmitting}
          keyboardType="decimal-pad"
          placeholder={metric.type === 'latest' ? 'Latest number' : 'Amount'}
          placeholderTextColor="#aaa"
          accessibilityLabel={`${metric.name} amount`}
        />
        {!!metric.unit && metric.unit !== '£' && (
          <Text style={styles.unit} numberOfLines={1}>
            {metric.unit}
          </Text>
        )}
      </View>
      <TouchableOpacity
        style={[styles.submitBtn, isDisabled && styles.submitBtnDisabled]}
        onPress={handleSubmit}
        disabled={isDisabled}
      >
        <Text style={styles.submitBtnText}>{isSubmitting ? 'Saving…' : 'Log'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  // Side by side, so the button clears the keyboard whenever the field does.
  container: { flexDirection: 'row', gap: 10 },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 12,
  },
  input: { flex: 1, paddingVertical: 10, fontSize: 16, color: '#111' },
  unit: { flexShrink: 1, fontSize: 16, color: '#555' },
  submitBtn: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: { opacity: 0.4 },
  submitBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
