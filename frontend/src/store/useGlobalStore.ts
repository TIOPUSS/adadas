import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface TenantBranding {
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    darkMode?: boolean;
    logoUrl?: string;
    sidebarLogoUrl?: string;
    faviconUrl?: string;
    loginBgUrl?: string;
    name?: string;
}

export interface TenantFeatures {
    featureBot: boolean;
    featureCommercial: boolean;
    featureFinancial: boolean;
    featureRag: boolean;
    featureFlowBuilder: boolean;
    featureReports: boolean;
    featureSla: boolean;
    featureTeams: boolean;
    featureVehicles: boolean;
    tenantType: 'farmacia' | 'rh' | 'geral';
}

const SAFE_FEATURES: TenantFeatures = {
    featureBot: false,
    featureCommercial: false,
    featureFinancial: false,
    featureRag: false,
    featureFlowBuilder: false,
    featureReports: false,
    featureSla: false,
    featureTeams: false,
    featureVehicles: false,
    tenantType: 'geral',
};

interface GlobalState {
    isSidebarOpen: boolean;
    activeDepartmentId: string | null;
    _hasHydrated: boolean;

    cachedBranding: TenantBranding | null;
    brandingFetchedAt: number;

    cachedFeatures: TenantFeatures;
    featuresFetchedAt: number;

    toggleSidebar: () => void;
    setSidebarOpen: (isOpen: boolean) => void;
    setActiveDepartment: (id: string | null) => void;

    setBrandingCache: (branding: TenantBranding) => void;
    clearBrandingCache: () => void;

    setFeaturesCache: (features: TenantFeatures) => void;
    clearFeaturesCache: () => void;

    setHasHydrated: (v: boolean) => void;
}

export const useGlobalStore = create<GlobalState>()(
    persist(
        (set) => ({
            isSidebarOpen: true,
            activeDepartmentId: null,
            _hasHydrated: false,

            cachedBranding: null,
            brandingFetchedAt: 0,

            cachedFeatures: SAFE_FEATURES,
            featuresFetchedAt: 0,

            toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
            setSidebarOpen: (isOpen) => set({ isSidebarOpen: isOpen }),
            setActiveDepartment: (id) => set({ activeDepartmentId: id }),

            setBrandingCache: (branding) => set({ cachedBranding: branding, brandingFetchedAt: Date.now() }),
            clearBrandingCache: () => set({ cachedBranding: null, brandingFetchedAt: 0 }),

            setFeaturesCache: (features) => set({ cachedFeatures: features, featuresFetchedAt: Date.now() }),
            clearFeaturesCache: () => set({ cachedFeatures: SAFE_FEATURES, featuresFetchedAt: 0 }),

            setHasHydrated: (v) => set({ _hasHydrated: v }),
        }),
        {
            name: 'acelera-global-store',
            partialize: (state) => ({
                isSidebarOpen: state.isSidebarOpen,
                cachedBranding: state.cachedBranding,
                brandingFetchedAt: state.brandingFetchedAt,
                cachedFeatures: state.cachedFeatures,
                featuresFetchedAt: state.featuresFetchedAt,
            }),
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);
