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
const MIN_ZOOM_MS = 60 * 1000;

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
                    ? 'FAIL'
                    : 'PASS',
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

    const [zoom, setZoom] = useState({
        from: new Date(shiftFromUtc).getTime(),
        to: new Date(shiftToUtc).getTime(),
    });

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

    useEffect(() => {
        setZoom({
            from: new Date(shiftFromUtc).getTime(),
            to: new Date(shiftToUtc).getTime(),
        });
    }, [shiftFromUtc, shiftToUtc]);

    /*
     * Precompute marker timestamps once.
     * draw() never parses dates and never calls Math.random().
     */
    const visibleMarkers = useMemo<ChartPoint[]>(() => {
        const range = zoom.to - zoom.from;

        if (range <= 0) {
            return [];
        }

        return markers
            .filter(
                (marker) =>
                    marker.timestamp >= zoom.from &&
                    marker.timestamp <= zoom.to,
            )
            .map((marker) => ({
                ...marker,
                x:
                    ((marker.timestamp - zoom.from) /
                        range) *
                    1000,
            }));
    }, [markers, zoom]);

    useEffect(() => {
        const canvas = canvasRef.current;

        if (!canvas) {
            return;
        }

        const parent = canvas.parentElement;

        if (!parent) {
            return;
        }

        const width = parent.clientWidth;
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

        const range = zoom.to - zoom.from;

        const xForTimestamp = (timestamp: number) =>
            ((timestamp - zoom.from) / range) * width;

        /*
         * Timeline background
         */
        context.fillStyle = '#fafafa';
        context.fillRect(0, 0, width, HEIGHT);

        /*
         * Hour grid
         */
        const firstHour =
            Math.floor(zoom.from / 3600000) *
            3600000;

        context.font = '11px sans-serif';
        context.textAlign = 'center';

        for (
            let timestamp = firstHour;
            timestamp <= zoom.to;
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
                    segment.end <= zoom.from ||
                    segment.start >= zoom.to
                ) {
                    return;
                }

                const start = Math.max(
                    segment.start,
                    zoom.from,
                );

                const end = Math.min(
                    segment.end,
                    zoom.to,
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
            const x = marker.x * (width / 1000);

            context.beginPath();
            context.arc(
                x,
                160,
                marker.result === 'FAIL' ? 4 : 3,
                0,
                Math.PI * 2,
            );

            context.fillStyle =
                marker.result === 'FAIL'
                    ? '#d32f2f'
                    : '#1976d2';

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
    }, [segments, visibleMarkers, zoom]);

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

        const timestamp =
            zoom.from +
            ratio * (zoom.to - zoom.from);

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
        const markerX =
            ((nearest.timestamp - zoom.from) /
                (zoom.to - zoom.from)) *
            rect.width;

        if (Math.abs(markerX - x) <= 8) {
            setHoveredMarker(nearest);
        } else {
            setHoveredMarker(null);
        }
    };

    const handleDoubleClick = () => {
        setZoom({
            from: new Date(shiftFromUtc).getTime(),
            to: new Date(shiftToUtc).getTime(),
        });
    };

    const zoomIn = () => {
        const range = zoom.to - zoom.from;

        if (range <= MIN_ZOOM_MS) {
            return;
        }

        const center = zoom.from + range / 2;
        const newRange = range * 0.6;

        setZoom({
            from: Math.max(
                new Date(shiftFromUtc).getTime(),
                center - newRange / 2,
            ),
            to: Math.min(
                new Date(shiftToUtc).getTime(),
                center + newRange / 2,
            ),
        });
    };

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
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={zoomIn}
                    >
                        Zoom
                    </Button>

                    <Button
                        size="small"
                        variant="outlined"
                        onClick={handleDoubleClick}
                    >
                        Reset
                    </Button>
                </Stack>
            </Stack>

            <Box
                sx={{
                    position: 'relative',
                    width: '100%',
                    overflow: 'hidden',
                }}
            >
                <canvas
                    ref={canvasRef}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={() =>
                        setHoveredMarker(null)
                    }
                    onDoubleClick={handleDoubleClick}
                    style={{
                        display: 'block',
                        width: '100%',
                    }}
                />

                {hoveredMarker && (
                    <Box
                        sx={{
                            position: 'absolute',
                            top: 30,
                            left: tooltipX,
                            transform: 'translateX(-50%)',
                            px: 1.5,
                            py: 1,
                            borderRadius: 1,
                            bgcolor: 'background.paper',
                            boxShadow: 2,
                            pointerEvents: 'none',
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