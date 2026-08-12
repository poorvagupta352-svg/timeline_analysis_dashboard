import {
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Box,
    Button,
    Paper,
    Stack,
    Typography,
} from '@mui/material';

import type { MachineIntervalsData } from '../features/dashboard/machine-intervals.types';
import {
    buildTimelineSegments,
    getIstHourStartUtc,
    type TimelineSegment,
} from '../features/dashboard/dashboard.utils';

interface TimelineChartProps {
    data: MachineIntervalsData;
    shiftFromUtc: string;
    shiftToUtc: string;
    showIndividualProduces: boolean;
}

interface ProduceMarker {
    timestamp: number;
    result: 'PASS' | 'FAIL';
}

interface ChartPoint {
    timestamp: number;
    x: number;
    result: 'PASS' | 'FAIL';
}

const HEIGHT = 260;

const SEGMENT_COLORS: Record<string, string> = {
    runtime: '#81c784',
    'unknown unplanned production': '#ffb74d',
    downtime: '#bdbdbd',
    stoppage: '#e57373',
};

const MARKER_COLORS = {
    PASS: '#1976d2',
    FAIL: '#d32f2f',
} as const;

const LEGEND_ITEMS = [
    { label: 'Planned Runtime', color: SEGMENT_COLORS.runtime },
    {
        label: 'Unplanned Production',
        color: SEGMENT_COLORS['unknown unplanned production'],
    },
    { label: 'Unknown Downtime', color: SEGMENT_COLORS.downtime },
    { label: 'Stoppage', color: SEGMENT_COLORS.stoppage },
    { label: 'Pass', color: MARKER_COLORS.PASS },
    { label: 'Fail', color: MARKER_COLORS.FAIL },
];

const formatIst = (timestamp: number) =>
    new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).format(new Date(timestamp));

const getMarkerData = (
    data: MachineIntervalsData,
    showIndividualProduces: boolean,
): ProduceMarker[] => {
    if (showIndividualProduces) {
        return (data.produces ?? [])
            .flatMap((bucket) => bucket.produces ?? [])
            .map((produce) => ({
                timestamp: new Date(
                    produce.first_seen_ts,
                ).getTime(),
                result: produce.result,
            }))
            .filter((marker) => Number.isFinite(marker.timestamp))
            .sort((a, b) => a.timestamp - b.timestamp);
    }

    return (data.produce_counts ?? [])
        .map((bucket) => ({
            timestamp: new Date(bucket.bucket_start).getTime(),
            result:
                bucket.ng_count > 0
                    ? ('FAIL' as const)
                    : ('PASS' as const),
        }))
        .filter((marker) => Number.isFinite(marker.timestamp))
        .sort((a, b) => a.timestamp - b.timestamp);
};

