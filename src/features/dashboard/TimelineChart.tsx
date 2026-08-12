import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Box,
    Paper,
    Tooltip,
    Typography,
} from '@mui/material';

import type { MachineIntervalsData } from './machine-intervals.types';
import {
    buildTimelineSegments,
    type TimelineSegment,
} from './dashboard.utils';

interface TimelineChartProps {
    intervals: MachineIntervalsData;
    shiftFromUtc: string;
    shiftToUtc: string;
    height?: number;
}

const LABEL_WIDTH = 110;
const ROW_HEIGHT = 42;
const MIN_ZOOM = 1;
const MAX_ZOOM = 10;

function formatDuration(
    milliseconds: number,
): string {
    const totalSeconds = Math.round(
        milliseconds / 1000,
    );

    const hours = Math.floor(
        totalSeconds / 3600,
    );

    const minutes = Math.floor(
        (totalSeconds % 3600) / 60,
    );

    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }

    if (minutes > 0) {
        return `${minutes}m ${seconds}s`;
    }

    return `${seconds}s`;
}

function formatTime(timestamp: number): string {
    return new Intl.DateTimeFormat(
        'en-IN',
        {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        },
    ).format(new Date(timestamp));
}

function getSegmentLabel(
    segment: TimelineSegment,
): string {
    return segment.label || segment.category;
}

function getSegmentColor(
    segment: TimelineSegment,
): string {
    switch (segment.type) {
        case 'runtime':
            return '#4caf50';

        case 'stoppage':
            return '#ff9800';

        case 'downtime':
            return '#f44336';

        default:
            return '#9e9e9e';
    }
}

interface Marker {
    segment: TimelineSegment;
    x: number;
    width: number;
}

