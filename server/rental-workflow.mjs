export const rentalTransitions = {
  Pending: ['Approved', 'Rejected', 'Cancelled'],
  Approved: ['Confirmed', 'Cancelled'],
  Confirmed: ['Active', 'Cancelled'],
  Active: ['Completed'],
}

export function rentalCharges(item, days, pickup) {
  const deliveryFee = pickup === 'Owner delivery' ? item.deliveryFee : 0
  return {
    dailyRate: item.rate,
    deliveryFee,
    total: Math.round((days * item.rate + deliveryFee) * 100) / 100,
  }
}
