import { cn } from '../utils'

interface BadgeProps {
  children: React.ReactNode
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info'
  size?: 'sm' | 'md'
  className?: string
}

const variants = {
  default: 'bg-neutral-100 text-neutral-700 border border-neutral-200/50',
  success: 'bg-green-50 text-green-700 border border-green-200/50',
  warning: 'bg-yellow-50 text-yellow-700 border border-yellow-200/50',
  error: 'bg-red-50 text-red-700 border border-red-200/50',
  info: 'bg-primary-50 text-primary-700 border border-primary-200/50',
}

const sizes = {
  sm: 'px-1.5 py-0.5 text-[10px] uppercase tracking-wider',
  md: 'px-2 py-0.5 text-xs',
}

export function Badge({ children, variant = 'default', size = 'sm', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center font-mono font-medium rounded-full',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </span>
  )
}