export default function TimelineChart({
    intervals,
    shiftFromUtc,
    shiftToUtc,
    height = 300,
}: TimelineChartProps) {
    const containerRef =
        useRef<HTMLDivElement | null>(null);

    const scrollContainerRef =
        useRef<HTMLDivElement | null>(null);

    const [containerWidth, setContainerWidth] =
        useState(0);

    const [zoom, setZoom] = useState(1);

    const [hoveredSegment, setHoveredSegment] =
        useState<TimelineSegment | null>(null);

    const segments = useMemo(
        () => {
            if (!intervals || !shiftFromUtc || !shiftToUtc) {
                return [];
            }
            return buildTimelineSegments(
                intervals,
                shiftFromUtc,
                shiftToUtc,
            );
        }, [
        intervals,
        shiftFromUtc,
        shiftToUtc,
    ],
    );

    const shiftStart = useMemo(
        () =>
            new Date(
                shiftFromUtc,
            ).getTime(),
        [shiftFromUtc],
    );

    const shiftEnd = useMemo(
        () =>
            new Date(
                shiftToUtc,
            ).getTime(),
        [shiftToUtc],
    );

    const shiftDuration =
        shiftEnd - shiftStart;

    /**
     * Observe container resizing so the chart
     * remains responsive.
     */
    useEffect(() => {
        const element =
            containerRef.current;

        if (!element) {
            return;
        }

        const observer =
            new ResizeObserver(
                (entries) => {
                    const width =
                        entries[0]?.contentRect.width ??
                        0;

                    setContainerWidth(width);
                },
            );

        observer.observe(element);

        return () => {
            observer.disconnect();
        };
    }, []);

    const chartWidth = Math.max(
        containerWidth - LABEL_WIDTH,
        1,
    );

    const scaledWidth =
        chartWidth * zoom;

    /**
     * Precompute marker geometry.
     *
     * This is intentionally outside draw/hover
     * handlers so positions don't change between
     * redraws.
     */
    const markers = useMemo<Marker[]>(
        () => {
            if (
                shiftDuration <= 0 ||
                scaledWidth <= 0
            ) {
                return [];
            }

            return segments.map(
                (segment) => {
                    const startRatio =
                        (segment.start -
                            shiftStart) /
                        shiftDuration;

                    const endRatio =
                        (segment.end -
                            shiftStart) /
                        shiftDuration;

                    return {
                        segment,
                        x:
                            startRatio *
                            scaledWidth,

                        width: Math.max(
                            (endRatio -
                                startRatio) *
                            scaledWidth,
                            1,
                        ),
                    };
                },
            );
        },
        [
            segments,
            shiftStart,
            shiftDuration,
            scaledWidth,
        ],
    );

    /**
     * Find the closest segment without scanning
     * every segment on every mouse movement.
     *
     * Timeline segments are sorted by start time.
     */
    const findClosestSegment =
        useCallback(
            (
                mouseX: number,
            ): TimelineSegment | null => {
                if (!markers.length) {
                    return null;
                }

                const x =
                    mouseX +
                    (scrollContainerRef.current?.scrollLeft ?? 0);

                let low = 0;
                let high =
                    markers.length - 1;

                while (low <= high) {
                    const middle =
                        Math.floor(
                            (low + high) / 2,
                        );

                    const marker =
                        markers[middle];

                    if (
                        x <
                        marker.x
                    ) {
                        high =
                            middle - 1;
                    } else if (
                        x >
                        marker.x +
                        marker.width
                    ) {
                        low =
                            middle + 1;
                    } else {
                        return marker.segment;
                    }
                }

                /**
                 * Cursor isn't directly inside a
                 * marker. Check only its neighbours.
                 */
                const candidates = [
                    markers[Math.max(0, high)],
                    markers[
                    Math.min(
                        markers.length - 1,
                        low,
                    )
                    ],
                ].filter(
                    Boolean,
                );

                let closest:
                    | Marker
                    | undefined;

                let closestDistance =
                    Infinity;

                candidates.forEach(
                    (candidate) => {
                        const distance =
                            candidate.x >
                                x
                                ? candidate.x -
                                x
                                : x -
                                (candidate.x +
                                    candidate.width);

                        if (
                            distance <
                            closestDistance
                        ) {
                            closest =
                                candidate;

                            closestDistance =
                                distance;
                        }
                    },
                );

                /**
                 * Pixel-based threshold instead of
                 * a percentage of the full shift.
                 */
                if (
                    closest &&
                    closestDistance <= 12
                ) {
                    return closest.segment;
                }

                return null;
            },
            [markers],
        );

    const handleMouseMove =
        useCallback(
            (
                event: React.MouseEvent<HTMLDivElement>,
            ) => {
                const element =
                    event.currentTarget;

                const rect =
                    element.getBoundingClientRect();

                const mouseX =
                    event.clientX -
                    rect.left -
                    LABEL_WIDTH;

                if (mouseX < 0) {
                    setHoveredSegment(null);
                    return;
                }

                setHoveredSegment(
                    findClosestSegment(
                        mouseX,
                    ),
                );
            },
            [findClosestSegment],
        );

    const handleMouseLeave =
        useCallback(() => {
            setHoveredSegment(null);
        }, []);

    const handleZoomIn =
        useCallback(() => {
            setZoom((value) =>
                Math.min(
                    value + 0.5,
                    MAX_ZOOM,
                ),
            );
        }, []);

    const handleZoomOut =
        useCallback(() => {
            setZoom((value) =>
                Math.max(
                    value - 0.5,
                    MIN_ZOOM,
                ),
            );
        }, []);

    const handleResetZoom =
        useCallback(() => {
            setZoom(1);
        }, []);

    const hourMarkers = useMemo(() => {
        if (shiftDuration <= 0) {
            return [];
        }

        const result: {
            timestamp: number;
            x: number;
            label: string;
        }[] = [];

        let timestamp = shiftStart;

        while (timestamp < shiftEnd) {
            const ratio =
                (timestamp - shiftStart) /
                shiftDuration;

            result.push({
                timestamp,
                x: ratio * scaledWidth,
                label: formatTime(timestamp),
            });

            timestamp += 60 * 60 * 1000;
        }

        return result;
    }, [
        shiftStart,
        shiftEnd,
        shiftDuration,
        scaledWidth,
    ]);

    if (!containerWidth) {
        return (
            <Paper
                ref={containerRef}
                sx={{ p: 2 }}
            >
                <Box
                    sx={{
                        height,
                        display: 'flex',
                        alignItems:
                            'center',
                        justifyContent:
                            'center',
                    }}
                >
                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        Loading timeline…
                    </Typography>
                </Box>
            </Paper>
        );
    }

    return (
        <Paper
            ref={containerRef}
            sx={{
                mt: 3,
                overflow: 'visible',
                minWidth: 0,
                width: '100%',
            }}
        >
            <Box
                sx={{
                    px: 2,
                    py: 1.5,
                    display: 'flex',
                    justifyContent:
                        'space-between',
                    alignItems: 'center',
                }}
            >
                <Typography variant="h6">
                    Production Timeline
                </Typography>

                <Box
                    sx={{
                        display: 'flex',
                        gap: 1,
                    }}
                >
                    <button
                        type="button"
                        onClick={handleZoomOut}
                        disabled={
                            zoom <= MIN_ZOOM
                        }
                    >
                        −
                    </button>

                    <button
                        type="button"
                        onClick={handleResetZoom}
                    >
                        Reset
                    </button>

                    <button
                        type="button"
                        onClick={handleZoomIn}
                        disabled={
                            zoom >= MAX_ZOOM
                        }
                    >
                        +
                    </button>
                </Box>
            </Box>

            <Box
                onMouseMove={
                    handleMouseMove
                }
                onMouseLeave={
                    handleMouseLeave
                }
                ref={scrollContainerRef}
                sx={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: '100%',
                    minWidth: 0,
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    WebkitOverflowScrolling: 'touch',
                }}
            >
                <Box
                    sx={{
                        position: 'relative',
                        width: LABEL_WIDTH + scaledWidth,
                        minWidth: '100%',
                        flexShrink: 0,
                        height,
                    }}
                >
                    {/* Hour grid */}
                    <Box
                        sx={{
                            position:
                                'absolute',
                            left:
                                LABEL_WIDTH,
                            top: 0,
                            width:
                                scaledWidth,
                            height:
                                '100%',
                            pointerEvents:
                                'none',
                        }}
                    >
                        {hourMarkers.map(
                            (hour) => (
                                <Box
                                    key={
                                        hour.timestamp
                                    }
                                    sx={{
                                        position:
                                            'absolute',
                                        left:
                                            hour.x,
                                        top: 0,
                                        bottom: 0,
                                        borderLeft:
                                            '1px dashed',
                                        borderColor:
                                            'divider',
                                    }}
                                >
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            position:
                                                'absolute',
                                            top: 4,
                                            left: 4,
                                            whiteSpace:
                                                'nowrap',
                                            transform:
                                                hour.timestamp >= shiftEnd - 60 * 60 * 1000
                                                    ? 'translateX(-100%)'
                                                    : undefined,
                                        }}
                                    >
                                        {
                                            hour.label
                                        }
                                    </Typography>
                                </Box>
                            ),
                        )}
                    </Box>

                    {/* Timeline row */}
                    <Box
                        sx={{
                            position:
                                'absolute',
                            left:
                                LABEL_WIDTH,
                            top: 50,
                            width:
                                scaledWidth,
                            height:
                                ROW_HEIGHT,
                        }}
                    >
                        {markers.map(
                            (marker) => (
                                <Tooltip
                                    key={`${marker.segment.start}-${marker.segment.end}-${marker.segment.type}`}
                                    placement="top"
                                    slotProps={{
                                        popper: {
                                            modifiers: [
                                                {
                                                    name: 'offset',
                                                    options: {
                                                        offset: [0, 8],
                                                    },
                                                },
                                                {
                                                    name: 'preventOverflow',
                                                    options: {
                                                        padding: 8,
                                                    },
                                                },
                                            ],
                                        },
                                    }}
                                    title={
                                        <Box>
                                            <Typography
                                                variant="body2"
                                                fontWeight={600}
                                            >
                                                {getSegmentLabel(
                                                    marker.segment,
                                                )}
                                            </Typography>

                                            <Typography
                                                variant="caption"
                                                display="block"
                                            >
                                                {
                                                    formatTime(
                                                        marker.segment
                                                            .start,
                                                    )
                                                }
                                                {' – '}
                                                {
                                                    formatTime(
                                                        marker.segment
                                                            .end,
                                                    )
                                                }
                                            </Typography>

                                            <Typography
                                                variant="caption"
                                                display="block"
                                            >
                                                {
                                                    formatDuration(
                                                        marker.segment
                                                            .end -
                                                        marker.segment
                                                            .start,
                                                    )
                                                }
                                            </Typography>
                                        </Box>
                                    }
                                >
                                    <Box
                                        sx={{
                                            position:
                                                'absolute',
                                            left:
                                                marker.x,
                                            width:
                                                marker.width,
                                            minWidth:
                                                2,
                                            height:
                                                ROW_HEIGHT,
                                            borderRadius:
                                                0.5,
                                            backgroundColor:
                                                getSegmentColor(
                                                    marker.segment,
                                                ),
                                            cursor:
                                                'default',
                                            opacity:
                                                hoveredSegment ===
                                                    marker.segment
                                                    ? 0.8
                                                    : 1,
                                        }}
                                    />
                                </Tooltip>
                            ),
                        )}
                    </Box>

                    {/* Y-axis label */}
                    <Typography
                        variant="body2"
                        sx={{
                            position:
                                'absolute',
                            left: 16,
                            top: 60,
                            fontWeight: 500,
                        }}
                    >
                        Machine
                    </Typography>
                </Box>
            </Box>
        </Paper>
    );
}