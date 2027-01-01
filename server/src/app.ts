import express, { ErrorRequestHandler, Express } from 'express';
import { EntryFetch, PeriodSummary, planPeriods, summarisePeriods } from './aggregate';
import { requireApiKey } from './auth';
import { Config, ConfigResult } from './config';
import { ApiError, sendError } from './errors';
import { LogSink, requestLogger, stdoutSink } from './logging';
import { LogEntryRow, MetricRow, MetricsStore } from './store';
import { parseGranularity, parseWindow } from './window';

export interface AppDeps {
  config: ConfigResult;
  makeStore: (config: Config) => MetricsStore;
  log?: LogSink;
}

export function createApp({ config, makeStore, log = stdoutSink }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(requestLogger(log));
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  if (!config.ok) {
    console.error(`Server misconfigured: ${config.problems.join('; ')}`);
    app.use((_req, res) => {
      sendError(res, new ApiError(500, 'server_misconfigured', 'The server is not configured'));
    });
    return app;
  }

  const { timezone, apiKey } = config.config;
  const store = makeStore(config.config);

  app.get('/v1/metrics', requireApiKey(apiKey), async (req, res) => {
    const window = parseWindow(req.query);
    const granularity = parseGranularity(req.query);
    const metrics = await store.listMetrics({ createdBefore: window.to });
    const { plans, fetches } = planPeriods(metrics, window, timezone, granularity);
    const entries = (await Promise.all(fetches.map((fetch) => fetchEntries(store, fetch)))).flat();

    res.locals.periodCount = plans.reduce((n, p) => n + p.periods.length, 0);
    res.json({
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      timezone,
      granularity,
      metrics: plans.map((plan) => toMetricResponse(plan.metric, summarisePeriods(plan, entries, window, timezone))),
    });
  });

  app.use((_req, res) => {
    sendError(res, new ApiError(404, 'not_found', 'Not found'));
  });

  const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ApiError) {
      sendError(res, err);
      return;
    }
    console.error(err);
    sendError(res, new ApiError(500, 'internal_error', 'Something went wrong'));
  };
  app.use(handleError);

  return app;
}

async function fetchEntries(
  store: MetricsStore,
  { metricIds, latestMetricIds, from, to }: EntryFetch
): Promise<LogEntryRow[]> {
  const [earlier, inWindow] = await Promise.all([
    latestMetricIds.length > 0 ? store.listLastEntriesBefore({ metricIds: latestMetricIds, before: from }) : [],
    store.listLogEntries({ metricIds, from, to }),
  ]);
  return [...earlier, ...inWindow];
}

const UNITS: Partial<Record<MetricRow['type'], string>> = {
  timed: 'minutes',
  pomodoro: 'pomodoros',
};

function toMetricResponse(metric: MetricRow, periods: PeriodSummary[]) {
  const { goal } = metric;
  return {
    id: metric.id,
    name: metric.name,
    type: metric.type,
    timeframe: metric.timeframe,
    source: metric.source,
    unit: metric.unit || (UNITS[metric.type] ?? null),
    goal: goal ? { id: goal.id, name: goal.name, year: goal.year, displayOrder: goal.display_order } : null,
    target: metric.target ?? null,
    quarterTargets: metric.quarter_targets ?? null,
    periods,
  };
}
