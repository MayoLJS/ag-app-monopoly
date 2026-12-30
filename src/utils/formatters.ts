export function formatCurrency(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}£${Math.abs(Math.round(amount)).toLocaleString('en-GB')}`;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 45_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

export function formatTimeRemaining(deadlineIso: string | null): string | null {
  if (!deadlineIso) return null;
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Overdue';
  const mins = Math.ceil(diffMs / 60_000);
  if (mins < 60) return `${mins}m left`;
  const hours = Math.ceil(mins / 60);
  if (hours < 48) return `${hours}h remaining`;
  const days = Math.floor(hours / 24);
  return `${days}d left`;
}
