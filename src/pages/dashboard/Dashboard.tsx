import { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    FormControl,
    FormControlLabel,
    InputLabel,
    MenuItem,
    Select,
    Stack,
    Switch,
    TextField,
    Typography,
} from '@mui/material';

import { useAuth } from '../../features/auth/AuthContext';
import { ApiError } from '../../api/client';

import {
    getAssetsTree,
    getShifts,
} from '../../features/dashboard/dashboard.api';

import {
    getMachineIntervals,
} from '../../features/dashboard/machine-intervals.api';

import type {
    AssetNode,
    Shift,
    ShiftOption,
} from '../../features/dashboard/dashboard.types';

import type {
    MachineIntervalsData,
    MachineIntervalsRequest,
} from '../../features/dashboard/machine-intervals.types';

import { buildHourlySummary, buildShiftOptions, flattenAssets, mergeHourlyCycleTimes } from '../../features/dashboard/dashboard.utils';
import { istToUtc } from '../../utils/date';
import type { AnalyticsQueryData, AnalyticsQueryRequest } from '../../features/dashboard/analytics.types';
import { getHourlyCycleTimes } from '../../features/dashboard/analytics.api';
import TimelineChart from '../../components/Timeline';
import HourlySummaryTable from '../../components/HourlySummaryTable';

function getShiftWindow(
    date: string,
    shiftOption: ShiftOption,
): { from: string; to: string } {
    const { startTime, endTime } = shiftOption;

    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);

    const endDate =
        endMinutes <= startMinutes
            ? addOneDay(date)
            : date;

    return {
        from: istToUtc(date, startTime),
        to: istToUtc(endDate, endTime),
    };
}

function toMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);

    return hours * 60 + minutes;
}

function addOneDay(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    const value = new Date(year, month - 1, day);

    value.setDate(value.getDate() + 1);

    return [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
    ].join('-');
}

