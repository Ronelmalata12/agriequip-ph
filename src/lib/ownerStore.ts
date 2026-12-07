import type { Equipment, OwnerRecord } from '../types'
import { getServerState, mutate, useServerState } from './apiStore'
export function useOwnerStore() { const state = useServerState(); return { data: state.owners, warning: '' } }
export const getOwners = () => getServerState().owners
export function ownerForEquipment(item: Equipment) { return getOwners().find(owner => item.ownerId ? owner.id === item.ownerId : owner.name === item.owner || owner.aliases?.includes(item.owner)) }
export async function saveOwner(record: OwnerRecord) { return (await mutate(`/owners/${encodeURIComponent(record.id)}`, 'PUT', record)).error }
