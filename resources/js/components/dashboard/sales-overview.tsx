import { useMemo, useState } from 'react';
import type { SalesTrendPoint } from '@/types';
import { ChartCard, LineAreaChart, RangeTabs } from './charts';
import { formatCurrency, formatNumber } from './format';

type Range = '7d' | '30d';

const PRIMARY = '#2f4f7a';
const SECONDARY = '#94a3b8';

export function SalesOverview({ data }: { data: SalesTrendPoint[] }) {
    const [range, setRange] = useState<Range>('30d');

    const sliced = useMemo(
        () => (range === '7d' ? data.slice(-7) : data),
        [data, range],
    );

    const totals = useMemo(() => {
        return sliced.reduce(
            (acc, d) => ({
                sales: acc.sales + d.sales,
                transactions: acc.transactions + d.transactions,
            }),
            { sales: 0, transactions: 0 },
        );
    }, [sliced]);

    const avgDaily = sliced.length > 0 ? totals.sales / sliced.length : 0;

    return (
        <ChartCard
            eyebrow="Analytics"
            title="Sales Overview"
            description={`${formatCurrency(totals.sales)} · ${formatNumber(totals.transactions)} transactions · avg ${formatCurrency(avgDaily)}/day`}
            legend={[
                { label: 'Sales', color: PRIMARY },
                { label: 'Expenses', color: SECONDARY },
            ]}
            actions={
                <RangeTabs<Range>
                    options={[
                        { label: '7D', value: '7d' },
                        { label: '30D', value: '30d' },
                    ]}
                    value={range}
                    onChange={setRange}
                />
            }
        >
            <LineAreaChart
                labels={sliced.map((d) => d.label)}
                series={[
                    {
                        key: 'sales',
                        label: 'Sales',
                        color: PRIMARY,
                        values: sliced.map((d) => d.sales),
                    },
                    {
                        key: 'expenses',
                        label: 'Expenses',
                        color: SECONDARY,
                        values: sliced.map((d) => d.expenses),
                    },
                ]}
            />
        </ChartCard>
    );
}
