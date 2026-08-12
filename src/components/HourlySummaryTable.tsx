import {
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';

import type { HourlySummary } from '../features/dashboard/dashboard.utils';

interface Props {
    summary: HourlySummary[];
}

const formatMinutes = (value: number) =>
    value.toFixed(1);

const formatCycle = (
    value: number | null,
) =>
    value === null
        ? '—'
        : `${value.toFixed(1)}s`;

export default function HourlySummaryTable({
    summary,
}: Props) {
    if (!summary.length) {
        return (
            <Typography
                variant="body2"
                color="text.secondary"
            >
                No hourly data available.
            </Typography>
        );
    }

    const rows = [
        {
            label: 'Total',
            value: (hour: HourlySummary) =>
                hour.total,
        },
        {
            label: 'Pass',
            value: (hour: HourlySummary) =>
                hour.pass,
        },
        {
            label: 'Fail',
            value: (hour: HourlySummary) =>
                hour.fail,
        },
        {
            label: 'Runtime',
            value: (hour: HourlySummary) =>
                formatMinutes(hour.runtimeMinutes),
        },
        {
            label: 'Unplanned Production',
            value: (hour: HourlySummary) =>
                formatMinutes(
                    hour.unplannedProductionMinutes,
                ),
        },
        {
            label: 'Stoppage',
            value: (hour: HourlySummary) =>
                formatMinutes(hour.stoppageMinutes),
        },
        {
            label: 'Unknown Downtime',
            value: (hour: HourlySummary) =>
                formatMinutes(
                    hour.unknownDowntimeMinutes,
                ),
        },
        {
            label: 'Ideal Cycle Time',
            value: (hour: HourlySummary) =>
                formatCycle(
                    hour.idealCycleTimeSeconds,
                ),
        },
        {
            label: 'Actual Cycle Time',
            value: (hour: HourlySummary) =>
                formatCycle(
                    hour.actualCycleTimeSeconds,
                ),
        },
    ];

    return (
        <TableContainer component={Paper}>
            <Table
                size="small"
                sx={{ minWidth: 900 }}
            >
                <TableHead>
                    <TableRow>
                        <TableCell
                            sx={{
                                fontWeight: 700,
                                position: 'sticky',
                                left: 0,
                                bgcolor:
                                    'background.paper',
                                zIndex: 1,
                            }}
                        >
                            Metric
                        </TableCell>

                        {summary.map((hour) => (
                            <TableCell
                                key={hour.bucketStart.getTime()}
                                align="right"
                                sx={{
                                    fontWeight: 700,
                                    whiteSpace:
                                        'nowrap',
                                }}
                            >
                                {hour.label}
                            </TableCell>
                        ))}
                    </TableRow>
                </TableHead>

                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.label}>
                            <TableCell
                                sx={{
                                    fontWeight: 600,
                                    position: 'sticky',
                                    left: 0,
                                    bgcolor:
                                        'background.paper',
                                }}
                            >
                                {row.label}
                            </TableCell>

                            {summary.map((hour) => (
                                <TableCell
                                    key={`${row.label}-${hour.bucketStart.getTime()}`}
                                    align="right"
                                >
                                    {hour.isFuture ? '' : row.value(hour)}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}