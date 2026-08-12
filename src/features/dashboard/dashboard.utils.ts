import type { AnalyticsQueryRow } from './analytics.types';
import type { AssetNode, Shift, ShiftOption } from './dashboard.types';
import type { DowntimeSegment, MachineIntervalsData, RuntimeSegment, StoppageSegment } from './machine-intervals.types';

export interface TimelineSegment {
    start: number;
    end: number;
    type: 'runtime' | 'downtime' | 'stoppage';
    category: string;
    label: string;
}

export function flattenAssets(
    nodes: AssetNode[],
): AssetNode[] {
    const result: AssetNode[] = [];

    const visit = (items: AssetNode[]) => {
        items.forEach((item) => {
            result.push(item);

            if (item.children?.length) {
                visit(item.children);
            }
        });
    };

    visit(nodes);

    return result;
}

export function buildShiftOptions(
    shifts: Shift[],
): ShiftOption[] {
    return shifts
        .filter((shift) => shift.is_active)
        .flatMap((shift) => {
            const timings = shift.shift_timings;

            return timings.map((startTime, index) => ({
                shift,
                startTime,
                endTime:
                    timings[(index + 1) % timings.length],
            }));
        });
}

export function buildTimelineSegments(
    intervals: MachineIntervalsData,
    shiftFromUtc: string,
    shiftToUtc: string,
): TimelineSegment[] {
    const shiftStart = new Date(shiftFromUtc).getTime();
    const shiftEnd = new Date(shiftToUtc).getTime();

    const segments: TimelineSegment[] = [];

    intervals?.runtimes?.forEach((segment) => {
        segments.push({
            start: new Date(segment.start_at).getTime(),
            end: new Date(segment.end_at).getTime(),
            type: 'runtime',
            category: segment.type,
            label:
                segment.type ===
                    'unknown unplanned production'
                    ? 'Unplanned Production'
                    : 'Runtime',
        });
    });

    intervals?.downtimes?.forEach((segment) => {
        segments.push({
            start: new Date(segment.start_at).getTime(),
            end: new Date(segment.end_at).getTime(),
            type: 'downtime',
            category: segment.type,
            label:
                segment.downtime_name || segment.type,
        });
    });

    intervals?.stoppages?.forEach((segment) => {
        segments.push({
            start: new Date(segment.start_at).getTime(),
            end: new Date(segment.end_at).getTime(),
            type: 'stoppage',
            category: segment.type ?? 'stoppage',
            label:
                segment.stoppage_name || 'Stoppage',
        });
    });

    return segments
        .filter(
            (segment) =>
                segment.end > shiftStart &&
                segment.start < shiftEnd,
        )
        .map((segment) => ({
            ...segment,
            start: Math.max(
                segment.start,
                shiftStart,
            ),
            end: Math.min(
                segment.end,
                shiftEnd,
            ),
        }))
        .filter(
            (segment) => segment.end > segment.start,
        )
        .sort((a, b) => a.start - b.start);
}

export interface HourlySummary {
    bucketStart: Date;
    label: string;

    total: number;
    pass: number;
    fail: number;

    runtimeMinutes: number;
    unplannedProductionMinutes: number;
    stoppageMinutes: number;
    unknownDowntimeMinutes: number;

    idealCycleTimeSeconds: number | null;
    actualCycleTimeSeconds: number | null;

    isFuture: boolean;
}

function getIstHourKey(
    timestamp: string | Date,
): string {
    const parts = new Intl.DateTimeFormat(
        'en-CA',
        {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            hourCycle: 'h23',
        },
    )
        .formatToParts(
            typeof timestamp === 'string'
                ? new Date(timestamp)
                : timestamp,
        )
        .reduce<Record<string, string>>(
            (result, part) => {
                if (part.type !== 'literal') {
                    result[part.type] = part.value;
                }

                return result;
            },
            {},
        );

    return [
        parts.year,
        parts.month,
        parts.day,
        parts.hour,
    ].join('-');
}

export function getIstHourStartUtc(
    date: string,
    hour: number,
): number {
    return Date.parse(
        `${date}T${String(hour).padStart(2, '0')}:00:00+05:30`,
    );
}

function addSegmentMinutes(
    buckets: HourlySummary[],
    segment: {
        start_at: string;
        end_at: string;
    },
    field:
        | 'runtimeMinutes'
        | 'unplannedProductionMinutes'
        | 'stoppageMinutes'
        | 'unknownDowntimeMinutes',
    shiftStart: number,
    shiftEnd: number,
) {
    const segmentStart = new Date(
        segment.start_at,
    ).getTime();

    const segmentEnd = new Date(
        segment.end_at,
    ).getTime();

    if (segmentEnd <= segmentStart) {
        return;
    }

    // Never count data outside the selected shift.
    const start = Math.max(
        segmentStart,
        shiftStart,
    );

    const end = Math.min(
        segmentEnd,
        shiftEnd,
    );

    if (end <= start) {
        return;
    }

    buckets.forEach((bucket) => {
        const bucketStart =
            bucket.bucketStart.getTime();

        const bucketEnd =
            bucketStart + 60 * 60 * 1000;

        const overlapStart = Math.max(
            start,
            bucketStart,
        );

        const overlapEnd = Math.min(
            end,
            bucketEnd,
        );

        if (overlapEnd > overlapStart) {
            bucket[field] +=
                (overlapEnd - overlapStart) /
                60000;
        }
    });
}

