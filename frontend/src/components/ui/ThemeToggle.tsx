"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { cn } from "@/lib/utils"

interface ThemeToggleProps {
    className?: string
    showLabel?: boolean
}

export function ThemeToggle({ className, showLabel = false }: ThemeToggleProps) {
    const { theme, setTheme, resolvedTheme } = useTheme()
    const [mounted, setMounted] = React.useState(false)

    React.useEffect(() => {
        setMounted(true)
    }, [])

    if (!mounted) {
        return <div className="w-14 h-7 rounded-full bg-gray-200 dark:bg-gray-800 animate-pulse" />
    }

    const isDark = resolvedTheme === "dark"

    return (
        <div className={cn("flex items-center gap-3", className)}>
            {showLabel && (
                <span className="text-sm text-gray-500 dark:text-gray-400">
                    {isDark ? "Escuro" : "Claro"}
                </span>
            )}
            <button
                onClick={() => setTheme(isDark ? "light" : "dark")}
                className={cn(
                    "relative w-14 h-7 rounded-full transition-all duration-500 ease-out",
                    "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-transparent",
                    isDark 
                        ? "bg-gradient-to-r from-slate-700 to-slate-800 shadow-[0_0_20px_rgba(100,116,139,0.3)] focus:ring-slate-500" 
                        : "bg-gradient-to-r from-blue-400 to-orange-400 shadow-[0_0_20px_rgba(251,191,36,0.4)] focus:ring-blue-500"
                )}
                aria-label="Alternar tema"
            >
                <div
                    className={cn(
                        "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-lg",
                        "flex items-center justify-center transition-all duration-500 ease-out",
                        "backdrop-blur-sm",
                        isDark ? "left-[calc(100%-1.625rem)]" : "left-0.5"
                    )}
                >
                    {isDark ? (
                        <Moon className="w-3.5 h-3.5 text-slate-600" />
                    ) : (
                        <Sun className="w-3.5 h-3.5 text-blue-500" />
                    )}
                </div>
                
                <div className="absolute inset-0 rounded-full overflow-hidden pointer-events-none">
                    {isDark ? (
                        <>
                            <div className="absolute top-1 left-2 w-1 h-1 bg-white/30 rounded-full" />
                            <div className="absolute top-3 left-4 w-0.5 h-0.5 bg-white/20 rounded-full" />
                            <div className="absolute bottom-2 left-3 w-0.5 h-0.5 bg-white/25 rounded-full" />
                        </>
                    ) : null}
                </div>
            </button>
        </div>
    )
}
