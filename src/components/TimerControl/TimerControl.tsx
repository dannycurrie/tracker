import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Metric } from '../../types';
import { useTimer, formatElapsed } from '../../hooks/useTimer';
import { insertLogEntry } from '../../services/logEntries';
import { useTimerStore } from '../../store/timerStore';
import { scheduleTimerReminder, cancelTimerReminder } from '../../services/timerNotifications';
import { countPomodoros, formatPomodoros, msToNextPomodoro } from '../../utils/pomodoro';

interface TimerControlProps {
  metric: Metric;
}

const NOTICE_VISIBLE_MS = 4000;
const NOTICE_FADE_MS = 400;

/**
 * Start/stop timer for `timed` and `pomodoro` metrics. The two share start,
 * persistence and notification wiring; they differ in what a stop logs:
 * - timed: whole minutes (sub-minute sessions are dropped)
 * - pomodoro: complete 25-minute pomodoros (sessions under 25 min are dropped,
 *   with a short notice on the card)
 */
export function TimerControl({ metric }: TimerControlProps) {
  const { isRunning, elapsedMs, start, stop } = useTimer(metric.id);
  const startedAt = useTimerStore((s) => s.timers[metric.id]?.startedAt ?? null);
  const isPomodoro = metric.type === 'pomodoro';

  const [notice, setNotice] = useState<string | null>(null);
  const noticeOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notice) return;
    noticeOpacity.setValue(1);
    const animation = Animated.timing(noticeOpacity, {
      toValue: 0,
      delay: NOTICE_VISIBLE_MS,
      duration: NOTICE_FADE_MS,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setNotice(null);
    });
    return () => animation.stop();
  }, [notice, noticeOpacity]);

  const handleStart = () => {
    setNotice(null);
    start();
    void scheduleTimerReminder(metric);
  };

  const handleStop = async () => {
    const elapsed = stop();
    void cancelTimerReminder(metric.id);

    const value = isPomodoro ? countPomodoros(elapsed) : Math.floor(elapsed / 60_000);
    if (value < 1) {
      // Entries must be > 0, so a session with nothing to count logs nothing.
      if (isPomodoro) {
        setNotice(`${Math.floor(elapsed / 60_000)} min, so no pomodoro logged`);
      }
      return;
    }

    await insertLogEntry({
      id: Crypto.randomUUID(),
      metricId: metric.id,
      value,
      sessionStartAt: startedAt ?? undefined,
    });
  };

  return (
    <View style={styles.container}>
      {isRunning && (
        <View>
          <Text style={styles.elapsed}>{formatElapsed(elapsedMs)}</Text>
          {isPomodoro && (
            <Text style={styles.progress}>
              {`${formatPomodoros(countPomodoros(elapsedMs))} · ${formatElapsed(msToNextPomodoro(elapsedMs))} to next`}
            </Text>
          )}
        </View>
      )}
      <View style={styles.row}>
        {!isRunning ? (
          <TouchableOpacity style={styles.startBtn} onPress={handleStart}>
            <Text style={styles.startBtnText}>▶ Start</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.stopBtn} onPress={handleStop}>
            <Text style={styles.stopBtnText}>■ Stop</Text>
          </TouchableOpacity>
        )}
      </View>
      {notice && !isRunning && (
        <Animated.Text style={[styles.notice, { opacity: noticeOpacity }]}>{notice}</Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  row: { flexDirection: 'row' },
  elapsed: {
    fontSize: 28,
    fontWeight: '600',
    color: '#007AFF',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    marginBottom: 4,
  },
  progress: {
    fontSize: 13,
    color: '#666',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    marginTop: -2,
    marginBottom: 4,
  },
  notice: { fontSize: 13, color: '#888', textAlign: 'center' },
  startBtn: {
    flex: 1,
    backgroundColor: '#34C759',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  startBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  stopBtn: {
    flex: 1,
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  stopBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
