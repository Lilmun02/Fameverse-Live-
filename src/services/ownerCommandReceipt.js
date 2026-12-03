// A receipt confirms only the submitted command; it is not proof of rollback
// when the backend response is lost or inconsistent.
export function isOwnerUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

export function isConfirmedOwnerReceipt(receipt, command) {
  return receipt?.error == null && receipt?.applied === true && receipt?.recorded === true &&
    isOwnerUuid(receipt.auditId) && typeof command?.operation === 'string' && command.operation.length > 0 &&
    receipt.operation === command.operation && isOwnerUuid(command.targetId) && isOwnerUuid(receipt.targetId) &&
    receipt.targetId.toLowerCase() === command.targetId.toLowerCase()
}