export function buildHourlySummary(
    intervals: MachineIntervalsData,
    shiftFromUtc: string,
    shiftToUtc: string,
): HourlySummary[] {
    const shiftStart = new Date(
        shiftFromUtc,
    ).getTime();

    const shiftEnd = new Date(
        shiftToUtc,
    ).getTime();

    if (shiftEnd <= shiftStart) {
        return [];
    }

    const buckets: HourlySummary[] = [];

    const startParts = new Intl.DateTimeFormat(
        'en-CA',
        {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            hourCycle: 'h23',
        },
    )
        .formatToParts(new Date(shiftStart))
        .reduce<Record<string, string>>(
            (result, part) => {
                if (part.type !== 'literal') {
                    result[part.type] = part.value;
                }

                return result;
            },
            {},
        );

    const startDate =
        `${startParts.year}-${startParts.month}-${startParts.day}`;

    const startHour = Number(
        startParts.hour,
    );

    let bucketStart = getIstHourStartUtc(
        startDate,
        startHour,
    );

    /**
     * Build hourly buckets until the shift ends
     */
    while (bucketStart < shiftEnd) {
        const bucketDate = new Date(
            bucketStart,
        );

        buckets.push({
            bucketStart: bucketDate,

            label: new Intl.DateTimeFormat(
                'en-IN',
                {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                },
            ).format(bucketDate),

            total: 0,
            pass: 0,
            fail: 0,

            runtimeMinutes: 0,
            unplannedProductionMinutes: 0,
            stoppageMinutes: 0,
            unknownDowntimeMinutes: 0,

            idealCycleTimeSeconds: null,
            actualCycleTimeSeconds: null,

            isFuture: false,
        });

        bucketStart += 60 * 60 * 1000;
    }

    /**
     * Runtime
     */
    intervals?.runtimes?.forEach(
        (segment: RuntimeSegment) => {
            const field =
                segment.type ===
                    'unknown unplanned production'
                    ? 'unplannedProductionMinutes'
                    : 'runtimeMinutes';

            addSegmentMinutes(
                buckets,
                segment,
                field,
                shiftStart,
                shiftEnd,
            );
        },
    );

    /**
     * Stoppage
     */
    intervals.stoppages.forEach(
        (segment: StoppageSegment) => {
            addSegmentMinutes(
                buckets,
                segment,
                'stoppageMinutes',
                shiftStart,
                shiftEnd,
            );
        },
    );

    /**
     * Unknown downtime
     */
    intervals.downtimes.forEach(
        (segment: DowntimeSegment) => {
            if (segment.type === 'unknown') {
                addSegmentMinutes(
                    buckets,
                    segment,
                    'unknownDowntimeMinutes',
                    shiftStart,
                    shiftEnd,
                );
            }
        },
    );

    /**
     * Production counts.
     *
     * Match using IST hour instead of relying
     * on the browser's timezone.
     */
    const bucketsByIstHour = new Map<
        string,
        HourlySummary
    >();

    buckets.forEach((bucket) => {
        bucketsByIstHour.set(
            getIstHourKey(bucket.bucketStart),
            bucket,
        );
    });

    intervals.produce_counts.forEach(
        (produce) => {
            const key = getIstHourKey(
                produce.bucket_start,
            );

            const bucket =
                bucketsByIstHour.get(key);

            if (!bucket) {
                return;
            }

            bucket.pass += produce.ok_count;
            bucket.fail += produce.ng_count;
            bucket.total +=
                produce.ok_count +
                produce.ng_count;
        },
    );

    /**
     * Do not show future buckets for an
     * in-progress shift.
     *
     * Current time is an instant, so comparing
     * UTC timestamps keeps this timezone-safe.
     */
    const now = Date.now();

    buckets.forEach((bucket) => {
        if (bucket.bucketStart.getTime() >= now) {
            bucket.isFuture = true;
        }
    });

    return buckets;
}

export function mergeHourlyCycleTimes(
    summary: HourlySummary[],
    analyticsRows: AnalyticsQueryRow[],
): HourlySummary[] {
    const analyticsByIstHour = new Map<
        string,
        AnalyticsQueryRow
    >();

    analyticsRows.forEach((row) => {
        analyticsByIstHour.set(
            getIstHourKey(row.bucket_start),
            row,
        );
    });

    return summary.map((hour) => {
        if (hour.isFuture) {
            return {
                ...hour,
                idealCycleTimeSeconds: null,
                actualCycleTimeSeconds: null,
            };
        }
        
        const matchingRow =
            analyticsByIstHour.get(
                getIstHourKey(hour.bucketStart),
            );

        if (!matchingRow) {
            return {
                ...hour,
                idealCycleTimeSeconds: null,
                actualCycleTimeSeconds: null,
            };
        }

        return {
            ...hour,
            idealCycleTimeSeconds:
                matchingRow.ideal_cycle_time_seconds,
            actualCycleTimeSeconds:
                matchingRow.actual_cycle_time_seconds,
        };
    });
}
