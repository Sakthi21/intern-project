const STATUS_CLASSES = {
  PENDING: 'bg-warning text-dark',
  IN_PROGRESS: 'bg-info text-dark',
  APPROVED: 'bg-primary',
  REJECTED: 'bg-danger',
  RESOLVED: 'bg-success',
  PLACED: 'bg-secondary',
  PROCESSING: 'bg-info text-dark',
  SHIPPED: 'bg-primary',
  DELIVERED: 'bg-success',
  CANCELLED: 'bg-dark',
  RETURN_REQUESTED: 'bg-warning text-dark',
  RETURNED: 'bg-secondary',
};

export default function StatusBadge({ status }) {
  const badgeClass = STATUS_CLASSES[status] || 'bg-secondary';
  const label = (status || 'UNKNOWN').replaceAll('_', ' ');
  return <span className={`badge ${badgeClass}`}>{label}</span>;
}
