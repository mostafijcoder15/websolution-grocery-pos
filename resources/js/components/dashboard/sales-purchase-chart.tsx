import { useMemo } from 'react';
import type { SalesPurchasePoint } from '@/types';
import { ChartCard, GroupedBarChart } from './charts';
import { formatCurrency } from './format';

const SALES_COLOR = '#047857';
const PURCHASE_COLOR = '#2f4f7a';

export function SalesPurchaseChart({ data }: { data: SalesPurchasePoint[] }) {
    const totals = useMemo(() => {
        return data.reduce(
            (acc, d) => ({
                sales: acc.sales + d.sales,
                purchases: acc.purchases + d.purchases,
            }),
            { sales: 0, purchases: 0 },
        );
    }, [data]);

    const margin = totals.sales - totals.purchases;

    return (
        <ChartCard
            eyebrow="Comparison"
            title="Sales vs Purchases"
            description={`${formatCurrency(totals.sales)} revenue · ${formatCurrency(totals.purchases)} cost · margin ${formatCurrency(margin)}`}
            legend={[
                { label: 'Sales', color: SALES_COLOR },
                { label: 'Purchases', color: PURCHASE_COLOR },
            ]}
        >
            <GroupedBarChart
                labels={data.map((d) => d.month)}
                series={[
                    {
                        key: 'sales',
                        label: 'Sales',
                        color: SALES_COLOR,
                        values: data.map((d) => d.sales),
                    },
                    {
                        key: 'purchases',
                        label: 'Purchases',
                        color: PURCHASE_COLOR,
                        values: data.map((d) => d.purchases),
                    },
                ]}
            />
        </ChartCard>
    );
}
