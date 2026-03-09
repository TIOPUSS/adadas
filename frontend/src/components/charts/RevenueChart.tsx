"use client"

import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import { useGlass } from '@/components/GlassProvider';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { TrendingUp, DollarSign } from 'lucide-react';
import Link from 'next/link';

const data = [
    { name: 'Jan', value: 24000 },
    { name: 'Fev', value: 28500 },
    { name: 'Mar', value: 32000 },
    { name: 'Abr', value: 30500 },
    { name: 'Mai', value: 36000 },
    { name: 'Jun', value: 42000 },
    { name: 'Jul', value: 48500 },
];

export function RevenueChart() {
    const { isGlass } = useGlass();

    return (
        <Link href="/admin/finance" className="block group h-full">
            <SpotlightCard className="h-full p-6 flex flex-col relative transition-transform group-hover:-translate-y-1 duration-300">
                <div className="flex justify-between items-start mb-2 z-10">
                    <div className="p-3 bg-emerald-100 dark:bg-emerald-900/30 rounded-xl">
                        <DollarSign className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <span className="text-xs font-medium px-2 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                        +18.2%
                    </span>
                </div>

                <div className="mb-4 z-10 relative">
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-1">R$ 48.5k</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Receita Recorrente (MRR)</p>
                </div>

                <div className="absolute bottom-0 left-0 right-0 h-16 opacity-50 group-hover:opacity-100 transition-opacity">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorRevenueSmall" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <Area
                                type="monotone"
                                dataKey="value"
                                stroke="#10B981"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#colorRevenueSmall)"
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </SpotlightCard>
        </Link>
    );
}
