"use client"

import { Employee } from "@/types/chat";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { cn } from "@/lib/utils";
import { MessageSquare, Star, Clock } from "lucide-react";

import { Role } from "./RoleSwitcher";

interface EmployeeCardProps {
    employee: Employee;
    isLeader?: boolean;
    viewerRole: Role;
}

export function EmployeeCard({ employee, isLeader = false, viewerRole }: EmployeeCardProps) {
    return (
        <SpotlightCard className={cn(
            "p-0 overflow-hidden group transition-all duration-300",
            isLeader ? "h-[280px]" : "h-[200px]"
        )}>
            {/* Header / Cover */}
            <div className={cn(
                "h-24 relative",
                isLeader ? "bg-gradient-to-br from-brand-gold/20 to-orange-500/10" : "bg-gray-100 dark:bg-gray-800"
            )}>
                <div className="absolute top-3 right-3">
                    <span className={cn(
                        "text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border",
                        employee.status === 'Online' ? "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-900" :
                            employee.status === 'Busy' ? "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-900" :
                                "bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700"
                    )}>
                        {employee.status}
                    </span>
                </div>
            </div>

            {/* Avatar & Info */}
            <div className="px-5 pb-5 -mt-10 relative z-10">
                <div className="flex justify-between items-end">
                    <img
                        src={employee.avatar}
                        alt={employee.name}
                        className={cn(
                            "rounded-2xl border-4 border-white dark:border-gray-900 object-cover shadow-lg",
                            isLeader ? "w-20 h-20" : "w-16 h-16"
                        )}
                    />
                    {isLeader && (
                        <div className="mb-1 flex items-center gap-1 text-brand-gold">
                            <Star className="w-4 h-4 fill-brand-gold" />
                            <span className="text-xs font-bold">Liderança</span>
                        </div>
                    )}
                </div>

                <div className="mt-3">
                    <h3 className={cn("font-bold text-gray-900 dark:text-gray-100", isLeader ? "text-lg" : "text-base")}>
                        {employee.name}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">{employee.role}</p>
                </div>

                {/* Stats - Only visible to Managers */}
                {viewerRole === 'Manager' ? (
                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 gap-2">
                        <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-500">
                                <MessageSquare className="w-3 h-3" />
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-400">Atendimentos</p>
                                <p className="text-xs font-semibold dark:text-gray-200">{employee.ticketsClosed}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-500">
                                <Star className="w-3 h-3" />
                            </div>
                            <div>
                                <p className="text-[10px] text-gray-400">CSAT</p>
                                <p className="text-xs font-semibold dark:text-gray-200">{employee.csat}</p>
                            </div>
                        </div>
                    </div>
                ) : (
                    /* Agent View Actions */
                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                        <button className="w-full py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                            Iniciar Chat
                        </button>
                    </div>
                )}
            </div>
        </SpotlightCard>
    )
}
