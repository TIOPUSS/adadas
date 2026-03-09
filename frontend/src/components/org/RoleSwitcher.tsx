"use client"

import { motion } from "framer-motion";
import { UserCog, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export type Role = 'Manager' | 'Agent';

interface RoleSwitcherProps {
    currentRole: Role;
    onToggle: (role: Role) => void;
}

export function RoleSwitcher({ currentRole, onToggle }: RoleSwitcherProps) {
    return (
        <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl relative">
            <button
                onClick={() => onToggle('Manager')}
                className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors relative z-10",
                    currentRole === 'Manager' ? "text-gray-900 dark:text-gray-100" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                )}
            >
                <UserCog className="w-4 h-4" />
                <span>Gestão</span>
            </button>
            <button
                onClick={() => onToggle('Agent')}
                className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors relative z-10",
                    currentRole === 'Agent' ? "text-gray-900 dark:text-gray-100" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                )}
            >
                <Users className="w-4 h-4" />
                <span>Equipe</span>
            </button>

            <motion.div
                layout
                className="absolute top-1 bottom-1 bg-white dark:bg-gray-700 rounded-lg shadow-sm"
                initial={false}
                animate={{
                    left: currentRole === 'Manager' ? 4 : '50%',
                    width: 'calc(50% - 4px)',
                    x: currentRole === 'Manager' ? 0 : 0 // simplify
                }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
            />
        </div>
    );
}