export default function TimelineChart({
    data,
    shiftFromUtc,
    shiftToUtc,
    showIndividualProduces,
}: TimelineChartProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const [zoomLevel, setZoomLevel] = useState(1); // 1x - 10x
    const MIN_ZOOM = 1;
    const MAX_ZOOM = 10;

    const shiftStart = useMemo(() => new Date(shiftFromUtc).getTime(), [shiftFromUtc]);
    const shiftEnd = useMemo(() => new Date(shiftToUtc).getTime(), [shiftToUtc]);
    const shiftRange = shiftEnd - shiftStart;

    const [hoveredMarker, setHoveredMarker] =
        useState<ProduceMarker | null>(null);

    const [tooltipX, setTooltipX] = useState(0);

    const segments = useMemo(
        () => {
            if (!shiftFromUtc || !shiftToUtc) {
                return [];
            }
            return buildTimelineSegments(
                data,
                shiftFromUtc,
                shiftToUtc,
            );
        }, [data, shiftFromUtc, shiftToUtc],
    );

    const markers = useMemo(
        () =>
            getMarkerData(
                data,
                showIndividualProduces,
            ),
        [data, showIndividualProduces],
    );

    const wrapperRef = useRef<HTMLDivElement>(null);
    const [containerWidth, setContainerWidth] = useState(0);

    useEffect(() => {
        const el = wrapperRef.current;
        if (!el) return;
        const observer = new ResizeObserver((entries) => {
            setContainerWidth(entries[0]?.contentRect.width ?? 0);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const canvasWidth = Math.max(containerWidth * zoomLevel, 1);

    /*
     * Precompute marker timestamps once.
     * draw() never parses dates and never calls Math.random().
     */
    const visibleMarkers = useMemo<ChartPoint[]>(() => {
        if (shiftRange <= 0 || canvasWidth <= 0) return [];
        return markers.map((marker) => ({
            ...marker,
            x: ((marker.timestamp - shiftStart) / shiftRange) * canvasWidth,
        }));
    }, [markers, shiftStart, shiftRange, canvasWidth]);

    function getFirstIstHour(timestamp: number): number {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            hourCycle: 'h23',
        })
            .formatToParts(new Date(timestamp))
            .reduce<Record<string, string>>((result, part) => {
                if (part.type !== 'literal') {
                    result[part.type] = part.value;
                }
                return result;
            }, {});

        return getIstHourStartUtc(
            `${parts.year}-${parts.month}-${parts.day}`,
            Number(parts.hour),
        );
    }

    useEffect(() => {
        const canvas = canvasRef.current;

        if (!canvas) {
            return;
        }

        const parent = canvas.parentElement;

        if (!parent) {
            return;
        }

        const width = canvasWidth;
        const dpr = window.devicePixelRatio || 1;

        canvas.width = width * dpr;
        canvas.height = HEIGHT * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${HEIGHT}px`;

        const context = canvas.getContext('2d');

        if (!context) {
            return;
        }

        context.scale(dpr, dpr);
        context.clearRect(0, 0, width, HEIGHT);

        const xForTimestamp = (timestamp: number) =>
            ((timestamp - shiftStart) / shiftRange) * canvasWidth;

        /*
         * Timeline background
         */
        context.fillStyle = '#fafafa';
        context.fillRect(0, 0, width, HEIGHT);

        const firstHour = getFirstIstHour(shiftStart);

        context.font = '11px sans-serif';
        context.textAlign = 'center';

        for (
            let timestamp = firstHour;
            timestamp <= shiftEnd;
            timestamp += 3600000
        ) {
            const x = xForTimestamp(timestamp);

            if (x < 0 || x > width) {
                continue;
            }

            context.strokeStyle = '#e0e0e0';
            context.beginPath();
            context.moveTo(x, 25);
            context.lineTo(x, HEIGHT - 35);
            context.stroke();

            context.fillStyle = '#666';
            context.fillText(
                formatIst(timestamp),
                x,
                18,
            );
        }

        /*
         * Segment bands
         */
        const segmentY = 55;
        const segmentHeight = 65;

        segments.forEach(
            (segment: TimelineSegment) => {
                if (
                    segment.end <= shiftStart ||
                    segment.start >= shiftEnd
                ) {
                    return;
                }

                const start = Math.max(
                    segment.start,
                    shiftStart,
                );

                const end = Math.min(
                    segment.end,
                    shiftEnd,
                );

                const x = xForTimestamp(start);
                const endX = xForTimestamp(end);

                const colors: Record<
                    string,
                    string
                > = {
                    runtime: '#81c784',
                    'unknown unplanned production':
                        '#ffb74d',
                    downtime: '#bdbdbd',
                    stoppage: '#e57373',
                };

                context.fillStyle =
                    colors[segment.category] ??
                    colors[segment.type] ??
                    '#90a4ae';

                context.fillRect(
                    x,
                    segmentY,
                    Math.max(endX - x, 1),
                    segmentHeight,
                );
            },
        );

        /*
         * Produce markers.
         *
         * Geometry was already calculated by useMemo.
         */
        visibleMarkers.forEach((marker) => {
            const radius = marker.result === 'FAIL' ? 4 : 3;
            const rawX = marker.x;
            const x = Math.max(radius, Math.min(width - radius, rawX));

            context.beginPath();
            context.arc(x, 160, radius, 0, Math.PI * 2);

            context.fillStyle =
                marker.result === 'FAIL' ? MARKER_COLORS.FAIL : MARKER_COLORS.PASS;

            context.fill();
        });

        /*
         * Axis
         */
        context.strokeStyle = '#999';
        context.beginPath();
        context.moveTo(0, HEIGHT - 30);
        context.lineTo(width, HEIGHT - 30);
        context.stroke();
    }, [segments, visibleMarkers, shiftStart, shiftEnd, canvasWidth]);

    /*
     * Binary search for nearest marker.
     *
     * This avoids scanning all 10k–20k markers on every mouse move.
     */
    const findNearestMarker = (
        timestamp: number,
    ): ProduceMarker | null => {
        let low = 0;
        let high = markers.length - 1;

        while (low <= high) {
            const middle = (low + high) >> 1;

            if (
                markers[middle].timestamp <
                timestamp
            ) {
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }

        const candidates: ProduceMarker[] = [];

        if (low < markers.length) {
            candidates.push(markers[low]);
        }

        if (low > 0) {
            candidates.push(markers[low - 1]);
        }

        if (!candidates.length) {
            return null;
        }

        return candidates.reduce((closest, current) =>
            Math.abs(
                current.timestamp - timestamp,
            ) <
                Math.abs(
                    closest.timestamp - timestamp,
                )
                ? current
                : closest,
        );
    };

    const handleMouseMove = (
        event: React.MouseEvent<HTMLCanvasElement>,
    ) => {
        const canvas = canvasRef.current;

        if (!canvas) {
            return;
        }

        const rect = canvas.getBoundingClientRect();

        const x = event.clientX - rect.left;
        setTooltipX(x);

        const ratio = x / rect.width;

        const timestamp = shiftStart + ratio * shiftRange;

        const nearest =
            findNearestMarker(timestamp);

        if (!nearest) {
            setHoveredMarker(null);
            return;
        }

        /*
         * Pixel-based threshold.
         * Do not use a percentage of the entire time range.
         */
        const markerX = ((nearest.timestamp - shiftStart) / shiftRange) * rect.width;

        if (Math.abs(markerX - x) <= 8) {
            setHoveredMarker(nearest);
        } else {
            setHoveredMarker(null);
        }
    };

    const handleDoubleClick = () => {
        setZoomLevel(1);
        if (wrapperRef.current) wrapperRef.current.scrollLeft = 0;
    };

    const zoomIn = () => setZoomLevel((z) => Math.min(z + 1, MAX_ZOOM));
    const zoomOut = () => setZoomLevel((z) => Math.max(z - 1, MIN_ZOOM));

    return (
        <Paper sx={{ p: 2 }}>
            <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 1 }}
            >
                <Typography variant="h6">
                    Timeline
                </Typography>

                <Stack direction="row" spacing={1}>
                    <Stack direction="row" spacing={1}>
                        <Button size="small" variant="outlined" onClick={zoomOut} disabled={zoomLevel <= MIN_ZOOM}>
                            −
                        </Button>

                        <Button size="small" variant="outlined" onClick={zoomIn} disabled={zoomLevel >= MAX_ZOOM}>
                            +
                        </Button>

                        <Button size="small" variant="outlined" onClick={handleDoubleClick}>
                            Reset
                        </Button>
                    </Stack>
                </Stack>
            </Stack>

            <Stack
                direction="row"
                spacing={2}
                flexWrap="wrap"
                sx={{ mb: 1.5, rowGap: 0.5 }}
            >
                {LEGEND_ITEMS.map((item) => (
                    <Stack
                        key={item.label}
                        direction="row"
                        spacing={0.75}
                        alignItems="center"
                    >
                        <Box
                            sx={{
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                bgcolor: item.color,
                                flexShrink: 0,
                            }}
                        />

                        <Typography variant="caption" color="text.secondary">
                            {item.label}
                        </Typography>
                    </Stack>
                ))}
            </Stack>

            <Box
                ref={wrapperRef}
                sx={{
                    position: 'relative',
                    width: '100%',
                    overflowX: 'auto',
                    overflowY: 'hidden'
                }}
            >
                <Box sx={{ overflow: 'hidden', width: canvasWidth }}>
                    <canvas
                        ref={canvasRef}
                        onMouseMove={handleMouseMove}
                        onMouseLeave={() =>
                            setHoveredMarker(null)
                        }
                        onDoubleClick={handleDoubleClick}
                        style={{ display: 'block', width: canvasWidth, height: HEIGHT }}
                    />
                </Box>

                {hoveredMarker && (
                    <Box
                        sx={{
                            position: 'absolute',
                            top: 30,
                            left: Math.min(Math.max(tooltipX, 40), (canvasRef.current?.clientWidth ?? 0) - 40),
                            transform: 'translateX(-50%)',
                            px: 1.5,
                            py: 1,
                            borderRadius: 1,
                            bgcolor: 'background.paper',
                            boxShadow: 2,
                            pointerEvents: 'none',
                            zIndex: 1,
                        }}
                    >
                        <Typography variant="caption">
                            {formatIst(
                                hoveredMarker.timestamp,
                            )}
                        </Typography>

                        <Typography
                            variant="body2"
                            fontWeight={600}
                        >
                            {hoveredMarker.result}
                        </Typography>
                    </Box>
                )}
            </Box>
        </Paper>
    );
}