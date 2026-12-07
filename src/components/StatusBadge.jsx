function StatusBadge({
  status,
  className = '',
}) {
  const getStatusStyle = () => {
    if (status === 'Compliant') {
      return 'bg-green-100 text-green-800'
    }

    if (status === 'At Risk') {
      return 'bg-red-100 text-red-800'
    }

    if (status === 'Needs Review') {
      return 'bg-yellow-100 text-yellow-800'
    }

    return 'bg-gray-100 text-gray-700'
  }

  return (
    <span
      className={`inline-flex w-fit items-center justify-center px-3 py-1 text-center text-xs font-bold ${getStatusStyle()} ${className}`}
    >
      {status || 'Unknown'}
    </span>
  )
}

export default StatusBadge