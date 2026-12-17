import { create } from 'zustand'

interface LayoutState {
  sidebarOpen: boolean
  searchOpen: boolean
  toggleSidebar(): void
  setSearchOpen(open: boolean): void
}

export const useLayout = create<LayoutState>((set) => ({
  sidebarOpen: true,
  searchOpen: false,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSearchOpen: (searchOpen) => set({ searchOpen })
}))
