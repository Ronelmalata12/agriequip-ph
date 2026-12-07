import { useServerState } from './apiStore'
export function useRentalStore() { const state = useServerState(); return { rentals: state.rentals, warning: '' } }
