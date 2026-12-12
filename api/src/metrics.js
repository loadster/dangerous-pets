/**
 * Live request metrics for the Store Health page and /api/status: throughput, latency percentiles, errors,
 * and how panicked the pets are.
 */

const SECONDS_KEPT = 60;
const LATENCY_WINDOW_MS = 30 * 1000;
const MAX_LATENCY_SAMPLES = 5000;

const buckets = new Array(SECONDS_KEPT).fill(null).map(() => ({ second: 0, count: 0, errors: 0 }));
let latencies = [];

export const live = {
    inFlight: 0,
    peakInFlight: 0
};

export const PANIC_LEVELS = [
    { level: 'calm', below: 10, message: 'The pets are napping. All is quiet.' },
    { level: 'restless', below: 50, message: 'The pets are pacing their enclosures.' },
    { level: 'agitated', below: 200, message: 'The pets are rattling their cages. The staff are nervous.' },
    { level: 'rampage', below: Infinity, message: 'RAMPAGE! Pets are escaping! Everyone stay calm!' }
];

function bucketFor (second) {
    const bucket = buckets[second % SECONDS_KEPT];

    if (bucket.second !== second) {
        bucket.second = second;
        bucket.count = 0;
        bucket.errors = 0;
    }

    return bucket;
}

export function requestStarted () {
    live.inFlight++;
    live.peakInFlight = Math.max(live.peakInFlight, live.inFlight);
}

export function requestEnded (durationMs, status) {
    live.inFlight = Math.max(0, live.inFlight - 1);

    const now = Date.now();
    const bucket = bucketFor(Math.floor(now / 1000));

    bucket.count++;

    if (status >= 500 || status === 0) {
        bucket.errors++;
    }

    latencies.push({ at: now, ms: durationMs });

    if (latencies.length > MAX_LATENCY_SAMPLES) {
        latencies = latencies.slice(-MAX_LATENCY_SAMPLES);
    }
}

export function panic (inFlight = live.inFlight) {
    const index = PANIC_LEVELS.findIndex(level => inFlight < level.below);
    const level = PANIC_LEVELS[index];

    // A 0-100 score that climbs smoothly within each level, for meters and needles
    const lower = index === 0 ? 0 : PANIC_LEVELS[index - 1].below;
    const upper = Number.isFinite(level.below) ? level.below : lower * 3;
    const within = Math.min(1, (inFlight - lower) / (upper - lower));

    return {
        level: level.level,
        score: Math.min(100, Math.round(index * 25 + within * 25)),
        message: level.message
    };
}

function percentile (sorted, p) {
    if (!sorted.length) {
        return 0;
    }

    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

export function snapshot () {
    const now = Date.now();
    const currentSecond = Math.floor(now / 1000);

    latencies = latencies.filter(sample => now - sample.at < LATENCY_WINDOW_MS);

    const sorted = latencies.map(sample => sample.ms).sort((a, b) => a - b);

    let recentCount = 0;
    let minuteCount = 0;
    let minuteErrors = 0;
    const history = [];

    for (let i = SECONDS_KEPT; i >= 1; i--) {
        const second = currentSecond - i;
        const bucket = buckets[second % SECONDS_KEPT];
        const count = bucket.second === second ? bucket.count : 0;
        const errors = bucket.second === second ? bucket.errors : 0;

        if (i <= 5) {
            recentCount += count;
        }

        minuteCount += count;
        minuteErrors += errors;
        history.push({ at: new Date(second * 1000).toISOString(), requests: count, errors });
    }

    return {
        inFlight: live.inFlight,
        peakInFlight: live.peakInFlight,
        requestsPerSecond: Math.round(recentCount / 5 * 10) / 10,
        requestsLastMinute: minuteCount,
        errorRate: minuteCount ? Math.round(minuteErrors / minuteCount * 1000) / 1000 : 0,
        latencyMs: {
            p50: Math.round(percentile(sorted, 0.5)),
            p95: Math.round(percentile(sorted, 0.95)),
            p99: Math.round(percentile(sorted, 0.99))
        },
        history,
        panic: panic()
    };
}