export default function Dashboard() {
    const { user, logout } = useAuth();

    const [assets, setAssets] = useState<AssetNode[]>([]);
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [error, setError] = useState<string | null>(null);

    const [selectedAssetId, setSelectedAssetId] = useState('');
    const [selectedShiftOptionId, setSelectedShiftOptionId] =
        useState('');
    const [selectedDate, setSelectedDate] = useState(
        '2026-06-23',
    );

    const [showIndividualProduces, setShowIndividualProduces] =
        useState(false);

    const [isLoading, setIsLoading] = useState(true);
    const [isTimelineLoading, setIsTimelineLoading] =
        useState(false);

    const [machineIntervals, setMachineIntervals] =
        useState<MachineIntervalsData | null>(null);

    const [analyticsData, setAnalyticsData] =
        useState<AnalyticsQueryData | null>(null);

    const [isAnalyticsLoading, setIsAnalyticsLoading] =
        useState(false);

    const flatAssets = useMemo(
        () => flattenAssets(assets),
        [assets],
    );

    const shiftOptions = useMemo(
        () => buildShiftOptions(shifts),
        [shifts],
    );

    const selectedShiftOption = shiftOptions.find(
        (option) =>
            `${option.shift.id}-${option.startTime}` ===
            selectedShiftOptionId,
    );

    const selectedAsset = flatAssets.find(
        (asset) => asset.id === selectedAssetId,
    );

    const shiftWindow = useMemo(() => {
        if (!selectedShiftOption || !selectedDate) {
            return null;
        }

        return getShiftWindow(
            selectedDate,
            selectedShiftOption,
        );
    }, [selectedShiftOption, selectedDate]);

    const handleRefresh = async () => {
        await Promise.all([
            loadMachineIntervals(),
            loadAnalytics(),
        ]);
    };

    const loadFilters = async () => {
        try {
            setIsLoading(true);
            setError(null);

            const [assetsResponse, shiftsResponse] =
                await Promise.all([
                    getAssetsTree(),
                    getShifts(),
                ]);

            setAssets(assetsResponse.data);
            setShifts(shiftsResponse.data);

            const firstAsset = flattenAssets(
                assetsResponse.data,
            )[0];

            if (firstAsset) {
                setSelectedAssetId(firstAsset.id);
            }

            const activeShift = shiftsResponse.data.find(
                (shift) => shift.is_active,
            );

            if (activeShift?.shift_timings.length) {
                const firstTiming = activeShift.shift_timings[0];

                setSelectedShiftOptionId(
                    `${activeShift.id}-${firstTiming}`,
                );
            }
        } catch (err) {
            setError(
                err instanceof ApiError
                    ? err.message
                    : 'Failed to load dashboard filters.',
            );
        } finally {
            setIsLoading(false);
        }
    };

    const hourlySummary = useMemo(() => {
        if (!machineIntervals || !shiftWindow) {
            return [];
        }

        const summary = buildHourlySummary(
            machineIntervals,
            shiftWindow.from,
            shiftWindow.to,
        );

        if (!analyticsData) {
            return summary;
        }

        return mergeHourlyCycleTimes(
            summary,
            analyticsData.data,
        );
    }, [
        machineIntervals,
        analyticsData,
        shiftWindow,
    ]);

    useEffect(() => {
        loadFilters();
    }, []);

    const loadMachineIntervals = async () => {
        if (!selectedAsset || !selectedShiftOption || !selectedDate) {
            return;
        }

        try {
            setIsTimelineLoading(true);
            setError(null);
            setMachineIntervals(null);

            const window = getShiftWindow(
                selectedDate,
                selectedShiftOption,
            );

            const request: MachineIntervalsRequest = {
                entity_scope: {
                    type: 'asset',
                    asset: {
                        asset_id: selectedAsset.id,
                        asset_level_id: selectedAsset.assetlevel_id,
                    },
                },
                time_range: {
                    from_ts: window.from,
                    to_ts: window.to,
                },
                produce_counts: true,
                exact_produces: showIndividualProduces,
                group_produce_counts_by_part_model: true,
            };

            const response =
                await getMachineIntervals(request);

            setMachineIntervals(response);
        } catch (err) {
            setError(
                err instanceof ApiError
                    ? err.message
                    : 'Failed to load the timeline data.',
            );
        } finally {
            setIsTimelineLoading(false);
        }
    };

    const loadAnalytics = async () => {
        if (
            !selectedAsset ||
            !selectedShiftOption ||
            !selectedDate
        ) {
            return;
        }

        try {
            setIsAnalyticsLoading(true);
            setError(null);

            const window = getShiftWindow(
                selectedDate,
                selectedShiftOption,
            );

            const request: AnalyticsQueryRequest = {
                entity_scope: {
                    type: 'asset',
                    asset: {
                        asset_id: selectedAsset.id,
                        asset_level_id: selectedAsset.assetlevel_id,
                    },
                },
                time_range: {
                    from_ts: window.from,
                    to_ts: window.to,
                },
                metrics: [
                    'ideal_cycle_time_seconds',
                    'actual_cycle_time_seconds',
                ],
                distribution: 'hourly',
            };

            const response =
                await getHourlyCycleTimes(request);

            setAnalyticsData(response);
        } catch (err) {
            setError(
                err instanceof ApiError
                    ? err.message
                    : 'Failed to load cycle-time metrics.',
            );

            setAnalyticsData(null);
        } finally {
            setIsAnalyticsLoading(false);
        }
    };

    useEffect(() => {
        if (
            selectedAssetId &&
            selectedShiftOptionId &&
            selectedDate
        ) {
            loadMachineIntervals();
        }
    }, [
        selectedAssetId,
        selectedShiftOptionId,
        selectedDate,
        showIndividualProduces,
    ]);

    useEffect(() => {
        if (
            selectedAssetId &&
            selectedShiftOptionId &&
            selectedDate
        ) {
            loadAnalytics();
        }
    }, [
        selectedAssetId,
        selectedShiftOption,
        selectedDate,
    ]);

    if (isLoading) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box
            sx={{
                p: { xs: 2, md: 3 },
                maxWidth: 1600,
                mx: 'auto',
            }}
        >
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                    mb: 3,
                }}
            >
                <Typography
                    variant="h5"
                    component="h1"
                >
                    Timeline Dashboard
                </Typography>

                <Stack
                    direction="row"
                    spacing={2}
                    alignItems="center"
                >
                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        {user?.name}
                    </Typography>

                    <Button
                        size="small"
                        variant="outlined"
                        onClick={logout}
                    >
                        Logout
                    </Button>
                </Stack>
            </Box>

            {error && (
                <Alert
                    severity="error"
                    sx={{ mb: 3 }}
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            onClick={handleRefresh}
                        >
                            Retry
                        </Button>
                    }
                >
                    {error}
                </Alert>
            )}

            <Box
                sx={{
                    display: 'flex',
                    gap: 2,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                }}
            >
                <FormControl
                    size="small"
                    sx={{
                        minWidth: { xs: '100%', sm: 220 },
                    }}
                >
                    <InputLabel>Machine / Line</InputLabel>

                    <Select
                        value={selectedAssetId}
                        label="Machine / Line"
                        onChange={(event) =>
                            setSelectedAssetId(event.target.value)
                        }
                    >
                        {flatAssets.map((asset) => (
                            <MenuItem
                                key={asset.id}
                                value={asset.id}
                            >
                                {asset.name}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>

                <FormControl
                    size="small"
                    sx={{
                        minWidth: { xs: '100%', sm: 180 },
                    }}
                >
                    <InputLabel>Shift</InputLabel>

                    <Select
                        value={selectedShiftOptionId}
                        label="Shift"
                        onChange={(event) =>
                            setSelectedShiftOptionId(event.target.value)
                        }
                    >
                        {shiftOptions.map((option) => {
                            const optionId =
                                `${option.shift.id}-${option.startTime}`;

                            return (
                                <MenuItem
                                    key={optionId}
                                    value={optionId}
                                >
                                    {option.shift.name} — {option.startTime}–{option.endTime}
                                </MenuItem>
                            );
                        })}
                    </Select>
                </FormControl>

                <TextField
                    size="small"
                    label="Date"
                    type="date"
                    value={selectedDate}
                    onChange={(event) => {
                        if (event.target.value) {
                            setSelectedDate(event.target.value);
                        }
                    }}
                    InputLabelProps={{
                        shrink: true,
                    }}
                    sx={{
                        width: { xs: '100%', sm: 180 },
                    }}
                />

                <FormControlLabel
                    control={
                        <Switch
                            checked={showIndividualProduces}
                            onChange={(event) =>
                                setShowIndividualProduces(
                                    event.target.checked,
                                )
                            }
                        />
                    }
                    label="Show individual produces"
                />

                <Button
                    variant="outlined"
                    onClick={handleRefresh}
                    disabled={isTimelineLoading || isAnalyticsLoading}
                >
                    Refresh
                </Button>
            </Box>

            {isTimelineLoading || isAnalyticsLoading ? (
                <Box
                    sx={{
                        mt: 4,
                        minHeight: 300,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <CircularProgress />
                </Box>
            ) : (
                machineIntervals &&
                shiftWindow && (
                    <Box sx={{ mt: 3 }}>
                        <TimelineChart
                            data={machineIntervals}
                            shiftFromUtc={shiftWindow.from}
                            shiftToUtc={shiftWindow.to}
                            showIndividualProduces={
                                showIndividualProduces
                            }
                        />

                        <Box sx={{ mt: 3 }}>
                            <Typography
                                variant="h6"
                                sx={{ mb: 2 }}
                            >
                                Hourly Production & Downtime Summary
                            </Typography>

                            <HourlySummaryTable
                                summary={hourlySummary}
                            />
                        </Box>
                    </Box>
                )
            )}
        </Box>
    );
}